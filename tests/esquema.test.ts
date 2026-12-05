import { describe, expect, test } from '../src/contexto';
import { tentar, umaLinha } from '../src/banco';
import { alugar, criarCliente, criarCopiaDeFilme } from '../src/massa';

/**
 * O SCHEMA COMO ÚLTIMA DEFESA: dado impossível não pode ser gravado, venha da aplicação, de um script ou de uma
 * correção manual. Cada teste tenta gravar o dado e confere se o banco recusou.
 * Defeito (o banco aceita) = test.fails + BUG-NN em docs/relatorio-de-defeitos.md.
 */
describe('Constraints do schema', () => {
  test('[CT-ESQ-01] aluguel de uma cópia inexistente é recusado (chave estrangeira)', async ({ db }) => {
    const cliente = await criarCliente(db);

    const erro = await tentar(db, `INSERT INTO rental (rental_date, inventory_id, customer_id, staff_id) VALUES (now(), -1, $1, 1)`, [cliente]);

    expect(erro?.code).toBe('23503'); // foreign_key_violation
  });

  test('[CT-ESQ-02] o mesmo aluguel (cliente, cópia e instante) não é gravado duas vezes', async ({ db }) => {
    const [copia, cliente] = [await criarCopiaDeFilme(db), await criarCliente(db)];
    await alugar(db, { copia, cliente, em: '2025-01-01 10:00', devolvidoEm: '2025-01-02 10:00' });

    const erro = await tentar(db, `INSERT INTO rental (rental_date, inventory_id, customer_id, return_date, staff_id) VALUES ('2025-01-01 10:00', $1, $2, '2025-01-02 10:00', 1)`, [copia, cliente]);

    expect(erro?.code).toBe('23505'); // unique_violation
  });

  test.fails('[CT-ESQ-03] devolução antes do aluguel é recusada (BUG-05)', async ({ db }) => {
    const [copia, cliente] = [await criarCopiaDeFilme(db), await criarCliente(db)];

    const erro = await tentar(db, `INSERT INTO rental (rental_date, inventory_id, customer_id, return_date, staff_id) VALUES ('2025-01-10 10:00', $1, $2, '2025-01-01 10:00', 1)`, [copia, cliente]);

    expect(erro, 'o banco gravou uma devolução 9 dias ANTES do aluguel').not.toBeNull();
  });

  test.fails('[CT-ESQ-04] cópia com aluguel aberto não pode ser alugada de novo (BUG-06)', async ({ db }) => {
    const copia = await criarCopiaDeFilme(db);
    await alugar(db, { copia, cliente: await criarCliente(db), em: '2025-01-01 10:00', devolvidoEm: null });
    const outroCliente = await criarCliente(db);

    const erro = await tentar(db, `INSERT INTO rental (rental_date, inventory_id, customer_id, staff_id) VALUES ('2025-01-02 10:00', $1, $2, 1)`, [copia, outroCliente]);

    expect(erro, 'a mesma cópia física ficou com dois clientes ao mesmo tempo').not.toBeNull();
  });

  test.fails('[CT-ESQ-05] pagamento com valor negativo é recusado (BUG-07)', async ({ db }) => {
    const [copia, cliente] = [await criarCopiaDeFilme(db), await criarCliente(db)];
    const aluguel = await alugar(db, { copia, cliente, em: '2025-01-01 10:00', devolvidoEm: '2025-01-02 10:00' });

    const erro = await tentar(db, `INSERT INTO payment (customer_id, staff_id, rental_id, amount, payment_date) VALUES ($1, 1, $2, -5.00, '2025-01-01 10:00')`, [cliente, aluguel]);

    expect(erro, 'pagamento de -5.00 foi gravado').not.toBeNull();
  });

  test.fails('[CT-ESQ-06] pagamento de um aluguel inexistente é recusado (BUG-07)', async ({ db }) => {
    const cliente = await criarCliente(db);
    const { inexistente } = await umaLinha<{ inexistente: number }>(db, 'SELECT max(rental_id) + 1000 AS inexistente FROM rental');

    const erro = await tentar(db, `INSERT INTO payment (customer_id, staff_id, rental_id, amount, payment_date) VALUES ($1, 1, $2, 4.99, '2025-01-01 10:00')`, [cliente, inexistente]);

    expect(erro, `pagamento do aluguel ${inexistente}, que não existe, foi gravado`).not.toBeNull();
  });

  test('[CT-ESQ-07] o trigger atualiza last_update quando um aluguel muda', async ({ db }) => {
    const [copia, cliente] = [await criarCopiaDeFilme(db), await criarCliente(db)];
    // Data antiga gravada no INSERT: o trigger é só de UPDATE. Envelhecer com um UPDATE dispararia o próprio trigger
    // e o teste passaria mesmo com ele quebrado.
    const { rental_id } = await umaLinha<{ rental_id: number }>(
      db,
      `INSERT INTO rental (rental_date, inventory_id, customer_id, staff_id, last_update) VALUES ('2025-01-01 10:00', $1, $2, 1, '2000-01-01') RETURNING rental_id`,
      [copia, cliente],
    );

    await db.query(`UPDATE rental SET return_date = '2025-01-02 10:00' WHERE rental_id = $1`, [rental_id]);

    const { atualizado } = await umaLinha<{ atualizado: boolean }>(db, `SELECT last_update = now() AS atualizado FROM rental WHERE rental_id = $1`, [rental_id]);
    expect(atualizado).toBe(true);
  });

  test.fails('[CT-ESQ-08] um pagamento com a data de hoje é aceito (BUG-13)', async ({ db }) => {
    const [copia, cliente] = [await criarCopiaDeFilme(db), await criarCliente(db)];
    const aluguel = await alugar(db, { copia, cliente, em: '2025-01-01 10:00', devolvidoEm: '2025-01-02 10:00' });

    const erro = await tentar(db, `INSERT INTO payment (customer_id, staff_id, rental_id, amount, payment_date) VALUES ($1, 1, $2, 4.99, now())`, [cliente, aluguel]);

    expect(erro?.message ?? null, 'a locadora não consegue registrar um pagamento de hoje').toBeNull();
  });
});
