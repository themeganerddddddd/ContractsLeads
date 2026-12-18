import Link from "next/link";
import type { Brief } from "@/lib/brief";
import { compactMoney, dateLabel, money } from "@/lib/format";
import { change } from "@/lib/research-topics";
import { Pick, Print, SavedGroups } from "./DeskTools";
import { WatchCompanyButton } from "./WatchCompanyButton";
export function BriefTable({
  rows,
  portfolio = false,
  since,
  allowExport = false,
}: {
  rows: Brief[];
  allowExport?: boolean;
  portfolio?: boolean;
  since?: string;
}) {
  return (
    <section className="fd-section">
      <div className="fd-tools">
        <Print />
        {!portfolio && (
          <SavedGroups items={rows.map(({ name, slug }) => ({ name, slug }))} />
        )}
        {allowExport ? (
          <form action="/api/export/companies" method="post">
            <input
              type="hidden"
              name="scope"
              value={portfolio ? "portfolio" : "comparison"}
            />
            {!portfolio && (
              <input
                type="hidden"
                name="firms"
                value={rows.map((r) => r.slug).join(",")}
              />
            )}
            <button className="fd-btn">Export CSV for Excel / CRM</button>
          </form>
        ) : (
          <Link href="/pricing#pro">CSV export · Pro</Link>
        )}
        <Link href="/expirations">Contract calendar →</Link>
      </div>
      <div className="fr-scroll" tabIndex={0}>
        <table>
          <thead>
            <tr>
              {[
                "Company",
                "12M net funding",
                "Year over year",
                "New awards · 12M",
                "Work states",
                "Top agency · share",
                "Ends ≤180 days",
                "Latest action",
                "",
              ].map((h) => (
                <th key={h}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <th scope="row">
                  <Link href={"/company/" + r.slug}>{r.name}</Link>
                  <small>
                    {[
                      r.state,
                      r.sector || (r.naics ? "Award NAICS " + r.naics : ""),
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </small>
                  {since &&
                  r.recent &&
                  Date.parse(r.recent) > Date.parse(since) ? (
                    <b className="fr-up">New since last visit</b>
                  ) : null}
                </th>
                <td title={money(r.funding)}>{compactMoney(r.funding)}</td>
                <td>
                  {r.funding == null
                    ? "—"
                    : change(
                        Number(r.funding),
                        r.prior == null ? null : Number(r.prior),
                      )}
                </td>
                <td>{r.awards}</td>
                <td>{r.markets}</td>
                <td>{r.agency ? r.agency + " · " + r.share + "%" : "—"}</td>
                <td>
                  {r.dated ? (
                    <Link href={"/expirations?company=" + r.slug}>
                      {r.ending} of {r.dated} dated
                    </Link>
                  ) : (
                    "Unknown"
                  )}
                </td>
                <td>
                  {r.latest_id ? (
                    <Link href={"/contract/" + r.latest_id}>
                      {dateLabel(r.last)}
                    </Link>
                  ) : (
                    "—"
                  )}
                </td>
                <td>
                  <Pick slug={r.slug} name={r.name} />
                  {portfolio ? (
                    <WatchCompanyButton companyId={r.id} initial compact />
                  ) : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="fd-note">
        Agency share uses positive obligations over 12 months. Work states count
        distinct performance states for new awards in the last 12 months. Yearly
        changes require a positive prior period. Missing end dates are excluded.
      </p>
    </section>
  );
}
