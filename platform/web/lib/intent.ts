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

// Local nearest-neighbor intent matching. Only the fixed destinations below
// may be returned. A company name or uncertain question stays in search.
const examples: Record<string, string[]> = {
  "companies winning fewer awards": [
    "firms winning fewer contracts",
    "contractors losing awards",
    "companies getting fewer federal awards",
    "contractors with declining awards",
    "companies seeing fewer contracts",
  ],
  "growing companies": [
    "expanding firms",
    "companies are expanding",
    "growing contractors",
    "businesses growing",
    "companies showing growth",
    "firms adding locations",
  ],
  layoffs: [
    "warn notices",
    "layoff notices",
    "companies laying off workers",
    "workforce reductions",
    "recent layoffs",
    "warn filings",
  ],
  closures: [
    "companies closing",
    "plant closures",
    "businesses shutting down",
    "facility closings",
  ],
};
function words(text: string) {
  return new Set(
    text
      .toLowerCase()
      .match(/[a-z]+/g)
      ?.filter(
        (x) =>
          ![
            "which",
            "show",
            "me",
            "find",
            "are",
            "the",
            "what",
            "with",
            "recent",
            "have",
            "please",
            "federal",
            "list",
            "getting",
            "seeing",
          ].includes(x),
      ),
  );
}
function closest(text: string) {
  const tokens = words(text);
  const scores = Object.entries(examples)
    .map(([kind, phrases]) => {
      const score = Math.max(
        ...phrases.map((p) => {
          const target = words(p);
          return (
            [...target].filter((t) => tokens.has(t)).length /
            Math.sqrt(target.size * Math.max(1, tokens.size))
          );
        }),
      );
      return { kind, score };
    })
    .sort((a, b) => b.score - a.score);
  return scores[0].score >= 0.79 && scores[0].score - scores[1].score > 0.14
    ? scores[0].kind
    : null;
}
export function question(text: string) {
  const cleaned = text
    .trim()
    .replace(/[?!.]+$/, "")
    .replace(/\s+/g, " ");
  const calendar = cleaned.match(
    /^(?:(?:which|show me|show|find) )?(?:federal )?contracts (?:are )?(?:ending|expiring|expire|end) (?:within |in )?(?:the )?(?:next )?(30|90|180|365) days$/i,
  );
  if (calendar) return "/expirations?days=" + calendar[1];
  if (
    /^(?:show |compare |rank )?(?:major )?(?:metro areas|metros|metro rankings)(?: by (?:contract |federal )?funding)?$/i.test(
      cleaned,
    )
  )
    return "/research/federal-contracts-by-metro";
  const direct = intent(cleaned);
  if (direct) return direct;
  const match = cleaned.match(
    /^([a-z ]+?) in ([a-z .]+?)( (?:above|over|with at least) \$?[\d,.]+\s*(?:million|billion|k|m|b)?)?$/i,
  );
  if (!match || /\b(?:no|not|without|except|excluding|never)\b/i.test(match[1]))
    return null;
  const kind = closest(match[1]);
  return kind ? intent(kind + " in " + match[2] + (match[3] || "")) : null;
}
