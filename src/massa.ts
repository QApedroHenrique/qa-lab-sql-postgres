import { randomUUID } from 'node:crypto';
import { tentar, umaLinha, type Db } from './banco';

/**
 * MASSA DE TESTE: construtores que criam exatamente o cenário que o teste precisa, dentro da transação dele.
 *
 * - Valores padrão realistas (prazo de 3 dias, aluguel 4.99, reposição 19.99), sobrescritos quando o valor importa
 *   para o caso (ex.: prazo e reposição no teste de multa).
 * - Nada é reaproveitado da base carregada, exceto o que é cadastro fixo da locadora (idioma 1, loja 1,
 *   funcionário 1, endereço 1): o resultado do teste não depende de quais clientes ou filmes existem lá.
 * - Tudo some no ROLLBACK do fim do teste (src/contexto.ts).
 */
const LOJA = 1;
const FUNCIONARIO = 1;
const IDIOMA = 1;
const ENDERECO = 1;

export interface Filme {
  prazoDias?: number;
  precoAluguel?: string;
  custoReposicao?: string;
}

export async function criarFilme(db: Db, filme: Filme = {}): Promise<number> {
  const { film_id } = await umaLinha<{ film_id: number }>(
    db,
    `INSERT INTO film (title, language_id, rental_duration, rental_rate, replacement_cost)
     VALUES ($1, $2, $3, $4, $5) RETURNING film_id`,
    [`QA ${randomUUID()}`, IDIOMA, filme.prazoDias ?? 3, filme.precoAluguel ?? '4.99', filme.custoReposicao ?? '19.99'],
  );
  return film_id;
}

export async function criarCopia(db: Db, filmeId: number): Promise<number> {
  const { inventory_id } = await umaLinha<{ inventory_id: number }>(
    db,
    'INSERT INTO inventory (film_id, store_id) VALUES ($1, $2) RETURNING inventory_id',
    [filmeId, LOJA],
  );
  return inventory_id;
}

/** Filme + uma cópia dele, o caso mais comum. */
export async function criarCopiaDeFilme(db: Db, filme: Filme = {}): Promise<number> {
  return criarCopia(db, await criarFilme(db, filme));
}

export async function criarCliente(db: Db): Promise<number> {
  const id = randomUUID();
  const { customer_id } = await umaLinha<{ customer_id: number }>(
    db,
    `INSERT INTO customer (store_id, first_name, last_name, email, address_id, active)
     VALUES ($1, 'QA', $2, $3, $4, 1) RETURNING customer_id`,
    [LOJA, id, `qa-${id}@teste.local`, ENDERECO],
  );
  return customer_id;
}

export interface Aluguel {
  copia: number;
  cliente: number;
  /** timestamptz, ex.: '2025-01-01 10:00' */
  em: string;
  /** null = ainda não devolvido */
  devolvidoEm?: string | null;
}

export async function alugar(db: Db, aluguel: Aluguel): Promise<number> {
  const { rental_id } = await umaLinha<{ rental_id: number }>(
    db,
    `INSERT INTO rental (rental_date, inventory_id, customer_id, return_date, staff_id)
     VALUES ($1, $2, $3, $4, $5) RETURNING rental_id`,
    [aluguel.em, aluguel.copia, aluguel.cliente, aluguel.devolvidoEm ?? null, FUNCIONARIO],
  );
  return rental_id;
}

export interface Pagamento {
  cliente: number;
  aluguel: number;
  valor: string;
  em: string;
}

export async function pagar(db: Db, pagamento: Pagamento): Promise<number> {
  const { payment_id } = await umaLinha<{ payment_id: number }>(
    db,
    `INSERT INTO payment (customer_id, staff_id, rental_id, amount, payment_date)
     VALUES ($1, $2, $3, $4, $5) RETURNING payment_id`,
    [pagamento.cliente, FUNCIONARIO, pagamento.aluguel, pagamento.valor, pagamento.em],
  );
  return payment_id;
}

/**
 * 1º dia do mês `meses` antes do mês atual, pelo RELÓGIO DO BANCO ('YYYY-MM-DD').
 * Usado quando a função testada depende de CURRENT_DATE (rewards_report): massa e função usam o mesmo relógio.
 */
export async function inicioDoMes(db: Db, mesesAtras: number): Promise<string> {
  const { dia } = await umaLinha<{ dia: string }>(
    db,
    `SELECT (date_trunc('month', CURRENT_DATE) - make_interval(months => $1))::date::text AS dia`,
    [mesesAtras],
  );
  return dia;
}

/**
 * Garante uma partição de `payment` para o mês (dentro da transação do teste, desfeita no ROLLBACK).
 * As partições do Pagila acabam em jul/2026 e não há partição DEFAULT (BUG-13): sem isto, nenhum pagamento
 * recente pode ser gravado, e o rewards_report, que olha para meses recentes, não teria como ser testado.
 */
export async function garantirParticaoDePagamento(db: Db, inicioDoMesIso: string): Promise<void> {
  const nome = `payment_qa_${inicioDoMesIso.slice(0, 7).replace('-', '_')}`;
  const erro = await tentar(
    db,
    `CREATE TABLE ${nome} PARTITION OF payment
     FOR VALUES FROM ('${inicioDoMesIso}') TO (('${inicioDoMesIso}'::date + interval '1 month')::date)`,
  );
  // 42P07: já criada por este teste · 42P17: o mês já tem partição no Pagila (até jul/2026)
  if (erro && !['42P07', '42P17'].includes(erro.code ?? '')) throw erro;
}
