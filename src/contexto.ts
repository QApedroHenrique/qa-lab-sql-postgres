import { test as base } from 'vitest';
import { pool, type Db } from './banco';

/**
 * `test` com a fixture `db`: uma conexão DENTRO DE UMA TRANSAÇÃO que é desfeita no fim do teste.
 * Toda a massa de teste (clientes, filmes, aluguéis, até partições) some no ROLLBACK: a base carregada nunca muda,
 * nenhum teste enxerga o dado de outro e os arquivos podem rodar em paralelo.
 */
export const test = base.extend<{ db: Db }>({
  // eslint-disable-next-line no-empty-pattern -- o Vitest exige a desestruturação do 1º parâmetro da fixture
  db: async ({}, use) => {
    const conexao = await pool.connect();
    await conexao.query('BEGIN');
    try {
      await use(conexao);
    } finally {
      await conexao.query('ROLLBACK');
      conexao.release();
    }
  },
});

export { expect, describe } from 'vitest';
