import "server-only";
import { mkdir, readFile } from "node:fs/promises";
import path from "node:path";
import { getPool } from "../data/db";

/**
 * Application database: users, plans, payments, settings, logos.
 * Production: the PostgreSQL in DATABASE_URL. Development without it: an
 * embedded PostgreSQL (PGlite) persisted in .data/pglite — same SQL, same
 * constraints, so the payment rules behave identically.
 */
export interface AppDb {
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<{ rows: T[] }>;
}

const g = globalThis as unknown as { __mbAppDb?: Promise<AppDb> };

const APP_MIGRATIONS = ["002_app.sql", "003_privacy.sql", "004_duo_newsletter.sql"];

async function migrate(db: AppDb & { exec(sql: string): Promise<unknown> }) {
  await db.exec(`CREATE TABLE IF NOT EXISTS app_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())`);
  const done = new Set((await db.query<{ name: string }>(`SELECT name FROM app_migrations`)).rows.map((r) => r.name));
  for (const name of APP_MIGRATIONS) {
    if (done.has(name)) continue;
    const sql = await readFile(path.join(process.cwd(), "db", "migrations", name), "utf8");
    await db.exec(sql);
    await db.query(`INSERT INTO app_migrations (name) VALUES ($1) ON CONFLICT DO NOTHING`, [name]);
  }
}

async function open(): Promise<AppDb> {
  const pool = await getPool();
  if (pool) {
    const db = {
      query: async <T,>(sql: string, params?: unknown[]) => ({ rows: (await pool.query(sql, params)).rows as T[] }),
      exec: (sql: string) => pool.query(sql),
    };
    await migrate(db);
    return db;
  }
  const { PGlite } = await import("@electric-sql/pglite");
  const dir = process.env.APP_DB_DIR ?? path.join(process.cwd(), ".data", "pglite");
  await mkdir(dir, { recursive: true });
  const lite = new PGlite(dir);
  const db = {
    query: async <T,>(sql: string, params?: unknown[]) => ({ rows: (await lite.query<T>(sql, params)).rows }),
    exec: (sql: string) => lite.exec(sql),
  };
  await migrate(db);
  return db;
}

export function appDb(): Promise<AppDb> {
  if (!g.__mbAppDb) g.__mbAppDb = open().catch((e) => { g.__mbAppDb = undefined; throw e; });
  return g.__mbAppDb;
}

/** Postgres unique-violation code. */
export const isUniqueViolation = (e: unknown) => (e as { code?: string })?.code === "23505";
