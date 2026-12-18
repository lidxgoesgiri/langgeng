"use client";

import { TriangleAlert, X } from "lucide-react";
import { useState } from "react";

import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { Cohort, Finding } from "@/lib/api/types";
import { monthLabel, num, pct } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";

const THRESHOLDS = [0.2, 0.35, 0.5, 0.65, 0.8, 0.9];
const MAX_MONTHS = 24;

export function heatBin(s: number): number {
  let b = 0;
  while (b < THRESHOLDS.length && s >= THRESHOLDS[b]) b++;
  return b;
}

export function CohortHeatmap({
  cohorts,
  finding,
  highlight,
  onHighlight,
}: {
  cohorts: Cohort[];
  finding: Finding;
  highlight: string | null;
  onHighlight: (cohort: string) => void;
}) {
  const { t, locale } = useI18n();
  const [cell, setCell] = useState<{ cohort: string; month: number } | null>(null);
  // Crosshair: the hovered or focused cell lights up its cohort row label and month column header.
  const [hover, setHover] = useState<{ cohort: string; month: number } | null>(null);
  const months = Math.min(MAX_MONTHS, Math.max(0, ...cohorts.map((c) => c.curve.length - 1)));
  const cols = Array.from({ length: months + 1 }, (_, m) => m);
  const isWorst = (cohort: string, m: number) =>
    finding.type === "cohort_spike" ? finding.cohort === cohort && finding.month === m : false;
  const selected = cell && cohorts.find((c) => c.cohort === cell.cohort)?.curve[cell.month];
  return (
    <div className="grid gap-3">
      <div className="overflow-x-auto rounded-lg border border-line" role="region" tabIndex={0} aria-label={t("heat.sub")}>
        <table className="w-full border-collapse text-xs" onMouseLeave={() => setHover(null)} onBlur={() => setHover(null)}>
          <caption className="sr-only">{t("heat.sub")}</caption>
          <thead>
            <tr className="bg-surface-2 text-ink-2">
              <th scope="col" className="sticky left-0 z-10 bg-surface-2 px-2 py-2 text-left font-semibold">
                {t("heat.cohort")}
              </th>
              <th scope="col" className="px-2 py-2 text-right font-semibold">
                {t("heat.n")}
              </th>
              {cols.map((m) => (
                <th
                  key={m}
                  scope="col"
                  className={cn(
                    "min-w-10 px-1 py-2 text-center font-semibold transition-colors",
                    finding.type === "age_spike" && finding.month === m && "text-risk underline decoration-2",
                    hover?.month === m && "bg-brand-soft text-ink",
                  )}
                >
                  {t("heat.month", { m })}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {cohorts.map((c) => (
              <tr key={c.cohort} className={cn(highlight === c.cohort && "outline-2 -outline-offset-2 outline-brand")}>
                <th scope="row" className="sticky left-0 z-10 bg-surface p-0 text-left font-normal">
                  <button
                    type="button"
                    onClick={() => onHighlight(c.cohort)}
                    aria-pressed={highlight === c.cohort}
                    className={cn(
                      "min-h-10 w-full whitespace-nowrap px-2 text-left transition-colors hover:bg-surface-2",
                      hover?.cohort === c.cohort && "bg-brand-soft",
                      highlight === c.cohort && "font-bold text-brand",
                    )}
                  >
                    {monthLabel(c.cohort, locale)}
                  </button>
                </th>
                <td className="num px-2 text-right text-ink-2">
                  {num(c.customers, locale)}
                  {c.small && (
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <span role="img" tabIndex={0} aria-label={t("heat.small")} className="ml-1 cursor-help rounded-sm text-risk">
                          *
                        </span>
                      </TooltipTrigger>
                      <TooltipContent>{t("heat.small")}</TooltipContent>
                    </Tooltip>
                  )}
                </td>
                {cols.map((m) => {
                  const p = c.curve[m];
                  if (!p) return <td key={m} />;
                  const b = heatBin(p.survival);
                  const worst = isWorst(c.cohort, m);
                  const label = t("heat.cellLabel", { cohort: monthLabel(c.cohort, locale), month: m, survival: pct(p.survival, locale) });
                  return (
                    <td key={m} className="p-0.5">
                      <button
                        type="button"
                        onClick={() => setCell({ cohort: c.cohort, month: m })}
                        onMouseEnter={() => setHover({ cohort: c.cohort, month: m })}
                        onFocus={() => setHover({ cohort: c.cohort, month: m })}
                        aria-label={worst ? `${label} · ${t("heat.worst")}` : label}
                        className={cn(
                          "num relative h-9 w-full min-w-9 rounded-[5px] text-[11px] font-semibold transition-shadow hover:ring-2 hover:ring-ink/40",
                          worst && "ring-2 ring-risk ring-offset-1 ring-offset-surface",
                          cell?.cohort === c.cohort && cell.month === m && "ring-2 ring-ink ring-offset-1 ring-offset-surface",
                        )}
                        style={{ background: `var(--heat-${b})`, color: `var(--heat-ink-${b})` }}
                      >
                        {Math.round(p.survival * 100)}
                        {worst && <TriangleAlert aria-hidden className="absolute -right-1 -top-1 size-3.5 fill-surface text-risk" />}
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-ink-3">
        <span className="flex items-center gap-1.5" aria-hidden>
          {t("heat.legendLow")}
          {Array.from({ length: 7 }, (_, b) => (
            <span key={b} className="inline-block h-3 w-5 rounded-sm" style={{ background: `var(--heat-${b})` }} />
          ))}
          {t("heat.legendHigh")}
        </span>
        {finding.type === "cohort_spike" && (
          <span className="flex items-center gap-1">
            <TriangleAlert aria-hidden className="size-3.5 text-risk" />
            {t("heat.worst")}
          </span>
        )}
        {cohorts.some((c) => c.small) && <span>* {t("heat.small")}</span>}
      </div>
      {cell && selected && (
        <div
          key={`${cell.cohort}-${cell.month}`}
          className="flex animate-in items-start justify-between gap-3 rounded-lg border border-line bg-surface-2 px-3 py-2 text-sm duration-200 fade-in-0 slide-in-from-bottom-1"
          role="status"
        >
          <p>
            <span className="font-semibold">{t("heat.detailTitle", { cohort: monthLabel(cell.cohort, locale), month: cell.month })}</span>
            <br />
            <span className="num text-ink-2">
              {t("heat.detail", {
                survival: pct(selected.survival, locale),
                churned: num(selected.churned, locale),
                atRisk: num(selected.at_risk, locale),
                hazard: pct(selected.hazard, locale),
                lo: pct(selected.ci_low, locale, 0),
                hi: pct(selected.ci_high, locale, 0),
              })}
            </span>
          </p>
          <button type="button" onClick={() => setCell(null)} aria-label={t("heat.close")} className="grid size-11 shrink-0 place-items-center rounded-lg hover:bg-surface">
            <X className="size-4" />
          </button>
        </div>
      )}
    </div>
  );
}
