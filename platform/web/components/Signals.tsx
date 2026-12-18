import Link from "next/link";
import { briefs, peers } from "@/lib/brief";
import { compactMoney, dateLabel } from "@/lib/format";
import { Pick, Print } from "./DeskTools";
import { change } from "@/lib/research-topics";
export async function Signals({ slug }: { slug: string }) {
  const [r] = await briefs([slug]).catch(() => []);
  if (!r) return null;
  const related = r.naics ? await peers(r.naics, slug).catch(() => []) : [];
  const delta =
    r.funding == null
      ? "—"
      : change(Number(r.funding), r.prior == null ? null : Number(r.prior));
  return (
    <section className="fd-section" id="exposure">
      <div className="fd-tools">
        <h2>Contract exposure</h2>
        <Pick slug={slug} name={r.name} visit />
        <Print />
      </div>
      <div className="fd-metrics">
        <div>
          12-month net funding<strong>{compactMoney(r.funding)}</strong>
          <small>
            {delta === "—"
              ? "Prior comparison unavailable"
              : delta + " vs. prior 12 months"}
          </small>
        </div>
        <div>
          New awards · 12 months<strong>{r.awards}</strong>
          <small>{r.markets} reported work states</small>
        </div>
        <div>
          Largest agency share<strong>{r.agency ? r.share + "%" : "—"}</strong>
          <small>{r.agency || "Agency unavailable"}</small>
        </div>
        <div>
          Ending within 180 days<strong>{r.dated ? r.ending : "—"}</strong>
          <small>
            <Link href={"/expirations?company=" + slug}>
              {r.dated} of {r.total} awards dated →
            </Link>
          </small>
        </div>
      </div>
      <p className="fd-note">
        Agency share covers positive federal obligations in the last 12 months.
        Reported company revenue may include other customers. Latest recorded
        action in two years: {dateLabel(r.last)}.
      </p>
      {related.length > 0 && (
        <div className="fd-tools">
          <strong>Peers winning work in NAICS {r.naics}</strong>
          {related.map((p) => (
            <Link key={p.slug} href={"/company/" + p.slug}>
              {p.name}
            </Link>
          ))}
          <Link
            href={
              "/compare?firms=" +
              [slug, ...related.map((p) => p.slug)].join(",")
            }
          >
            Compare peers →
          </Link>
        </div>
      )}
    </section>
  );
}
