"use client";

import { CircleCheck, Info, LoaderCircle, Sparkles, TriangleAlert, X } from "lucide-react";
import { useReducedMotion } from "motion/react";
import * as m from "motion/react-m";
import Link from "next/link";

import { ChartCard } from "@/components/results/chart-card";
import { Button, ButtonLink } from "@/components/ui/button";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { Backtest, DemoId, DemoMeta, Explain, Finding, Forecast, Survival } from "@/lib/api/types";
import { DEMO_IDS } from "@/lib/demo";
import { dateLabel, monthLabel, num, pct } from "@/lib/format";
import { useI18n, type MessageKey } from "@/lib/i18n";
import { useLab, type LabSource } from "@/lib/store";
import { cn } from "@/lib/utils";

import { UploadFlow } from "./upload-flow";

export function focusSimulator() {
  const el = document.getElementById("simulator");
  el?.scrollIntoView({ behavior: "smooth", block: "start" });
  el?.querySelector<HTMLElement>("[role=slider]")?.focus({ preventScroll: true });
}

const DEMO_NAMES: Record<DemoId, { en: string; id: string }> = {
  umkm: { en: "Kopi Pagi", id: "Kopi Pagi" },
  komunitas: { en: "Weekend Code Club", id: "Kelas Kode Akhir Pekan" },
  saas: { en: "KasirKu", id: "KasirKu" },
};

export function DatasetBar({ meta, source, survival }: { meta: DemoMeta | null; source: LabSource; survival: Survival }) {
  const { t, locale } = useI18n();
  const { segments, setSegments, open } = useLab();
  const ds = survival.dataset;
  // Demo segment names are Indonesian; the known ones read in the active language.
  const segName = (n: string) => {
    const out = t(`seg.${n}` as MessageKey);
    return out === `seg.${n}` ? n : out;
  };
  const name = source.kind === "demo" && meta ? `${meta.name[locale]} · ${meta.kind[locale]}` : source.kind === "csv" ? source.name : "";
  return (
    <div className="grid gap-3 rounded-2xl border border-line bg-surface p-4">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-3">
        <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
          <h1 className="text-xl font-bold tracking-tight">{name}</h1>
          <span className={cn("rounded-full px-2.5 py-0.5 text-xs font-semibold", ds.synthetic ? "bg-surface-2 text-ink-2" : "bg-brand-soft text-brand")}>
            {ds.synthetic ? t("lab.synthetic") : t("lab.uploaded")}
          </span>
          <span className="num text-sm text-ink-3">
            {t("lab.rows", { valid: num(ds.rows_valid, locale) })}
            {ds.rows_invalid > 0 && ` · ${t("lab.rowsSkipped", { n: num(ds.rows_invalid, locale) })}`} · {t("lab.analysisDate", { date: dateLabel(ds.analysis_date, locale) })}
          </span>
        </div>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <ToggleGroup
            type="single"
            spacing={1}
            value={source.kind === "demo" ? source.id : "upload"}
            onValueChange={(v) => {
              // Radix sends "" when the active option is clicked again; keep the current dataset.
              if (!v || v === "upload") return;
              open({ kind: "demo", id: v as DemoId });
              history.replaceState(null, "", `/lab?dataset=${v}`);
            }}
            aria-label={t("lab.switch")}
            className="max-w-full flex-wrap rounded-xl bg-surface-2 p-1"
          >
            {DEMO_IDS.map((id) => (
              <ToggleGroupItem key={id} value={id}>
                {DEMO_NAMES[id][locale]}
              </ToggleGroupItem>
            ))}
            {source.kind === "csv" && (
              <ToggleGroupItem value="upload" className="max-w-48">
                <span className="truncate">{source.name}</span>
              </ToggleGroupItem>
            )}
          </ToggleGroup>
          <UploadFlow compact onAnalysed={(n) => { open({ kind: "csv", name: n }); history.replaceState(null, "", "/lab?source=upload"); }} />
        </div>
      </div>
      {ds.segments.length > 1 && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-semibold text-ink-2">{t("lab.segments")}:</span>
          <ToggleGroup type="multiple" variant="outline" value={segments} onValueChange={setSegments} aria-label={t("lab.segments")} className="flex-wrap">
            {ds.segments.map((s) => {
              const on = segments.includes(s.name);
              return (
                <ToggleGroupItem
                  key={s.name}
                  value={s.name}
                  aria-label={on ? t("lab.removeSegment", { name: segName(s.name) }) : t("lab.addSegment", { name: segName(s.name) })}
                  className="rounded-full font-normal data-[state=on]:font-semibold"
                >
                  {segName(s.name)}
                  <span className="num text-xs text-ink-3">{num(s.customers, locale)}</span>
                  {on && <X aria-hidden className="size-3.5" />}
                </ToggleGroupItem>
              );
            })}
          </ToggleGroup>
          {segments.length > 0 && (
            <Button variant="ghost" onClick={() => setSegments([])}>
              {t("lab.reset")}
            </Button>
          )}
          {segments.length === 0 && <span className="text-xs text-ink-3">{t("lab.allSegments")}</span>}
        </div>
      )}
    </div>
  );
}

export function AttentionBanner({ finding }: { finding: Finding }) {
  const { t, locale } = useI18n();
  const { setScenario } = useLab();
  const reduce = useReducedMotion();
  const stable = finding.type === "stable";
  // No comparison churn means no ratio: say so instead of leaving a gap in the sentence.
  const sentence = t(`banner.${finding.type}${!stable && !finding.ratio ? ".alone" : ""}${stable && finding.hazard === null ? ".none" : ""}` as MessageKey, {
    cohort: monthLabel(finding.cohort, locale),
    month: finding.month ?? "",
    pct: pct(finding.hazard, locale),
    ratio: finding.ratio ? `${num(finding.ratio, locale, 1)}×` : "",
  });
  const act = () => {
    setScenario(stable ? { churn_change_pct: 0, price_change_pct: 5, cost_per_customer: 0 } : { churn_change_pct: -20, price_change_pct: 0, duration_months: 6 });
    focusSimulator();
  };
  return (
    <m.section
      aria-labelledby="banner-label"
      initial={reduce ? false : { opacity: 0, y: -8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
      className={cn("flex flex-col gap-3 rounded-2xl border p-4 sm:flex-row sm:items-center", stable ? "border-brand/40 bg-brand-soft" : "border-risk/40 bg-risk-soft")}
    >
      {stable ? <CircleCheck aria-hidden className="size-6 shrink-0 text-brand" /> : <TriangleAlert aria-hidden className="size-6 shrink-0 text-risk" />}
      <div className="grid flex-1 gap-0.5">
        <p id="banner-label" className="text-xs font-bold uppercase tracking-wide text-ink-2">
          {t("banner.label")}
        </p>
        <p className="num text-base font-semibold text-ink sm:text-lg">{sentence}</p>
        {finding.cohort_range && (
          <p className="text-sm text-ink-2" data-testid="cohort-range">
            {locale === "id" ? "Rentang churn pada" : "Churn across"} {finding.cohort_range.count}
            {locale === "id" ? " cohort yang terlihat" : " visible cohorts"} · {pct(finding.cohort_range.low, locale, 2)}–{pct(finding.cohort_range.high, locale, 2)}.
            {locale === "id" ? " Penyebabnya belum diketahui." : " The cause is unknown."}
          </p>
        )}
      </div>
      <Button size="lg" onClick={act} className="shrink-0">
        {stable ? t("banner.actionStable") : t("banner.action")}
      </Button>
    </m.section>
  );
}

/** Forecast and backtest warnings arrive as English sentences; known ones get a code so they translate. */
export function engineWarning(text: string): { code: string; params: Record<string, string>; message: string } {
  const gap = text.match(/^PARTIAL_MONTH_GAP: history ends ([\d-]+), projection starts from ([\d-]+)/);
  if (gap) return { code: "PARTIAL_MONTH_GAP", params: { end: gap[1], date: gap[2] }, message: text };
  const cell = text.match(/^COHORT_SPIKE_EXCLUDED: baseline omits ([\d-]+) at age (\d+)/);
  if (cell) return { code: "COHORT_SPIKE_EXCLUDED", params: { cohort: cell[1], age: cell[2] }, message: text };
  const fc = text.match(/^Only (\d+) months of customer age have at least (\d+) customers at risk/);
  if (fc) return { code: "FC_SHORT_AGES", params: { months: fc[1], min: fc[2] }, message: text };
  const bt = text.match(/^Only (\d+) forecast points were testable/);
  if (bt) return { code: "BT_FEW_POINTS", params: { points: bt[1] }, message: text };
  return { code: "", params: {}, message: text };
}

export function ExplainPanel({ explain, loading }: { explain: Explain | null; loading: boolean }) {
  const { t } = useI18n();
  const { setScenario, retryExplain, data } = useLab();
  if (!explain && !loading) {
    // No bundled text to fall back on (segments or a CSV) and the live call failed.
    return (
      <section role="status" className="grid justify-items-start gap-3 rounded-2xl border border-line bg-surface p-4">
        <p className="text-ink-2">{t("ex.failed")}</p>
        <Button variant="outline" onClick={retryExplain}>
          {t("lab.retry")}
        </Button>
      </section>
    );
  }
  if (!explain) {
    return (
      <section className="grid gap-2 rounded-2xl border border-line bg-surface p-4" aria-busy="true">
        <div className="skeleton h-5 w-2/3" />
        <div className="skeleton h-16 w-full" />
      </section>
    );
  }
  return (
    <section aria-labelledby="ex-title" className="grid gap-3 rounded-2xl border border-line bg-surface p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="ex-title" className="text-sm font-bold uppercase tracking-wide text-ink-2">
          {t("ex.title")}
        </h2>
        <Tooltip>
          <TooltipTrigger asChild>
            <button type="button" className="inline-flex min-h-6 items-center gap-1.5 rounded-full bg-surface-2 px-2.5 py-1 text-xs font-semibold text-ink-2 transition-colors hover:bg-hairline hover:text-ink">
              {explain.source === "claude" ? <Sparkles aria-hidden className="size-3.5 text-brand" /> : <Info aria-hidden className="size-3.5" />}
              {t(`ex.source.${explain.source}` as MessageKey)}
              {loading && <LoaderCircle aria-label={t("ex.loading")} className="size-3.5 animate-spin" />}
            </button>
          </TooltipTrigger>
          <TooltipContent>{t("ex.why")}</TooltipContent>
        </Tooltip>
      </div>
      <p className="num text-lg font-semibold leading-snug text-balance">{explain.headline}</p>
      <p className="num text-ink-2">{explain.summary}</p>
      {explain.bullets.length > 0 && (
        <ul className="num grid gap-1.5 text-sm text-ink-2">
          {explain.bullets.map((b, i) => (
            <li key={i} className="flex gap-2">
              <span aria-hidden className="mt-2 size-1.5 shrink-0 rounded-full bg-ink-3" />
              {b}
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap gap-2">
        {(data?.forecast ? explain.actions : []).map((a) => (
          <Button
            key={a.id}
            variant={a.preset ? "default" : "outline"}
            onClick={() => {
              if (a.preset) {
                setScenario(a.id === "price_plus_5" ? { ...a.preset, cost_per_customer: 0, target_age: null } : a.preset);
                focusSimulator();
              } else document.getElementById("forecast")?.scrollIntoView({ behavior: "smooth" });
            }}
          >
            {a.label}
          </Button>
        ))}
      </div>
    </section>
  );
}

export function BacktestCard({ backtest }: { backtest: Backtest | null }) {
  const { t, locale } = useI18n();
  if (!backtest || !backtest.points) {
    return (
      <section className="rounded-2xl border border-line bg-surface p-5">
        <h2 className="text-lg font-semibold">{t("bt.mape")}</h2>
        <p className="mt-1 text-ink-2">{t("bt.hidden")}</p>
      </section>
    );
  }
  if (backtest.mape === null || backtest.verdict === null) {
    return <p className="text-sm text-ink-2">{t("bt.noMape")}</p>;
  }
  const rows = backtest.cutoffs.flatMap((c) =>
    c.points.map((p) => ({
      cutoff: { value: c.cutoff, display: dateLabel(c.cutoff, locale) },
      month: { value: p.month, display: monthLabel(p.month, locale) },
      predicted: { value: p.predicted, display: num(p.predicted, locale) },
      actual: { value: p.actual, display: num(p.actual, locale) },
      band: { value: p.p10, display: `${num(p.p10, locale)}–${num(p.p90, locale)}` },
      inside: { value: p.inside_80 ? 1 : 0, display: p.inside_80 ? t("bt.yes") : t("bt.no") },
      ape: { value: p.ape, display: pct(p.ape, locale) },
    })),
  );
  const tone = backtest.verdict === "poor" ? "text-risk" : backtest.verdict === "good" ? "text-brand" : "text-ink";
  return (
    <ChartCard
      title={t(`bt.title.${backtest.verdict}` as MessageKey, { mape: pct(backtest.mape, locale) })}
      subtitle={t("bt.sub", { cutoffs: backtest.cutoffs.length, points: backtest.points })}
      alt={t(`bt.cal.${backtest.calibration}` as MessageKey)}
      summary={t(`bt.cal.${backtest.calibration}` as MessageKey)}
      table={{
        caption: t("bt.sub", { cutoffs: backtest.cutoffs.length, points: backtest.points }),
        filename: "langgeng-backtest.csv",
        columns: [
          { key: "cutoff", label: t("bt.cutoff") },
          { key: "month", label: t("bt.month") },
          { key: "predicted", label: t("bt.predicted"), numeric: true },
          { key: "actual", label: t("bt.actual"), numeric: true },
          { key: "band", label: t("fc.band", { p: 80 }), numeric: true },
          { key: "inside", label: t("bt.inside") },
          { key: "ape", label: t("bt.error"), numeric: true },
        ],
        rows,
      }}
    >
      <dl className="grid grid-cols-3 gap-2">
        {[
          [t("bt.mape"), pct(backtest.mape, locale), t(`bt.verdict.${backtest.verdict}` as MessageKey), tone],
          [t("bt.cov80"), pct(backtest.coverage_80, locale, 0), "", "text-ink"],
          [t("bt.cov95"), pct(backtest.coverage_95, locale, 0), "", "text-ink"],
        ].map(([label, value, note, cls]) => (
          <div key={label} className="rounded-xl bg-surface-2 px-3 py-2">
            <dt className="text-xs font-semibold text-ink-2">{label}</dt>
            <dd className={cn("num text-xl font-bold", cls)}>
              {value} {note && <span className="text-sm font-semibold">({note})</span>}
            </dd>
          </div>
        ))}
      </dl>
    </ChartCard>
  );
}

export function MethodFooter({ survival, forecast, backtest, meta }: { survival: Survival; forecast: Forecast | null; backtest: Backtest | null; meta: DemoMeta | null }) {
  const { t, locale } = useI18n();
  // Forecast and backtest repeat the dataset warnings; show each one once, in the active language.
  const seen = new Set<string>();
  const warnings = [...survival.warnings, ...[...(forecast?.warnings ?? []), ...(backtest?.warnings ?? [])].map(engineWarning)].filter((w) => {
    const key = JSON.stringify(w);
    return !seen.has(key) && seen.add(key);
  });
  return (
    <section aria-labelledby="method-title" className="grid gap-3 rounded-2xl border border-line bg-surface-2/60 p-4 text-sm text-ink-2 sm:p-5">
      <h2 id="method-title" className="text-base font-semibold text-ink">
        {t("method.title")}
      </h2>
      <dl className="grid gap-2 sm:grid-cols-[10rem_1fr]">
        <dt className="font-semibold text-ink">{t("method.dataset")}</dt>
        <dd>{meta ? `${meta.name[locale]} — ${meta.description[locale]}` : survival.dataset.source}</dd>
        <dt className="font-semibold text-ink">{t("method.date")}</dt>
        <dd>{dateLabel(survival.analysis_date, locale)}</dd>
        <dt className="font-semibold text-ink">Kaplan–Meier</dt>
        <dd>{t("method.km.text")}</dd>
        <dt className="font-semibold text-ink">{t("method.finding")}</dt>
        <dd>
          {survival.finding.type === "stable" ? survival.finding.test : t(`method.test.${survival.finding.type}` as MessageKey)}
          {survival.finding.p_value !== null && ` (p = ${survival.finding.p_value.toExponential(1)}, α/m = ${survival.finding.alpha_bonferroni?.toExponential(1)}, m = ${survival.finding.comparisons})`}
        </dd>
        {forecast && (
          <>
            <dt className="font-semibold text-ink">{t("method.forecast")}</dt>
            <dd>{t("method.fc.text", { draws: forecast.assumptions.draws })}</dd>
          </>
        )}
        {backtest && (
          <>
            <dt className="font-semibold text-ink">Backtest</dt>
            <dd>{t("method.bt.text")}</dd>
          </>
        )}
      </dl>
      {warnings.length > 0 && (
        <ul className="grid gap-1">
          {warnings.map((w, i) => (
            <li key={i} className="flex gap-2">
              <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0 text-risk" />
              {w.code ? t(`warn.${w.code}` as MessageKey, Object.fromEntries(Object.entries(w.params).map(([k, v]) => [k, Array.isArray(v) ? v.join(", ") : String(v)]))) : w.message}
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap gap-2">
        <ButtonLink href="/limits" variant="outline">
          {t("method.limits")}
        </ButtonLink>
        <Link href="/report" className="sr-only">
          {t("nav.report")}
        </Link>
      </div>
    </section>
  );
}
