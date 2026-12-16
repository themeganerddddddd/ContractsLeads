import { randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { Pool, type PoolClient } from "pg";
import { NextRequest } from "next/server";

vi.mock("server-only", () => ({}));
const fixtures = vi.hoisted(() => ({
  send: vi.fn(),
  viewer: vi.fn(),
}));
vi.mock("@/lib/auth-mail", () => ({ sendAuthMail: fixtures.send }));
vi.mock("@/auth", () => ({ auth: fixtures.viewer }));
vi.mock("@/lib/db", () => ({
  query: async (sql: string, args?: unknown[]) => (await pool.query(sql, args)).rows,
  withTransaction: async (work: (client: PoolClient) => Promise<unknown>) => {
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const result = await work(client);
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

import { POST } from "@/app/api/email-auth/route";
import { authAdapter } from "@/lib/auth-adapter";
import { accountSignInMethods } from "@/lib/auth-email-store";
import { confirmGoogle } from "@/lib/auth-account-security";
import { tokenHash } from "@/lib/auth-session";
import { GET as billingStatus } from "@/app/api/billing/status/route";
import { GET as watches } from "@/app/api/company-watches/route";
import { GET as admin } from "@/app/api/admin/company-tracking/route";

const testDatabaseUrl = process.env.FIRMQUARRY_TEST_DATABASE_URL;
const pool = new Pool({ connectionString: testDatabaseUrl });
const runId = randomUUID();
const newEmail = () => `${runId}-${randomUUID()}@example.test`;
const origin = "https://firmquarry.example.test";
const password = "A long password for testing";
const changed = "A different password for testing";
const cookieName = "__Secure-authjs.session-token";
const googleCookie = "__Host-fq.google-intent";

async function run(action: string, data: Record<string, string> = {}, session?: string, requestOrigin = origin) {
  const headers = new Headers({ origin: requestOrigin, "content-type": "application/json" });
  if (session) headers.set("cookie", `${cookieName}=${session}`);
  return POST(new NextRequest(`${origin}/api/email-auth`, {
    method: "POST", body: JSON.stringify({ action, ...data }), headers,
  }));
}

function lastMail(kind: string, recipient: string) {
  const call = fixtures.send.mock.calls.findLast(([purpose, to]) => purpose === kind && to === recipient);
  if (!call?.[2]) throw new Error("Expected a one-time email link");
  return call[2] as string;
}

async function registration(email: string) {
  const request = await run("register", { email, name: "Test Account", password });
  expect(request.status).toBe(202);
  return lastMail("verify", email.toLowerCase());
}

async function verifyAccount(email: string) {
  const token = await registration(email);
  const response = await run("verify", { token, password });
  expect(response.status).toBe(200);
  const session = response.cookies.get(cookieName)!.value;
  const owner = (await authAdapter.getSessionAndUser!(session))?.user;
  if (!owner) throw new Error("Expected the verified user to have an Auth.js session");
  return { id: owner.id, email: owner.email, session };
}

function setViewer(viewer: { id: string; email: string }) {
  fixtures.viewer.mockResolvedValue({ user: { ...viewer, name: "Test Account" } });
}

async function googleAccount(email: string) {
  const subject = randomUUID();
  const owner = await authAdapter.createUser!({ id: randomUUID(), email, name: "Existing Google user", emailVerified: null });
  await authAdapter.linkAccount!({ provider: "google", providerAccountId: subject, userId: owner.id, type: "oidc" });
  const session = randomUUID();
  await authAdapter.createSession!({ sessionToken: session, userId: owner.id, expires: new Date(Date.now() + 60000) });
  return { id: owner.id, email: owner.email, session, subject };
}

afterAll(async () => {
  if (testDatabaseUrl) {
    await pool.query("DELETE FROM users WHERE email LIKE $1", [`${runId}-%`]);
    await pool.query("DELETE FROM auth_email_tokens WHERE email LIKE $1", [`${runId}-%`]);
  }
  await pool.end();
});

describe.skipIf(!testDatabaseUrl)("Email authentication with the Auth.js PostgreSQL adapter", () => {
  beforeAll(() => {
    const settings = {
      APP_ENV: "production", AUTH_ENABLED: "true", AUTH_EMAIL_ENABLED: "true", AUTH_MAGIC_LINK_ENABLED: "true",
      AUTH_EMAIL_FROM: "accounts@example.test", AUTH_RESEND_API_KEY: "test-only", AUTH_SECRET: runId,
      DATABASE_URL: testDatabaseUrl, NEXT_PUBLIC_APP_URL: origin, INTERNAL_HEALTH_TOKEN: "test-only",
      AUTH_GOOGLE_ID: "test-only", AUTH_GOOGLE_SECRET: "test-only", BILLING_ENABLED: "false",
      DEV_AUTH: "false", DEV_STRIPE: "false", DEV_PLAN: "",
    };
    for (const [key, value] of Object.entries(settings)) vi.stubEnv(key, value);
  });
  afterEach(() => fixtures.viewer.mockReset());

  it("verifies registration once, assigns Free and protects private data and admin endpoints", async () => {
    const email = newEmail();
    const other = await verifyAccount(newEmail());
    const code = await registration(email.toUpperCase());
    expect(await authAdapter.getUserByEmail!(email)).toBeNull();
    expect((await run("login", { email, password })).status).toBe(401);
    expect((await run("verify", { token: code, password: changed })).status).toBe(400);
    const stored = (await pool.query("SELECT token_hash,pending_password_hash FROM auth_email_tokens WHERE email=$1", [email])).rows[0];
    expect(stored.token_hash).toBe(tokenHash(code));
    expect(stored.pending_password_hash).toMatch(/^argon2id-v1\$/);
    const response = await run("verify", { token: code, password }, other.session);
    expect(response.status).toBe(200);
    expect(response.headers.get("set-cookie")).toMatch(/Path=\/.*Secure.*HttpOnly.*SameSite=lax/i);
    expect(await authAdapter.getSessionAndUser!(other.session)).toBeNull();
    const session = response.cookies.get(cookieName)!.value;
    const owner = (await authAdapter.getSessionAndUser!(session))!.user;
    expect((await run("verify", { token: code, password })).status).toBe(400);
    expect((await run("register", { email, name: "Duplicate", password })).status).toBe(202);
    expect((await authAdapter.getUserByEmail!(email.toUpperCase()))?.id).toBe(owner.id);
    setViewer(owner);
    expect(await (await billingStatus()).json()).toEqual({ plan: "free", active: false });
    expect((await admin(new Request(`${origin}/api/admin/company-tracking`))).status).toBe(401);
    const company = (await pool.query(
      "INSERT INTO companies (legal_name,canonical_name,slug) VALUES ('Auth Test','Auth Test',$1) RETURNING id",
      [randomUUID()],
    )).rows[0].id;
    try {
      await pool.query("INSERT INTO company_watches (user_id,company_id) VALUES ($1,$2)", [owner.id, company]);
      expect(await (await watches()).json()).toMatchObject([{ company_id: company }]);
      setViewer(other);
      expect(await (await watches()).json()).toEqual([]);
    } finally {
      await pool.query("DELETE FROM companies WHERE id=$1", [company]);
    }
    await authAdapter.deleteSession!(session);
    expect(await authAdapter.getSessionAndUser!(session)).toBeNull();
  });

  it("uses indistinguishable recovery responses, expires tokens and revokes existing sessions", async () => {
    const owner = await verifyAccount(newEmail());
    const known = await run("request-reset", { email: owner.email });
    const unknown = await run("request-reset", { email: newEmail() });
    expect(known.status).toBe(unknown.status);
    expect(await known.json()).toEqual(await unknown.json());
    const expired = lastMail("reset", owner.email);
    await pool.query("UPDATE auth_email_tokens SET expires=now()-interval '1 minute' WHERE token_hash=$1", [tokenHash(expired)]);
    expect((await run("reset", { token: expired, password: changed })).status).toBe(400);
    await run("request-reset", { email: owner.email });
    const newer = lastMail("reset", owner.email);
    expect((await run("reset", { token: newer, password: changed })).status).toBe(200);
    expect((await run("reset", { token: newer, password })).status).toBe(400);
    expect(await authAdapter.getSessionAndUser!(owner.session)).toBeNull();
    expect((await run("login", { email: owner.email, password })).status).toBe(401);
    const loggedIn = await run("login", { email: owner.email, password: changed, next: "//other.example.test" });
    expect(await loggedIn.json()).toEqual({ next: "/companies" });
    const session = loggedIn.cookies.get(cookieName)!.value;
    setViewer(owner);
    expect((await run("change", { currentPassword: password, password }, session)).status).toBe(400);
    const changedResponse = await run("change", { currentPassword: changed, password }, session);
    expect(changedResponse.status).toBe(200);
    expect(await authAdapter.getSessionAndUser!(session)).toBeNull();
    expect((await authAdapter.getSessionAndUser!(changedResponse.cookies.get(cookieName)!.value))?.user.id).toBe(owner.id);
  });

  it("creates one identity when two signup links for the same email are redeemed concurrently", async () => {
    const email = newEmail();
    const first = await registration(email);
    const second = await registration(email.toUpperCase());
    const responses = await Promise.all([
      run("verify", { token: first, password }),
      run("verify", { token: second, password }),
    ]);
    expect(responses.map((response) => response.status).sort()).toEqual([200, 400]);
    const result = await pool.query("SELECT count(*)::int AS count FROM users WHERE lower(btrim(email))=$1", [email]);
    expect(result.rows[0].count).toBe(1);
  });

  it("consumes optional magic links only once and rate-limits login and registration", async () => {
    const owner = await verifyAccount(newEmail());
    await run("request-magic", { email: owner.email });
    const code = lastMail("magic", owner.email);
    const response = await run("magic", { token: code }, owner.session);
    expect(response.status).toBe(200);
    expect((await authAdapter.getSessionAndUser!(response.cookies.get(cookieName)!.value))?.user.id).toBe(owner.id);
    expect(await authAdapter.getSessionAndUser!(owner.session)).toBeNull();
    expect((await run("magic", { token: code })).status).toBe(400);
    expect((await run("login", { email: owner.email, password }, undefined, "https://external.example.test")).status).toBe(403);
    const address = newEmail();
    for (let attempt = 0; attempt < 10; attempt++) {
      expect((await run("login", { email: address, password })).status).toBe(401);
    }
    expect((await run("login", { email: address, password })).status).toBe(429);
    for (let attempt = 0; attempt < 4; attempt++) await registration(address);
    expect((await run("register", { email: address, name: "Test Account", password })).status).toBe(429);
  });

  it("links Google only after recent proof and preserves the canonical user and Stripe records", async () => {
    const owner = await verifyAccount(newEmail());
    const other = await verifyAccount(newEmail());
    const google = await googleAccount(newEmail());
    setViewer(owner);
    const key = randomUUID();
    await pool.query("INSERT INTO stripe_customers (user_id,livemode,customer_id) VALUES ($1,false,$2)", [owner.id, key]);
    await pool.query("INSERT INTO subscriptions (user_id,provider,plan,status) VALUES ($1,'fixture','pro','active')", [owner.id]);
    await pool.query("INSERT INTO saved_searches (user_id,name,query_json) VALUES ($1,'Original search','{}')", [owner.id]);
    expect((await run("link-google", { currentPassword: changed }, owner.session)).status).toBe(400);
    const intent = (await run("link-google", { currentPassword: password }, owner.session)).cookies.get(googleCookie)!.value;
    const subject = randomUUID();
    const proof = { email: owner.email, providerAccountId: subject, verified: true };
    expect(await confirmGoogle(owner, intent, { ...proof, verified: false })).toBeNull();
    expect(await confirmGoogle(other, intent, proof)).toBeNull();
    expect(await confirmGoogle(owner, intent, { ...proof, email: google.email })).toBeNull();
    expect(await confirmGoogle(owner, intent, { ...proof, providerAccountId: google.subject })).toBeNull();
    const retry = (await run("link-google", { currentPassword: password }, owner.session)).cookies.get(googleCookie)!.value;
    expect(await confirmGoogle(owner, retry, proof)).toEqual({ kind: "linked", email: owner.email });
    expect(await confirmGoogle(owner, retry, proof)).toBeNull();
    expect((await authAdapter.getUserByAccount!({ provider: "google", providerAccountId: subject }))?.id).toBe(owner.id);
    expect((await pool.query("SELECT customer_id FROM stripe_customers WHERE user_id=$1", [owner.id])).rows[0].customer_id).toBe(key);
    expect((await pool.query("SELECT name FROM saved_searches WHERE user_id=$1", [owner.id])).rows).toEqual([{ name: "Original search" }]);
    expect(await (await billingStatus()).json()).toEqual({ plan: "pro", active: true });
    expect(await accountSignInMethods(owner.id)).toEqual({ password: true, google: true });

    setViewer(google);
    const ownIntent = (await run("google-reauth", {}, google.session)).cookies.get(googleCookie)!.value;
    const link = await confirmGoogle(google, ownIntent, { email: google.email, providerAccountId: google.subject, verified: true });
    if (link?.kind !== "add_password") throw new Error("Expected matching Google ownership proof");
    expect((await run("add-password", { token: link.token, password }, other.session)).status).toBe(400);
    expect((await run("add-password", { token: link.token, password }, google.session)).status).toBe(200);
    expect(await authAdapter.getSessionAndUser!(google.session)).toBeNull();
    const signedIn = await run("login", { email: google.email, password });
    expect((await authAdapter.getSessionAndUser!(signedIn.cookies.get(cookieName)!.value))?.user.id).toBe(google.id);
  });

  it("requires confirmation and preserves accounts with billing obligations", async () => {
    const owner = await verifyAccount(newEmail());
    const paid = await verifyAccount(newEmail());
    await pool.query(
      "INSERT INTO subscriptions (user_id,provider,plan,status) VALUES ($1,'fixture','pro','active')",
      [paid.id],
    );
    setViewer(paid);
    expect((await run("request-delete", { currentPassword: password }, paid.session)).status).toBe(202);
    const billingLink = lastMail("delete", paid.email);
    expect((await run("delete", { token: billingLink, confirmation: "DELETE" }, paid.session)).status).toBe(409);
    expect(await authAdapter.getUser!(paid.id)).toBeTruthy();
    setViewer(owner);
    await run("request-delete", { currentPassword: password }, owner.session);
    const code = lastMail("delete", owner.email);
    expect((await run("delete", { token: code, confirmation: "yes" }, owner.session)).status).toBe(400);
    expect((await run("delete", { token: code, confirmation: "DELETE" }, owner.session)).status).toBe(200);
    expect(await authAdapter.getUser!(owner.id)).toBeNull();
    expect(await authAdapter.getSessionAndUser!(owner.session)).toBeNull();
  });
});
