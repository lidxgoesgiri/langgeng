"use client";

import { RotateCcw } from "lucide-react";
import { useEffect, useMemo, useRef, type ReactNode } from "react";

import { LegendItem } from "@/components/results/chart-card";
import { TargetBasis } from "@/components/results/forecast-evidence";
import { ScenarioChart } from "@/components/results/scenario-chart";
import { AnimatedNumber } from "@/components/ui/animated-number";
import { Button } from "@/components/ui/button";
import { RangeField } from "@/components/ui/range-field";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import type { Forecast } from "@/lib/api/types";
import { costScale, simulate } from "@/lib/engine/simulate";
import { currencySymbol, money, moneyShort, num, pct, signed } from "@/lib/format";
import { sourceLabel, useI18n } from "@/lib/i18n";
import { DEFAULT_SCENARIO, useLab } from "@/lib/store";
import { cn } from "@/lib/utils";

import { OfferPlanner, Sensitivity } from "./offer-planner";

// Results glide to each new value; the next slider step cuts the glide short and continues from there.
const RESULT_TWEEN = 0.18;

/** Brand tint behind a result that just changed (opacity only); skipped under reduced motion. */
function useFlash(value: string) {
  const ref = useRef<HTMLDivElement>(null);
  const prev = useRef(value);
  useEffect(() => {
    if (prev.current === value) return;
    prev.current = value;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    ref.current?.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 400, easing: "cubic-bezier(0.22, 1, 0.36, 1)", pseudoElement: "::before" });
  }, [value]);
  return ref;
}

function Stat({ label, value, note, tone, testId, children }: { label: string; value: string; note?: string; tone?: "good" | "bad"; testId?: string; children?: ReactNode }) {
  const ref = useFlash(value);
  return (
    <div
      ref={ref}
      className="relative isolate grid content-start gap-0.5 rounded-xl border border-line bg-surface px-3 py-2.5 before:pointer-events-none before:absolute before:inset-0 before:-z-10 before:rounded-[inherit] before:bg-brand-soft before:opacity-0"
    >
      <p className="text-xs font-semibold text-ink-2">{label}</p>
      <p data-testid={testId} className={cn("num text-xl font-bold tracking-tight", tone === "good" && "text-brand", tone === "bad" && "text-risk")}>{children || value}</p>
      {note && <p className="num text-xs text-ink-3">{note}</p>}
    </div>
  );
}

export function Simulator({ forecast }: { forecast: Forecast | null }) {
  const { t, locale } = useI18n();
  const { scenario, setScenario, data } = useLab();
  const currency = data?.survival.dataset.currency ?? null;
  // The month of life the finding points at; the intervention can reach only that month.
  const finding = data?.survival.finding;
  const cliff = finding && finding.type !== "stable" ? finding.month : null;
  const basis = forecast?.simulation_basis;
  const cost = useMemo(() => (basis ? costScale(basis) : null), [basis]);
  const result = useMemo(() => (basis ? simulate(basis, scenario) : null), [basis, scenario]);
  if (!basis || !result || !cost) {
    return (
      <section id="simulator" aria-labelledby="sim-title" className="rounded-2xl border border-line bg-surface p-5">
        <h2 id="sim-title" className="text-lg font-semibold">
          {t("sim.title")}
        </h2>
        <p className="mt-2 text-ink-2">{t("sim.unavailable")}</p>
      </section>
    );
  }
  const s = result.summary;
  const end = result.months[result.months.length - 1];
  const startActive = basis.groups.reduce((a, g) => a + g.count, 0);
  const id = locale === "id";
  const saved = s.customers_saved_end;
  const formatBreakEven = (s: typeof result.summary) =>
    s.break_even_month !== null
      ? t("sim.breakEvenMonth", { m: s.break_even_month })
      : s.total_cost === 0
        ? t("sim.breakEvenFree")
        : t("sim.breakEvenNever");
  const pctLabel = (v: number) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${num(Math.abs(v), locale)}%`;
  return (
    <section id="simulator" aria-labelledby="sim-title" className="grid gap-4 rounded-2xl border-2 border-brand/40 bg-surface p-4 sm:p-5">
      <header className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 id="sim-title" className="text-lg font-semibold">
            {t("sim.title")}
          </h2>
          <p className="text-sm text-ink-3">{t("sim.sub")}</p>
        </div>
        <Button variant="ghost" onClick={() => setScenario({ ...DEFAULT_SCENARIO, cost_per_customer: cost.suggested })}>
          <RotateCcw />
          {t("sim.reset")}
        </Button>
      </header>
      <div className="grid gap-3">
        {cliff !== null && (
          <div className="grid gap-1.5">
            <span id="sim-target" className="text-sm font-semibold text-ink">
              {t("sim.target")}
            </span>
            <ToggleGroup
              type="single"
              spacing={1}
              value={scenario.target_age ? "cliff" : "all"}
              onValueChange={(v) => v && setScenario({ target_age: v === "cliff" ? cliff : null })}
              aria-labelledby="sim-target"
              className="w-fit max-w-full flex-wrap rounded-xl bg-surface-2 p-1"
            >
              <ToggleGroupItem value="all">{t("sim.target.all")}</ToggleGroupItem>
              <ToggleGroupItem value="cliff">{t("sim.target.cliff", { m: cliff })}</ToggleGroupItem>
            </ToggleGroup>
            <p className="text-xs text-ink-3">{t(scenario.target_age ? "sim.target.hintOn" : "sim.target.hintOff", { m: cliff })}</p>
            {finding && <TargetBasis finding={finding} forecast={forecast} />}
          </div>
        )}
        <RangeField
          label={t("sim.churn")}
          value={scenario.churn_change_pct}
          min={-60}
          max={60}
          step={1}
          unit="%"
          hint={
            scenario.churn_change_pct < 0
              ? t("sim.churnHint.down", { n: -scenario.churn_change_pct })
              : scenario.churn_change_pct > 0
                ? t("sim.churnHint.up", { n: scenario.churn_change_pct })
                : t("sim.churnHint.zero")
          }
          format={pctLabel}
          onChange={(v) => setScenario({ churn_change_pct: v })}
        />
        <RangeField
          label={t("sim.price")}
          hint={t("sim.priceScope")}
          value={scenario.price_change_pct}
          min={-30}
          max={50}
          step={1}
          unit="%"
          format={pctLabel}
          onChange={(v) => setScenario({ price_change_pct: v })}
        />
        <RangeField
          label={t("sim.cost")}
          value={scenario.cost_per_customer}
          min={0}
          max={Math.max(cost.max, scenario.cost_per_customer)}
          step={cost.step}
          unit={currencySymbol(currency, locale).trim() || undefined}
          format={(v) => money(v, locale, currency, Math.max(0, Math.ceil(-Math.log10(cost.step))))}
          onChange={(v) => setScenario({ cost_per_customer: v })}
        />
        <RangeField
          label={t("sim.duration")}
          value={scenario.duration_months}
          min={1}
          max={12}
          step={1}
          unit={t("sim.months")}
          format={(v) => `${v} ${t("sim.months")}`}
          onChange={(v) => setScenario({ duration_months: v })}
        />
        <RangeField
          label={id ? "Margin kontribusi" : "Contribution margin"}
          hint={id ? "Bagian pendapatan setelah biaya variabel, sebelum biaya program. Angka awal 100% mengabaikan biaya variabel." : "Revenue remaining after variable costs, before the offer. The 100% default assumes zero variable costs."}
          value={scenario.margin_pct ?? 100} min={0} max={100} step={1} unit="%"
          format={(v) => String(v) + "%"} onChange={v => setScenario({ margin_pct: v })}
        />
      </div>
      <OfferPlanner basis={basis} cliff={cliff} current={s} />
      <p className="text-sm text-ink-2">{t("sim.scope")}</p>
      <p className="text-sm font-semibold">{id ? "Hasil skenario aktif" : "Active scenario results"} · {scenario.target_age ? t("sim.target.cliff", { m: scenario.target_age }) : t("sim.target.all")}</p>
      <div className="grid grid-cols-2 gap-2" aria-live="polite">
        {scenario.price_change_pct !== 0 && <>
          <Stat label={id ? "Pendapatan dari harga" : "Revenue from price change"} value={moneyShort(s.price_revenue, locale, currency)} />
          <Stat label={id ? "Pendapatan dari program" : "Revenue from program"} value={moneyShort(s.program_revenue, locale, currency)} />
        </>}
        <Stat label={t("sim.deltaTotal")} value={moneyShort(s.total_delta_mrr, locale, currency)} />
        <Stat label={t("sim.costTotal")} value={moneyShort(s.total_cost, locale, currency)} />
        <Stat testId="sim-saved" label={t("sim.saved")} value={signed(saved, locale)} note={t("sim.savedNote")} tone={saved > 0.5 ? "good" : saved < -0.5 ? "bad" : undefined}>
          <AnimatedNumber value={saved} format={(v) => signed(v, locale)} duration={RESULT_TWEEN} />
        </Stat>
        <Stat
          label={t("sim.mrr")}
          value={moneyShort(end.mrr_scenario, locale, currency)}
          note={t("sim.vsBaseline", { delta: `${end.delta_mrr >= 0 ? "+" : "−"}${moneyShort(Math.abs(end.delta_mrr), locale, currency)}` })}
        >
          <AnimatedNumber value={end.mrr_scenario} format={(v) => moneyShort(v, locale, currency)} duration={RESULT_TWEEN} />
        </Stat>
        <Stat
          label={t("sim.roi")}
          value={s.roi === null ? t("sim.roiNone") : pct(s.roi, locale, 0)}
          tone={s.roi === null ? undefined : s.roi >= 0 ? "good" : "bad"}
          note={t("sim.net", { net: `${s.net_gain >= 0 ? "" : "−"}${moneyShort(Math.abs(s.net_gain), locale, currency)}` })}
        >
          {s.roi !== null && <AnimatedNumber testId="program-roi" value={s.roi} format={(v) => pct(v, locale, 0)} duration={RESULT_TWEEN} />}
        </Stat>
        <Stat label={t("sim.breakEven")} value={formatBreakEven(s)}>
          {s.break_even_month !== null && (
            <AnimatedNumber value={s.break_even_month} format={(v) => t("sim.breakEvenMonth", { m: Math.round(v) })} duration={RESULT_TWEEN} />
          )}
        </Stat>
      </div>
      {scenario.price_change_pct !== 0 && <p data-testid="combined-net" className="text-sm font-semibold">
        {id ? "Kontribusi gabungan harga dan program setelah biaya" : "Combined price and program contribution after costs"} · {moneyShort(s.combined_net, locale, currency)}
      </p>}
      <Sensitivity basis={basis} />
      <div className="grid gap-2">
        <div className="flex flex-wrap gap-x-4 gap-y-1">
          <LegendItem color="var(--brand)" label={t("sim.scenario")} />
          <LegendItem color="var(--muted-series)" label={t("sim.baseline")} />
          <LegendItem color="var(--brand)" label={t("sim.chartTitle")} band />
        </div>
        <div role="group" aria-label={t("sim.alt", { scen: num(end.active_scenario, locale), base: num(end.active_baseline, locale) })}>
          <ScenarioChart months={result.months} startMonth={basis.start_month} startActive={startActive} />
        </div>
      </div>
      <details className="text-sm text-ink-2">
        <summary className="min-h-11 cursor-pointer content-center font-semibold text-ink">{t("sim.assumptions")}</summary>
        <ul className="mt-1 list-disc space-y-1 pl-5">
          <li>{t("fc.assumption", { n: num(basis.new_per_month, locale, 1), source: sourceLabel(basis.new_per_month_source, t) })}</li>
          <li>{locale === "id" ? "Perubahan churn hanya berlaku pada sasaran selama program berjalan. Setelah itu, tingkat churn kembali ke nilai awal." : "The assumed change applies only to eligible customers during the program. Churn rates then return to baseline."}</li>
          <li>{locale === "id" ? "Efek harga pada churn tidak dimodelkan. Slider churn hanya mewakili efek program." : "Price effects on churn are unknown. The churn slider represents only the program effect."}</li>
          <li>
            {scenario.target_age
              ? t("sim.target.cost", { m: scenario.target_age })
              : locale === "id"
                ? "Biaya dikenakan untuk setiap pelanggan aktif di awal tiap bulan intervensi."
                : "Cost is charged for every customer active at the start of each intervention month."}
          </li>
        </ul>
      </details>
    </section>
  );
}
