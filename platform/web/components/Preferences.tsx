"use client";
import { useState } from "react";
import { US_STATES } from "@/lib/us-states";
export function Preferences({
  state,
  industry,
  industries,
  frequency,
  enabled,
}: {
  state: string;
  industry: string;
  industries: { slug: string; name: string }[];
  frequency: string;
  enabled: boolean;
}) {
  const [message, set] = useState("");
  return (
    <form
      className="fd-tools"
      onSubmit={async (e) => {
        e.preventDefault();
        set("Saving…");
        const fields = Object.fromEntries(new FormData(e.currentTarget));
        try {
          const r = await fetch("/api/workspace", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ ...fields, action: "preferences" }),
          });
          if (r.ok) window.location.assign("/workspace");
          else set("Could not save these settings.");
        } catch {
          set("Please try again.");
        }
      }}
    >
      <label>
        Default market
        <select name="state" defaultValue={state}>
          <option value="">Nationwide</option>
          {US_STATES.map(([id, name]) => (
            <option value={id} key={id}>
              {name}
            </option>
          ))}
        </select>
      </label>
      <label>
        Industry
        <select name="industry" defaultValue={industry}>
          <option value="">All industries</option>
          {industries.map((i) => (
            <option value={i.slug} key={i.slug}>
              {i.name}
            </option>
          ))}
        </select>
      </label>
      <label>
        Portfolio emails
        <select name="frequency" defaultValue={frequency}>
          <option value="none">Off</option>
          {enabled || frequency !== "none" ? (
            <>
              <option value="daily" disabled={!enabled}>
                Daily
              </option>
              <option value="weekly" disabled={!enabled}>
                Weekly
              </option>
            </>
          ) : null}
        </select>
      </label>
      <button className="fd-btn">Save preferences</button>
      <small role="status">
        {message ||
          (!enabled ? "Email delivery unavailable for this account." : "")}
      </small>
    </form>
  );
}
