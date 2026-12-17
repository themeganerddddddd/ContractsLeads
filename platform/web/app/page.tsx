import { ResearchList } from "@/components/ResearchList";
import { Suspense } from "react";
import Link from "next/link";
import { ProviderSignInButton } from "@/components/ProviderSignInButton";
import { authProviderAvailability, emailAuthEnabled, publicAppUrl, billingEnabled } from "@/lib/config";
import { publicResearchSummary } from "@/lib/public-research-summary";

export const dynamic="force-dynamic";
export const metadata={
 title:"Company intelligence, federal contracts and business growth signals",
 description:"Research US companies, federal contract awards, expansion indicators, workforce notices and public professional contacts. Explore FirmQuarry free; research plans start at $15/month when checkout is available.",
 alternates:{canonical:"/"},
};
const capabilities=[
 {number:"01",name:"Company intelligence",title:"Find the right company",text:"Search legal names, industries and locations. Open individual profiles with sourced contacts where available, company history and procurement evidence.",href:"/companies",cta:"Search companies"},
 {number:"02",name:"Expansion",title:"Discover growth opportunities",text:"Identify businesses with supported growth indications, contract momentum and documented expansion announcements.",href:"/predicted-expansion",cta:"Explore expansion"},
 {number:"03",name:"Retention",title:"Know who needs attention",text:"Research contract slowdowns and workforce reduction notices, with dates and links to the original evidence.",href:"/predicted-contraction",cta:"Explore retention"},
 {number:"04",name:"Government contracts",title:"Follow awarded business",text:"Review recent official US federal awards, historical transactions and agency announcements without confusing award values with revenue.",href:"/contracts",cta:"Browse contracts"},
 {number:"05",name:"Workforce notices",title:"Research reported layoffs",text:"Search published state workforce notices by employer and geography. Investigate the original filings before reaching out.",href:"/workforce-notices",cta:"Browse notices"},
 {number:"06",name:"Corporate filings",title:"Follow corporate disclosures",text:"Investigate SEC filings, public offering notices and issuer activity directly from EDGAR. Confirm outcomes in original documents.",href:"/corporate-filings",cta:"Explore filings"},
 {number:"07",name:"Documented movement",title:"Follow actual business changes",text:"Explore documented moves and supported locations; keep observed activity separate from speculative forecasts.",href:"/business-change?tab=moving",cta:"Explore business changes"},
] as const;

export default async function LandingPage(){
 const providers=authProviderAvailability();
 const email=emailAuthEnabled();
 const summary=await publicResearchSummary();
 const jsonLd={"@context":"https://schema.org","@graph":[
 {"@type":"Organization","@id":publicAppUrl()+"/#organization",name:"FirmQuarry",url:publicAppUrl()+"/",logo:publicAppUrl()+"/icon.svg"},
 {"@type":"WebSite","@id":publicAppUrl()+"/#website",name:"FirmQuarry",url:publicAppUrl()+"/",publisher:{"@id":publicAppUrl()+"/#organization"}},
 ]};
 return <div className="fq-landing fq-premium">
 <script type="application/ld+json" dangerouslySetInnerHTML={{__html:JSON.stringify(jsonLd).replace(/</g,"\\u003c")}}/>
 <section className="fq-premium-hero">
  <div className="fq-premium-hero-inner">
   <div><p className="fq-premium-kicker"><span/> COMPANY &amp; MARKET INTELLIGENCE</p>
   <h1>Find companies.<br/>Understand <em>what’s changing.</em></h1>
   <p className="fq-premium-lead">Explore company profiles, government contracts, growth indicators and workforce notices in one research platform. Built for economic developers, business development teams and market researchers.</p>
   <form className="fq-premium-search" action="/companies" method="get" role="search"><label htmlFor="home-company-search" className="fq-sr-only">Search company name</label><input id="home-company-search" name="q" placeholder="Search a company or legal name"/><button type="submit">Find companies →</button></form>
   <div className="fq-premium-cta"><Link href="/workspace" className="fq-button fq-button-primary">Start for free <span>↗</span></Link><Link href="/pricing" className="fq-button fq-button-outline">View pricing plans <span>→</span></Link></div>
   <p className="fq-premium-note">No payment required for public research. {billingEnabled()?"Paid plans from $15/month.":"Paid plans from $15/month when checkout opens."}</p></div>
   <aside className="fq-premium-preview"><div className="fq-preview-head"><span>FIRMQUARRY</span><span>Research catalog</span></div>
    <div className="fq-preview-metrics"><div><small>COMPANY RECORDS</small><strong>{summary?Number(summary.companies).toLocaleString():"Explore"}</strong></div><div><small>STORED CONTRACT TRANSACTIONS</small><strong>{summary?Number(summary.transactions).toLocaleString():"Explore"}</strong></div></div>
    <div className="fq-preview-table-title"><strong>Company directory</strong><Link href="/companies">Browse all →</Link></div>
    {summary?.profiles.length?<div className="fq-preview-rows">{summary.profiles.slice(0,4).map(p=><Link key={p.slug} href={"/company/"+p.slug}><span className="fq-preview-avatar" aria-hidden="true">{p.name.split(/\s+/).slice(0,2).map(w=>w[0]).join("")}</span><div><strong>{p.name}</strong><small>{[p.industry,p.state].filter(Boolean).join(" · ")||"Company profile"}</small></div><span>↗</span></Link>)}</div>:<p className="fq-preview-fallback">Open the company directory to discover actual available records.</p>}
    <div className="fq-preview-foot">{summary?.latest?"Latest stored contract action: "+summary.latest:"Coverage and dates are displayed in the workspace."}<Link href="/coverage">Coverage →</Link></div>
   </aside>
  </div>
 </section>
 <section id="research" className="fr-home"><div className="fq-section-wrap"><div className="fr-head"><h2>Research</h2><Link href="/research">All reports →</Link></div><Suspense fallback={<p>Loading federal contract rankings…</p>}><ResearchList home/></Suspense></div></section>
 <section className="fq-premium-section" id="how-it-works"><div className="fq-section-wrap">
  <div className="fq-premium-section-head"><p className="fq-section-eyebrow">RESEARCH IN ONE PLACE</p><h2>From search to evidence to outreach.</h2><p>Find promising leads, investigate companies and see exactly which source supports each finding.</p></div>
  <div className="fq-premium-grid">{capabilities.map(feature=><article key={feature.number}><div className="fq-premium-feature-meta"><span>{feature.number}</span>{feature.name}</div><h3>{feature.title}</h3><p>{feature.text}</p><Link href={feature.href}>{feature.cta} ↗</Link></article>)}</div>
 </div></section>
 <section className="fq-premium-section fq-premium-light"><div className="fq-section-wrap fq-premium-split">
 <div><p className="fq-section-eyebrow">BUILT FOR DECISIONS</p><h2>Better research without enterprise pricing.</h2><p>Economic development teams can prioritize expansion and retention outreach. Business development teams can identify contractors and changing markets. Analysts can compare source-backed company records instead of assembling spreadsheets by hand.</p><Link href="/pricing" className="fq-button fq-button-secondary">Compare plans →</Link></div>
 <div className="fq-premium-trust"><h3>Research you can defend</h3><p>FirmQuarry distinguishes reported facts, research indicators and calibrated predictions. Government contract obligations are not company revenue; predicted likelihoods appear only when supported by validated models.</p><Link href="/methodology">Source methodology →</Link><Link href="/coverage">Data availability and coverage →</Link></div></div></section>
 <section className="fq-premium-section"><div className="fq-section-wrap fq-premium-split">
 <div><p className="fq-section-eyebrow">YOUR RESEARCH WORKSPACE</p><h2>Start researching today.</h2><p>Open the public directory or sign in to your research account. Save, monitor and export research according to your plan.</p><Link href="/workspace" className="fq-button fq-button-primary">Start for free <span>↗</span></Link></div>
 <aside className="fq-premium-account"><h3>Sign in or create an account</h3>{providers.google?<ProviderSignInButton provider="google" callbackUrl="/workspace"/>:null}{providers.github?<ProviderSignInButton provider="github" callbackUrl="/workspace"/>:null}{email?<><Link className="provider-button" href="/sign-in?next=/workspace">Sign in with email</Link><Link href="/sign-up">Create a free account →</Link></>:null}<Link href="/companies">Continue without an account →</Link></aside>
 </div></section>
 </div>;
}
