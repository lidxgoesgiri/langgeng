"use client";

import { CartesianGrid, ComposedChart, Area, Label, Line, ReferenceDot, ReferenceLine, Tooltip, XAxis, YAxis } from "recharts";

import type { Cohort, Finding, Locale } from "@/lib/api/types";
import { monthLabel, num, pct } from "@/lib/format";
import { useI18n } from "@/lib/i18n";

const MAX_MONTHS = 24;

export function survivalRows(cohorts: Cohort[], highlight: Cohort | undefined) {
  const max = Math.min(MAX_MONTHS, Math.max(0, ...cohorts.map((c) => c.curve.length - 1)));
  return Array.from({ length: max + 1 }, (_, m) => {
    const row: Record<string, number | [number, number] | null> = { month: m };
    for (const c of cohorts) row[c.cohort] = c.curve[m]?.survival ?? null;
    const p = highlight?.curve[m];
    row.band = p ? [p.ci_low, p.ci_high] : null;
    return row;
  });
}

type TooltipProps = { active?: boolean; label?: number | string; cohort?: Cohort; locale: Locale; t: ReturnType<typeof useI18n>["t"] };

function SurvivalTooltip({ active, label, cohort, locale, t }: TooltipProps) {
  const m = typeof label === "number" ? label : Number(label);
  const p = cohort?.curve[m];
  if (!active || !p || !cohort) return null;
  return (
    <div className="rounded-lg border border-line bg-surface px-3 py-2 text-sm shadow-lg">
      <p className="font-semibold">
        {monthLabel(cohort.cohort, locale)} · {t("heat.month", { m })}
      </p>
      <dl className="num mt-1 grid grid-cols-[auto_auto] gap-x-4 text-ink-2">
        <dt>{t("surv.tooltipSurvival")}</dt>
        <dd className="text-right font-semibold text-ink">{pct(p.survival, locale)}</dd>
        <dt>{t("surv.tooltipAtRisk")}</dt>
        <dd className="text-right">{num(p.at_risk, locale)}</dd>
        <dt>{t("surv.tooltipChurned")}</dt>
        <dd className="text-right">{num(p.churned, locale)}</dd>
        <dt>{t("surv.tooltipCi")}</dt>
        <dd className="text-right">
          {pct(p.ci_low, locale, 0)}–{pct(p.ci_high, locale, 0)}
        </dd>
      </dl>
    </div>
  );
}

export function SurvivalChart({
  cohorts,
  highlight,
  finding,
  height = 320,
  compact = false,
}: {
  cohorts: Cohort[];
  highlight: string | null;
  finding: Finding;
  height?: number;
  compact?: boolean;
}) {
  const { t, locale } = useI18n();
  const hl = cohorts.find((c) => c.cohort === highlight);
  const rows = survivalRows(cohorts, hl);
  const lastMonth = rows.length - 1;
  const hlEnd = hl ? hl.curve[Math.min(hl.curve.length - 1, lastMonth)] : undefined;
  const spikePoint =
    finding.type === "cohort_spike" && hl && finding.cohort === hl.cohort && finding.month !== null
      ? hl.curve[finding.month]
      : undefined;
  const ticks = Array.from({ length: Math.floor(lastMonth / 3) + 1 }, (_, i) => i * 3);
  return (
    <div style={{ height }} className="w-full">
      <ComposedChart
        responsive
        style={{ width: "100%", height: "100%" }}
        data={rows}
        margin={{ top: 16, right: compact ? 16 : 72, bottom: compact ? 4 : 20, left: 0 }}
      >
        <CartesianGrid stroke="var(--hairline)" vertical={false} />
        <XAxis
          dataKey="month"
          type="number"
          domain={[0, lastMonth]}
          ticks={ticks}
          tick={{ fill: "var(--ink-3)", fontSize: 12 }}
          stroke="var(--line)"
          tickLine={false}
        >
          {!compact && <Label value={t("surv.xAxis")} position="insideBottom" offset={-14} fill="var(--ink-3)" fontSize={12} />}
        </XAxis>
        <YAxis
          domain={[0, 1]}
          ticks={[0, 0.25, 0.5, 0.75, 1]}
          tickFormatter={(v: number) => pct(v, locale, 0)}
          tick={{ fill: "var(--ink-3)", fontSize: 12 }}
          stroke="var(--line)"
          tickLine={false}
          width={48}
        />
        <ReferenceLine y={0.5} stroke="var(--line)" strokeWidth={1}>
          {!compact && <Label value={t("surv.median")} position="insideTopLeft" fill="var(--ink-3)" fontSize={11} />}
        </ReferenceLine>
        {cohorts
          .filter((c) => c.cohort !== highlight)
          .map((c) => (
            <Line
              key={c.cohort}
              dataKey={c.cohort}
              type="stepAfter"
              stroke="var(--muted-series)"
              strokeWidth={1.25}
              dot={false}
              activeDot={false}
              isAnimationActive={false}
              connectNulls={false}
            />
          ))}
        {hl && (
          <Area dataKey="band" type="stepAfter" stroke="none" fill="var(--accent)" fillOpacity={0.14} isAnimationActive={false} activeDot={false} />
        )}
        {hl && (
          <Line
            dataKey={hl.cohort}
            type="stepAfter"
            stroke="var(--accent)"
            strokeWidth={2.75}
            dot={false}
            activeDot={{ r: 5, fill: "var(--accent)", stroke: "var(--surface)", strokeWidth: 2 }}
            isAnimationActive={false}
          />
        )}
        {finding.type === "age_spike" && finding.month !== null && (
          <ReferenceLine x={finding.month} stroke="var(--risk)" strokeWidth={1.5}>
            <Label
              value={t("surv.annotation", { pct: pct(finding.hazard, locale), month: finding.month })}
              position="insideTopRight"
              fill="var(--ink)"
              fontSize={12}
              fontWeight={600}
              stroke="var(--surface)"
              strokeWidth={4}
              style={{ paintOrder: "stroke" }}
            />
          </ReferenceLine>
        )}
        {spikePoint && finding.month !== null && (
          <ReferenceDot x={finding.month} y={spikePoint.survival} r={6} fill="var(--risk)" stroke="var(--surface)" strokeWidth={2}>
            <Label
              value={t("surv.annotation", { pct: pct(finding.hazard, locale), month: finding.month })}
              position="right"
              offset={10}
              fill="var(--ink)"
              fontSize={12}
              fontWeight={600}
              stroke="var(--surface)"
              strokeWidth={4}
              style={{ paintOrder: "stroke" }}
            />
          </ReferenceDot>
        )}
        {hl && hlEnd && !compact && (
          <ReferenceDot x={hlEnd.month} y={hlEnd.survival} r={0}>
            <Label value={monthLabel(hl.cohort, locale)} position="right" offset={8} fill="var(--ink)" fontSize={12} fontWeight={700} stroke="var(--surface)" strokeWidth={4} style={{ paintOrder: "stroke" }} />
          </ReferenceDot>
        )}
        {!compact && <Tooltip content={<SurvivalTooltip cohort={hl} locale={locale} t={t} />} cursor={{ stroke: "var(--ink-3)", strokeWidth: 1 }} />}
      </ComposedChart>
    </div>
  );
}
