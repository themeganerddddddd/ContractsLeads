import { Pagination } from "@/components/Pagination";
import Link from "next/link";
import { query } from "@/lib/db";
import { dateLabel } from "@/lib/format";
import { Print } from "@/components/DeskTools";
export const dynamic = "force-dynamic";
export const metadata = { title: "Federal contract end dates" };
export default async function Calendar({
  searchParams,
}: {
  searchParams: Promise<Record<string, string>>;
}) {
  const raw = await searchParams;
  const { company, days, q } = raw;
  const period = [30, 90, 180, 365].includes(Number(days)) ? Number(days) : 180;
  const args = [
    typeof company === "string" ? company : "",
    typeof q === "string" ? q.slice(0, 100) : "",
  ];
  const base = `FROM awards a JOIN companies c ON c.id=a.recipient_company_id WHERE NOT a.is_demo AND NOT a.is_benchmark AND NOT c.is_demo AND NOT c.is_benchmark AND ($1='' OR c.slug=$1) AND strpos(lower(c.canonical_name),lower($2))>0`;
  const [totals] = await query(
    `SELECT count(*) n,count(a.end_date) dated,count(*) FILTER(WHERE a.end_date BETWEEN current_date AND current_date+$3::int) matches ${base}`,
    [...args, period],
  );
  const pageSize = 50,
    total = Number(totals.matches);
  const page = Math.max(
    1,
    Math.min(Math.ceil(total / pageSize), Number.parseInt(raw.page, 10) || 1),
  );
  const rows = await query(
    `SELECT c.slug,c.canonical_name,a.id,a.piid,a.awarding_agency,a.end_date::text ${base} AND a.end_date BETWEEN current_date AND current_date+$3::int ORDER BY a.end_date,a.id LIMIT $4 OFFSET $5`,
    [...args, period, pageSize, (page - 1) * pageSize],
  );
  return (
    <section className="fd-section fd-calendar">
      <h1>Federal contract end dates</h1>
      <p>
        Current performance periods end on the dates below. Options and
        extensions can change them. A rebid has to be confirmed separately.
      </p>
      <form className="fd-tools">
        <input
          name="q"
          aria-label="Company"
          placeholder="Company name"
          defaultValue={args[1]}
        />
        {args[0] && <input type="hidden" name="company" value={args[0]} />}
        <select name="days" aria-label="Period" defaultValue={period}>
          {[30, 90, 180, 365].map((n) => (
            <option key={n} value={n}>
              Next {n} days
            </option>
          ))}
        </select>
        <button className="fd-btn">Apply</button>
        <Link href="/expirations">Reset</Link>
        <Print />
      </form>
      <p>
        {total.toLocaleString("en-US")} ending ·{" "}
        {Number(totals.dated).toLocaleString("en-US")} of{" "}
        {Number(totals.n).toLocaleString("en-US")} matching awards have end
        dates. Coverage is partial.
      </p>
      {!rows.length && (
        <p>
          No reported end dates in this window. Try a longer period or{" "}
          <Link href="/expirations">clear the filters</Link>.
        </p>
      )}
      {rows.length > 0 && (
        <div className="fr-scroll">
          <table>
            <thead>
              <tr>
                <th>Ends</th>
                <th>Contractor</th>
                <th>Agency</th>
                <th>Award</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td data-label="Ends">{dateLabel(r.end_date)}</td>
                  <th scope="row">
                    <Link href={"/company/" + r.slug}>{r.canonical_name}</Link>
                  </th>
                  <td data-label="Agency">
                    {r.awarding_agency || "Not reported"}
                  </td>
                  <td data-label="Award">
                    <Link href={"/contract/" + r.id}>
                      {r.piid || "Award"} ↗
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Pagination
        page={page}
        pageSize={pageSize}
        total={total}
        params={raw}
        basePath="/expirations"
      />
    </section>
  );
}
