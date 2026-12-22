import { Pool } from "pg";

/**
 * PostgreSQL pool helper for production deployment (DATABASE_URL=postgresql://...).
 * Run database/postgres-schema.sql against your PostgreSQL database before enabling.
 */
let pool: Pool | null = null;

export function getPostgresPool(): Pool {
  if (pool) return pool;
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("DATABASE_URL is not configured for PostgreSQL.");
  }
  pool = new Pool({
    connectionString,
    max: 10,
    idleTimeoutMillis: 30_000,
  });
  return pool;
}

export async function checkPostgresConnection(): Promise<{
  connected: boolean;
  error?: string;
}> {
  try {
    const p = getPostgresPool();
    await p.query("SELECT 1");
    return { connected: true };
  } catch (err) {
    return {
      connected: false,
      error: err instanceof Error ? err.message : "Unknown PostgreSQL connection error",
    };
  }
}
