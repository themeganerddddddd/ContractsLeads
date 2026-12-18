"use client";
import { useState } from "react";
import Link from "next/link";
import type { Row } from "@/lib/research-reports";
import { change } from "@/lib/research-topics";
import { US_STATES } from "@/lib/us-states";
import { compactMoney, money } from "@/lib/format";
const grid = [
  "AK -- -- -- -- -- -- -- -- -- -- ME",
  "-- WA ID MT ND MN WI MI -- -- VT NH",
  "-- OR NV WY SD IA IL IN OH PA NY MA",
  "CA -- UT CO NE MO KY WV VA NJ CT RI",
  "-- AZ NM KS AR TN NC DC MD DE",
  "-- -- OK LA MS AL GA SC",
  "HI -- TX -- -- -- FL",
];
const names: Record<string, string> = Object.fromEntries(US_STATES);
type Market = Pick<
  Row,
  "name" | "slug" | "amount" | "awards" | "prior" | "sample"
>;
function growth(row: Market) {
  return row.prior && Number(row.prior) > 0
    ? Number(row.amount) / Number(row.prior) - 1
    : null;
}
export function StateMap({
  rows,
  details,
}: {
  rows: Market[];
  details: string[];
}) {
  const [code, select] = useState(rows[0].slug);
  const [trend, setTrend] = useState(false);
  const i = Math.max(
      0,
      rows.findIndex((r) => r.slug === code),
    ),
    r = rows[i];
  const color = (idx: number) => {
    if (idx < 0) return "#eef1f4";
    if (!trend)
      return idx < 5
        ? "#065351"
        : idx < 15
          ? "#11736c"
          : idx < 30
            ? "#a6dcd3"
            : "#dcefeb";
    const delta = growth(rows[idx]);
    return delta === null
      ? "#eef1f4"
      : delta >= 0.25
        ? "#065351"
        : delta > 0
          ? "#a6dcd3"
          : delta === 0
            ? "#fff"
            : delta > -0.25
              ? "#faddc9"
              : "#984316";
  };
  return (
    <section className="fd-map" aria-label="Funding by state of performance">
      <div>
        <div className="fd-tools">
          <button
            type="button"
            className="fd-btn"
            aria-pressed={!trend}
            onClick={() => setTrend(false)}
          >
            Funding rank
          </button>
          <button
            type="button"
            className="fd-btn"
            aria-pressed={trend}
            onClick={() => setTrend(true)}
          >
            Yearly change
          </button>
        </div>
        <div className="fd-grid">
          {grid.map((line, y) =>
            line.split(" ").map((abbr, x) => {
              if (abbr === "--") return null;
              const idx = rows.findIndex((row) => row.slug === abbr),
                row = rows[idx];
              const bg = color(idx);
              const title =
                names[abbr] +
                (row
                  ? " · #" +
                    (idx + 1) +
                    " · " +
                    money(row.amount) +
                    " · " +
                    change(
                      Number(row.amount),
                      row.prior === null ? null : Number(row.prior),
                    )
                  : " · No positive funding in scope");
              return (
                <button
                  key={abbr}
                  title={title}
                  aria-label={title}
                  aria-pressed={abbr === r.slug}
                  disabled={!row}
                  onClick={() => select(abbr)}
                  style={{
                    gridRow: y + 1,
                    gridColumn: x + 1,
                    backgroundColor: bg,
                    color: ["#065351", "#11736c", "#984316"].includes(bg)
                      ? "white"
                      : "#173d4d",
                  }}
                >
                  {abbr}
                </button>
              );
            }),
          )}
        </div>
        <small>
          {trend
            ? "Teal indicates gains and orange indicates declines. Darker colors indicate changes of at least 25%. Gray indicates insufficient data."
            : "Darker teal indicates higher funding. Bands show ranks 1–5, 6–15, 16–30 and 31–51. Gray indicates no positive total."}
        </small>
      </div>
      <div className="fd-panel" aria-live="polite">
        <small>
          WORK LOCATION · #{i + 1} OF {rows.length}
        </small>
        <h2>{r.name}</h2>
        <strong title={money(r.amount)}>{compactMoney(r.amount)}</strong> net
        funding
        <p>
          {change(Number(r.amount), r.prior === null ? null : Number(r.prior))}{" "}
          vs. prior year · {r.awards.toLocaleString("en-US")} awards
        </p>
        {details.includes(r.slug) && (
          <Link
            href={"/research/" + r.slug.toLowerCase() + "-federal-contractors"}
          >
            Leading contractors →
          </Link>
        )}
        <Link href={"/contract/" + r.sample}>
          Largest award by net funding →
        </Link>
        <a href={"#work-" + r.slug}>See exact figures ↓</a>
      </div>
    </section>
  );
}
