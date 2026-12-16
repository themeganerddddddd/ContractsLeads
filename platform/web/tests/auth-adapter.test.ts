import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it, vi } from "vitest";
import { Pool, type PoolClient } from "pg";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/db", () => ({
  query: async (sql: string, values?: unknown[]) => (await pool.query(sql, values)).rows,
  withTransaction: async (fn: (client: PoolClient) => Promise<unknown>) => {
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const result = await fn(client);
      await client.query("COMMIT");
      return result;
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  },
}));

import { authAdapter } from "@/lib/auth-adapter";

const testDatabaseUrl = process.env.FIRMQUARRY_TEST_DATABASE_URL;
const pool = new Pool({ connectionString: testDatabaseUrl });
afterAll(async () => { await pool.end(); });

describe.skipIf(!testDatabaseUrl)("Auth.js PostgreSQL adapter", () => {
  it("preserves account identity and revokes a database session by deleting its hashed token", async () => {
    const nonce = randomUUID();
    const email = `${nonce}@example.test`;
    const sessionToken = randomUUID();
    const user = await authAdapter.createUser!({ id: nonce, email, name: "Fixture", emailVerified: null });
    try {
      await authAdapter.linkAccount!({ userId: user.id, provider: "google", providerAccountId: nonce, type: "oidc" });
      expect((await authAdapter.getUserByAccount!({ provider: "google", providerAccountId: nonce }))?.id).toBe(user.id);
      await authAdapter.createSession!({ userId: user.id, sessionToken, expires: new Date(Date.now() + 60000) });
      expect((await authAdapter.getSessionAndUser!(sessionToken))?.user.id).toBe(user.id);
      const expires = new Date(Date.now() + 120000);
      expect((await authAdapter.updateSession!({ sessionToken, expires }))?.expires).toEqual(expires);
      const stored = await pool.query("SELECT token_hash FROM auth_sessions WHERE user_id = $1", [user.id]);
      expect(stored.rows[0].token_hash).toMatch(/^[a-f0-9]{64}$/);
      expect(stored.rows[0].token_hash).not.toBe(sessionToken);
      await authAdapter.deleteSession!(sessionToken);
      expect(await authAdapter.getSessionAndUser!(sessionToken)).toBeNull();
    } finally {
      await pool.query("DELETE FROM users WHERE id = $1", [user.id]);
    }
  });
});
