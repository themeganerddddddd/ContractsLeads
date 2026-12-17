"use client";

import { useState } from "react";
import Link from "next/link";

export function SaveSearchButton({ query }: { query: Record<string, unknown> }) {
  const [status, setStatus] = useState("");
  const [editing,setEditing] = useState(false);
  const [name,setName] = useState("");
  const [saving,setSaving] = useState(false);
  async function save() {
    if (!name.trim() || saving) return;
    setSaving(true);
    setStatus("Saving…");
    try {
      const response = await fetch("/api/saved-searches", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name: name.trim(), query_json: query, alert_frequency: "none" }) });
      const payload = await response.json();
      setStatus(response.ok ? "Saved" : payload.error || "Could not save");
      if(response.ok){setEditing(false);setName("");}
    } catch {setStatus("Could not save. Try again.");}
    finally {setSaving(false);}
  }
  return <div className="save-control fq-save-search">
    {editing?<div className="fq-save-search-fields">
      <label><span className="sr-only">Search name</span><input value={name} onChange={e=>setName(e.target.value)} onKeyDown={e=>{if(e.key==="Enter"){e.preventDefault();void save();}}} placeholder="Name this search" maxLength={120} autoFocus/></label>
      <button className="button secondary" type="button" onClick={save} disabled={!name.trim()||saving}>Save</button>
      <button className="button secondary" type="button" onClick={()=>{setEditing(false);setStatus("");}} disabled={saving}>Cancel</button>
    </div>:<button className="button secondary" type="button" onClick={()=>{setEditing(true);setStatus("");}}>Save search</button>}
    <small aria-live="polite">{status}{status==="Saved"?<> · <Link href="/saved-searches">Open saved searches →</Link></>:null}</small>
  </div>;
}
