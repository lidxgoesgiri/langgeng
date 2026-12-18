"use client";

import { ArrowDownUp } from "lucide-react";
import { useMemo, useState } from "react";

import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n";
import { downloadText, toCsv } from "@/lib/utils";

export type Column = { key: string; label: string; numeric?: boolean };
export type Row = Record<string, { value: string | number | null; display: string }>;

/** Companion table for a chart: caption, right-aligned numbers, sortable, downloadable. */
export function DataTable({ caption, columns, rows, filename }: { caption: string; columns: Column[]; rows: Row[]; filename: string }) {
  const { t } = useI18n();
  const [sort, setSort] = useState<{ key: string; dir: 1 | -1 } | null>(null);
  const sorted = useMemo(() => {
    if (!sort) return rows;
    return [...rows].sort((a, b) => {
      const x = a[sort.key]?.value ?? "";
      const y = b[sort.key]?.value ?? "";
      return (x < y ? -1 : x > y ? 1 : 0) * sort.dir;
    });
  }, [rows, sort]);
  const download = () =>
    downloadText(
      filename,
      toCsv(
        columns.map((c) => c.key),
        rows.map((r) => columns.map((c) => r[c.key]?.value ?? null)),
      ),
      "text/csv",
    );
  return (
    <div className="grid gap-2">
      <div className="max-h-96 overflow-auto rounded-lg border border-line" tabIndex={0} role="region" aria-label={caption}>
        <table className="w-full border-collapse text-sm">
          <caption className="sr-only">{caption}</caption>
          <thead className="sticky top-0 bg-surface-2">
            <tr>
              {columns.map((c) => (
                <th
                  key={c.key}
                  scope="col"
                  aria-sort={sort?.key === c.key ? (sort.dir === 1 ? "ascending" : "descending") : "none"}
                  className={c.numeric ? "text-right" : "text-left"}
                >
                  <button
                    type="button"
                    onClick={() => setSort((s) => ({ key: c.key, dir: s?.key === c.key && s.dir === 1 ? -1 : 1 }))}
                    aria-label={t("chart.sortBy", { col: c.label })}
                    className={`inline-flex min-h-11 w-full items-center gap-1 px-3 font-semibold text-ink-2 transition-colors duration-150 hover:text-ink ${c.numeric ? "justify-end" : ""}`}
                  >
                    {c.label}
                    <ArrowDownUp className="size-3.5 text-ink-3" aria-hidden />
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {sorted.map((r, i) => (
              <tr key={i} className="border-t border-hairline">
                {columns.map((c) => (
                  <td key={c.key} className={`h-12 px-3 ${c.numeric ? "num text-right" : ""}`}>
                    {r[c.key]?.display ?? "–"}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div>
        <Button variant="outline" onClick={download}>
          {t("chart.download")}
        </Button>
      </div>
    </div>
  );
}
