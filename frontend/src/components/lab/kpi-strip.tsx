"use client";

import { ArrowDownRight, ArrowUpRight, Info, Minus } from "lucide-react";

import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { Forecast, Kpis, Locale } from "@/lib/api/types";
import { dateLabel, monthLabel, moneyShort, num, pct, pp, signed } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";

type Trend = { text: string; direction: "up" | "down" | "flat"; good: boolean | null };

function Sparkline({ values, label }: { values: number[]; label: string }) {
  if (values.length < 2) return null;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const points = values.map((v, i) => `${(i / (values.length - 1)) * 100},${28 - ((v - min) / span) * 24}`).join(" ");
  return (
    <svg viewBox="0 0 100 30" preserveAspectRatio="none" className="h-8 w-full" role="img" aria-label={label}>
      <polyline points={points} fill="none" stroke="var(--ink-3)" strokeWidth="1.5" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
    </svg>
  );
}

function KpiCard({ label, help, value, period, trend, compare, accent, children }: { label: string; help: string; value: string; period: string; trend?: Trend; compare?: string; accent?: boolean; children?: React.ReactNode }) {
  const { t } = useI18n();
  const Icon = trend?.direction === "up" ? ArrowUpRight : trend?.direction === "down" ? ArrowDownRight : Minus;
  return (
    <div className={cn("grid content-start gap-1 rounded-2xl border p-4 transition-colors", accent ? "border-brand/50 bg-brand-soft" : "border-line bg-surface hover:border-ink-3/60")}>
      <div className="-my-1.5 flex items-center justify-between gap-2">
        <p className="text-sm font-semibold text-ink-2">{label}</p>
        <Tooltip>
          <TooltipTrigger asChild>
            <button type="button" aria-label={t("kpi.about", { label })} className="-mr-2 grid size-9 shrink-0 place-items-center rounded-full text-ink-3 transition-colors hover:bg-surface-2 hover:text-ink">
              <Info aria-hidden className="size-4" />
            </button>
          </TooltipTrigger>
          <TooltipContent side="top">{help}</TooltipContent>
        </Tooltip>
      </div>
      <p className="num text-[28px] font-bold leading-tight tracking-tight text-ink">{value}</p>
      <p className={cn("text-xs", accent ? "text-ink-2" : "text-ink-3")}>{period}</p>
      {trend && (
        <p className={cn("num flex items-center gap-1 text-sm font-semibold", trend.good === true && "text-brand", trend.good === false && "text-risk", trend.good === null && "text-ink-2")}>
          <Icon aria-hidden className="size-4" />
          {trend.text}
          {compare && <span className="font-normal text-ink-3">{compare}</span>}
        </p>
      )}
      {children}
    </div>
  );
}

function change(now: number, before: number, l: Locale): string {
  const delta = now - before;
  const rel = before ? delta / before : 0;
  return `${signed(delta, l)} (${pct(rel, l)})`;
}

export function KpiStrip({ kpis, forecast, analysisDate }: { kpis: Kpis; forecast: Forecast | null; analysisDate: string }) {
  const { t, locale } = useI18n();
  const activeDelta = kpis.active_customers - kpis.active_customers_prev;
  const churnDelta =
    kpis.monthly_churn_rate !== null && kpis.monthly_churn_rate_prev !== null ? kpis.monthly_churn_rate - kpis.monthly_churn_rate_prev : null;
  const riskDelta = kpis.mrr_at_risk - kpis.mrr_lost_last_month;
  return (
    <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 lg:grid-cols-4">
      <KpiCard
        label={t("kpi.active")}
        help={t("kpi.activeHelp")}
        value={num(kpis.active_customers, locale)}
        period={t("kpi.now", { date: dateLabel(analysisDate, locale) })}
        trend={{ text: change(kpis.active_customers, kpis.active_customers_prev, locale), direction: activeDelta > 0 ? "up" : activeDelta < 0 ? "down" : "flat", good: activeDelta === 0 ? null : activeDelta > 0 }}
        compare={` ${t("kpi.vsMonthAgo")}`}
      >
        {forecast && <Sparkline values={forecast.history.map((h) => h.active)} label={t("kpi.sparkline")} />}
      </KpiCard>
      <KpiCard
        label={t("kpi.churn")}
        help={t("kpi.churnHelp")}
        value={pct(kpis.monthly_churn_rate, locale)}
        period={monthLabel(kpis.period, locale)}
        trend={
          churnDelta === null
            ? undefined
            : { text: pp(churnDelta, locale), direction: churnDelta > 0 ? "up" : churnDelta < 0 ? "down" : "flat", good: churnDelta === 0 ? null : churnDelta < 0 }
        }
        compare={` ${t("kpi.vsPrev", { month: monthLabel(kpis.prev_period, locale) })}`}
      />
      <KpiCard
        label={t("kpi.median")}
        help={t("kpi.medianHelp")}
        value={kpis.median_lifetime_months !== null ? t("kpi.months", { n: kpis.median_lifetime_months }) : t("kpi.notReached")}
        period={kpis.median_lifetime_months !== null ? t("kpi.allCohorts") : t("kpi.notReachedNote")}
      />
      <KpiCard
        accent
        label={t("kpi.atRisk")}
        help={t("kpi.atRiskHelp")}
        value={moneyShort(kpis.mrr_at_risk, locale)}
        period={t("kpi.ofMrr", { mrr: moneyShort(kpis.mrr, locale) })}
        trend={{ text: t("kpi.lostLast", { amount: moneyShort(kpis.mrr_lost_last_month, locale) }), direction: riskDelta > 0 ? "up" : riskDelta < 0 ? "down" : "flat", good: null }}
      />
    </div>
  );
}
