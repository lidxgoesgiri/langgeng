import type { Backtest, Finding, Forecast } from "@/lib/api/types";
import { monthLabel, pct } from "@/lib/format";
import { useI18n } from "@/lib/i18n";

export function ForecastEvidence({ backtest }: { backtest: Backtest }) {
  const { t, locale } = useI18n();
  const b = backtest.benchmark;
  if (!b || !backtest.points) return null;
  return (
    <div data-testid="forecast-evidence" className="mt-4 grid gap-3 border-t border-line pt-4 text-sm text-ink-2">
      {b.scored_points > 0 ? (
        <>
          <p className="font-semibold text-ink">{t("bt.compare")}</p>
          <dl className="grid grid-cols-3 gap-2">
            {[
              ["Langgeng", pct(backtest.mape, locale, 2)],
              [t("bt.trend"), pct(b.trend_mape, locale, 2)],
              [t("bt.last"), pct(b.last_mape, locale, 2)],
            ].map(([label, value]) => (
              <div key={label} className="flex flex-col justify-between">
                <dt>{label}</dt>
                <dd className="num text-lg font-semibold text-ink">{value}</dd>
              </div>
            ))}
          </dl>
          {b.trend_mape !== null && backtest.mape !== null && b.trend_mape < backtest.mape && (
            <p className="font-semibold text-risk" data-testid="trend-warning">
              {locale === "id" ? "Tren tiga bulan lebih akurat pada pengujian ini." : "The three-month trend was more accurate in this test."}
            </p>
          )}
          {b.scored_points < backtest.points && <p>{t("bt.nonzero", { n: b.scored_points })}</p>}
        </>
      ) : <p>{t("bt.noMape")}</p>}
      <p>{t("bt.scope", { points: backtest.points, months: b.unique_months })}</p>
      <p className="num font-medium text-ink">{t("bt.cov80")} · {pct(backtest.coverage_80, locale, 0)}
        <br />{t("bt.cov95")} · {pct(backtest.coverage_95, locale, 0)}</p>
      <p>{t("bt.horizon")}</p>
    </div>
  );
}

export function TargetBasis({ finding, forecast }: { finding: Finding; forecast: Forecast }) {
  const { locale, t } = useI18n();
  const m = finding.month;
  if (!m || finding.type === "stable") return null;
  const basis = forecast.simulation_basis;
  const base = pct(basis.hazard[m] ?? basis.tail_hazard, locale, 2);
  const excluded = forecast.assumptions.excluded_cohort_cells?.some(
    cell => cell.month === m && cell.cohort === finding.cohort,
  );
  return (
    <p data-testid="target-basis" className="text-sm leading-relaxed text-ink-2">
      {excluded
        ? t("sim.excluded", { m, base, cohort: monthLabel(finding.cohort, locale), observed: pct(finding.hazard, locale) })
        : t(finding.type === "age_spike" ? "sim.shared" : "sim.base", { m, base })}
    </p>
  );
}
