import "server-only";
import { createHash } from "node:crypto";
import type { Adapter, AdapterUser } from "next-auth/adapters";
import { query, withTransaction } from "@/lib/db";

type UserRow = { id: string; name: string | null; email: string };
type SessionRow = { userId: string; expires: Date };

function adapterUser(row: UserRow): AdapterUser {
  return { ...row, emailVerified: null };
}

function tokenHash(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export const authAdapter: Adapter = {
  async createUser({ email, name }) {
    const [row] = await query<UserRow>(
      "INSERT INTO users (email, name) VALUES ($1, $2) RETURNING id::text, email, name",
      [email, name ?? null],
    );
    return adapterUser(row);
  },
  async getUser(id) {
    const [row] = await query<UserRow>("SELECT id::text, email, name FROM users WHERE id = $1", [id]);
    return row ? adapterUser(row) : null;
  },
  async getUserByEmail(email) {
    const [row] = await query<UserRow>("SELECT id::text, email, name FROM users WHERE email = $1", [email]);
    return row ? adapterUser(row) : null;
  },
  async getUserByAccount({ provider, providerAccountId }) {
    const [row] = await query<UserRow>(
      `SELECT u.id::text, u.email, u.name FROM users u JOIN auth_accounts a ON a.user_id = u.id
       WHERE a.provider = $1 AND a.provider_account_id = $2`,
      [provider, providerAccountId],
    );
    return row ? adapterUser(row) : null;
  },
  async updateUser({ id, name, email }) {
    const [row] = await query<UserRow>(
      "UPDATE users SET name = COALESCE($2, name), email = COALESCE($3, email) WHERE id = $1 RETURNING id::text, email, name",
      [id, name ?? null, email ?? null],
    );
    return adapterUser(row);
  },
  async linkAccount({ userId, provider, providerAccountId }) {
    await query("INSERT INTO auth_accounts (user_id, provider, provider_account_id) VALUES ($1, $2, $3)", [userId, provider, providerAccountId]);
  },
  async createSession(session) {
    await withTransaction(async (client) => {
      await client.query("DELETE FROM auth_sessions WHERE user_id = $1 AND expires <= now()", [session.userId]);
      await client.query("INSERT INTO auth_sessions (token_hash, user_id, expires) VALUES ($1, $2, $3)", [tokenHash(session.sessionToken), session.userId, session.expires]);
    });
    return session;
  },
  async getSessionAndUser(sessionToken) {
    const [row] = await query<UserRow & SessionRow>(
      `SELECT u.id::text, u.email, u.name, s.user_id::text AS "userId", s.expires
       FROM auth_sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = $1`,
      [tokenHash(sessionToken)],
    );
    if (!row) return null;
    const { userId, expires, ...user } = row;
    return { user: adapterUser(user), session: { sessionToken, userId, expires } };
  },
  async updateSession({ sessionToken, expires }) {
    const [row] = await query<SessionRow>(
      'UPDATE auth_sessions SET expires = COALESCE($2, expires) WHERE token_hash = $1 RETURNING user_id::text AS "userId", expires',
      [tokenHash(sessionToken), expires ?? null],
    );
    return row ? { ...row, sessionToken } : null;
  },
  async deleteSession(sessionToken) {
    await query("DELETE FROM auth_sessions WHERE token_hash = $1", [tokenHash(sessionToken)]);
  },
};
