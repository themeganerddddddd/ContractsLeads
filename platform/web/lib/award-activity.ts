/** Historical award counts, not win rates or forecast probabilities. */
export function awardActivityChange(current: number, annualBaseline: string | number | null, historySupported: boolean) {
  const baseline = annualBaseline == null || annualBaseline === "" ? NaN : Number(annualBaseline);
  if (!historySupported || !Number.isFinite(current) || current < 0 || !Number.isFinite(baseline) || baseline < 0)
    return { percent: null, status: "insufficient" as const };
  if (baseline === 0) return { percent: null, status: current > 0 ? "new" as const : "zero" as const };
  const percent = (current - baseline) / baseline * 100;
  return { percent, status: percent > 0 ? "above" as const : percent < 0 ? "below" as const : "within" as const };
}
export function signedPercent(value: number) {
  const rounded = Math.round(value);
  return `${rounded > 0 ? "+" : ""}${rounded}%`;
}
