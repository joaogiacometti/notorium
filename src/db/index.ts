import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { getServerEnv } from "@/env";
import { logServerFailure } from "@/lib/server/log-failure";

function createPool() {
  const { DATABASE_URL } = getServerEnv();

  const pool = new Pool({
    connectionString: DATABASE_URL,
    max: 5,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 5_000,
    keepAlive: true,
  });
  // An idle client that loses its connection emits on the pool; without a
  // listener that is an uncaught exception. pg already discards the client.
  pool.on("error", (error) => {
    logServerFailure("db_pool_client_failed", "db.pool", error);
  });
  return pool;
}

function createDb(pool: Pool) {
  return drizzle({ client: pool });
}

type Database = ReturnType<typeof createDb>;

let cachedPool: Pool | null = null;
let cachedDb: Database | null = null;

export function getDb(): Database {
  if (cachedDb) {
    return cachedDb;
  }

  cachedPool ??= createPool();
  cachedDb = createDb(cachedPool);
  return cachedDb;
}
