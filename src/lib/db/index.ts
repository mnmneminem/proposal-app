import "server-only";
import { Pool } from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import * as schema from "./schema";

const globalForDb = globalThis as typeof globalThis & { otherHalfPool?: Pool };
const connectionString = process.env.DATABASE_URL;

if (!connectionString && process.env.NODE_ENV === "production") {
  throw new Error("DATABASE_URL must be configured for production.");
}

const pool = globalForDb.otherHalfPool ?? new Pool({
  connectionString: connectionString ?? "postgres://localhost:5432/other_half",
  max: 5,
  idleTimeoutMillis: 20_000,
  connectionTimeoutMillis: 10_000
});

if (process.env.NODE_ENV !== "production") globalForDb.otherHalfPool = pool;

export const db = drizzle(pool, { schema });
