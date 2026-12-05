import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, test } from '../src/contexto';

/**
 * QUALIDADE DOS DADOS JÁ GRAVADOS: o que nenhuma tela mostra.
 *
 * Cada regra é uma consulta versionada em sql/qualidade/, que devolve as linhas que a VIOLAM. Ela serve para o teste
 * (0 linhas = regra respeitada) e para quem investiga, que roda o mesmo arquivo no DBeaver e vê os casos.
 * O teste afirma a regra (0 violações), nunca a contagem atual: se o Pagila corrigir os dados, o CI avisa.
 * Só leitura: a transação do teste é desfeita de qualquer jeito.
 */
const regras: { id: string; regra: string; arquivo: string; defeito?: string }[] = [
  { id: 'CT-QLD-01', regra: 'todo pagamento aponta para um aluguel e um cliente existentes', arquivo: '01_pagamento_sem_aluguel_ou_cliente.sql' },
  { id: 'CT-QLD-02', regra: 'nenhuma cópia tem aluguéis sobrepostos no tempo', arquivo: '02_alugueis_sobrepostos_na_mesma_copia.sql', defeito: 'BUG-06' },
  { id: 'CT-QLD-03', regra: 'nenhum pagamento é anterior ao aluguel que ele paga', arquivo: '03_pagamento_antes_do_aluguel.sql', defeito: 'BUG-10' },
  { id: 'CT-QLD-04', regra: 'o pagamento é feito pelo cliente que alugou', arquivo: '04_pagamento_por_outro_cliente.sql', defeito: 'BUG-11' },
  { id: 'CT-QLD-05', regra: 'active e activebool dizem o mesmo sobre o cliente', arquivo: '05_active_diverge_de_activebool.sql', defeito: 'BUG-12' },
  { id: 'CT-QLD-06', regra: 'todo cliente tem e-mail em formato válido', arquivo: '06_email_invalido.sql' },
];

describe('Qualidade dos dados carregados', () => {
  for (const { id, regra, arquivo, defeito } of regras) {
    // Escolha entre controle e defeito conhecido feita na DEFINIÇÃO do teste, não dentro dele
    const caso = defeito ? test.fails : test;
    caso(`[${id}] ${regra}${defeito ? ` (${defeito})` : ''}`, async ({ db }) => {
      const consulta = readFileSync(join(import.meta.dirname, '..', 'sql', 'qualidade', arquivo), 'utf8');

      const { rows } = await db.query(consulta);

      // A mensagem mostra quantas linhas violam e as 3 primeiras, para o relatório já trazer exemplos
      expect(rows, `${rows.length} violação(ões) em ${arquivo}. Exemplos: ${JSON.stringify(rows.slice(0, 3))}`).toHaveLength(0);
    });
  }
});
