import Link from "next/link";
import { GeoMarketSelector } from "@/components/GeoMarketSelector";
import { US_STATES } from "@/components/MarketFilterBar";
import { dateLabel } from "@/lib/format";
import { marketHref, type MarketFilterValues } from "@/lib/market-filters";

export type HomeSignal={id:string;name:string;slug:string;sector:string|null;location:string|null;date:string|null;score:string|null;probability:string|null;evidence:string;kind:"expansion"|"contraction"};

function SignalFeed({title,description,rows,total,href}:{title:string;description:string;rows:HomeSignal[]|null;total:number|null;href:string}){
  return <section className="fq-simple-feed">
    <header><div><h2>{title}</h2><p>{description}</p></div><Link href={href}>View all →</Link></header>
    {rows?.length?<ul className="fq-simple-rows">{rows.slice(0,5).map(row=><li key={row.id}><Link href={`/company/${row.slug}?focus=${row.kind}`}>
      <div className="fq-simple-company"><strong>{row.name}</strong><small>{[row.sector,row.location].filter(Boolean).join(" · ")||"Company details"}</small></div>
      <div className="fq-simple-evidence"><strong>{row.evidence}</strong><small>{row.probability!=null?`${Math.round(Number(row.probability)*100)}% validated model probability`:row.score!=null?`Evidence score ${Math.round(Number(row.score))}/100`:"Research cue"} · {row.date?dateLabel(row.date):"Evidence date unavailable"}</small></div><span aria-hidden="true">↗</span>
    </Link></li>)}</ul>:<p className="fq-simple-empty">{rows===null?"This source is temporarily unavailable.":"No qualifying signals match this market. Broaden your geography or explore documented events."}</p>}
    <footer>{total===null?"Coverage unavailable":`Showing ${Math.min(rows?.length||0,5)} of ${total.toLocaleString()} plan-visible matches`}</footer>
  </section>
}

export function ResearchHome({values,expansion,retention,expansionTotal,retentionTotal}:{values:MarketFilterValues;expansion:HomeSignal[]|null;retention:HomeSignal[]|null;expansionTotal:number|null;retentionTotal:number|null}){
  const stateName=US_STATES.find(([code])=>code===values.state)?.[1]||values.state;
  const target=values.county?[values.county,stateName].filter(Boolean).join(", "):stateName|| (values.country&&values.country!=="US"?values.country:"United States");
  const links={companies:marketHref("/companies",values),growth:marketHref("/predicted-expansion",values),risk:marketHref("/predicted-contraction",values),attraction:marketHref("/attraction",values)};
  return <div className="fq-simple-workspace">
    <header className="fq-simple-hero"><div><p className="eyebrow">Company intelligence</p><h1>Research your market.</h1><p>Find companies, identify business changes, and investigate the evidence behind each opportunity.</p></div><Link href={links.companies} className="button">Browse companies →</Link></header>
    <GeoMarketSelector state={values.state} county={values.county} country={values.country}/>
    <div className="fq-simple-tools" aria-label="Research tools">
      <Link href={links.companies}><strong>Companies</strong><span>Profiles, locations and available contacts</span><b>→</b></Link>
      <Link href="/deals"><strong>Recent contract awards</strong><span>Official procurement activity</span><b>→</b></Link>
      <Link href="/business-change"><strong>Documented business changes</strong><span>Verified growth, closures and moves</span><b>→</b></Link>
      <Link href={links.attraction}><strong>Attraction</strong><span>Explore supported destination evidence</span><b>→</b></Link>
    </div>
    <div className="fq-simple-section-heading"><div><p className="eyebrow">Selected market · {target}</p><h2>Latest available company signals</h2></div><Link href="/coverage">Data coverage ↗</Link></div>
    <div className="fq-simple-feeds">
      <SignalFeed title="Expansion" description="Companies with growth indicators to investigate." rows={expansion} total={expansionTotal} href={links.growth}/>
      <SignalFeed title="Retention risk" description="Workforce notices and potential contraction indicators." rows={retention} total={retentionTotal} href={links.risk}/>
    </div>
    <p className="fq-simple-note">Dates refer to available qualifying evidence, not the time this page was loaded or a model refresh. Contract awards, workforce notices and company assessments have different source schedules. Evidence scores are not probabilities. <Link href="/methodology">How signals work</Link>.</p>
    <section className="fq-simple-saved"><h2>Your research</h2><Link href="/tracked-companies">Tracked companies →</Link><Link href="/saved-searches">Saved searches →</Link><Link href="/alerts">Alerts →</Link></section>
  </div>
}
