"use client";

import { useReducedMotion } from "motion/react";
import { useEffect, useState } from "react";
import { Area, CartesianGrid, ComposedChart, Label, Line, ReferenceLine, Tooltip, XAxis, YAxis } from "recharts";

import type { Forecast, Locale } from "@/lib/api/types";
import { monthLabel, num } from "@/lib/format";
import { useI18n } from "@/lib/i18n";

type Row = {
  month: string;
  actual?: number;
  expected?: number;
  b95?: [number, number];
  b80?: [number, number];
  b50?: [number, number];
};

export function forecastRows(f: Forecast): Row[] {
  const hist: Row[] = f.history.map((h) => ({ month: h.month, actual: h.active }));
  const last = hist[hist.length - 1];
  if (last?.actual !== undefined) {
    const a = last.actual;
    Object.assign(last, { expected: a, b95: [a, a], b80: [a, a], b50: [a, a] });
  }
  return [
    ...hist,
    ...f.forecast.map((p) => ({
      month: p.month,
      expected: p.active.expected,
      b95: [p.active.p2_5, p.active.p97_5] as [number, number],
      b80: [p.active.p10, p.active.p90] as [number, number],
      b50: [p.active.p25, p.active.p75] as [number, number],
    })),
  ];
}

const short = (key: string, l: Locale) => {
  const [m, y] = monthLabel(key, l).split(" ");
  return `${m} ${y.slice(2)}`;
};

function ForecastTooltip({ active, payload, locale, t }: { active?: boolean; payload?: { payload: Row }[]; locale: Locale; t: ReturnType<typeof useI18n>["t"] }) {
  const row = payload?.[0]?.payload;
  if (!active || !row) return null;
  return (
    <div className="rounded-lg border border-line bg-surface px-3 py-2 text-sm shadow-lg">
      <p className="font-semibold">{monthLabel(row.month, locale)}</p>
      <dl className="num mt-1 grid grid-cols-[auto_auto] gap-x-4 text-ink-2">
        {row.actual !== undefined ? (
          <>
            <dt>{t("fc.history")}</dt>
            <dd className="text-right font-semibold text-ink">{num(row.actual, locale)}</dd>
          </>
        ) : (
          <>
            <dt>{t("fc.expected")}</dt>
            <dd className="text-right font-semibold text-ink">{num(row.expected ?? 0, locale)}</dd>
            <dt>{t("fc.band", { p: 80 })}</dt>
            <dd className="text-right">
              {num(row.b80?.[0] ?? 0, locale)}–{num(row.b80?.[1] ?? 0, locale)}
            </dd>
            <dt>{t("fc.band", { p: 95 })}</dt>
            <dd className="text-right">
              {num(row.b95?.[0] ?? 0, locale)}–{num(row.b95?.[1] ?? 0, locale)}
            </dd>
          </>
        )}
      </dl>
    </div>
  );
}

export function ForecastChart({ forecast, height = 300 }: { forecast: Forecast; height?: number }) {
  // A new dataset or segment morphs the bands and lines for 400 ms; the first paint stays still.
  const reduce = useReducedMotion();
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    // Wait past Recharts' zero-length first animation, or the longer duration would replay the draw.
    const id = setTimeout(() => setSettled(true), 250);
    return () => clearTimeout(id);
  }, []);
  const morph = { isAnimationActive: !reduce, animationDuration: settled ? 400 : 0, animationEasing: "cubic-bezier(0.22, 1, 0.36, 1)" } as const;
  const { t, locale } = useI18n();
  const rows = forecastRows(forecast);
  const today = forecast.history[forecast.history.length - 1]?.month;
  return (
    <div style={{ height }} className="w-full">
      <ComposedChart responsive style={{ width: "100%", height: "100%" }} data={rows} margin={{ top: 16, right: 16, bottom: 4, left: 0 }}>
        <CartesianGrid stroke="var(--hairline)" vertical={false} />
        <XAxis
          dataKey="month"
          tickFormatter={(k: string) => short(k, locale)}
          tick={{ fill: "var(--ink-3)", fontSize: 12 }}
          stroke="var(--line)"
          tickLine={false}
          interval="preserveStartEnd"
          minTickGap={16}
        />
        <YAxis
          domain={["auto", "auto"]}
          tickFormatter={(v: number) => num(v, locale)}
          tick={{ fill: "var(--ink-3)", fontSize: 12 }}
          stroke="var(--line)"
          tickLine={false}
          width={56}
        />
        <Area dataKey="b95" stroke="none" fill="var(--band-95)" fillOpacity={1} {...morph} activeDot={false} />
        <Area dataKey="b80" stroke="none" fill="var(--band-80)" fillOpacity={1} {...morph} activeDot={false} />
        <Area dataKey="b50" stroke="none" fill="var(--band-50)" fillOpacity={1} {...morph} activeDot={false} />
        <Line dataKey="actual" stroke="var(--ink)" strokeWidth={2} dot={false} {...morph} connectNulls={false} />
        <Line
          dataKey="expected"
          stroke="var(--brand)"
          strokeWidth={2.5}
          strokeDasharray="6 4"
          dot={false}
          activeDot={{ r: 5, fill: "var(--brand)", stroke: "var(--surface)", strokeWidth: 2 }}
          {...morph}
        />
        {today && (
          <ReferenceLine x={today} stroke="var(--ink-3)" strokeWidth={1}>
            <Label value={t("fc.today")} position="insideTopLeft" fill="var(--ink-2)" fontSize={12} fontWeight={600} />
          </ReferenceLine>
        )}
        <Tooltip content={<ForecastTooltip locale={locale} t={t} />} cursor={{ stroke: "var(--ink-3)", strokeWidth: 1 }} />
      </ComposedChart>
    </div>
  );
}
