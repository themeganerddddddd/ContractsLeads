import { US_STATES } from "./us-states";
export function intent(text: string) {
  const match = text
    .trim()
    .match(
      /^(?:show (?:me )?|find )?(growing companies|expanding companies|companies winning fewer awards|retention risks|layoffs|closures|contractors|companies) in ([a-z .]+?)(?: (?:above|over|with at least) \$?([\d,.]+)\s*(million|billion|k|m|b)?)?$/i,
    );
  if (!match) return null;
  const state = US_STATES.find((pair) =>
    pair.some((v) => v.toLowerCase() === match[2].toLowerCase()),
  )?.[0];
  if (!state) return null;
  const kind = match[1].toLowerCase(),
    params = new URLSearchParams({ state });
  if (match[3]) {
    const value =
      Number(match[3].replaceAll(",", "")) *
        (
          { k: 1e3, m: 1e6, million: 1e6, b: 1e9, billion: 1e9 } as Record<
            string,
            number
          >
        )[match[4]?.toLowerCase() || ""] ||
      (!match[4] ? Number(match[3].replaceAll(",", "")) : 0);
    if (!Number.isFinite(value) || value <= 0) return null;
    params.set("obligations_12m_min", String(value));
  }
  if (kind.includes("fewer")) params.set("fewer_awards", "1");
  if (kind === "layoffs" || kind === "closures") {
    if (match[3]) return null;
    params.set("category", kind === "layoffs" ? "Layoff" : "Closure");
    return "/workforce-notices?" + params;
  }
  return (
    (kind.startsWith("growing") || kind.startsWith("expanding")
      ? "/predicted-expansion"
      : kind.includes("fewer") || kind === "retention risks"
        ? "/predicted-contraction"
        : "/companies") +
    "?" +
    params
  );
}
