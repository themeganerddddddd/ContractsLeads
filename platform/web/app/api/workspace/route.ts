import { z } from "zod";
import { currentUser, ensureDatabaseUser } from "@/lib/auth-user";
import { resolveViewer } from "@/lib/plan";
import { can } from "@/lib/entitlements";
import { query } from "@/lib/db";
import { digestAvailable } from "@/lib/config";
const input = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("preferences"),
    state: z.string().regex(/^([A-Z]{2})?$/),
    industry: z.string().max(120),
    frequency: z.enum(["none", "weekly", "daily"]),
  }),
  z.object({
    action: z.enum([
      "home",
      "pricing",
      "calendar",
      "notices",
      "citation",
      "report_link",
      "interest_local",
      "interest_pro",
      "interest_analyst",
      "overview",
      "profile",
      "companies",
      "retention",
      "expansion",
      "compare",
      "portfolio",
      "alerts",
      "contracts",
      "search",
      "research",
    ]),
  }),
]);
export async function POST(request: Request) {
  if (!request.headers.get("content-type")?.startsWith("application/json"))
    return new Response(null, { status: 415 });
  const data = input.safeParse(await request.json().catch(() => null));
  if (!data.success) return new Response(null, { status: 400 });
  if (request.headers.get("sec-fetch-site") === "cross-site")
    return new Response(null, { status: 403 });
  const user = await currentUser();
  if (!user) {
    if (data.data.action === "preferences")
      return new Response(null, { status: 401 });
    await query(
      "INSERT INTO fq_public_counts(action) VALUES($1) ON CONFLICT(day,action) DO UPDATE SET hits=fq_public_counts.hits+1",
      [data.data.action],
    );
    return new Response(null, { status: 204 });
  }
  const userId = await ensureDatabaseUser(user);
  const v = data.data;
  if (v.action === "preferences") {
    const { plan } = await resolveViewer();
    if (
      v.frequency !== "none" &&
      (!can(plan, "company_watches") ||
        !can(
          plan,
          v.frequency === "daily" ? "daily_alerts" : "weekly_alerts",
        ) ||
        !digestAvailable())
    )
      return new Response(null, { status: 403 });
    await query(
      `INSERT INTO fq_preferences(user_id,state,industry,frequency,opted_at) VALUES($1,$2,$3,$4,now())
 ON CONFLICT(user_id) DO UPDATE SET state=excluded.state,industry=excluded.industry,frequency=excluded.frequency,
 opted_at=CASE WHEN fq_preferences.frequency<>excluded.frequency THEN now() ELSE fq_preferences.opted_at END`,
      [userId, v.state, v.industry, v.frequency],
    );
  } else {
    await query(
      "INSERT INTO fq_activity(user_id,action) VALUES($1,$2) ON CONFLICT(user_id,day,action) DO UPDATE SET hits=fq_activity.hits+1",
      [userId, v.action],
    );
    if (v.action === "overview")
      await query(
        "INSERT INTO fq_preferences(user_id,last_visit) VALUES($1,now()) ON CONFLICT(user_id) DO UPDATE SET last_visit=now()",
        [userId],
      );
  }
  return Response.json({ ok: true });
}
