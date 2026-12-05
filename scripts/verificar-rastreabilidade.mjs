/**
 * RASTREABILIDADE entre testes, consultas e documentação (roda no CI):
 *  - todo caso [CT-XXX-NN] dos testes está em docs/casos-de-teste.md, e vice-versa;
 *  - todo BUG-NN citado nos testes está na tabela de docs/relatorio-de-defeitos.md, e vice-versa;
 *  - toda consulta de sql/qualidade/ é usada por um teste, e todo arquivo citado nos testes existe.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const raiz = join(import.meta.dirname, '..');
const ler = (caminho) => readFileSync(join(raiz, caminho), 'utf8');
const idsDaTabela = (texto, prefixo) =>
  new Set(texto.split('\n').map((l) => new RegExp(`^\\|\\s*(${prefixo})\\s*\\|`).exec(l)?.[1]).filter(Boolean));

const casosNosTestes = new Map();
const bugsNosTestes = new Set();
const sqlNosTestes = new Set();
for (const arquivo of readdirSync(join(raiz, 'tests')).filter((n) => n.endsWith('.test.ts'))) {
  const conteudo = ler(join('tests', arquivo));
  for (const [, id] of conteudo.matchAll(/(CT-[A-Z]{3}-\d{2})/g)) casosNosTestes.set(id, `tests/${arquivo}`);
  for (const [, id] of conteudo.matchAll(/(BUG-\d{2})/g)) bugsNosTestes.add(id);
  for (const [, nome] of conteudo.matchAll(/'(\d{2}_[a-z_]+\.sql)'/g)) sqlNosTestes.add(nome);
}

const casosDocumentados = idsDaTabela(ler('docs/casos-de-teste.md'), 'CT-[A-Z]{3}-\\d{2}');
const bugsNoRelatorio = idsDaTabela(ler('docs/relatorio-de-defeitos.md'), 'BUG-\\d{2}');
const consultas = new Set(readdirSync(join(raiz, 'sql', 'qualidade')).filter((n) => n.endsWith('.sql')));

const problemas = [
  ...[...casosNosTestes.keys()].filter((id) => !casosDocumentados.has(id)).map((id) => `${id} está em ${casosNosTestes.get(id)} mas não em docs/casos-de-teste.md`),
  ...[...casosDocumentados].filter((id) => !casosNosTestes.has(id)).map((id) => `${id} está documentado mas não existe nos testes`),
  ...[...bugsNosTestes].filter((id) => !bugsNoRelatorio.has(id)).map((id) => `${id} é citado nos testes mas não está no relatório de defeitos`),
  ...[...bugsNoRelatorio].filter((id) => !bugsNosTestes.has(id)).map((id) => `${id} está no relatório mas nenhum teste o monitora`),
  ...[...sqlNosTestes].filter((n) => !existsSync(join(raiz, 'sql', 'qualidade', n))).map((n) => `sql/qualidade/${n} é citado nos testes mas não existe`),
  ...[...consultas].filter((n) => !sqlNosTestes.has(n)).map((n) => `sql/qualidade/${n} não é usado por nenhum teste`),
];

console.log(
  `Casos nos testes: ${casosNosTestes.size} | documentados: ${casosDocumentados.size} | defeitos: ${bugsNosTestes.size} | consultas de qualidade: ${consultas.size}`,
);
if (problemas.length) {
  console.error('\n✖ Rastreabilidade quebrada:');
  for (const p of problemas.sort()) console.error(`   ${p}`);
  process.exit(1);
}
console.log('✔ Rastreabilidade completa: testes, consultas e documentação batem.');
