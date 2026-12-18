import { Pick } from "./DeskTools";
import { DirectoryTools } from "./DirectoryTools";
import Link from "next/link";

import { WatchCompanyButton } from "@/components/WatchCompanyButton";
import { indicationLabel } from "@/lib/change-intelligence";
import type { CompanySnapshotRow } from "@/lib/company-intelligence";
import { compactMoney, dateLabel, reported } from "@/lib/format";
import { AwardActivity, ContractAmount } from "@/components/ContractActivityCells";

function signedMoney(value: string | null) {
  if (value == null) return "Not reported";
  const amount = Number(value);
  const formatted = compactMoney(value);
  return amount > 0 ? `+${formatted}` : formatted;
}

function changeLabel(type: string | null) {
  const labels: Record<string, string> = {
    expansion: "Expansion",
    growth: "Growing",
    relocation: "Moving",
    contraction: "Contraction",
    closure_distress: "Closing risk",
  };
  return type ? labels[type] || type.replaceAll("_", " ") : "No recent change";
}

function latestSignal(row: CompanySnapshotRow) {
  const assessmentIsLatest =
    row.latest_change_date &&
    (!row.latest_transaction_date || row.latest_change_date >= row.latest_transaction_date);
  if (assessmentIsLatest) {
    return {
      label: `${changeLabel(row.latest_change_type)} signal`,
      detail: indicationLabel(
        row.latest_change_score,
        row.latest_change_sufficiency || undefined,
      ),
      date: row.latest_change_date,
    };
  }
  const obligation = Number(row.latest_transaction_obligation);
  return {
    label:
      !row.latest_transaction_material
        ? "Government activity updated"
        : obligation > 0
        ? "Award increased"
        : obligation < 0
          ? "Award decreased"
          : "Government activity updated",
    detail:
      row.latest_transaction_obligation == null
        ? "No recent signal"
        : !row.latest_transaction_material
          ? "Below materiality threshold"
        : signedMoney(row.latest_transaction_obligation),
    date: row.latest_transaction_date,
  };
}

export function CompanyTable({
  rows,
  canTrack = false, path="/companies", raw={}, sort="government_desc",
}: {
  rows: CompanySnapshotRow[];
  canTrack?: boolean; path?:string; raw?:Record<string,string|string[]|undefined>; sort?:string;
}) {
  if (!rows.length) {
    return (
      <div className="empty-panel">
        <strong>No companies match these filters.</strong>
        <p>Try broadening the geography, change, or money threshold.</p>
      </div>
    );
  }

  function heading(label:string,field:string){
   const params=new URLSearchParams();
   for(const [k,v] of Object.entries(raw))if(typeof v==="string"&&k!=="page")params.set(k,v);
   params.set("sort",field);
   const direction=field==="company"?"ascending":"descending";
   return <th scope="col" aria-sort={sort===field?direction:undefined}><Link prefetch={false} href={path+"?"+params}>{label}{sort===field?(direction==="ascending"?" ↑":" ↓"):""}</Link></th>;
  }
  const hasWarn = rows.some(row => row.warn_notice_count_24m > 0 || row.has_confirmed_contraction);
  return (
    <div className="table-wrap company-table-wrap">
      <DirectoryTools key={String(hasWarn)+rows.map(r=>r.id).join()}/><table className="data-table company-table">
        <thead>
          <tr>
            {heading("Company / geography","company")}
            {heading("Contract funding","obligations_12m_desc")}
            {hasWarn ? <th scope="col">WARN / retention</th> : null}
            {heading("New awards vs. normal","awards_desc")}
            <th scope="col">Industry</th>
            {heading("Latest Change","latest_change")}
            {heading("Government Business","government_desc")}
            <th scope="col">Locations</th>
            {heading("Latest Signal","latest_signal")}
            <th scope="col">Track</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const signal = latestSignal(row);
            return (
              <tr key={row.id}>
                <td>
                  <Link className="primary-cell" href={`/company/${row.slug}`}>{row.canonical_name}</Link>
                  <div className="fd-tools"><Pick slug={row.slug} name={row.canonical_name}/><details><summary>Quick view</summary><p>{row.industry_name} · {row.known_locations} known locations</p><p>{signal.label} · {signal.detail} · {dateLabel(signal.date)}</p><a href={`/company/${row.slug}/contracts`}>Contract history →</a></details></div>{row.legal_name !== row.canonical_name ? <small>{row.legal_name}</small> : null}
                  {row.location_label ? <small>{row.location_label} · {row.location_basis}</small> : null}
                </td>
                <td className="numeric fq-momentum-table-cell fq-primary-contract-cell"><ContractAmount row={row}/></td>
                {hasWarn ? <td className="fq-warn-column">
                  {row.warn_notice_count_24m>0?<><strong className="fq-warn-alert">WARN · {row.warn_notice_count_24m}</strong>
                    <small>{row.warn_jobs_affected_24m>0?`${row.warn_jobs_affected_24m.toLocaleString()} reported affected jobs`:"Workforce notice on record"}</small>
                    {row.latest_warn_source_url?<a href={row.latest_warn_source_url} target="_blank" rel="noopener noreferrer">Official source ↗</a>:null}
                  </>:row.has_confirmed_contraction?<span className="fq-confirmed-risk">Verified contraction</span>:null}
                </td> : null}
                <td className="numeric"><AwardActivity row={row}/></td>
                <td>{reported(row.industry_name)}</td>
                <td>
                  <strong>{changeLabel(row.latest_change_type)}</strong>
                  {row.latest_change_score != null ? <small>{indicationLabel(row.latest_change_score,row.latest_change_sufficiency||undefined)}</small>:null}
                </td>
                <td className="numeric money-cell"><strong>{compactMoney(row.government_business)}</strong><small>Total U.S. obligations</small></td>
                <td className="numeric">
                  <strong>{Number(row.known_locations).toLocaleString()}</strong>
                  <small>Supported operating locations</small>
                </td>
                <td>
                  <strong>{signal.label}</strong>
                  <small>{signal.detail}</small>
                  <small>{dateLabel(signal.date)}</small>
                </td>
                <td className="company-track-cell">
                  {row.watched ? (
                    <WatchCompanyButton companyId={row.id} compact initial/>
                  ) : canTrack ? (
                    <WatchCompanyButton companyId={row.id} compact />
                  ) : (
                    <Link className="table-action" href="/pricing#pro">
                      Track
                    </Link>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

