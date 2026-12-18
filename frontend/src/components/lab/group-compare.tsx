"use client";

import { useState } from "react";
import { CartesianGrid, Line, LineChart, Tooltip, XAxis, YAxis } from "recharts";

import { ChartCard, LegendItem } from "@/components/results/chart-card";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import type { LogRankGroup, Survival } from "@/lib/api/types";
import { num, pct } from "@/lib/format";
import { useI18n, type MessageKey } from "@/lib/i18n";

const SIGNIFICANT = 0.05;
const MAX_MONTHS = 24;
const OTHERS = ["var(--brand)", "var(--muted-series)", "var(--ink-2)", "var(--ink-3)"];

const ratio = (g: LogRankGroup) => (g.expected > 0 ? g.observed / g.expected : 0);

/** Kaplan–Meier curves per plan or segment, with the log-rank test that asks whether they differ. */
export function GroupCompareCard({ survival }: { survival: Survival }) {
  const { t, locale } = useI18n();
  const [pick, setPick] = useState<"plan" | "segment">("plan");
  const available = (["plan", "segment"] as const).filter((by) => survival.log_rank?.[by]);
  const by = available.includes(pick) ? pick : available[0];
  const r = by ? survival.log_rank?.[by] : null;
  if (!by || !r) return null;
  const differ = r.p_value < SIGNIFICANT / available.length;
  const worst = r.groups.reduce((a, g) => (ratio(g) > ratio(a) ? g : a));
  let other = 0;
  const color = (g: LogRankGroup) => (differ && g === worst ? "var(--risk)" : OTHERS[other++ % OTHERS.length]);
  const colors = new Map(r.groups.map((g) => [g.name, color(g)]));
  const months = Math.min(MAX_MONTHS, Math.max(...r.groups.map((g) => g.curve.length - 1)));
  const rows = Array.from({ length: months + 1 }, (_, m) => ({
    m,
    ...Object.fromEntries(r.groups.map((g) => [g.name, g.curve[m]?.survival ?? null])),
  }));
  const vars = { name: worst.name, ratio: num(ratio(worst), locale, 1) };
  const stats = { by: t(`cmp.by.${by}`), chi2: num(r.chi2, locale, 1), df: r.df, p: r.p_value.toPrecision(2) };
  return (
    <ChartCard
      id="compare"
      title={t(`cmp.${by}.${differ ? "differ" : "same"}` as MessageKey, vars)}
      subtitle={t("cmp.sub", stats)}
      alt={t("cmp.alt", { ...vars, by: stats.by })}
      summary={t("cmp.summary")}
      legend={
        <div className="grid gap-2">
          {available.length > 1 && (
            <ToggleGroup
              type="single"
              spacing={1}
              value={by}
              onValueChange={(v) => v && setPick(v as "plan" | "segment")}
              aria-label={t("cmp.switch")}
              className="w-fit rounded-xl bg-surface-2 p-1"
            >
              {available.map((b) => (
                <ToggleGroupItem key={b} value={b}>
                  {t(`cmp.tab.${b}`)}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          )}
          <p className="text-sm text-ink-2 [overflow-wrap:anywhere]">
            {t("cmp.note", { alpha: num(SIGNIFICANT / available.length, locale, 3) })}
            {r.left_out.length > 0 && " " + t("cmp.excluded", { groups: r.left_out.join(", ") })}
          </p>
          <div className="flex flex-wrap gap-x-4 gap-y-1">
            {r.groups.map((g) => (
              <LegendItem key={g.name} color={colors.get(g.name)!} label={`${g.name} (n = ${num(g.customers, locale)})`} />
            ))}
          </div>
        </div>
      }
      table={{
        caption: t("cmp.sub", stats),
        filename: `langgeng-logrank-${by}.csv`,
        columns: [
          { key: "group", label: t("cmp.group") },
          { key: "customers", label: t("cmp.customers"), numeric: true },
          { key: "observed", label: t("cmp.observed"), numeric: true },
          { key: "expected", label: t("cmp.expected"), numeric: true },
          { key: "ratio", label: "O/E", numeric: true },
          { key: "median", label: t("cmp.median"), numeric: true },
        ],
        rows: r.groups.map((g) => ({
          group: { value: g.name, display: g.name },
          customers: { value: g.customers, display: num(g.customers, locale) },
          observed: { value: g.observed, display: num(g.observed, locale) },
          expected: { value: g.expected, display: num(g.expected, locale, 1) },
          ratio: { value: ratio(g), display: num(ratio(g), locale, 2) },
          median: { value: g.median_lifetime_months, display: g.median_lifetime_months === null ? "–" : `${g.median_lifetime_months} ${t("sim.months")}` },
        })),
      }}
    >
      <div style={{ height: 240 }} className="w-full">
        <LineChart responsive style={{ width: "100%", height: "100%" }} data={rows} margin={{ top: 8, right: 16, bottom: 4, left: 0 }}>
          <CartesianGrid stroke="var(--hairline)" vertical={false} />
          <XAxis dataKey="m" tick={{ fill: "var(--ink-3)", fontSize: 11 }} stroke="var(--line)" tickLine={false} interval="preserveStartEnd" minTickGap={16} />
          <YAxis domain={[0, 1]} tickFormatter={(v: number) => pct(v, locale, 0)} tick={{ fill: "var(--ink-3)", fontSize: 11 }} stroke="var(--line)" tickLine={false} width={44} />
          {r.groups.map((g) => (
            <Line
              key={g.name}
              dataKey={g.name}
              type="stepAfter"
              stroke={colors.get(g.name)}
              strokeWidth={differ && g === worst ? 2.75 : 2}
              dot={false}
              connectNulls={false}
              isAnimationActive={false}
            />
          ))}
          <Tooltip
            formatter={(v) => pct(Number(v), locale)}
            labelFormatter={(m) => t("cmp.month", { m: String(m) })}
            contentStyle={{ background: "var(--surface)", border: "1px solid var(--line)", borderRadius: 8, fontSize: 13 }}
            cursor={{ stroke: "var(--ink-3)", strokeWidth: 1 }}
          />
        </LineChart>
      </div>
    </ChartCard>
  );
}
