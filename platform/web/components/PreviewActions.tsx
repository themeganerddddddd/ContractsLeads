"use client";
import { useEffect, useState } from "react";

export async function recordAction(action: string) {
  try {
    const response = await fetch("/api/workspace", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action }),
      keepalive: true,
    });
    return response.ok;
  } catch {
    return false;
  }
}

export function TrialInterest({
  tier,
  name,
}: {
  tier: "local" | "pro" | "analyst";
  name: string;
}) {
  const event = "interest_" + tier;
  const [status, setStatus] = useState("idle");
  useEffect(() => {
    try {
      if (sessionStorage.getItem(event) === "1") setStatus("done");
    } catch {}
  }, [event]);
  async function register() {
    setStatus("saving");
    if (!(await recordAction(event))) {
      setStatus("failed");
      return;
    }
    try {
      sessionStorage.setItem(event, "1");
    } catch {}
    setStatus("done");
  }
  return (
    <div className="plan-unavailable">
      <button
        type="button"
        className="fd-btn"
        disabled={status === "saving" || status === "done"}
        onClick={register}
      >
        {status === "done"
          ? "✓ Interest recorded"
          : status === "saving"
            ? "Saving…"
            : "I’d try " + name}
      </button>
      <span role="status">
        {status === "failed"
          ? "Couldn’t save your response. Please try again."
          : status === "done"
            ? "Thank you. Your free access stays the same."
            : "Feedback only. No trial, charge or email signup."}
      </span>
    </div>
  );
}

export function CiteReport({
  title,
  through,
  url,
}: {
  title: string;
  through: string;
  url: string;
}) {
  const [result, set] = useState("");
  const citation =
    "FirmQuarry Research. " +
    title +
    ". Net federal obligations for the 12 months through " +
    through +
    ". " +
    url;
  async function copy(value: string, action: string) {
    try {
      await navigator.clipboard.writeText(value);
      set(action === "citation" ? "Citation copied" : "Link copied");
      void recordAction(action);
    } catch {
      set(value);
    }
  }
  return (
    <div className="fd-tools">
      <button className="fd-btn" onClick={() => copy(citation, "citation")}>
        Copy citation
      </button>
      <button className="fd-btn" onClick={() => copy(url, "report_link")}>
        Copy report link
      </button>
      <span role="status" style={{ overflowWrap: "anywhere" }}>
        {result}
      </span>
    </div>
  );
}
