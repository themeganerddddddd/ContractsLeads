import Link from "next/link";
import type { ResearchFreshness } from "@/lib/research-freshness";

export function ResearchFreshnessNote({ freshness }: { freshness: ResearchFreshness | null }) {
  if (!freshness) return <p className="fq-freshness-note">Database freshness could not be verified. <Link href="/contracts?view=latest">Browse recent official awards →</Link></p>;
  return <div className="fq-freshness-note">
    <div><strong>Database coverage</strong> <span>Latest stored contract action: {freshness.lastContractAction || "Unavailable"}</span><span>Latest scored assessment: {freshness.lastAssessment || "None available"}</span></div>
    <details><summary>Update details</summary><p>Latest stored transaction import or update: {freshness.lastContractImport || "Unknown"}. Latest fully successful U.S. sync: {freshness.lastSuccessfulSync || "Unknown"}. These are database-wide dates, not guarantees of complete coverage or current individual company information.</p></details>
    <Link href="/contracts?view=latest">Browse recent official awards →</Link>
  </div>;
}
