import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { databaseConfig } from "../config/database";
import { logger } from "../shared/logger/logger";
import * as schema from "./schema";

let pool: Pool | null = null;
let db: NodePgDatabase<typeof schema> | null = null;

export function getPool(): Pool {
  if (!databaseConfig.enabled || !databaseConfig.url) {
    throw new Error("DATABASE_URL is not configured.");
  }

  if (!pool) {
    pool = new Pool({
      connectionString: databaseConfig.url,
      max: 5,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 10000
    });

    pool.on("error", (error) => {
      logger.error({ error }, "Unexpected PostgreSQL pool error");
    });
  }

  return pool;
}

export function getDb(): NodePgDatabase<typeof schema> {
  if (!db) {
    db = drizzle(getPool(), { schema });
  }

  return db;
}

export async function closeDb(): Promise<void> {
  if (!pool) {
    return;
  }

  await pool.end();

  pool = null;
  db = null;
}