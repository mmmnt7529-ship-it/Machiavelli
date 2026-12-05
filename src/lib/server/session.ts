import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { appDb } from "./appdb";

export const SESSION_COOKIE = "mb_session";
const SESSION_DAYS = 365;

export interface User {
  id: string;
  email: string | null;
  name: string | null;
  role: "user" | "admin";
  plan: "free" | "pro";
  plan_until: string | null;
  created_at: string;
}

export const hashToken = (t: string) => createHash("sha256").update(t).digest("hex");
export const newToken = () => randomBytes(32).toString("base64url");

/** Effective plan: "pro" only while the paid period is running. */
export function effectivePlan(u: Pick<User, "plan" | "plan_until"> | null): "free" | "pro" {
  if (!u || u.plan !== "pro" || !u.plan_until) return "free";
  return new Date(u.plan_until).getTime() > Date.now() ? "pro" : "free";
}

async function userFromToken(token: string | undefined): Promise<User | null> {
  if (!token) return null;
  const db = await appDb();
  const { rows } = await db.query<User>(
    `SELECT u.id, u.email, u.name, u.role, u.plan, u.plan_until, u.created_at
       FROM sessions s JOIN users u ON u.id = s.user_id
      WHERE s.token_hash = $1 AND s.expires_at > now()`,
    [hashToken(token)],
  );
  return rows[0] ?? null;
}

/** The signed-in (or anonymous) user for this request, or null. Read-only: never sets cookies. */
export async function currentUser(): Promise<User | null> {
  const jar = await cookies();
  return userFromToken(jar.get(SESSION_COOKIE)?.value);
}

async function startSession(userId: string) {
  const db = await appDb();
  const token = newToken();
  await db.query(`INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, now() + make_interval(days => $3))`, [hashToken(token), userId, SESSION_DAYS]);
  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, {
    httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: SESSION_DAYS * 86400,
  });
}

/**
 * The current user, creating an anonymous account on first use so quotas,
 * consents and payment requests have an owner before sign-in.
 * Only callable where cookies can be set (route handlers, server actions).
 */
export async function ensureUser(): Promise<User> {
  const existing = await currentUser();
  if (existing) {
    const db = await appDb();
    await db.query(`UPDATE users SET last_seen_at = now() WHERE id = $1`, [existing.id]);
    return existing;
  }
  const db = await appDb();
  const { rows } = await db.query<User>(`INSERT INTO users DEFAULT VALUES RETURNING id, email, name, role, plan, plan_until, created_at`);
  await startSession(rows[0]!.id);
  return rows[0]!;
}

/** Signs in `email`: attaches it to the current anonymous account or switches to the existing one. */
export async function signInEmail(email: string, anonymousUserId: string | null): Promise<User> {
  const db = await appDb();
  const owner = process.env.OWNER_EMAIL?.trim().toLowerCase();
  const role = owner && owner === email ? "admin" : null;
  let { rows } = await db.query<User>(`SELECT id, email, name, role, plan, plan_until, created_at FROM users WHERE email = $1`, [email]);
  let user = rows[0];
  if (!user && anonymousUserId) {
    ({ rows } = await db.query<User>(`UPDATE users SET email = $1 WHERE id = $2 AND email IS NULL RETURNING id, email, name, role, plan, plan_until, created_at`, [email, anonymousUserId]));
    user = rows[0];
  }
  if (!user) {
    ({ rows } = await db.query<User>(`INSERT INTO users (email) VALUES ($1) RETURNING id, email, name, role, plan, plan_until, created_at`, [email]));
    user = rows[0]!;
  } else if (anonymousUserId && anonymousUserId !== user.id) {
    // Carry over payment requests and consents made before signing in.
    await db.query(`UPDATE payment_requests SET user_id = $1 WHERE user_id = $2`, [user.id, anonymousUserId]);
    await db.query(`INSERT INTO consents (user_id, kind, granted, version, at) SELECT $1, kind, granted, version, at FROM consents WHERE user_id = $2 ON CONFLICT (user_id, kind) DO NOTHING`, [user.id, anonymousUserId]);
  }
  if (role) await db.query(`UPDATE users SET role = 'admin' WHERE id = $1`, [user.id]);
  await startSession(user.id);
  return { ...user, role: role ?? user.role };
}

export async function signOut() {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) {
    const db = await appDb();
    await db.query(`DELETE FROM sessions WHERE token_hash = $1`, [hashToken(token)]);
  }
  jar.delete(SESSION_COOKIE);
}

/** Admin: a signed-in admin user, or the ADMIN_TOKEN header (automation / first setup). */
export async function requireAdmin(req?: Request): Promise<{ by: string } | null> {
  const token = process.env.ADMIN_TOKEN;
  const header = req?.headers.get("x-admin-token");
  if (token && header && header === token) return { by: "admin-token" };
  const u = await currentUser();
  if (u?.role === "admin") return { by: u.email ?? u.id };
  // Development convenience only: no token configured and not production.
  if (!token && process.env.NODE_ENV !== "production") return { by: "dev" };
  return null;
}
