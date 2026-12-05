/**
 * Carrega o Pagila (sistema sob teste) num Postgres LOCAL: apaga e recria o banco `pagila`.
 *
 * 1. Baixa schema e dados no COMMIT FIXO e confere o SHA-256: o resultado dos testes só vale para essa base.
 * 2. Tira a tabela film_embedding (extensão pgvector, que não vem no Postgres padrão). Saem só os blocos que citam
 *    `vector` ou `film_embedding`; a contagem é conferida para nada mais sair junto.
 * 3. Carrega com psql (os dados usam COPY ... FROM stdin) e confere as contagens principais.
 *
 * Conexão pelas variáveis padrão do Postgres (PGHOST, PGPORT, PGUSER, PGPASSWORD). psql: variável PSQL, o portátil
 * de .ferramentas/ ou o do sistema.
 */
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const COMMIT = '6ea53f812254c91a602f61c0ef62beca3fa676b1';
const ARQUIVOS = {
  'pagila-schema.sql': '071ee940a73c8f4fad2997185788065291607e2c55559e3747959e8275391536',
  'pagila-data.sql': 'a88efa94c7ae8bc9cf55def4efc9f164d064d5b9cd93f11719ba3b5ace1602f7',
};
const BLOCOS_SEM_PGVECTOR = { schema: 7, dados: 1 };
const ESPERADO = { rental: 51805, payment: 51061, customer: 999, inventory: 4581, film: 1000 };

const raiz = join(import.meta.dirname, '..');
const pasta = join(raiz, '.ferramentas', 'pagila');
const HOST = process.env.PGHOST ?? '127.0.0.1';
process.env.PGHOST = HOST;
process.env.PGUSER ??= 'postgres';

// Trava: este script APAGA o banco pagila. Só em Postgres local (máquina ou contêiner de serviço do CI).
if (!['127.0.0.1', 'localhost'].includes(HOST)) {
  console.error(`✖ PGHOST=${HOST} recusado: a carga apaga e recria o banco "pagila", só em Postgres local.`);
  process.exit(1);
}

const portatil = join(raiz, '.ferramentas', 'pgsql', 'bin', process.platform === 'win32' ? 'psql.exe' : 'psql');
const PSQL = process.env.PSQL ?? (existsSync(portatil) ? portatil : 'psql');

/** Roda o psql; `entrada` vai pela entrada padrão (como `psql < dump.sql`), e por isso funciona também com o psql
 * de dentro do contêiner do CI, que não enxerga os arquivos do runner. */
function psql(args, entrada) {
  const r = spawnSync(PSQL, ['-X', '-q', '-v', 'ON_ERROR_STOP=1', ...args], { encoding: 'utf8', input: entrada, maxBuffer: 64 * 1024 * 1024 });
  if (r.status !== 0) {
    console.error(r.stderr || r.error?.message);
    process.exit(1);
  }
  return r.stdout.trim();
}

async function baixar(nome, sha256) {
  const destino = join(pasta, nome);
  if (!existsSync(destino)) {
    console.log(`▶ Baixando ${nome} (Pagila @ ${COMMIT.slice(0, 7)})`);
    const resposta = await fetch(`https://raw.githubusercontent.com/devrimgunduz/pagila/${COMMIT}/${nome}`);
    if (!resposta.ok) throw new Error(`download de ${nome}: HTTP ${resposta.status}`);
    writeFileSync(destino, Buffer.from(await resposta.arrayBuffer()));
  }
  const obtido = createHash('sha256').update(readFileSync(destino)).digest('hex');
  if (obtido !== sha256) throw new Error(`${nome}: SHA-256 ${obtido}, esperado ${sha256}. Apague ${destino} e rode de novo.`);
  return readFileSync(destino, 'utf8');
}

/** Separa o dump em blocos ("-- Name:" / "-- Data for Name:") e remove os que citam pgvector. */
function semPgvector(sql, cabecalho, esperados, tipo) {
  const blocos = sql.split(new RegExp(`\\n(?=--\\n-- ${cabecalho})`));
  const ehPgvector = (b) => /\bvector\b|film_embedding/.test(tipo === 'dados' ? b.split('\n').slice(0, 3).join('\n') : b);
  const removidos = blocos.filter(ehPgvector);
  if (removidos.length !== esperados) {
    throw new Error(`${tipo}: ${removidos.length} blocos com pgvector, esperado ${esperados}. O filtro precisa de revisão.`);
  }
  return blocos.filter((b) => !ehPgvector(b)).join('\n');
}

mkdirSync(pasta, { recursive: true });
const schema = semPgvector(await baixar('pagila-schema.sql', ARQUIVOS['pagila-schema.sql']), 'Name: ', BLOCOS_SEM_PGVECTOR.schema, 'schema');
const dados = semPgvector(await baixar('pagila-data.sql', ARQUIVOS['pagila-data.sql']), 'Data for Name: ', BLOCOS_SEM_PGVECTOR.dados, 'dados');

console.log(`▶ Postgres: ${psql(['-d', 'postgres', '-tAc', 'SHOW server_version'])} em ${HOST}`);
psql(['-d', 'postgres', '-c', 'DROP DATABASE IF EXISTS pagila WITH (FORCE)', '-c', 'CREATE DATABASE pagila']);
console.log('▶ Schema');
psql(['-d', 'pagila'], schema);
console.log('▶ Dados');
psql(['-d', 'pagila'], dados);
psql(['-d', 'pagila', '-c', 'ANALYZE']);

const contagens = Object.keys(ESPERADO).map((t) => `(SELECT count(*) FROM ${t})`).join(', ');
const obtidas = psql(['-d', 'pagila', '-tAc', `SELECT ${contagens}`]).split('|').map(Number);
const divergentes = Object.entries(ESPERADO).filter(([, n], i) => obtidas[i] !== n);
if (divergentes.length) {
  console.error(`✖ Contagens diferentes do esperado: ${divergentes.map(([t, n]) => `${t} ${obtidas[Object.keys(ESPERADO).indexOf(t)]} (esperado ${n})`).join(', ')}`);
  process.exit(1);
}
console.log(`✔ Pagila carregado: ${Object.keys(ESPERADO).map((t, i) => `${t} ${obtidas[i]}`).join(' · ')}`);
