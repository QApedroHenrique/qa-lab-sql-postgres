import { describe, expect, test } from '../src/contexto';
import { type Db } from '../src/banco';
import { alugar, criarCliente, criarCopiaDeFilme, garantirParticaoDePagamento, inicioDoMes, pagar } from '../src/massa';
import { centavos } from '../src/dinheiro';

/**
 * RELATÓRIOS: o número que a gerência vê. O oráculo é um cálculo INDEPENDENTE, escrito de outro jeito (subconsulta
 * por grupo em vez da cadeia de JOINs da view), sobre a mesma base carregada.
 */
async function totaisPorChave(db: Db, sql: string): Promise<Record<string, number>> {
  const { rows } = await db.query<{ chave: string; total: string }>(sql);
  return Object.fromEntries(rows.map((r) => [r.chave, centavos(r.total)]));
}

describe('Views de vendas', () => {
  test('[CT-REL-01] sales_by_store bate com a soma dos pagamentos de cada loja', async ({ db }) => {
    const daView = await totaisPorChave(db, 'SELECT store AS chave, total_sales AS total FROM sales_by_store');

    // Só lojas que venderam: das 500 lojas cadastradas, 498 não têm estoque nem clientes (observação O-2), e um
    // relatório de VENDAS que as omite segue um critério defensável.
    const independente = await totaisPorChave(
      db,
      `SELECT chave, total FROM (
         SELECT ci.city || ',' || co.country AS chave,
                (SELECT sum(p.amount) FROM payment p
                  WHERE p.rental_id IN (SELECT r.rental_id FROM rental r
                                         WHERE r.inventory_id IN (SELECT i.inventory_id FROM inventory i WHERE i.store_id = s.store_id))) AS total
           FROM store s JOIN address a USING (address_id) JOIN city ci USING (city_id) JOIN country co USING (country_id)
       ) por_loja WHERE total IS NOT NULL`,
    );

    expect(Object.keys(independente)).toHaveLength(2); // as 2 lojas com estoque
    expect(daView).toEqual(independente);
  });

  test('[CT-REL-02] sales_by_film_category: cada categoria bate com a soma dos aluguéis dos filmes dela', async ({ db }) => {
    const daView = await totaisPorChave(db, 'SELECT category AS chave, total_sales AS total FROM sales_by_film_category');

    const independente = await totaisPorChave(
      db,
      `SELECT c.name AS chave,
              (SELECT coalesce(sum(p.amount), 0) FROM payment p
                WHERE p.rental_id IN (SELECT r.rental_id FROM rental r JOIN inventory i USING (inventory_id)
                                       WHERE i.film_id IN (SELECT fc.film_id FROM film_category fc WHERE fc.category_id = c.category_id))) AS total
         FROM category c`,
    );

    // Observação O-1 do relatório: um filme tem até 3 categorias, então SOMAR as linhas desta view conta o mesmo
    // aluguel mais de uma vez. Cada linha está certa; o total da view não é a receita.
    expect(daView).toEqual(independente);
  });
});

/**
 * rewards_report(compras_mínimas, valor_mínimo): clientes que, no "último mês", fizeram pelo menos N compras e
 * gastaram pelo menos X. Depende de CURRENT_DATE: a massa usa o mesmo relógio (o do banco), e por isso o teste
 * vale em qualquer dia em que rodar.
 */
const COMPRAS_MINIMAS = 7;
const VALOR_MINIMO = '20.00';
const VALOR_DA_COMPRA = '5.00';

/** Cliente com `quantidade` compras de 5,00 em dias diferentes do mês informado. */
async function clienteComCompras(db: Db, mes: string, quantidade: number): Promise<number> {
  await garantirParticaoDePagamento(db, mes);
  const [copia, cliente] = [await criarCopiaDeFilme(db), await criarCliente(db)];
  for (let dia = 1; dia <= quantidade; dia++) {
    const em = `${mes.slice(0, 8)}${String(dia).padStart(2, '0')} 12:00`;
    const aluguel = await alugar(db, { copia, cliente, em, devolvidoEm: `${mes.slice(0, 8)}${String(dia).padStart(2, '0')} 20:00` });
    await pagar(db, { cliente, aluguel, valor: VALOR_DA_COMPRA, em });
  }
  return cliente;
}

async function premiados(db: Db): Promise<number[]> {
  const { rows } = await db.query<{ customer_id: number }>('SELECT customer_id FROM rewards_report($1, $2)', [COMPRAS_MINIMAS, VALOR_MINIMO]);
  return rows.map((r) => r.customer_id);
}

describe('rewards_report', () => {
  test('[CT-REL-03] cliente acima dos dois mínimos, no mês que a função consulta, é premiado', async ({ db }) => {
    // Controle: no mês que a função de fato consulta (3 meses atrás, ver BUG-08) e acima do mínimo, ela funciona
    const cliente = await clienteComCompras(db, await inicioDoMes(db, 3), COMPRAS_MINIMAS + 1);

    expect(await premiados(db)).toContain(cliente);
  });

  test.fails('[CT-REL-04] o relatório considera as compras do mês passado (BUG-08)', async ({ db }) => {
    const cliente = await clienteComCompras(db, await inicioDoMes(db, 1), COMPRAS_MINIMAS + 1);

    expect(await premiados(db), 'cliente com 8 compras no mês passado ficou de fora').toContain(cliente);
  });

  test.fails('[CT-REL-05] quem atinge exatamente o mínimo de compras é premiado (BUG-09)', async ({ db }) => {
    // Valor-limite: exatamente 7 compras (o mínimo), com valor bem acima do mínimo (35,00 > 20,00)
    const cliente = await clienteComCompras(db, await inicioDoMes(db, 3), COMPRAS_MINIMAS);

    expect(await premiados(db), 'cliente com exatamente 7 compras ficou de fora').toContain(cliente);
  });
});
