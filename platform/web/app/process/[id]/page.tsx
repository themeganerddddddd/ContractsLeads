import type { Metadata, ResolvingMetadata } from "next";
import { cache } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActivityTimeline } from "@/components/ActivityTimeline";
import { DataNote } from "@/components/DataNote";
import { PredictionPanel } from "@/components/PredictionPanel";
import { dateLabel, reported } from "@/lib/format";
import { getProcessProfile } from "@/lib/profiles";

export const dynamic = "force-dynamic";
const loadProcess = cache(getProcessProfile);

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }, parent: ResolvingMetadata): Promise<Metadata> {
  const { id } = await params;
  const data = await loadProcess(id);
  if (!data) return { robots: { index: false } };
  const url = `/process/${data.process.id}`;
  return {
    title: data.process.title || "Public procurement record",
    alternates: { canonical: url },
    openGraph: { type: "website", siteName: "FirmQuarry", url, images: (await parent).openGraph?.images },
  };
}

function nativeMoney(value: string | null, currency: string | null): string {
  return value == null ? "Not reported" : `${currency || "Native"} ${Number(value).toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
}

export default async function ProcessPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const data = await loadProcess(id);
  if (!data) notFound();
  const p = data.process;
  return <>
    <section className="entity-heading"><div className="breadcrumb"><Link href={`/search?market=${p.source_market}`}>Global procurement</Link><span>/</span><span>{p.ocid || p.source_process_id}</span></div><div className="entity-header-row"><div><p className="eyebrow">{p.source_market} process · buyer country {reported(p.source_country)} · {reported(p.current_stage)}</p><h1>{reported(p.title)}</h1><p>{reported(p.buyer_name)}</p><div className="entity-meta"><span className="meta-chip">Procedure {reported(p.ocid || p.source_process_id)}</span><span className="meta-chip">CPV {reported(p.native_category_code)}</span><span className="meta-chip">{reported(p.industry_name)}</span></div></div><div><strong className="price">{nativeMoney(p.value_native, p.currency)}</strong><DataNote updated={data.lastUpdated} source={data.source?.name || p.source_system} /></div></div></section>
    <nav className="tabs"><a href="#overview">Overview</a><a href="#lifecycle">Lifecycle</a>{data.notices.length ? <a href="#notices">Notices</a> : null}{data.lots.length ? <a href="#lots">Lots</a> : null}{data.contracts.length ? <a href="#contracts">Contracts</a> : null}<a href="#intelligence">Predictive intelligence</a><a href="#releases">Source records</a></nav>
    <section id="overview"><dl className="detail-grid"><div><dt>Buyer</dt><dd><Link href={`/buyer/${p.buyer_id}`}>{reported(p.buyer_name)}</Link></dd></div><div><dt>Buyer identifier</dt><dd>{reported([p.buyer_identifier_scheme, p.buyer_identifier_value].filter(Boolean).join(": "))}</dd></div><div><dt>Primary supplier</dt><dd>{p.company_slug ? <Link href={`/company/${p.company_slug}`}>{p.canonical_name}</Link> : "Not reported"}</dd></div><div><dt>Procurement method</dt><dd>{reported(p.procurement_method)}</dd></div><div><dt>Tender deadline</dt><dd>{dateLabel(p.tender_end_at)}</dd></div><div><dt>Contract period</dt><dd>{dateLabel(p.contract_start_date)} — {dateLabel(p.contract_end_date)}</dd></div><div><dt>Native value</dt><dd>{nativeMoney(p.value_native, p.currency)}</dd></div><div><dt>USD comparison</dt><dd>{p.value_usd == null ? "Not shown — no auditable FX observation" : `USD ${Number(p.value_usd).toLocaleString()}`}</dd></div><div><dt>Official source</dt><dd><a href={p.source_url} target="_blank" rel="noreferrer">Open notice ↗</a></dd></div></dl><div className="description-panel"><h2>Description</h2><p>{reported(p.description)}</p><h3>Suppliers</h3><ul>{data.suppliers.map((supplier: any) => <li key={supplier.id}><Link href={`/company/${supplier.slug}`}>{supplier.canonical_name}</Link>{supplier.is_primary ? " · primary" : ""}</li>)}</ul></div></section>
    <section className="section" id="lifecycle"><div className="section-header"><div><p className="eyebrow">Official lifecycle</p><h2>Process timeline</h2></div></div><ActivityTimeline events={data.events} /></section>
    {data.notices.length ? <section className="section" id="notices"><h2>Notice versions</h2><div className="table-wrap"><table className="data-table"><thead><tr><th>Publication</th><th>Version</th><th>Type</th><th>Date</th><th>Source</th></tr></thead><tbody>{data.notices.map((notice: any) => <tr key={`${notice.source_notice_id}-${notice.notice_version}-${notice.fetched_at}`}><td>{reported(notice.publication_number)}</td><td>{reported(notice.notice_version)}</td><td>{reported(notice.notice_type)}</td><td>{dateLabel(notice.publication_date)}</td><td><a href={notice.source_url} target="_blank" rel="noreferrer">Official notice ↗</a>{notice.xml_url ? <> · <a href={notice.xml_url} target="_blank" rel="noreferrer">XML ↗</a></> : null}</td></tr>)}</tbody></table></div></section> : null}
    {data.lots.length ? <section className="section" id="lots"><h2>Lots</h2><div className="table-wrap"><table className="data-table"><thead><tr><th>Lot</th><th>CPV</th><th>Performance</th><th>NUTS</th><th>Value</th></tr></thead><tbody>{data.lots.map((lot: any) => <tr key={lot.id}><td>{reported(lot.source_lot_id)}</td><td>{lot.cpv_codes.join(", ") || "Not reported"}</td><td>{lot.performance_countries.join(", ") || "Not reported"}</td><td>{lot.nuts_codes.join(", ") || "Not reported"}</td><td>{nativeMoney(lot.value_native, lot.currency)}</td></tr>)}</tbody></table></div></section> : null}
    {data.contracts.length ? <section className="section" id="contracts"><h2>Contracts</h2><div className="table-wrap"><table className="data-table"><thead><tr><th>Contract</th><th>Lot</th><th>Status</th><th>Period</th><th>Value</th></tr></thead><tbody>{data.contracts.map((contract: any) => <tr key={contract.id}><td>{reported(contract.source_contract_id)}</td><td>{reported(contract.source_lot_id)}</td><td>{reported(contract.status)}</td><td>{dateLabel(contract.start_date)} — {dateLabel(contract.end_date)}</td><td>{nativeMoney(contract.value_native, contract.currency)}</td></tr>)}</tbody></table></div></section> : null}
    <section className="section" id="intelligence"><div className="section-header"><div><p className="eyebrow">Auditable model output</p><h2>Predictive intelligence</h2></div></div><PredictionPanel predictions={data.predictions} /></section>
    <section className="section" id="releases"><div className="section-header"><div><p className="eyebrow">Append-only source history</p><h2>Source records</h2></div></div><div className="table-wrap"><table className="data-table"><thead><tr><th>Record</th><th>Date</th><th>Stages</th><th>Fetched</th></tr></thead><tbody>{data.releases.map((release: any) => <tr key={`${release.source_release_id}-${release.fetched_at}`}><td><a href={release.source_url} target="_blank" rel="noreferrer">{release.source_release_id}</a></td><td>{dateLabel(release.release_date)}</td><td>{release.tags.join(", ")}</td><td>{dateLabel(release.fetched_at)}</td></tr>)}</tbody></table></div></section>
  </>;
}
