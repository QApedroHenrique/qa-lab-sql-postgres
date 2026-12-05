/**
 * Postgres PORTÁTIL para rodar na máquina, sem instalar nada: `subir` ou `parar`.
 * Usa os binários oficiais (EDB) extraídos em .ferramentas/pgsql e o cluster em .ferramentas/dados.
 * Escuta só em 127.0.0.1: o banco de teste não fica acessível pela rede. No CI, o Postgres é um contêiner de serviço
 * e este script não é usado.
 */
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

const ferramentas = join(import.meta.dirname, '..', '.ferramentas');
const bin = (nome) => join(ferramentas, 'pgsql', 'bin', process.platform === 'win32' ? `${nome}.exe` : nome);
const dados = join(ferramentas, 'dados');
const acao = process.argv[2];

if (!existsSync(bin('pg_ctl'))) {
  console.error('✖ Postgres portátil não encontrado em .ferramentas/pgsql. Baixe os binários do PostgreSQL 18.7:');
  console.error('  https://www.enterprisedb.com/download-postgresql-binaries e extraia a pasta pgsql em .ferramentas/');
  process.exit(1);
}

// stdio 'ignore': o postgres herda a saída do pg_ctl; com pipe, este processo ficaria preso esperando o fim dele.
const rodar = (exe, args) => spawnSync(exe, args, { stdio: 'ignore' }).status;

if (acao === 'subir') {
  if (!existsSync(join(dados, 'PG_VERSION'))) {
    console.log('▶ Criando o cluster local (usuário postgres, sem senha, só para esta máquina)');
    if (rodar(bin('initdb'), ['-D', dados, '-U', 'postgres', '-A', 'trust', '-E', 'UTF8', '--locale=C']) !== 0) process.exit(1);
  }
  if (rodar(bin('pg_ctl'), ['-D', dados, 'status']) === 0) {
    console.log('✔ Postgres já está no ar em 127.0.0.1:5432');
    process.exit(0);
  }
  const status = rodar(bin('pg_ctl'), ['-D', dados, '-l', join(ferramentas, 'postgres.log'), '-o', '-c listen_addresses=127.0.0.1 -p 5432', '-w', 'start']);
  console.log(status === 0 ? '✔ Postgres no ar em 127.0.0.1:5432' : '✖ Falha ao subir: veja .ferramentas/postgres.log');
  process.exit(status ?? 1);
} else if (acao === 'parar') {
  process.exit(rodar(bin('pg_ctl'), ['-D', dados, '-m', 'fast', 'stop']) ?? 1);
} else {
  console.error('Uso: node scripts/postgres-local.mjs subir|parar');
  process.exit(1);
}
