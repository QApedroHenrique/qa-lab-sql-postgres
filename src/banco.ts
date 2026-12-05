import pg from 'pg';

/**
 * Conexão com o Pagila. Variáveis padrão do Postgres (PGHOST, PGPORT, PGUSER, PGPASSWORD); padrão = Postgres local.
 * Cada arquivo de teste tem o próprio pool (o Vitest isola os módulos por arquivo) e o fecha no fim (setup.ts).
 */
export const pool = new pg.Pool({
  host: process.env.PGHOST ?? '127.0.0.1',
  port: Number(process.env.PGPORT ?? 5432),
  user: process.env.PGUSER ?? 'postgres',
  password: process.env.PGPASSWORD,
  database: 'pagila',
  max: 4,
});

export type Db = pg.PoolClient;

/**
 * Executa um comando que PODE falhar (ex.: inserir um dado inválido) sem derrubar a transação do teste.
 * Devolve o erro do Postgres, ou `null` se o comando foi aceito.
 * Sem o SAVEPOINT, o primeiro erro deixaria a transação abortada e tudo depois dele falharia.
 */
export async function tentar(db: Db, sql: string, parametros: unknown[] = []): Promise<pg.DatabaseError | null> {
  await db.query('SAVEPOINT tentativa');
  try {
    await db.query(sql, parametros);
    await db.query('RELEASE SAVEPOINT tentativa');
    return null;
  } catch (erro) {
    await db.query('ROLLBACK TO SAVEPOINT tentativa');
    if (erro instanceof pg.DatabaseError) return erro;
    throw erro;
  }
}

/** Uma linha só, com erro claro se vier zero ou mais de uma. */
export async function umaLinha<T extends pg.QueryResultRow>(db: Db, sql: string, parametros: unknown[] = []): Promise<T> {
  const { rows } = await db.query<T>(sql, parametros);
  if (rows.length !== 1) throw new Error(`esperava 1 linha, veio ${rows.length}: ${sql}`);
  return rows[0]!;
}
