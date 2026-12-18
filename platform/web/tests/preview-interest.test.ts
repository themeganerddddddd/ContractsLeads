import { it, expect, vi, beforeEach } from "vitest";
vi.mock("server-only", () => ({}));
vi.mock("@/lib/db", () => ({ query: vi.fn().mockResolvedValue([]) }));
vi.mock("@/lib/auth-user", () => ({
  currentUser: vi.fn().mockResolvedValue(null),
  ensureDatabaseUser: vi.fn().mockResolvedValue("viewer"),
}));
vi.mock("@/lib/plan", () => ({ resolveViewer: vi.fn() }));
import { query } from "@/lib/db";
import { currentUser } from "@/lib/auth-user";
import { POST } from "@/app/api/workspace/route";
function send(action: string, site = "same-origin") {
  return POST(
    new Request("https://example.org/api/workspace", {
      method: "POST",
      headers: { "content-type": "application/json", "sec-fetch-site": site },
      body: JSON.stringify({
        action,
        query: "not stored",
        email: "not stored",
      }),
    }),
  );
}
beforeEach(() => vi.clearAllMocks());
it("stores only an aggregate category for signed-out feedback", async () => {
  expect((await send("interest_pro")).status).toBe(204);
  expect(query).toHaveBeenCalledExactlyOnceWith(
    expect.stringContaining("INSERT INTO fq_public_counts"),
    ["interest_pro"],
  );
});
it("rejects unknown plans and cross-site posts", async () => {
  expect((await send("interest_random")).status).toBe(400);
  expect((await send("interest_local", "cross-site")).status).toBe(403);
  expect(query).not.toHaveBeenCalled();
});
it("keeps account feedback separate from access and billing", async () => {
  vi.mocked(currentUser).mockResolvedValueOnce({ id: "viewer" } as any);
  expect((await send("interest_analyst")).status).toBe(200);
  expect(query).toHaveBeenCalledExactlyOnceWith(
    expect.stringContaining("INSERT INTO fq_activity"),
    ["viewer", "interest_analyst"],
  );
});
