/**
 * Resumo da execução para a página do CI (GITHUB_STEP_SUMMARY), a partir do JSON do Vitest.
 * No Vitest, um `test.fails` que falhou como esperado aparece como "passed": o que separa defeito de controle é o
 * BUG-NN no nome do teste.
 */
import { readFileSync } from 'node:fs';

const resultado = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const testes = resultado.testResults.flatMap((arquivo) => arquivo.assertionResults);
const ehDefeito = (t) => /\(BUG-\d{2}/.test(t.title);

const controles = testes.filter((t) => !ehDefeito(t));
const defeitos = testes.filter(ehDefeito);
const inesperados = testes.filter((t) => t.status === 'failed');

const linhas = [
  '## 🗄️ Testes no Pagila (PostgreSQL 18.7)',
  '',
  '| | Quantos |',
  '|---|---|',
  `| ✅ Controles que passaram | ${controles.filter((t) => t.status === 'passed').length} de ${controles.length} |`,
  `| 🐞 Defeitos confirmados (\`test.fails\` falhou como esperado) | ${defeitos.filter((t) => t.status === 'passed').length} de ${defeitos.length} |`,
  `| ❌ Resultados inesperados | ${inesperados.length} |`,
  '',
  inesperados.length
    ? `❌ **Atenção:** ${inesperados.map((t) => t.title).join(' · ')}. Um defeito que "passou" pode ter sido corrigido: atualize o relatório.`
    : '✅ Todo controle passou e todo defeito conhecido continua se reproduzindo.',
];
console.log(linhas.join('\n'));
