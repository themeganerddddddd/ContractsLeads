"use client";
import Link from "next/link";
import { useState, useEffect } from "react";
type Entry = { slug: string; name: string };
function read(key: string): Entry[] {
  try {
    return JSON.parse(sessionStorage.getItem(key) || "[]");
  } catch {
    return [];
  }
}
function save(key: string, list: Entry[]) {
  try {
    sessionStorage.setItem(key, JSON.stringify(list));
    window.dispatchEvent(new Event("fq-list"));
  } catch {}
}
function useList(key: string) {
  const [list, set] = useState<Entry[]>([]);
  useEffect(() => {
    const sync = () => set(read(key));
    sync();
    window.addEventListener("fq-list", sync);
    return () => window.removeEventListener("fq-list", sync);
  }, [key]);
  return list;
}
export function Pick({
  slug,
  name,
  visit = false,
}: {
  slug: string;
  name: string;
  visit?: boolean;
}) {
  const list = useList("compare");
  useEffect(() => {
    if (visit)
      save(
        "recent",
        [
          { slug, name },
          ...read("recent").filter((x) => x.slug !== slug),
        ].slice(0, 8),
      );
  }, [slug, name, visit]);
  const on = list.some((x) => x.slug === slug);
  return (
    <button
      className="fd-btn"
      aria-pressed={on}
      disabled={!on && list.length >= 5}
      onClick={() =>
        save(
          "compare",
          on ? list.filter((x) => x.slug !== slug) : [...list, { slug, name }],
        )
      }
    >
      {on ? "✓ Selected" : "+ Compare"}
    </button>
  );
}
export function Tray() {
  const list = useList("compare");
  if (!list.length) return null;
  return (
    <div className="fd-tray">
      <Link
        href={
          "/compare?firms=" +
          list.map((x) => encodeURIComponent(x.slug)).join(",")
        }
      >
        Compare {list.length} of 5 →
      </Link>
      {list.map((x) => (
        <button
          key={x.slug}
          aria-label={"Remove "+x.name+" from comparison"}
          title={"Remove "+x.name}
          className="fd-btn"
          onClick={() =>
            save(
              "compare",
              list.filter((i) => i.slug !== x.slug),
            )
          }
        >
          {x.name} ×
        </button>
      ))}
      <button className="fd-btn" onClick={() => save("compare", [])}>
        Clear
      </button>
    </div>
  );
}
export function Recent() {
  const list = useList("recent");
  if (!list.length) return null;
  return (
    <div className="fd-tools">
      <strong>Recently viewed</strong>
      {list.slice(0, 4).map((x) => (
        <Link key={x.slug} href={"/company/" + x.slug}>
          {x.name}
        </Link>
      ))}
      <button className="fd-btn" onClick={() => save("recent", [])}>
        Clear
      </button>
    </div>
  );
}
export function Print() {
  return (
    <button type="button" className="fd-btn" onClick={() => window.print()}>
      Print / Save PDF
    </button>
  );
}

type Group = { key: string; items: Entry[] };
function groups(): Group[] {
  try {
    const items = JSON.parse(localStorage.getItem("fq-comparisons") || "[]");
    return Array.isArray(items)
      ? items
          .filter(
            (g) =>
              Array.isArray(g?.items) &&
              g.items.length &&
              g.items.length <= 5 &&
              g.items.every(
                (e: Entry) =>
                  typeof e?.name === "string" && /^[\w-]+$/.test(e.slug),
              ) &&
              g.key === g.items.map((e: Entry) => e.slug).join(","),
          )
          .slice(0, 12)
      : [];
  } catch {
    return [];
  }
}
export function SavedGroups({ items }: { items?: Entry[] }) {
  const [saved, set] = useState<Group[]>([]);
  const [message, note] = useState("");
  useEffect(() => {
    const sync = () => set(groups());
    sync();
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, []);
  function update(next: Group[]) {
    try {
      localStorage.setItem("fq-comparisons", JSON.stringify(next));
      set(next);
      note("");
    } catch {
      note("This browser has disabled saving.");
    }
  }
  if (items) {
    const key = items.map((e) => e.slug).join(",");
    const present = saved.some((g) => g.key === key);
    return (
      <>
        <button
          type="button"
          className="fd-btn"
          aria-pressed={present}
          onClick={() => {
            const rest = groups().filter((g) => g.key !== key);
            if (!present && rest.length >= 12)
              return note(
                "Remove a saved group in your workspace to save another.",
              );
            update(present ? rest : [{ key, items }, ...rest]);
          }}
        >
          {present ? "✓ Saved on this device" : "Save comparison"}
        </button>
        {present && <Link href="/workspace">View saved comparisons →</Link>}
        <small role="status">{message}</small>
      </>
    );
  }
  return saved.length ? (
    <section className="fd-section">
      <strong>Saved comparisons on this device</strong>
      {saved.map((g) => (
        <div className="fd-feed" key={g.key}>
          <Link
            href={"/compare?firms=" + g.key}
            onClick={() => save("compare", g.items)}
          >
            {g.items.map((e) => e.name).join(" · ")}
          </Link>
          <button
            className="fd-btn"
            onClick={() => update(groups().filter((x) => x.key !== g.key))}
          >
            Remove
          </button>
        </div>
      ))}
      <small role="status">{message}</small>
    </section>
  ) : null;
}
