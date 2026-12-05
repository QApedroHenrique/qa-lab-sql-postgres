import { describe, expect, test } from '../src/contexto';
import { umaLinha, type Db } from '../src/banco';
import { alugar, criarCliente, criarCopiaDeFilme, pagar } from '../src/massa';
import { centavos } from '../src/dinheiro';

/**
 * REGRAS DE NEGÓCIO QUE VIVEM NO BANCO.
 *
 * get_customer_balance traz a especificação no próprio comentário. O saldo de um cliente numa data é:
 *   1) a taxa de aluguel de todos os aluguéis até a data;
 *   2) + 1 dólar por dia de atraso;
 *   3) + o custo de reposição, se o atraso passar de 2× o prazo;
 *   4) − os pagamentos até a data.
 * O oráculo é essa especificação: o valor esperado é calculado AQUI, a partir da massa que o teste criou, nunca lido
 * da função.
 */
const PRAZO_DIAS = 3;
const ALUGUEL = '4.99';
const REPOSICAO = '20.00';
const RETIRADA = '2025-01-01 10:00';
const DATA_DO_SALDO = '2025-03-01 00:00';

/** Retirada + N dias inteiros, no mesmo horário (sem fração de dia na conta da multa). */
function diasDepoisDaRetirada(dias: number): string {
  if (dias > 30) throw new Error('massa pensada para até 30 dias depois de 01/01/2025');
  return `2025-01-${String(1 + dias).padStart(2, '0')} 10:00`;
}

async function saldo(db: Db, cliente: number, data = DATA_DO_SALDO): Promise<number> {
  const { valor } = await umaLinha<{ valor: string }>(db, 'SELECT get_customer_balance($1, $2) AS valor', [cliente, data]);
  return centavos(valor);
}

describe('inventory_in_stock', () => {
  // Transição de estado da cópia: cada caso prepara o próprio histórico de aluguéis
  const estados: { estado: string; preparar: (db: Db, copia: number) => Promise<unknown>; emEstoque: boolean }[] = [
    { estado: 'nunca alugada', preparar: async () => undefined, emEstoque: true },
    {
      estado: 'alugada e ainda não devolvida',
      preparar: async (db, copia) => alugar(db, { copia, cliente: await criarCliente(db), em: RETIRADA, devolvidoEm: null }),
      emEstoque: false,
    },
    {
      estado: 'alugada e devolvida',
      preparar: async (db, copia) => alugar(db, { copia, cliente: await criarCliente(db), em: RETIRADA, devolvidoEm: diasDepoisDaRetirada(2) }),
      emEstoque: true,
    },
  ];
  for (const { estado, preparar, emEstoque } of estados) {
    test(`[CT-FUN-01] cópia ${estado}: em estoque = ${emEstoque}`, async ({ db }) => {
      const copia = await criarCopiaDeFilme(db);
      await preparar(db, copia);

      const { resultado } = await umaLinha<{ resultado: boolean }>(db, 'SELECT inventory_in_stock($1) AS resultado', [copia]);

      expect(resultado).toBe(emEstoque);
    });
  }
});

describe('get_customer_balance', () => {
  // Todos falham hoje pelo BUG-01 (a função não roda para nenhum cliente). Os que citam outro BUG verificam uma regra
  // que, pela revisão do código, continuaria errada depois de o BUG-01 ser corrigido.

  test.fails('[CT-FUN-02] aluguel devolvido no prazo e pago: saldo zero (BUG-01)', async ({ db }) => {
    const [copia, cliente] = [await criarCopiaDeFilme(db, { prazoDias: PRAZO_DIAS, precoAluguel: ALUGUEL }), await criarCliente(db)];
    const aluguel = await alugar(db, { copia, cliente, em: RETIRADA, devolvidoEm: diasDepoisDaRetirada(PRAZO_DIAS) });
    await pagar(db, { cliente, aluguel, valor: ALUGUEL, em: RETIRADA });

    expect(await saldo(db, cliente)).toBe(0);
  });

  for (const diasDeAtraso of [0, 1, 2 * PRAZO_DIAS]) {
    test.fails(`[CT-FUN-03] ${diasDeAtraso} dia(s) de atraso: aluguel + ${diasDeAtraso} dólar(es) (BUG-01)`, async ({ db }) => {
      const [copia, cliente] = [await criarCopiaDeFilme(db, { prazoDias: PRAZO_DIAS, precoAluguel: ALUGUEL }), await criarCliente(db)];
      await alugar(db, { copia, cliente, em: RETIRADA, devolvidoEm: diasDepoisDaRetirada(PRAZO_DIAS + diasDeAtraso) });

      // Até 2× o prazo de atraso, a regra 3 não se aplica: só aluguel + 1 dólar por dia
      expect(await saldo(db, cliente)).toBe(centavos(ALUGUEL) + diasDeAtraso * 100);
    });
  }

  test.fails('[CT-FUN-04] atraso maior que 2× o prazo: saldo inclui o custo de reposição (BUG-01, BUG-02)', async ({ db }) => {
    const [copia, cliente] = [
      await criarCopiaDeFilme(db, { prazoDias: PRAZO_DIAS, precoAluguel: ALUGUEL, custoReposicao: REPOSICAO }),
      await criarCliente(db),
    ];
    const diasDeAtraso = 2 * PRAZO_DIAS + 1;
    await alugar(db, { copia, cliente, em: RETIRADA, devolvidoEm: diasDepoisDaRetirada(PRAZO_DIAS + diasDeAtraso) });

    // A especificação não diz se a reposição SUBSTITUI ou SOMA à multa diária: o teste exige só o mínimo comum às duas
    expect(await saldo(db, cliente)).toBeGreaterThanOrEqual(centavos(ALUGUEL) + centavos(REPOSICAO));
  });

  test.fails('[CT-FUN-05] filme ainda não devolvido e atrasado: o atraso é cobrado (BUG-01, BUG-03)', async ({ db }) => {
    const [copia, cliente] = [await criarCopiaDeFilme(db, { prazoDias: PRAZO_DIAS, precoAluguel: ALUGUEL }), await criarCliente(db)];
    await alugar(db, { copia, cliente, em: RETIRADA, devolvidoEm: null });
    const diasDeAtraso = 4; // saldo calculado no dia 3 + 4 = 7 depois da retirada; abaixo de 2× o prazo

    expect(await saldo(db, cliente, diasDepoisDaRetirada(PRAZO_DIAS + diasDeAtraso))).toBe(centavos(ALUGUEL) + diasDeAtraso * 100);
  });

  test.fails('[CT-FUN-06] saldo acima de 999,99 é calculado sem erro (BUG-01, BUG-04)', async ({ db }) => {
    const [copia, cliente] = [await criarCopiaDeFilme(db, { prazoDias: PRAZO_DIAS, precoAluguel: ALUGUEL }), await criarCliente(db)];
    const quantidade = 201; // 201 × 4,99 = 1.002,99: passa do máximo de DECIMAL(5,2)
    // Massa em volume: a mesma cópia alugada e devolvida uma vez por dia, sempre no prazo
    await db.query(
      `INSERT INTO rental (rental_date, inventory_id, customer_id, return_date, staff_id)
       SELECT d, $1, $2, d + interval '1 day', 1 FROM generate_series('2024-01-01'::timestamptz, '2024-01-01'::timestamptz + ($3 - 1) * interval '1 day', interval '1 day') AS d`,
      [copia, cliente, quantidade],
    );

    expect(await saldo(db, cliente)).toBe(quantidade * centavos(ALUGUEL));
  });
});
