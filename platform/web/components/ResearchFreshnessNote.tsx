import Link from "next/link";
import type { ResearchFreshness } from "@/lib/research-freshness";

export function ResearchFreshnessNote({ freshness,kind,country }: { freshness: ResearchFreshness | null;kind?:"expansion"|"contraction"|"moves";country?:string }) {
  if (!freshness) return <p className="fq-freshness-note">Database freshness could not be verified. <Link href="/contracts?view=latest">Browse recent official awards →</Link></p>;
  const scored = kind==="expansion"?(country==="US"?freshness.lastUSExpansionAssessment:freshness.lastExpansionAssessment):kind==="contraction"?(country==="US"?freshness.lastUSRetentionAssessment:freshness.lastRetentionAssessment):freshness.lastAssessment;
  return <div className="fq-freshness-note">
    <div><strong>Database coverage</strong> <span>Latest stored contract action: {freshness.lastContractAction || "Unavailable"}</span><span>Latest {country==="US"&&kind!=="moves"?"U.S. ":""}{kind==="expansion"?"expansion ":kind==="contraction"?"retention ":""}scored assessment: {scored || "None available"}</span></div>
    <details><summary>Update details</summary><p>Latest stored transaction import or update: {freshness.lastContractImport || "Unknown"}. Latest fully successful U.S. sync: {freshness.lastSuccessfulSync || "Unknown"}. Contract dates are database-wide; assessment dates cover the category and U.S. market where indicated, not guarantees of complete coverage or current individual company information.</p></details>
    <Link href="/contracts?view=latest">Browse recent official awards →</Link>
  </div>;
}
