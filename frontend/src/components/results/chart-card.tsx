"use client";

import { Table2 } from "lucide-react";
import { useId, useState, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";

import { DataTable, type Column, type Row } from "./data-table";

type Props = {
  id?: string;
  title: string;
  subtitle: string;
  alt: string;
  summary: string;
  legend?: ReactNode;
  table?: { caption: string; columns: Column[]; rows: Row[]; filename: string };
  aside?: ReactNode;
  className?: string;
  children: ReactNode;
};

/** One chart, one question: active title, statistical subtitle, text summary, data table. */
export function ChartCard({ id, title, subtitle, alt, summary, legend, table, aside, className, children }: Props) {
  const { t } = useI18n();
  const [showData, setShowData] = useState(false);
  const titleId = useId();
  return (
    <section id={id} aria-labelledby={titleId} className={cn("rounded-2xl border border-line bg-surface p-4 sm:p-5", className)}>
      <header className="mb-3 grid gap-1">
        <h2 id={titleId} className="text-lg font-semibold leading-snug text-ink text-balance">
          {title}
        </h2>
        <p className="text-sm text-ink-3">{subtitle}</p>
      </header>
      {legend && <div className="mb-2">{legend}</div>}
      <figure className="m-0">
        {/* group, not img: charts and the heatmap contain focusable controls */}
        <div role="group" aria-label={alt}>
          {children}
        </div>
        <figcaption className="mt-3 text-sm text-ink-2">
          <span className="font-semibold">{t("chart.summary")}: </span>
          {summary}
        </figcaption>
      </figure>
      {aside}
      {table && (
        <div className="mt-3 grid gap-3">
          <div>
            <Button variant="ghost" aria-expanded={showData} onClick={() => setShowData((s) => !s)} className="-ml-2">
              <Table2 />
              {showData ? t("chart.hideData") : t("chart.viewData")}
            </Button>
          </div>
          {showData && <DataTable {...table} />}
        </div>
      )}
    </section>
  );
}

export function LegendItem({ color, label, dashed, band }: { color: string; label: string; dashed?: boolean; band?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2 text-sm text-ink-2">
      {band ? (
        <span aria-hidden className="h-3 w-5 rounded-sm" style={{ background: color }} />
      ) : (
        <svg aria-hidden width="22" height="8">
          <line x1="1" y1="4" x2="21" y2="4" stroke={color} strokeWidth="2.5" strokeDasharray={dashed ? "5 3" : undefined} strokeLinecap="round" />
        </svg>
      )}
      {label}
    </span>
  );
}
