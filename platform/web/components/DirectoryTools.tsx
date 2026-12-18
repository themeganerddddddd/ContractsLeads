"use client";
import { useState, useEffect } from "react";
export function DirectoryTools() {
  const [columns, set] = useState<string[]>([]),
    [hidden, hide] = useState<string[]>([]),
    [dense, toggle] = useState(false);
  useEffect(() => {
    const table = document.querySelector<HTMLTableElement>(".company-table");
    if (!table) return;
    const headers = Array.from(
      table.querySelectorAll<HTMLTableCellElement>("thead th"),
    );
    set(headers.map((h) => h.textContent?.replace(/ [↓↑]$/, "") || ""));
    try {
      const stored = JSON.parse(
        localStorage.getItem("fq-columns") || '["Latest Change","Locations"]',
      );
      if (Array.isArray(stored))
        hide(stored.filter((x) => typeof x === "string"));
      toggle(localStorage.getItem("fq-dense") === "1");
    } catch {}
  }, []);
  useEffect(() => {
    const table = document.querySelector<HTMLTableElement>(".company-table");
    if (!table) return;
    table.classList.toggle("fd-dense", dense);
    for (const row of Array.from(table.rows))
      Array.from(row.cells).forEach(
        (cell, i) => (cell.hidden = hidden.includes(columns[i])),
      );
  }, [hidden, columns, dense]);
  return (
    <div className="fd-tools">
      <details>
        <summary>Columns</summary>
        {columns.slice(1).map((c) => (
          <label key={c}>
            <input
              type="checkbox"
              checked={!hidden.includes(c)}
              onChange={() => {
                const next = hidden.includes(c)
                  ? hidden.filter((k) => k !== c)
                  : [...hidden, c];
                hide(next);
                try {
                  localStorage.setItem("fq-columns", JSON.stringify(next));
                } catch {}
              }}
            />
            {c}
          </label>
        ))}
      </details>
      <button
        className="fd-btn"
        aria-pressed={dense}
        onClick={() => {
          toggle(!dense);
          try {
            localStorage.setItem("fq-dense", dense ? "0" : "1");
          } catch {}
        }}
      >
        Compact rows
      </button>
    </div>
  );
}
