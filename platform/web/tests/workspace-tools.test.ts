import { it, expect, vi } from "vitest";
import { intent } from "@/lib/intent";
vi.mock("server-only", () => ({}));
vi.mock("@/lib/db", () => ({ query: vi.fn().mockResolvedValue([]) }));
import { query } from "@/lib/db";
import { briefs } from "@/lib/brief";
import { GET } from "@/app/api/digests/route";
it("keeps company names intact and handles state questions", () => {
  expect(intent("General Dynamics")).toBeNull();
  expect(intent("Show me growing companies in Maryland over $5 million")).toBe(
    "/predicted-expansion?state=MD&obligations_12m_min=5000000",
  );
  expect(intent("layoffs in Louisiana")).toBe(
    "/workforce-notices?state=LA&category=Layoff",
  );
  expect(intent("companies winning fewer awards in VA")).toBe(
    "/predicted-contraction?state=VA&fewer_awards=1",
  );
});
it("requires the portfolio owner and never expands an empty selection", async () => {
  expect(await briefs([])).toEqual([]);
  await briefs([], "test-id");
  expect(query).toHaveBeenCalledWith(expect.stringContaining("w.user_id=$2"), [
    [],
    "test-id",
  ]);
});
it("blocks unauthorized digest calls", async () => {
  expect(
    (await GET(new Request("https://example.org/api/digests"))).status,
  ).toBe(401);
});
import { csvEscape, companyCsv } from "@/lib/csv";
import { digestAvailable } from "@/lib/config";
import { parseFirms, type Brief } from "@/lib/brief";
it("escapes imported formulas, preserves negative obligations and keeps unknown dates blank", () => {
  expect(csvEscape(" =2+3")).toBe('"\' =2+3"');
  expect(csvEscape("-55.20")).toBe('"-55.20"');
  const output = companyCsv(
    [
      {
        name: "Alpha",
        slug: "alpha",
        ending: 0,
        dated: 0,
        funding: "-234.25",
      } as Brief,
    ],
    "https://example.org",
  );
  expect(output).toContain('"0",,,"https://example.org/company/alpha"');
});
it("requires all delivery configuration before offering email", () => {
  const env = {
    ALERT_EMAIL_ENABLED: "true",
    CRON_SECRET: "test",
    AUTH_EMAIL_FROM: "sender@example.org",
  };
  expect(digestAvailable(env)).toBe(false);
  expect(digestAvailable({ ...env, RESEND_API_KEY: "test" })).toBe(true);
});
it("validates and bounds comparison and export selections", () => {
  expect(parseFirms("a,a,b/c,b,c,d,e,f")).toEqual(["a", "b", "c", "d", "e"]);
  expect(parseFirms(null)).toEqual([]);
});
import { question } from "@/lib/intent";
it("routes market questions while leaving ambiguous company searches alone", () => {
  expect(
    question("Which firms are winning fewer federal contracts in Maryland?"),
  ).toBe("/predicted-contraction?state=MD&fewer_awards=1");
  expect(question("WARN filings in Louisiana")).toBe(
    "/workforce-notices?state=LA&category=Layoff",
  );
  expect(question("Which contracts are expiring in the next 90 days?")).toBe(
    "/expirations?days=90",
  );
  expect(question("rank metros by funding")).toBe(
    "/research/federal-contracts-by-metro",
  );
  expect(question("companies not growing in TX")).toBeNull();
  expect(question("General Dynamics in Virginia")).toBeNull();
});
it("performs a simulated opt-in digest delivery and checkpoints only after acceptance", async () => {
  vi.stubEnv("CRON_SECRET", "example");
  vi.stubEnv("ALERT_EMAIL_ENABLED", "true");
  vi.stubEnv("AUTH_EMAIL_FROM", "test@example.org");
  vi.stubEnv("RESEND_API_KEY", "test");
  vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://example.org");
  const send = vi
    .fn()
    .mockResolvedValueOnce({ ok: false })
    .mockResolvedValueOnce({ ok: true });
  vi.stubGlobal("fetch", send);
  try {
    for (const success of [false, true]) {
      const db = vi.mocked(query);
      db.mockClear();
      db.mockResolvedValueOnce([
        {
          user_id: "abc",
          frequency: "weekly",
          email: "recipient@example.org",
          day: "2026-12-18",
        },
      ]).mockResolvedValueOnce([
        {
          canonical_name: "sample",
          id: "123",
          action_date: "2026-12-18",
          obligation: 25,
        },
      ]);
      const res = await GET(
        new Request("https://example.org/api/digests", {
          headers: { authorization: "Bearer example" },
        }),
      );
      expect(res.status).toBe(success ? 200 : 503);
      expect(
        db.mock.calls.some(([s]) => s.startsWith("UPDATE fq_preferences")),
      ).toBe(success);
    }
    expect(send.mock.calls[0][1].headers["Idempotency-Key"]).toBe(
      send.mock.calls[1][1].headers["Idempotency-Key"],
    );
  } finally {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  }
});
