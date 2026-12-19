import { Button } from "@/components/ui/button";
import type { SimulationBasis } from "@/lib/api/types";
import { bestOffer, simulate, type Offer, type SimResult } from "@/lib/engine/simulate";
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
  const offers: Offer[] = (cliff ? [null, cliff] : [null]).map(target => ({
    target,
    summary: target === selected ? current : simulate(basis, { ...scenario, target_age: target }).summary,
  }));
  const best = budget === null ? null : bestOffer(offers, budget);
  const label = (target: number | null) => target ? t("sim.target.cliff", { m: target }) : t("sim.target.all");
  const short = (n: number) => moneyShort(n, locale, currency);
  const unit = currencySymbol(currency, locale).trim();
  const digits = currency === "IDR" ? 0 : 2;
  // Round costs up for display so the suggested minimum budget always covers the projection.
  const cost = (amount: number) => money(Math.ceil(amount * 10 ** digits) / 10 ** digits, locale, currency, digits);
  const valid = budget === null || (budget >= 0 && budget <= Number.MAX_SAFE_INTEGER);
  const noRoom = budget !== null && offers.every(o => o.summary.total_cost > budget);
  return (
    <section aria-labelledby="budget-heading" className="grid min-w-0 gap-3 border-y border-line py-4 text-sm">
      <h3 className="font-bold text-base" id="budget-heading">{id ? "Optimasi anggaran" : "Budget optimizer"}</h3>
      <p className="text-ink-2">
        {id ? "Cari kontribusi program tertinggi selama 12 bulan dengan asumsi dan durasi yang sama. Biaya adalah estimasi, dibulatkan ke atas." :
          "Find the highest 12-month program contribution at the same assumptions and duration. Estimated costs are rounded up for display."}
      </p>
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
      {!valid && <p role="alert" className="text-risk">{id ? "Masukkan anggaran valid mulai dari nol." : "Enter a valid nonnegative budget."}</p>}
      <div className={cn("grid gap-2", cliff && "grid-cols-2")}>
        {offers.map(({ target, summary: s }) => (
          <div key={target ?? "all"} data-testid={target ? "target-comparison" : "all-comparison"}
            className={cn("grid content-start gap-2 rounded-xl border p-2.5 [overflow-wrap:anywhere]",
              best?.target === target ? "border-brand bg-brand-soft" : "border-line")}>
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
      {valid && budget !== null && (
        <div role="status" data-testid="budget-choice" className="grid gap-2">
          {best ? <>
            <p className="font-semibold text-brand">{id ? "Pilihan terbaik" : "Best fit"} · {label(best.target)} · {short(best.summary.net_gain)}</p>
            {best.target !== selected ?
              <Button onClick={() => setScenario({ target_age: best.target })}>{id ? "Terapkan pilihan" : "Apply choice"}</Button> :
              <p>{id ? "Sudah diterapkan di simulator." : "Already selected in the simulator."}</p>}
          </> : <>
            <p className="font-semibold">{id ? "Tanpa program" : "No program"}</p>
            <p>{noRoom ? (id ? "Semua pilihan melebihi anggaran." : "All options exceed the budget.") :
              (id ? "Tidak ada pilihan dalam anggaran yang memberi kontribusi positif." : "No affordable offer makes a positive contribution.")}</p>
          </>}
        </div>
      )}
    </section>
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
