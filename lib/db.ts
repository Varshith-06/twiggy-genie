import postgres from "postgres";

const g = globalThis as unknown as { __sql?: postgres.Sql };

function connect() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
 
  return postgres(url, { max: 5, prepare: false, idle_timeout: 20, onnotice: () => {} });
}

export function db(): postgres.Sql {
  return (g.__sql ??= connect());
}

export type Tx = postgres.Sql | postgres.TransactionSql;
