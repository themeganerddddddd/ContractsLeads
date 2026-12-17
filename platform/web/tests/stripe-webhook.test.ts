import Stripe from "stripe";
import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ query: vi.fn(), retrieve: vi.fn(), client: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/db", () => ({
  withTransaction: (run: (db: { query: typeof mocks.query }) => unknown) => run({ query: mocks.query }),
}));
vi.mock("@/lib/stripe", async (original) => ({
  ...await original<typeof import("@/lib/stripe")>(),
  stripeClient: mocks.client,
}));

import { POST } from "@/app/api/billing/webhook/route";

describe("Stripe webhook reconciliation", () => {
  const stripe = new Stripe("sk_test_fixture");
  const secret = "whsec_test_fixture";
  function request(type: string, signature = true, livemode = false) {
    const payload = JSON.stringify({
      id: "evt_fixture", type, livemode,
      data: { object: { id: "sub_fixture", status: "active" } },
    });
    return new Request("https://example.test/api/billing/webhook", {
      method: "POST",
      body: payload,
      headers: signature ? { "stripe-signature": stripe.webhooks.generateTestHeaderString({ payload, secret }) } : {},
    });
  }

  afterEach(() => { vi.unstubAllEnvs(); vi.resetAllMocks(); });

  function configure() {
    vi.stubEnv("STRIPE_WEBHOOK_SECRET", secret);
    vi.stubEnv("STRIPE_MODE", "test");
    vi.stubEnv("STRIPE_PRICE_PRO_MONTHLY", "price_pro_fixture");
    mocks.client.mockReturnValue({ webhooks: stripe.webhooks, subscriptions: { retrieve: mocks.retrieve } });
  }

  it("rejects unsigned or wrong-mode events before database work", async () => {
    configure();
    expect((await POST(request("customer.subscription.updated", false))).status).toBe(400);
    expect((await POST(request("customer.subscription.updated", true, true))).status).toBe(400);
    expect(mocks.query).not.toHaveBeenCalled();
  });

  it("reconciles current Stripe status to the mapped sandbox account and ignores replay", async () => {
    configure();
    mocks.query.mockResolvedValueOnce({ rowCount: 1 })
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({ rows: [{ user_id: "user_fixture" }] })
      .mockResolvedValueOnce({ rowCount: 1 })
      .mockResolvedValueOnce({ rowCount: 0 });
    mocks.retrieve.mockResolvedValue({
      customer: "cus_fixture",
      livemode: false,
      status: "past_due",
      items: { has_more: false, data: [{ quantity: 1, price: { id: "price_pro_fixture" }, current_period_start: 100, current_period_end: 200 }] },
    });
    expect(await (await POST(request("customer.subscription.updated"))).json()).toEqual({ received: true, processed: true });
    expect(mocks.query.mock.calls[3][1]).toEqual(["user_fixture", "stripe_test", "cus_fixture", "sub_fixture", "pro", "past_due", 100, 200]);
    expect(await (await POST(request("customer.subscription.updated"))).json()).toEqual({ received: true, processed: false });
    expect(mocks.retrieve).toHaveBeenCalledTimes(1);
  });
});
