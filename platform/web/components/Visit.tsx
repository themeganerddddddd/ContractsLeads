"use client";
import { useEffect } from "react";
import { usePathname, useSearchParams } from "next/navigation";
export function Visit() {
  const path = usePathname(),
    params = useSearchParams();
  useEffect(() => {
    const routes: Record<string, string> = {
      "/workspace": "overview",
      "/companies": "companies",
      "/predicted-expansion": "expansion",
      "/predicted-contraction": "retention",
      "/compare": "compare",
      "/tracked-companies": "portfolio",
      "/alerts": "alerts",
      "/contracts": "contracts",
      "/search": "search",
    };
    const action = path.startsWith("/company/")
      ? "profile"
      : path.startsWith("/research")
        ? "research"
        : routes[path];
    if (!action) return;
    const send = (name: string) =>
      fetch("/api/workspace", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: name }),
      }).catch(() => null);
    void send(action);
    if (params.get("q") && action !== "search") void send("search");
  }, [path, params]);
  return null;
}
