import type { CompanySnapshotRow } from "@/lib/company-intelligence";
import { compactMoney, moneyExact } from "@/lib/format";
import { assessProcurementMomentum } from "@/lib/procurement-baseline";
import { awardActivityChange, signedPercent } from "@/lib/award-activity";

export function ContractAmount({ row }: { row: CompanySnapshotRow }) {
  const trend = assessProcurementMomentum({current:row.obligations_12m,annualBaseline:row.obligations_baseline_annual,baselineSupported:row.baseline_supported});
  return <div className="fq-activity-metric">
    <strong className="fq-activity-value" title={moneyExact(row.obligations_12m)}>{compactMoney(row.obligations_12m)}</strong>
    <small>12-month net obligations</small>
    <span className={`fq-trend fq-momentum-${trend.status}`}>{trend.relativeChangePct == null ? "History limited" : signedPercent(trend.relativeChangePct)}</span>
    {trend.relativeChangePct != null ? <small>vs. {compactMoney(row.obligations_baseline_annual)}/yr normal</small> : null}
  </div>;
}

export function AwardActivity({ row }: { row: CompanySnapshotRow }) {
  const trend = awardActivityChange(row.new_awards_12m,row.new_awards_baseline_annual,row.award_baseline_supported);
  const label = trend.percent != null ? signedPercent(trend.percent) : trend.status === "new" ? "New activity" : trend.status === "zero" ? "No awards in either period" : "History limited";
  return <div className="fq-activity-metric">
    <strong className={`fq-trend fq-momentum-${trend.status}`}>{label}</strong>
    <small>{row.new_awards_12m.toLocaleString()} new awards in 12 months</small>
    {trend.status !== "insufficient" ? <small>vs. {Number(row.new_awards_baseline_annual).toLocaleString("en-US",{maximumFractionDigits:1})}/yr normal</small> : null}
  </div>;
}
