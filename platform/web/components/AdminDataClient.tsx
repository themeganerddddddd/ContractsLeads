"use client";

import { FormEvent, useState } from "react";

export function AdminDataClient() {
  const [activity,setActivity]=useState<Record<string,string>|null>(null);
  const [stats,setStats]=useState<Record<string,number|string>|null>(null);
  const [token, setToken] = useState("");
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState("");
  async function load(event: FormEvent) {
    event.preventDefault();
    setError("");
    setStats(null);setActivity(null);
    const metrics=await fetch("/api/admin/engagement",{headers:{Authorization:"Bearer "+token},cache:"no-store"});
    if(metrics.ok){const result=await metrics.json();setStats(result.counts);setActivity(result.activity)}
    const response = await fetch("/api/health/data", { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" });
    if (!response.ok) {
      setData(null);
      setError(response.status === 401 ? "Invalid health token." : "Health data is unavailable.");
      return;
    }
    setData(await response.json());
  }
  return <>
    <form className="search-panel" onSubmit={load}><div className="query-row"><label><span>Internal health token</span><input type="password" value={token} onChange={(event) => setToken(event.target.value)} autoComplete="off" /></label><button className="button primary" type="submit">Load statistics</button></div></form>
    {activity?<section><h2>Traffic and plan interest · 30 days</h2><p>Includes signed-out and signed-in activity. Views and clicks can repeat. Interest indicates feedback, not a subscription.</p><div className="fd-metrics">{Object.entries(activity).map(([key,value])=><div key={key}>{key}<strong>{value}</strong></div>)}</div></section>:null}
    {stats?<section><h2>Signed-in usage</h2><div className="fd-metrics">{Object.entries(stats).map(([key,value])=><div key={key}>{key}<strong>{value??0}</strong></div>)}</div><p>Weekly returns count an account once on days 1 through 7 after first activity. Day 7 and day 30 use the exact day. Only completed observation windows are included.</p></section>:null}
    {error ? <p role="alert">{error}</p> : null}
    {data ? <>
      <div className="metrics-grid"><div className="metric-card"><span>Status</span><strong>{data.status}</strong></div><div className="metric-card"><span>Database bytes</span><strong>{Number(data.capacity?.database_bytes || 0).toLocaleString()}</strong></div><div className="metric-card"><span>Companies</span><strong>{Number(data.inventory?.companies || 0).toLocaleString()}</strong></div><div className="metric-card"><span>Transactions</span><strong>{Number(data.inventory?.transactions || 0).toLocaleString()}</strong></div></div>
      <section className="section"><h2>Source markets</h2><div className="table-wrap"><table className="data-table"><thead><tr><th>Market</th><th>Source</th><th>Processes</th><th>Buyers</th><th>Suppliers</th><th>Coverage</th></tr></thead><tbody>{data.markets?.map((row: any) => <tr key={row.source_market}><td>{row.source_market}</td><td>{row.source_system}</td><td>{row.processes}</td><td>{row.buyers}</td><td>{row.suppliers}</td><td>{row.coverage_start || "—"} — {row.coverage_end || "—"}</td></tr>)}</tbody></table></div></section>
      <section className="section"><h2>Latest source checkpoints</h2><div className="table-wrap"><table className="data-table"><thead><tr><th>Source</th><th>Status</th><th>Seen</th><th>Written</th><th>Updated</th><th>Error</th></tr></thead><tbody>{data.sourceCheckpoints?.map((row: any) => <tr key={row.source_system}><td>{row.source_system}</td><td>{row.status}</td><td>{row.records_seen}</td><td>{row.records_written}</td><td>{row.updated_at}</td><td>{row.error_summary || "—"}</td></tr>)}</tbody></table></div></section>
    </> : null}
  </>;
}
