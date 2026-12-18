"use client";

import { Area, CartesianGrid, ComposedChart, Line, Tooltip, XAxis, YAxis } from "recharts";

import type { Locale } from "@/lib/api/types";
import type { SimMonth } from "@/lib/engine/simulate";
import { addMonthsKey, monthLabel, num, signed } from "@/lib/format";
import { useI18n } from "@/lib/i18n";

type Row = { label: string; base: number; scen: number; band: [number, number] };

function ScenarioTooltip({ active, payload, locale, t }: { active?: boolean; payload?: { payload: Row }[]; locale: Locale; t: ReturnType<typeof useI18n>["t"] }) {
  const row = payload?.[0]?.payload;
  if (!active || !row) return null;
  return (
    <div className="rounded-lg border border-line bg-surface px-3 py-2 text-sm shadow-lg">
      <p className="font-semibold">{monthLabel(row.label, locale)}</p>
      <dl className="num mt-1 grid grid-cols-[auto_auto] gap-x-4 text-ink-2">
        <dt>{t("sim.scenario")}</dt>
        <dd className="text-right font-semibold text-ink">{num(row.scen, locale)}</dd>
        <dt>{t("sim.baseline")}</dt>
        <dd className="text-right">{num(row.base, locale)}</dd>
        <dt>{t("sim.saved")}</dt>
        <dd className="text-right">{signed(row.scen - row.base, locale)}</dd>
      </dl>
    </div>
  );
}

export function ScenarioChart({ months, startMonth, startActive, height = 220 }: { months: SimMonth[]; startMonth: string; startActive: number; height?: number }) {
  const { t, locale } = useI18n();
  const rows: Row[] = [
    { label: addMonthsKey(startMonth, -1), base: startActive, scen: startActive, band: [startActive, startActive] },
    ...months.map((m) => ({
      label: addMonthsKey(startMonth, m.month - 1),
      base: m.active_baseline,
      scen: m.active_scenario,
      band: [Math.min(m.active_baseline, m.active_scenario), Math.max(m.active_baseline, m.active_scenario)] as [number, number],
    })),
  ];
  const worse = months[months.length - 1].customers_saved < 0;
  return (
    <div style={{ height }} className="w-full">
      <ComposedChart responsive style={{ width: "100%", height: "100%" }} data={rows} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
        <CartesianGrid stroke="var(--hairline)" vertical={false} />
        <XAxis
          dataKey="label"
          tickFormatter={(k: string) => monthLabel(k, locale).split(" ")[0]}
          tick={{ fill: "var(--ink-3)", fontSize: 11 }}
          stroke="var(--line)"
          tickLine={false}
          interval="preserveStartEnd"
          minTickGap={12}
        />
        <YAxis
          domain={["auto", "auto"]}
          tickFormatter={(v: number) => num(v, locale)}
          tick={{ fill: "var(--ink-3)", fontSize: 11 }}
          stroke="var(--line)"
          tickLine={false}
          width={52}
        />
        <Area dataKey="band" stroke="none" fill={worse ? "var(--risk)" : "var(--brand)"} fillOpacity={0.22} isAnimationActive={false} activeDot={false} />
        <Line dataKey="base" stroke="var(--muted-series)" strokeWidth={2} dot={false} isAnimationActive={false} />
        <Line
          dataKey="scen"
          stroke={worse ? "var(--risk)" : "var(--brand)"}
          strokeWidth={2.75}
          dot={false}
          activeDot={{ r: 4, fill: worse ? "var(--risk)" : "var(--brand)", stroke: "var(--surface)", strokeWidth: 2 }}
          isAnimationActive={false}
        />
        <Tooltip content={<ScenarioTooltip locale={locale} t={t} />} cursor={{ stroke: "var(--ink-3)", strokeWidth: 1 }} />
      </ComposedChart>
    </div>
  );
}
