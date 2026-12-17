
"use client";
import Link from "next/link";
import {useState} from "react";
import {GeoMarketSelector} from "@/components/GeoMarketSelector";
import {US_STATES} from "@/components/MarketFilterBar";
import type {MarketFilterValues} from "@/lib/market-filters";
import {ResearchFreshnessNote} from "@/components/ResearchFreshnessNote";
import type {ResearchFreshness} from "@/lib/research-freshness";
import {marketHref} from "@/lib/market-filters";

export type HomeSignal={id:string;name:string;slug:string;sector:string;location:string;observedState:string;observedCounty:string;signalDate:string;score:string|null;cue:string|null;probability:string|null;verifiedDestination:string|null;destinationState:string|null;type:"expansion"|"contraction"|"movement";sourceNotice?:boolean};
type Tab="Local expansion"|"Inbound attraction"|"Retention";
export function ResearchHome({values,signals,hasDatabase,totals,freshness}:{values:MarketFilterValues;signals:HomeSignal[];hasDatabase:boolean;totals:{expansion:number;contraction:number};freshness:ResearchFreshness|null}){
 const [selectedTab,setTab]=useState<Tab>("Local expansion");
 const tab=selectedTab==="Inbound attraction"&&!values.state?"Local expansion":selectedTab;
 const inScope=(r:HomeSignal)=>!values.state || (r.observedState===values.state && (!values.county||r.observedCounty.toLowerCase()===values.county.toLowerCase()));
 const local=signals.filter(r=>r.type==="expansion" && inScope(r));
 const inbound=signals.filter(r=>r.type==="expansion" && !inScope(r) && Boolean(r.verifiedDestination) && (!values.state||r.destinationState===values.state));
 const contraction=signals.filter(r=>r.type==="contraction"&&inScope(r));
 const rows=tab==="Local expansion"?local:tab==="Inbound attraction"?inbound:contraction;
 const stateName=US_STATES.find(([code])=>code===values.state)?.[1]||values.state;
 const target=values.county?values.county+", "+stateName:stateName||"United States";
 const path=tab==="Retention"?"/predicted-contraction":tab==="Inbound attraction"?"/attraction":"/predicted-expansion";
 return <div className="bc-desk">
  <div className="bc-desk-heading"><div><span className="bc-microcopy">YOUR RESEARCH WORKSPACE / MARKET INTELLIGENCE</span><h1>Market intelligence</h1><p>Find companies to contact, track business changes and explore government contracts.</p></div><Link href="/companies" className="bc-outline-btn">Company search ↗</Link></div>
  <GeoMarketSelector state={values.state} county={values.county} country={values.country}/>
  <ResearchFreshnessNote freshness={freshness}/>
  <div className="bc-desk-stats">
    <div><span>YOUR MARKET</span><strong>{target}</strong><small>Editable geographic focus</small></div>
    <div><span>EXPANSION CANDIDATES</span><strong>{hasDatabase?totals.expansion.toLocaleString():"—"}</strong><small>Accessible screener results</small></div>
    <div><span>GOVERNMENT CONTRACTS</span><strong><Link href="/contracts">Browse awards →</Link></strong><small>Official procurement records</small></div>
    <div><span>RETENTION SIGNALS</span><strong>{hasDatabase?totals.contraction.toLocaleString():"—"}</strong><small>Ranked company results</small></div>
  </div>
  <div className="bc-desk-columns">
   <section className="bc-desk-main"><div className="bc-panel-head"><div><span className="bc-microcopy">MARKET OPPORTUNITY</span><h2>Companies worth investigating</h2><p>Source-linked signals within your selected market. No inferred destinations are substituted.</p></div><Link href={marketHref(path,values)}>Open screener ↗</Link></div>
    <div className="bc-segmented" role="group" aria-label="Opportunity category">{((values.state?["Local expansion","Inbound attraction","Retention"]:["Local expansion","Retention"]) as Tab[]).map(t=><button key={t} aria-pressed={t===tab} type="button" className={t===tab?"is-selected":""} onClick={()=>setTab(t)}>{t}</button>)}</div>
    {rows.length?<div className="bc-home-signal-rows">{rows.slice(0,7).map(row=><Link href={row.sourceNotice?marketHref(row.type==="contraction"?"/predicted-contraction":"/predicted-expansion",{...values,q:row.name,rank:"recent"}):"/company/"+row.slug+"?focus="+(row.type==="contraction"?"contraction":"expansion")} key={row.type+row.id} className="bc-home-signal"><div className="bc-home-logo" aria-hidden="true">{row.name.split(" ").map(w=>w[0]).slice(0,2).join("")}</div><div><strong>{row.name}</strong><small>{row.sector} · {row.location}</small></div><div className="bc-signal-side">{row.probability?<strong>{Math.round(Number(row.probability)*100)}% validated</strong>:<strong>{row.cue|| (row.score!=null?`Evidence ${Math.round(Number(row.score))}/100`:"Evidence not rated")}</strong>}<small>{row.signalDate?`Evidence: ${row.signalDate}`:"Date not reported"}</small></div><span aria-hidden="true">↗</span></Link>)}</div>:
    <div className="bc-empty-market"><strong>{hasDatabase?"No supported matches in the current view.":"Company intelligence is not currently connected."}</strong><p>{hasDatabase?"Broaden your market or open the screener. An empty result is not evidence that no activity occurred.":"The live PostgreSQL connection is required for ranked company opportunities. No fictional companies are displayed."}</p><Link href={marketHref(path,values)}>Open advanced search ↗</Link></div>}
    <div className="bc-panel-bottom"><span>{hasDatabase?`Showing ${Math.min(7,rows.length)} preview results`:"Coverage unavailable"}</span><Link href={marketHref(path,values)}>Open full screener →</Link></div>
   </section>
   <aside className="bc-desk-rail"><section className="bc-desk-card"><span className="bc-microcopy">MY RESEARCH</span><h2>Saved work</h2><p>Return to your monitored companies, saved searches and alerts.</p><nav><Link href="/tracked-companies">Monitored companies <span>↗</span></Link><Link href="/saved-searches">Saved searches <span>↗</span></Link><Link href="/alerts">Intelligence alerts <span>↗</span></Link></nav></section>
   <section className="bc-desk-card"><span className="bc-microcopy">RESEARCH TOOLS</span><h2>Start a search</h2><nav><Link href="/companies">Company search <span>↗</span></Link><Link href="/contracts">Government contracts <span>↗</span></Link><Link href="/predicted-expansion">Expansion intelligence <span>↗</span></Link><Link href={marketHref("/attraction",values)}>Geographic attraction <span>↗</span></Link><Link href="/predicted-contraction">Retention <span>↗</span></Link><Link href="/workforce-notices">Workforce notices <span>↗</span></Link><Link href="/contracts?view=announcements">Agency announcements <span>↗</span></Link></nav></section></aside>
  </div>
  {signals.some(row=>row.sourceNotice&&row.type==="contraction"&&row.cue?.startsWith("Indexed WARN"))?<p className="bc-home-legal">Multistate workforce notices: <a href="https://warnindex.com" target="_blank" rel="noopener noreferrer">WARN Index</a> · <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer">CC BY 4.0</a> (normalized and filtered by FirmQuarry).</p>:null}
  <p className="bc-home-legal">Research results depend on verified source coverage and plan access. An evidence score is not a calibrated likelihood. Market selection does not automatically imply company operating locations.</p>
 </div>;
}
