"use client";

import { LoaderCircle, RefreshCw, WifiOff } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo } from "react";

import { ChartCard, LegendItem } from "@/components/results/chart-card";
import { CohortHeatmap } from "@/components/results/cohort-heatmap";
import { ForecastEvidence } from "@/components/results/forecast-evidence";
import { ForecastChart } from "@/components/results/forecast-chart";
import { SurvivalChart } from "@/components/results/survival-chart";
import { Button, ButtonLink } from "@/components/ui/button";
import type { Cohort, Finding, Survival } from "@/lib/api/types";
import { isDemoId } from "@/lib/demo";
import { dateLabel, monthLabel, num, pct } from "@/lib/format";
import { sourceLabel, useI18n, type MessageKey } from "@/lib/i18n";
import { LabProvider, readSavedLab, useLab } from "@/lib/store";

import { GroupCompareCard } from "./group-compare";
import { KpiStrip } from "./kpi-strip";
import { AttentionBanner, BacktestCard, DatasetBar, engineWarning, ExplainPanel, MethodFooter } from "./panels";
import { Simulator } from "./simulator";

function defaultHighlight(cohorts: Cohort[], finding: Finding): string | null {
  if (finding.cohort) return finding.cohort;
  const big = cohorts.filter((c) => !c.small && c.curve.length > 3);
  return (big[Math.max(0, big.length - 4)] ?? cohorts[cohorts.length - 1])?.cohort ?? null;
}

function Skeleton() {
  const { t } = useI18n();
  return (
    <div className="grid gap-4" aria-busy="true">
      <p className="flex items-center gap-2 text-ink-2" role="status">
        <LoaderCircle aria-hidden className="size-4 animate-spin" />
        {t("lab.loading")}
      </p>
      <div className="skeleton h-20" />
      <div className="skeleton h-16" />
      <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="skeleton h-32" />
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-[1fr_400px]">
        <div className="skeleton h-96" />
        <div className="skeleton h-96" />
      </div>
    </div>
  );
}

function SurvivalCard({ survival }: { survival: Survival }) {
  const { t, locale } = useI18n();
  const { highlight: picked, setHighlight } = useLab();
  // Until the new dataset's default is stored, show it anyway so the highlighted curve morphs instead of vanishing.
  const highlight = picked ?? defaultHighlight(survival.cohorts, survival.finding);
  const f = survival.finding;
  const hl = survival.cohorts.find((c) => c.cohort === highlight);
  const last = survival.pooled.curve[Math.min(12, survival.pooled.curve.length - 1)];
  const titleVars = { cohort: monthLabel(f.cohort, locale), month: f.month ?? "" };
  const spike = f.type === "cohort_spike" && hl && f.month !== null ? hl.curve[f.month] : undefined;
  const others = survival.pooled.curve[f.month ?? 0];
  const alt =
    f.type === "cohort_spike" && spike
      ? t("surv.alt", { cohort: monthLabel(f.cohort, locale), surv: pct(spike.survival, locale, 0), month: f.month ?? "", others: pct(others?.survival, locale, 0) })
      : t("surv.altStable", { n: survival.cohorts.length, surv: pct(last?.survival, locale, 0), month: last?.month ?? 0 });
  const maxMonth = Math.min(24, Math.max(...survival.cohorts.map((c) => c.curve.length - 1)));
  const rows = (hl?.curve ?? []).slice(0, maxMonth + 1).map((p) => ({
    month: { value: p.month, display: String(p.month) },
    at_risk: { value: p.at_risk, display: num(p.at_risk, locale) },
    churned: { value: p.churned, display: num(p.churned, locale) },
    survival: { value: p.survival, display: pct(p.survival, locale) },
    ci: { value: p.ci_low, display: `${pct(p.ci_low, locale)}–${pct(p.ci_high, locale)}` },
  }));
  return (
    <ChartCard
      title={t(`surv.title.${f.type}` as MessageKey, titleVars)}
      subtitle={t("surv.sub", {
        cohorts: survival.cohorts.length,
        customers: num(survival.pooled.customers, locale),
        date: dateLabel(survival.analysis_date, locale),
      })}
      alt={alt}
      summary={t("surv.summary")}
      legend={
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <LegendItem color="var(--brand)" label={`${monthLabel(highlight, locale)} (${t("surv.highlight").toLowerCase()})`} />
          <LegendItem color="var(--muted-series)" label={t("surv.others")} />
          <label className="ml-auto flex items-center gap-2 text-sm text-ink-2">
            {t("surv.pick")}
            <select
              value={highlight ?? ""}
              onChange={(e) => setHighlight(e.target.value)}
              className="h-11 rounded-lg border border-line bg-surface px-2 text-sm font-semibold text-ink"
            >
              {survival.cohorts.map((c) => (
                <option key={c.cohort} value={c.cohort}>
                  {monthLabel(c.cohort, locale)}
                </option>
              ))}
            </select>
          </label>
        </div>
      }
      table={{
        caption: `${monthLabel(highlight, locale)} — Kaplan–Meier`,
        filename: `langgeng-survival-${highlight}.csv`,
        columns: [
          { key: "month", label: t("surv.xAxis"), numeric: true },
          { key: "at_risk", label: t("surv.tooltipAtRisk"), numeric: true },
          { key: "churned", label: t("surv.tooltipChurned"), numeric: true },
          { key: "survival", label: t("surv.tooltipSurvival"), numeric: true },
          { key: "ci", label: t("surv.tooltipCi"), numeric: true },
        ],
        rows,
      }}
    >
      <SurvivalChart cohorts={survival.cohorts} highlight={highlight} finding={f} reveal="lab" />
    </ChartCard>
  );
}

function HeatmapCard({ survival }: { survival: Survival }) {
  const { t, locale } = useI18n();
  const { highlight: picked, setHighlight } = useLab();
  const highlight = picked ?? defaultHighlight(survival.cohorts, survival.finding);
  const f = survival.finding;
  const months = [0, 1, 2, 3, 6, 12];
  const rows = survival.cohorts.map((c) => ({
    cohort: { value: c.cohort, display: monthLabel(c.cohort, locale) },
    n: { value: c.customers, display: num(c.customers, locale) },
    ...Object.fromEntries(months.map((m) => [`m${m}`, { value: c.curve[m]?.survival ?? null, display: c.curve[m] ? pct(c.curve[m].survival, locale) : "–" }])),
    median: { value: c.median_lifetime_months, display: c.median_lifetime_months !== null ? String(c.median_lifetime_months) : "–" },
  }));
  return (
    <ChartCard
      id="heatmap"
      title={t(`heat.title.${f.type}` as MessageKey, { cohort: monthLabel(f.cohort, locale), month: f.month ?? "" })}
      subtitle={t("heat.sub")}
      alt={t("heat.summary")}
      summary={t("heat.summary")}
      table={{
        caption: t("heat.sub"),
        filename: "langgeng-cohorts.csv",
        columns: [
          { key: "cohort", label: t("heat.cohort") },
          { key: "n", label: t("heat.n"), numeric: true },
          ...months.map((m) => ({ key: `m${m}`, label: t("heat.month", { m }), numeric: true })),
          { key: "median", label: t("kpi.median"), numeric: true },
        ],
        rows,
      }}
    >
      <CohortHeatmap cohorts={survival.cohorts} finding={f} highlight={highlight} onHighlight={setHighlight} />
    </ChartCard>
  );
}

function ForecastCard() {
  const { t, locale } = useI18n();
  const { data } = useLab();
  const fc = data?.forecast;
  if (!fc) {
    // Too little history reports `periods`; too few customers at risk reports `min_at_risk`.
    const detail = data?.forecastError?.details?.[0] ?? {};
    const why =
      typeof detail.periods === "number"
        ? t("fc.hiddenWhy", { n: detail.periods })
        : typeof detail.min_at_risk === "number"
          ? t("fc.hiddenFew", { n: detail.min_at_risk })
          : t("err.INSUFFICIENT_HISTORY");
    return (
      <section id="forecast" className="rounded-2xl border border-line bg-surface p-5">
        <h2 className="text-lg font-semibold">{t("fc.hidden")}</h2>
        <p className="mt-1 text-ink-2">{why}</p>
      </section>
    );
  }
  const start = fc.history[fc.history.length - 1]?.active ?? 0;
  const end = fc.forecast[fc.forecast.length - 1];
  const vars = { value: num(end.active.expected, locale), month: monthLabel(end.month, locale) };
  const rows = [
    ...fc.history.map((h) => ({
      month: { value: h.month, display: monthLabel(h.month, locale) },
      kind: { value: "actual", display: t("fc.history") },
      value: { value: h.active, display: num(h.active, locale) },
      b80: { value: null, display: "–" },
      b95: { value: null, display: "–" },
    })),
    ...fc.forecast.map((p) => ({
      month: { value: p.month, display: monthLabel(p.month, locale) },
      kind: { value: "forecast", display: t("fc.expected") },
      value: { value: p.active.expected, display: num(p.active.expected, locale) },
      b80: { value: p.active.p10, display: `${num(p.active.p10, locale)}–${num(p.active.p90, locale)}` },
      b95: { value: p.active.p2_5, display: `${num(p.active.p2_5, locale)}–${num(p.active.p97_5, locale)}` },
    })),
  ];
  return (
    <ChartCard
      id="forecast"
      aside={data.backtest && <ForecastEvidence backtest={data.backtest} />}
      title={t(end.active.expected >= start ? "fc.title.up" : "fc.title.down", vars)}
      subtitle={[
        t("fc.sub", { draws: fc.assumptions.draws }),
        ...fc.warnings.map(engineWarning).flatMap(({ code, params }) =>
          code === "PARTIAL_MONTH_GAP" || code === "COHORT_SPIKE_EXCLUDED" ? [t(code === "PARTIAL_MONTH_GAP" ? "warn.PARTIAL_MONTH_GAP" : "warn.COHORT_SPIKE_EXCLUDED", params)] : []),
      ].join(". ")}
      alt={t("fc.alt", { start: num(start, locale), end: vars.value, month: vars.month, lo: num(end.active.p10, locale), hi: num(end.active.p90, locale) })}
      summary={`${t("fc.summary")} ${t("fc.assumption", { n: num(fc.assumptions.new_customers_per_month, locale, 1), source: sourceLabel(fc.assumptions.new_customers_source, t) })}`}
      legend={
        <div className="flex flex-wrap gap-x-4 gap-y-1">
          <LegendItem color="var(--ink)" label={t("fc.history")} />
          <LegendItem color="var(--brand)" label={t("fc.expected")} dashed />
          <LegendItem color="var(--band-50)" label={t("fc.band", { p: 50 })} band />
          <LegendItem color="var(--band-80)" label={t("fc.band", { p: 80 })} band />
          <LegendItem color="var(--band-95)" label={t("fc.band", { p: 95 })} band />
        </div>
      }
      table={{
        caption: t("fc.sub", { draws: fc.assumptions.draws }),
        filename: "langgeng-forecast.csv",
        columns: [
          { key: "month", label: t("bt.cutoff") === "Cutoff" ? "Month" : "Bulan" },
          { key: "kind", label: "" },
          { key: "value", label: t("kpi.active"), numeric: true },
          { key: "b80", label: t("fc.band", { p: 80 }), numeric: true },
          { key: "b95", label: t("fc.band", { p: 95 }), numeric: true },
        ],
        rows,
      }}
    >
      <ForecastChart forecast={fc} />
    </ChartCard>
  );
}

function LabBody() {
  const { t } = useI18n();
  const params = useSearchParams();
  const { source, meta, data, status, error, offline, open, retry, highlight, setHighlight, explain, explainLoading } = useLab();
  const dataset = params.get("dataset");
  const upload = params.get("source") === "upload";
  const reduction = params.get("reduction");

  const budgetDemo = dataset === "komunitas" && params.get("plan") === "budget";
  useEffect(() => {
    if (upload) {
      open({ kind: "csv", name: sessionStorage.getItem("langgeng:csv-name") ?? "CSV" });
    } else if (!dataset) {
      open(readSavedLab()?.source ?? { kind: "demo", id: "umkm" });
    } else {
      const value = reduction && /^\d{1,2}$/.test(reduction) ? Number(reduction) : NaN;
      const preset = budgetDemo ? { budget: 1_000_000, max_duration_months: 12 }
        : dataset === "umkm" && value <= 50 && value % 5 === 0 ? { churn_change_pct: -value } : undefined;
      open({ kind: "demo", id: isDemoId(dataset) ? dataset : "umkm" }, preset);
    }
  }, [dataset, upload, reduction, budgetDemo, open]);

  // The router initially sees only the skeleton. Resolve the fragment once panels exist.
  const ready = !!data;
  useEffect(() => {
    if (!ready) return;
    const jump = () => {
      const id = window.location.hash.slice(1);
      if (id !== "heatmap" && id !== "simulator" && id !== "budget") return;
      const panel = document.getElementById(id);
      if (!panel) return;
      panel.tabIndex = -1;
      panel.focus({ preventScroll: true });
      panel.scrollIntoView({ block: "start", behavior: "instant" });
    };
    const frame = requestAnimationFrame(jump);
    window.addEventListener("hashchange", jump);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("hashchange", jump);
    };
  }, [ready, dataset, reduction, budgetDemo]);

  const survival = data?.survival;
  const initial = useMemo(() => (survival ? defaultHighlight(survival.cohorts, survival.finding) : null), [survival]);
  useEffect(() => {
    if (initial && (!highlight || !survival?.cohorts.some((c) => c.cohort === highlight))) setHighlight(initial);
  }, [initial, highlight, survival, setHighlight]);

  if (status === "error" && !data) {
    return (
      <div className="grid max-w-xl gap-3 rounded-2xl border border-risk/40 bg-risk-soft p-5" role="alert">
        <h1 className="text-lg font-semibold">{t("lab.errorTitle")}</h1>
        <p>{error ? t(`err.${error.code}` as MessageKey, { missing: "" }) : t("err.INTERNAL")}</p>
        <div className="flex flex-wrap gap-2">
          <Button onClick={retry}>
            <RefreshCw />
            {t("lab.retry")}
          </Button>
          <ButtonLink href="/lab?dataset=umkm" variant="outline">
            {t("lab.emptyCta")}
          </ButtonLink>
        </div>
      </div>
    );
  }
  if (!data || !source || !survival) return <Skeleton />;

  return (
    <div className="grid gap-4">
      <DatasetBar meta={meta} source={source} survival={survival} />
      {(offline || (error && status === "ready")) && (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-line bg-surface-2 px-4 py-2 text-sm" role="status">
          <WifiOff aria-hidden className="size-4 text-ink-3" />
          <span className="flex-1">{offline ? t("lab.offline") : t(`err.${error?.code}` as MessageKey, { missing: "" })}</span>
          <Button variant="outline" onClick={retry}>
            {t("lab.retry")}
          </Button>
        </div>
      )}
      {status === "refreshing" && (
        <p className="flex items-center gap-2 text-sm text-ink-2" role="status">
          <LoaderCircle aria-hidden className="size-4 animate-spin" />
          {t("lab.refreshing")}
        </p>
      )}
      {/* keyed so the banner re-enters when another dataset or segment filter changes the finding */}
      <AttentionBanner key={`${survival.finding.type}-${survival.finding.cohort ?? ""}-${survival.finding.month ?? ""}`} finding={survival.finding} />
      <KpiStrip kpis={survival.kpis} forecast={data.forecast} analysisDate={survival.analysis_date} currency={survival.dataset.currency} />
      <a href="#heatmap" className="sr-only focus:not-sr-only">
        {t("nav.skipData")}
      </a>
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_400px]">
        <div className="grid min-w-0 gap-4 lg:col-start-1">
          <HeatmapCard survival={survival} />
          <SurvivalCard survival={survival} />
          <GroupCompareCard survival={survival} />
          <ForecastCard />
        </div>
        <aside className="grid gap-4 lg:col-start-2 lg:row-start-1 lg:row-span-2">
          <Simulator forecast={data.forecast} />
          <ExplainPanel explain={explain} loading={explainLoading} />
        </aside>
        <div className="grid min-w-0 gap-4 lg:col-start-1">
          <BacktestCard backtest={data.backtest} />
        </div>
      </div>
      <MethodFooter survival={survival} forecast={data.forecast} backtest={data.backtest} meta={meta} />
      <div className="flex justify-center">
        <ButtonLink href="/report" size="lg">
          {t("report.download")} · {t("nav.report")}
        </ButtonLink>
      </div>
    </div>
  );
}

export function LabView() {
  return (
    <LabProvider>
      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        <LabBody />
      </div>
    </LabProvider>
  );
}
