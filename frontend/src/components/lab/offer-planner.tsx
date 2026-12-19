import { useMemo } from "react";

import { Button } from "@/components/ui/button";
import type { SimulationBasis } from "@/lib/api/types";
import { planOffers, simulate, type SimResult } from "@/lib/engine/simulate";
import { currencySymbol, money, moneyShort, pct, signed } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { useLab } from "@/lib/store";
import { cn } from "@/lib/utils";

export function OfferPlanner({ basis, cliff, current }: {
  basis: SimulationBasis;
  cliff: number | null;
  current: SimResult["summary"];
}) {
  const { t, locale } = useI18n();
  const id = locale === "id";
  const { scenario, setScenario, data } = useLab();
  const currency = data?.survival.dataset.currency ?? null;
  const budget = scenario.budget ?? null;
  const selected = scenario.target_age ?? null;
  const { offers, selected: active, best, lower, applied, check, count } = useMemo(
    () => planOffers(basis, scenario, cliff), [basis, scenario, cliff],
  );
  const max = scenario.max_duration_months;
  const label = (target: number | null) => target ? t("sim.target.cliff", { m: target }) : t("sim.target.all");
  const short = (n: number) => moneyShort(n, locale, currency);
  const unit = currencySymbol(currency, locale).trim();
  const digits = currency === "IDR" ? 0 : 2;
  // Round costs up for display so the suggested minimum budget always covers the projection.
  const cost = (amount: number) => money(Math.ceil(amount * 10 ** digits) / 10 ** digits, locale, currency, digits);
  const valid = budget === null || (budget >= 0 && budget <= Number.MAX_SAFE_INTEGER);
  const duration = (n: number) => String(n) + " " + (id ? "bulan" : n === 1 ? "month" : "months");
  const minimum = (n: number | null) => n === null ? (id ? "Tidak impas pada 0–60%" : "No break-even at 0–60%") : String(n) + "%";
  const minimumLabel = id ? "Penurunan churn minimum agar impas" : "Minimum churn reduction to break even";
  const stressLabel = id ? "Biaya jika pendaftar naik 10%" : "Cost with 10% more signups";
  const over = id ? "Melebihi anggaran" : "Over budget";
  const skip = id ? "Tanpa program" : "No program";
  const canPlan = valid && budget !== null;
  return (
    <>
    <section id="budget" aria-labelledby="budget-heading" className="grid min-w-0 scroll-mt-20 gap-3 border-y border-line py-4 text-sm">
      <header className="flex items-center justify-between gap-2">
        <h3 className="text-lg font-bold" id="budget-heading">{id ? "Optimasi anggaran" : "Budget optimizer"}</h3>
        <span className="num text-xs font-semibold text-brand">2.0</span>
      </header>
      <p className="text-ink-2">{id ? "Pilih kontribusi tertinggi setelah biaya selama 12 bulan. Estimasi biaya dibulatkan ke atas." :
          "Maximize 12-month contribution after costs. Estimated costs are rounded up for display."}</p>
      <label className="grid min-w-0 gap-1 font-semibold">
        {id ? "Batas total biaya" : "Total spending limit"} {unit}
        <input type="number" inputMode="decimal" min={0} max={Number.MAX_SAFE_INTEGER} step="any"
          className="num h-11 w-full min-w-0 rounded-lg border border-line bg-surface px-3 text-base"
          placeholder={id ? "Masukkan anggaran" : "Enter a budget"} value={budget ?? ""}
          onChange={e => setScenario({ budget: e.target.value === "" ? null : e.target.valueAsNumber })} />
      </label>
      {valid && budget !== null && <p className="num text-xs text-ink-2">
        {id ? "Anggaran" : "Budget"} · {money(budget, locale, currency, Number.isInteger(budget) ? 0 : 2)}
      </p>}
      {!valid && <p role="alert" className="text-risk">{budget! < 0 ? (id ? "Anggaran tidak boleh negatif." : "The budget cannot be negative.")
        : budget! > Number.MAX_SAFE_INTEGER ? (id ? "Anggaran terlalu besar." : "That budget is too large.") : (id ? "Masukkan angka anggaran yang valid." : "Enter a valid budget.")}</p>}
      <label className="grid gap-1 font-semibold">
        {id ? "Durasi yang dibandingkan" : "Durations to compare"}
        <select className="min-h-11 w-full min-w-0 rounded-lg border border-line bg-surface px-2 text-base"
          value={max ?? 0} onChange={e => setScenario({max_duration_months: Number(e.target.value) || null})}>
          <option value={0}>{id ? "Tetap" : "Fixed"} · {duration(scenario.duration_months)}</option>
          {Array.from({length: 12}, (_, i) => i+1).map(n => (
            <option key={n} value={n}>{id ? "Cari" : "Search"} · {n === 1 ? "" : "1–"}{duration(n)}</option>
          ))}
        </select>
      </label>
      {canPlan && (
        <div className="grid min-w-0 gap-2 rounded-xl border border-brand/35 bg-brand-soft p-3 [overflow-wrap:anywhere]">
          <div role="status" data-testid="budget-choice" className="grid gap-2">
            <p className="text-xs font-semibold uppercase tracking-wide text-brand">
              {id ? "Rekomendasi" : "Recommendation"} · {count} {id ? "opsi diuji" : "offers tested"}
            </p>
            <p className="text-lg font-bold leading-tight">{best ? label(best.target) + " · " + duration(best.duration) : skip}</p>
            <dl className="num grid grid-cols-2 gap-2">
              <div><dt className="text-xs text-ink-2">{id ? "Estimasi biaya" : "Estimated cost"}</dt>
                <dd className="font-bold">{cost(best?.summary.total_cost ?? 0)}</dd></div>
              <div><dt className="text-xs text-ink-2">{id ? "Setelah biaya" : "After costs"}</dt>
                <dd className="font-bold text-brand">{short(best?.summary.net_gain ?? 0)}</dd></div>
            </dl>
            <p>ROI · {best?.summary.roi != null ? pct(best.summary.roi, locale, 0) : (id ? "Tidak berlaku" : "Not applicable")}</p>
            {best ? <>
              <p>{minimumLabel} · <strong>{minimum(check.minimum)}</strong></p>
              <p className={check.stress > budget ? "font-semibold text-risk" : "text-ink-2"}>
                {stressLabel} · {cost(check.stress)}{check.stress > budget && " · " + over}
              </p>
              {applied ? <p className="font-semibold">{id ? "Sudah diterapkan di simulator." : "Already selected in the simulator."}</p> :
                <Button onClick={() => setScenario({ target_age: best.target, duration_months: best.duration })}>
                  {id ? "Terapkan pilihan" : "Apply choice"}
                </Button>}
            </> : <>
              <p>{id ? "Tidak ada pilihan dalam anggaran yang memberi kontribusi positif." : "No affordable offer makes a positive contribution."}</p>
              {!max && scenario.duration_months > 1 && (
                <Button variant="outline" className="h-auto min-h-11 whitespace-normal" onClick={() => setScenario({max_duration_months:scenario.duration_months})}>
                  {id ? "Cek durasi lebih pendek" : "Check shorter offers"}
                </Button>
              )}
            </>}
          </div>
          {best && <p className="border-t border-brand/25 pt-2 text-ink-2" data-testid="lower-budget">
            {id ? "Jika anggaran turun 20%" : "With 20% less budget"} ({short(budget * 0.8)}) ·{" "}
            {lower ? label(lower.target) + " · " + duration(lower.duration) + " · " + cost(lower.summary.total_cost) : skip}
          </p>}
        </div>
      )}
      <p className="text-xs text-ink-2">
        {id ? "Uji biaya memakai asumsi tambahan pendaftar, bukan probabilitas. Ambang impas diuji tiap 1% penurunan churn relatif dari 0–60%." :
          "The signup stress test is hypothetical. Break-even is tested in 1% steps of relative churn reduction from 0–60%."}
      </p>
    </section>
    <section aria-labelledby="active-heading" className="grid gap-2 text-sm" data-testid="active-scenario">
      <h3 id="active-heading" className="text-base font-bold">{id ? "Skenario aktif" : "Active scenario"} · {duration(scenario.duration_months)}</h3>
      <p className="font-semibold">{label(selected)} · Margin {scenario.margin_pct ?? 100}%</p>
      {canPlan && current.total_cost > budget && <p className="rounded-lg bg-risk-soft p-2 font-semibold text-risk">
        {id ? "Biaya skenario aktif melebihi anggaran." : "Active scenario exceeds the budget."}
      </p>}
      {canPlan && !applied && <p className="text-ink-2">
        {id ? "Angka berikut memakai pengaturan Anda. Rekomendasi di atas belum diterapkan." :
          "The following results use your settings. The recommendation above has not been applied."}
      </p>}
      <div className={cn("grid gap-2", cliff && "grid-cols-2")}>
        {offers.map(({ target, summary: s }) => (
          <div key={target ?? "all"} data-testid={target ? "target-comparison" : "all-comparison"}
            className={cn("grid content-start gap-2 rounded-xl border p-2.5 [overflow-wrap:anywhere]",
              selected === target ? "border-brand bg-brand-soft" : "border-line")}>
            <p className="font-semibold">{label(target)} · {id ? "biaya" : "cost"}</p>
            <p className="num font-bold">{cost(s.total_cost)}</p>
            <dl className="grid gap-1 text-xs text-ink-2">
              <div><dt>{id ? "Setelah biaya" : "After costs"}</dt><dd className="num text-base font-semibold text-ink">{short(s.net_gain)}</dd></div>
              <div><dt className="inline">ROI </dt><dd className="num inline">{pct(s.roi, locale, 0)}</dd></div>
              <div><dt className="inline">{id ? "Bertahan " : "Retained "}</dt><dd className="num inline">{signed(s.customers_saved_end, locale)}</dd></div>
              <div><dt className="inline">{t("sim.breakEven")} · </dt>
                <dd className="inline">{s.break_even_month ? t("sim.breakEvenMonth", { m: s.break_even_month }) : t(s.total_cost ? "sim.breakEvenNever" : "sim.breakEvenFree")}</dd></div>
            </dl>
            {valid && budget !== null && s.total_cost > budget && (
              <p className="text-xs font-semibold text-risk">{id ? "Melebihi batas" : "Over budget"}</p>
            )}
          </div>
        ))}
      </div>
      <p>{minimumLabel} · <strong>{minimum(active.minimum)}</strong></p>
      <p className={canPlan && active.stress > budget ? "font-semibold text-risk" : "text-ink-2"}>
        {stressLabel} · {cost(active.stress)}{canPlan && active.stress > budget && " · " + over}
      </p>
    </section>
    </>
  );
}

export function Sensitivity({ basis }: { basis: SimulationBasis }) {
  const { locale, t } = useI18n();
  const { scenario, data } = useLab();
  const id = locale === "id";
  const currency = data?.survival.dataset.currency ?? null;
  const change = scenario.churn_change_pct;
  const cases = [...new Set([0, change / 2, change])];
  return (
    <details className="text-sm text-ink-2">
      <summary className="min-h-11 cursor-pointer content-center font-semibold text-ink">
        {id ? "Seberapa peka hasilnya?" : "How sensitive is the result?"}
      </summary>
      <p>{id ? "Uji perubahan churn pada sasaran terpilih. Asumsi lain tetap. Ini skenario hipotetis." :
        "Vary churn for the selected audience, holding other inputs fixed. These are hypothetical scenarios."}</p>
      <table className="num mt-2 w-full text-right text-xs">
        <thead><tr><th className="text-left">Churn Δ</th><th>{id ? "Setelah biaya" : "After costs"}</th><th>ROI</th><th>{t("sim.breakEven")}</th></tr></thead>
        <tbody>{cases.map(v => {
          const s = simulate(basis, { ...scenario, churn_change_pct: v }).summary;
          return <tr key={v} className="border-t border-line">
            <th className="py-2 text-left">{pct(v / 100, locale, Number.isInteger(v) ? 0 : 1)}</th>
            <td>{moneyShort(s.net_gain, locale, currency)}</td><td>{pct(s.roi, locale, 0)}</td>
            <td>{s.break_even_month ? t("sim.breakEvenMonth", {m: s.break_even_month}) : "–"}</td>
          </tr>;
        })}</tbody>
      </table>
    </details>
  );
}
