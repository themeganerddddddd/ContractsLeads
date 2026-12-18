import { briefs, parseFirms } from "@/lib/brief";
import { resolveViewer } from "@/lib/plan";
import { can, entitlementsFor } from "@/lib/entitlements";
import { withTransaction } from "@/lib/db";
import { publicAppUrl } from "@/lib/config";
import { companyCsv } from "@/lib/csv";

export async function POST(req: Request) {
  const { userId, plan } = await resolveViewer();
  if (!userId) return new Response("Sign in required", { status: 401 });
  if (!can(plan, "csv_export"))
    return new Response("Pro required", { status: 403 });
  if (req.headers.get("origin") !== new URL(req.url).origin)
    return new Response("Invalid origin", { status: 403 });
  const form = await req.formData();
  const portfolio = form.get("scope") === "portfolio";
  if (portfolio && !can(plan, "company_watches"))
    return new Response("Portfolio access required", { status: 403 });
  const rows = await briefs(
    portfolio ? [] : parseFirms(form.get("firms")),
    portfolio ? userId : null,
  );
  if (!rows.length)
    return new Response("No companies to export", { status: 400 });
  const max = Number(entitlementsFor(plan).monthly_export_rows);
  const allowed = await withTransaction(async (client) => {
    await client.query("SELECT id FROM users WHERE id=$1 FOR UPDATE", [userId]);
    const result = await client.query(
      "SELECT COALESCE(sum(row_count),0) AS used FROM exports WHERE user_id=$1 AND created_at>=date_trunc('month',now())",
      [userId],
    );
    if (Number(result.rows[0].used) + rows.length > max) return false;
    await client.query(
      "INSERT INTO exports (user_id,format,row_count) VALUES ($1,'csv',$2)",
      [userId, rows.length],
    );
    return true;
  });
  if (!allowed)
    return new Response("Monthly export limit reached", { status: 403 });
  return new Response(companyCsv(rows, publicAppUrl()), {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": 'attachment; filename="firmquarry-companies.csv"',
      "cache-control": "private, no-store",
    },
  });
}
