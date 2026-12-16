export function safeAuthNext(value: string | string[] | null | undefined, fallback = "/companies") {
  const next = Array.isArray(value) ? value[0] : value;
  return next && next.length <= 1024 && next.startsWith("/") && !next.startsWith("//") &&
    !next.includes("\\") && !/[\u0000-\u0020\u007f]/.test(next) ? next : fallback;
}
