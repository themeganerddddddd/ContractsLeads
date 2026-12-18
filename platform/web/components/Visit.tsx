"use client";
import { recordAction } from "./PreviewActions";
import { useEffect } from "react";
import { usePathname, useSearchParams } from "next/navigation";
export function Visit() {
  const path = usePathname(),
    params = useSearchParams();
  useEffect(() => {
    const routes: Record<string, string> = {
      "/": "home",
      "/pricing": "pricing",
      "/expirations": "calendar",
      "/workforce-notices": "notices",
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
    void recordAction(action);
    if (params.get("q") && action !== "search") void recordAction("search");
  }, [path, params]);
  return null;
}
