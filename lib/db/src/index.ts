import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import * as schema from "./schema";

const { Pool } = pg;

if (!process.env.DATABASE_URL) {
  throw new Error(
    "DATABASE_URL must be set. Did you forget to provision a database?",
  );
}

export const pool = new Pool({ connectionString: process.env.DATABASE_URL });
// An idle connection closed by the database must not stop the server.
pool.on("error", (err) => console.error("Database connection lost", err.message));
export const db = drizzle(pool, { schema });

export * from "./schema";
