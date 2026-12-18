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
      {!portfolio ? (
        <CompanyMatrix rows={rows} />
      ) : (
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
      )}
      <p className="fd-note">
        Agency share uses positive obligations over 12 months. Work states count
        distinct performance states for new awards in the last 12 months. Yearly
        changes require a positive prior period. Missing end dates are excluded.
      </p>
    </section>
  );
}

function CompanyMatrix({ rows }: { rows: Brief[] }) {
  const fields: [string, (r: Brief) => React.ReactNode][] = [
    [
      "Net funding · 12M",
      (r) => (
        <strong className="fd-funding" title={money(r.funding)}>
          {r.funding == null ? "—" : compactMoney(r.funding)}
        </strong>
      ),
    ],
    [
      "Prior 12 months",
      (r) => (
        <span title={money(r.prior)}>
          {r.prior == null ? "—" : compactMoney(r.prior)}
        </span>
      ),
    ],
    [
      "Year over year",
      (r) => {
        const delta =
          r.funding === null
            ? "—"
            : change(
                Number(r.funding),
                r.prior === null ? null : Number(r.prior),
              );
        return (
          <strong
            className={
              delta.startsWith("+")
                ? "fr-up"
                : delta.startsWith("-") || delta.startsWith("−")
                  ? "fr-down"
                  : ""
            }
          >
            {delta}
          </strong>
        );
      },
    ],
    ["New awards · 12M", (r) => r.awards.toLocaleString("en-US")],
    ["Work states · 12M", (r) => r.markets],
    ["Leading agency", (r) => r.agency || "—"],
    ["Agency share", (r) => (r.agency ? r.share + "%" : "—")],
    ["Award NAICS", (r) => r.naics || "—"],
    [
      "Ends in 180 days",
      (r) =>
        r.dated ? (
          <Link href={"/expirations?company=" + r.slug}>
            {r.ending} of {r.dated} dated
          </Link>
        ) : (
          "Unknown"
        ),
    ],
    [
      "Latest action · 2Y",
      (r) =>
        r.latest_id ? (
          <Link href={"/contract/" + r.latest_id}>{dateLabel(r.last)} ↗</Link>
        ) : (
          "—"
        ),
    ],
  ];
  return (
    <div className="fd-matrix">
      {rows.length > 2 && (
        <small className="fd-hint">
          Scroll across to see all {rows.length} companies →
        </small>
      )}
      <div
        className="fd-matrix-scroll"
        role="region"
        aria-label="Compare company metrics"
        tabIndex={0}
      >
        <table
          style={{
            minWidth:
              rows.length > 2
                ? "calc(29cqw + " + rows.length + " * min(35.5cqw, 132px))"
                : undefined,
          }}
        >
          <thead>
            <tr>
              <th scope="col">Company</th>
              {rows.map((r) => (
                <th key={r.id} scope="col">
                  <Link href={"/company/" + r.slug}>{r.name}</Link>
                  <small>
                    {[r.state && "Recipient in " + r.state, r.sector]
                      .filter(Boolean)
                      .join(" · ")}
                  </small>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {fields.map(([label, render]) => (
              <tr key={label}>
                <th scope="row">{label}</th>
                {rows.map((r) => (
                  <td key={r.id}>{render(r)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
