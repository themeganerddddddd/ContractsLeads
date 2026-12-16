import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/db", () => ({ withTransaction: vi.fn() }));

import { GET as index } from "@/app/sitemap.xml/route";
import { GET as child } from "@/app/sitemaps/[section]/[page]/route";
import { withTransaction } from "@/lib/db";

const transaction = vi.mocked(withTransaction);
const canonical = "https://www.firmquarry.com";

function childMap(section: string, page = "0.xml") {
  return child(new Request(canonical), { params: Promise.resolve({ section, page }) });
}

beforeEach(() => vi.stubEnv("NEXT_PUBLIC_APP_URL", canonical));
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.resetAllMocks();
  vi.restoreAllMocks();
});

describe("public sitemaps", () => {
  it("paginates healthy sections and caches the canonical index", async () => {
    transaction.mockResolvedValue(["companies", "contracts", "processes", "industries", "agencies", "locations"]
      .map((section) => ({ section, count: section === "contracts" ? "20001" : "0" })));
    const response = await index();
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("application/xml; charset=utf-8");
    expect(response.headers.get("vercel-cdn-cache-control")).toContain("s-maxage=3600");
    const xml = await response.text();
    expect(xml).toContain(`${canonical}/sitemaps/public/0.xml`);
    expect(xml).toContain(`${canonical}/sitemaps/contracts/0.xml`);
    expect(xml).toContain(`${canonical}/sitemaps/contracts/1.xml`);
    expect(xml).not.toContain("/sitemaps/contracts/2.xml");
  });

  it("serves an uncached public-only index when the database exceeds the deadline", async () => {
    vi.useFakeTimers();
    vi.spyOn(console, "warn").mockImplementation(() => {});
    transaction.mockImplementation(() => new Promise(() => {}));
    const pending = index();
    await vi.advanceTimersByTimeAsync(2000);
    const response = await pending;
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("vercel-cdn-cache-control")).toBeNull();
    expect((await response.text()).match(/<loc>[^<]+/g)).toEqual([`<loc>${canonical}/sitemaps/public/0.xml`]);
    const fallback = await childMap("public");
    expect(fallback.status).toBe(200);
    expect(await fallback.text()).toContain(`<loc>${canonical}/</loc>`);
    expect(transaction).toHaveBeenCalledTimes(1);
  });

  it("returns a retryable, noncacheable 503 for a failed database child", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    transaction.mockRejectedValue(new Error("database unavailable"));
    const response = await childMap("companies");
    expect(response.status).toBe(503);
    expect(response.headers.get("retry-after")).toBe("60");
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect((await childMap("unknown")).status).toBe(404);
    expect(transaction).toHaveBeenCalledTimes(1);
  });
});
