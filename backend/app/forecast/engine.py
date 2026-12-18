"""Six-month forecast of active customers, churn and MRR with prediction intervals.

Basis: the pooled hazard by customer age (all cohorts together), applied to the customers active
today grouped by age, plus an assumed number of new customers per month.

Central line: closed-form expected value (the same `project` the simulator uses, so the
simulator's baseline equals the forecast exactly).
Bands: Monte Carlo prediction intervals. Each draw resamples every age's hazard with a parametric
bootstrap (churned ~ Binomial(at_risk, hazard)), then simulates the months with binomial churn
among the active customers and Poisson new arrivals. Parameter uncertainty and month-to-month
randomness are both inside the band, so it is a prediction interval, not a confidence band.
"""

import hashlib
import math
import random
from dataclasses import dataclass
from datetime import date

from app.ingest.csv_guard import Customer
from app.normalize.dates import (
    add_months,
    forecast_start,
    full_months_between,
    month_key,
    month_start,
    previous_complete_month,
)
from app.platform.apperr import INSUFFICIENT_HISTORY, AppError
from app.survival.engine import CohortCurve, KMPoint, cohort_curves, pooled_curve
from app.survival.findings import headline_finding

MIN_AT_RISK = 10  # ages with fewer customers at risk are too noisy to project from
TAIL_AGES = 3
DRAWS = 400
MIN_PERIODS = 3
QUANTILES = (
    ("p2_5", 0.025),
    ("p10", 0.10),
    ("p25", 0.25),
    ("p50", 0.50),
    ("p75", 0.75),
    ("p90", 0.90),
    ("p97_5", 0.975),
)
METHOD = (
    "Pooled age-specific hazards from Kaplan-Meier; expected path in closed form; prediction "
    "intervals from {draws} Monte Carlo draws with parametric bootstrap of each age's hazard "
    "(churned ~ Binomial(at_risk, hazard)), binomial churn among active customers and Gamma-Poisson "
    "new arrivals (dispersion fitted to the last 12 months of joins). Ages beyond the last age with at least {min_at_risk} customers at risk use the "
    "pooled hazard of the last {tail} reliable ages (extrapolated). Seed derived from the payload."
)


@dataclass(frozen=True)
class HazardTable:
    events: tuple[int, ...]  # index = age in months, 0..max_age
    at_risk: tuple[int, ...]
    hazard: tuple[float, ...]
    tail: float
    max_age: int
    excluded: tuple[str, int] | None = None

    def at(self, age: int) -> float:
        return self.hazard[age] if age <= self.max_age else self.tail


def hazard_table(customers: list[Customer], analysis_date: date) -> HazardTable:
    # Refit on this snapshot only, including each rolling backtest cutoff.
    curve = pooled_curve(customers, analysis_date)
    cohorts = cohort_curves(customers, analysis_date)
    return baseline_table(cohorts, curve, headline_finding(cohorts, curve))


def baseline_table(cohorts: list[CohortCurve], curve: list[KMPoint], finding: dict) -> HazardTable:
    # Preserve the pooled tail (including small cohorts) and all other ages.
    excluded = None
    events = []
    at_risk = []
    for p in curve:
        d, n = p.churned, p.at_risk
        if finding["type"] == "cohort_spike" and p.month == finding["month"]:
            cell = next(c for c in cohorts if c.cohort == finding["cohort"]).curve[p.month]
            d -= cell.churned
            n -= cell.at_risk
            excluded = (finding["cohort"], p.month)
        if p.month and n < MIN_AT_RISK:
            break
        events.append(d)
        at_risk.append(n)
    max_age = max(0, len(events) - 1)
    hazard = tuple([0.0] + [events[a] / at_risk[a] for a in range(1, max_age + 1)])
    tail_ages = range(max(1, max_age - TAIL_AGES + 1), max_age + 1)
    n = sum(at_risk[a] for a in tail_ages)
    tail = sum(events[a] for a in tail_ages) / n if n else 0.0
    return HazardTable(tuple(events), tuple(at_risk), hazard, tail, max_age, excluded)


def history_periods(customers: list[Customer], analysis_date: date) -> int:
    first = min(c.join for c in customers)
    return full_months_between(month_start(first), month_start(analysis_date))


def is_active(c: Customer, d: date) -> bool:
    # Calendar convention used everywhere: a month row covers (start, stop], so a join or churn
    # dated on the 1st belongs to the month that ends that day, and every row keeps
    # active(stop) = active(start) + joins - churns exactly.
    return c.join <= d and (c.churn is None or c.churn > d)


def require_history(customers: list[Customer], analysis_date: date) -> None:
    periods = history_periods(customers, analysis_date) if customers else 0
    if periods < MIN_PERIODS:
        raise AppError(
            INSUFFICIENT_HISTORY,
            f"Forecasting needs at least {MIN_PERIODS} complete months of history; this data has {periods}.",
            details=[{"periods": periods, "required": MIN_PERIODS}],
        )


def new_customer_rate(customers: list[Customer], analysis_date: date) -> tuple[float, float]:
    """Average joins per month and their average value over the last 3 complete months."""
    _, end = previous_complete_month(analysis_date)
    start = add_months(end, -3)
    joined = [c for c in customers if start < c.join <= end]
    pool = joined or customers
    avg_value = sum(c.value for c in pool) / len(pool) if pool else 0.0
    return len(joined) / 3.0, avg_value


def arrival_dispersion(customers: list[Customer], analysis_date: date) -> float | None:
    """Gamma-Poisson shape k for monthly joins, by method of moments over up to 12 complete
    months (variance = mean + mean^2 / k). None when joins are no more variable than Poisson."""
    _, end = previous_complete_month(analysis_date)
    first = month_start(min(c.join for c in customers))
    counts = []
    for i in range(12, 0, -1):
        start = add_months(end, -i)
        if start < first:
            continue
        stop = add_months(start, 1)
        counts.append(sum(1 for c in customers if start < c.join <= stop))
    if len(counts) < 3:
        return None
    mean = sum(counts) / len(counts)
    var = sum((x - mean) ** 2 for x in counts) / (len(counts) - 1)
    if mean <= 0 or var <= mean:
        return None
    return mean * mean / (var - mean)


def build_basis(
    customers: list[Customer],
    analysis_date: date,
    new_per_month: float | None = None,
    *,
    table: HazardTable | None = None,
) -> dict:
    """Everything the simulator needs, in plain JSON so the browser can run the same projection."""
    table = table or hazard_table(customers, analysis_date)
    groups: dict[int, list[float]] = {}
    for c in customers:
        if is_active(c, analysis_date):
            age = full_months_between(c.join, analysis_date)
            g = groups.setdefault(age, [0, 0.0])
            g[0] += 1
            g[1] += c.value
    rate, avg_value = new_customer_rate(customers, analysis_date)
    dispersion = arrival_dispersion(customers, analysis_date) if new_per_month is None else None
    return {
        "start_month": month_key(forecast_start(analysis_date)),
        "hazard": list(table.hazard),
        "tail_hazard": table.tail,
        "max_reliable_age": table.max_age,
        "groups": [
            {"age": age, "count": int(g[0]), "value": g[1]} for age, g in sorted(groups.items())
        ],
        "new_per_month": rate if new_per_month is None else float(new_per_month),
        "new_per_month_source": "average of the last 3 complete months"
        if new_per_month is None
        else "set by user",
        "avg_value_new": avg_value,
        "arrival_dispersion": dispersion,
    }


def project(
    basis: dict,
    horizon: int,
    multiplier: list[float],
    price_factor: float,
    target_age: int | None = None,
) -> list[dict]:
    """Expected path. Mirrored line by line in frontend/src/lib/engine/simulate.ts (parity test).

    With `target_age`, the multiplier only reaches customers entering that month of life, and
    `start_targeted` counts them; without it, every customer is targeted.

    Plain loops on purpose: Python's sum() uses compensated summation and JavaScript does not,
    so built-ins would make the two engines disagree in the last bits.
    """
    hazard = basis["hazard"]
    tail = basis["tail_hazard"]
    cohorts = []
    for g in basis["groups"]:
        per_customer = g["value"] / g["count"] if g["count"] > 0 else 0.0
        cohorts.append([g["age"], float(g["count"]), per_customer])
    rows = []
    for m in range(1, horizon + 1):
        mult = multiplier[m - 1]
        start_active = 0.0
        for c in cohorts:
            start_active += c[1]
        churned = 0.0
        start_targeted = 0.0
        for c in cohorts:
            age = c[0] + 1
            h = hazard[age] if age < len(hazard) else tail
            if target_age is None or age == target_age:
                h = h * mult
                start_targeted += c[1]
            if h > 1.0:
                h = 1.0
            lost = c[1] * h
            c[1] = c[1] - lost
            c[0] = age
            churned += lost
        cohorts.append([0, basis["new_per_month"], basis["avg_value_new"]])
        active = 0.0
        mrr = 0.0
        for c in cohorts:
            active += c[1]
            mrr += c[1] * c[2] * price_factor
        rows.append(
            {
                "month": m,
                "start_active": start_active,
                "start_targeted": start_targeted,
                "active": active,
                "churned": churned,
                "mrr": mrr,
            }
        )
    return rows


def seed_for(*parts: str) -> int:
    digest = hashlib.sha256("|".join(parts).encode()).hexdigest()
    return int(digest[:16], 16)


def _poisson(rng: random.Random, lam: float) -> int:
    total = 0
    while lam > 30.0:  # split so exp(-lam) never underflows; a sum of Poissons is Poisson
        total += _poisson(rng, 30.0)
        lam -= 30.0
    limit = math.exp(-lam)
    k, p = 0, rng.random()
    while p > limit:
        k += 1
        p *= rng.random()
    return total + k


def _quantile(sorted_values: list[float], q: float) -> float:
    if not sorted_values:
        return 0.0
    pos = (len(sorted_values) - 1) * q
    lo = math.floor(pos)
    hi = min(lo + 1, len(sorted_values) - 1)
    return sorted_values[lo] + (sorted_values[hi] - sorted_values[lo]) * (pos - lo)


def _band(values: list[float]) -> dict:
    s = sorted(values)
    return {name: _quantile(s, q) for name, q in QUANTILES}


def monte_carlo(
    table: HazardTable, basis: dict, horizon: int, draws: int, seed: int
) -> list[dict[str, dict]]:
    rng = random.Random(seed)  # noqa: S311 - seeded Monte Carlo, reproducible by design
    lam = basis["new_per_month"]
    k = basis.get("arrival_dispersion")
    value_new = basis["avg_value_new"]
    tail_ages = range(max(1, table.max_age - TAIL_AGES + 1), table.max_age + 1)
    samples = [{"active": [], "churned": [], "mrr": [], "churn_rate": []} for _ in range(horizon)]
    for _ in range(draws):
        drawn = [0] * (table.max_age + 1)
        hz = [0.0] * (table.max_age + 1)
        for a in range(1, table.max_age + 1):
            drawn[a] = rng.binomialvariate(table.at_risk[a], table.hazard[a])
            hz[a] = drawn[a] / table.at_risk[a]
        n_tail = sum(table.at_risk[a] for a in tail_ages)
        tail = sum(drawn[a] for a in tail_ages) / n_tail if n_tail else table.tail
        cohorts = [
            [g["age"], g["count"], g["value"] / g["count"] if g["count"] else 0.0]
            for g in basis["groups"]
        ]
        # The arrival rate itself is uncertain: draw one level per path (Gamma-Poisson).
        rate = rng.gammavariate(k, lam / k) if k and lam > 0 else lam
        for m in range(horizon):
            start = sum(c[1] for c in cohorts)
            churned = 0
            for c in cohorts:
                age = c[0] + 1
                h = hz[age] if age <= table.max_age else tail
                lost = rng.binomialvariate(c[1], h) if c[1] > 0 and h > 0 else 0
                c[1] -= lost
                c[0] = age
                churned += lost
            cohorts.append([0, _poisson(rng, rate), value_new])
            s = samples[m]
            s["active"].append(float(sum(c[1] for c in cohorts)))
            s["churned"].append(float(churned))
            s["mrr"].append(sum(c[1] * c[2] for c in cohorts))
            s["churn_rate"].append(churned / start if start else 0.0)
    return [{k: _band(v) for k, v in s.items()} for s in samples]


def history(customers: list[Customer], analysis_date: date, months: int = 12) -> list[dict]:
    _, end = previous_complete_month(analysis_date)
    rows = []
    for i in range(months, 0, -1):
        start = add_months(end, -i)
        stop = add_months(start, 1)
        base = [c for c in customers if is_active(c, start)]
        joined = sum(1 for c in customers if start < c.join <= stop)
        if not base and not joined:
            continue
        churned = sum(1 for c in base if c.churn is not None and c.churn <= stop)
        active_end = [c for c in customers if is_active(c, stop)]
        rows.append(
            {
                "month": month_key(start),
                "active": len(active_end),
                "new": joined,
                "churned": churned,
                "churn_rate": round(churned / len(base), 6) if base else None,
                "mrr": round(sum(c.value for c in active_end), 2),
            }
        )
    return rows


def forecast(
    customers: list[Customer],
    analysis_date: date,
    horizon: int,
    fingerprint: str,
    new_per_month: float | None = None,
    draws: int = DRAWS,
) -> dict:
    require_history(customers, analysis_date)
    table = hazard_table(customers, analysis_date)
    if table.max_age < 1:
        raise AppError(
            INSUFFICIENT_HISTORY,
            f"Too few customers to estimate monthly churn: month 1 needs at least {MIN_AT_RISK} customers at risk.",
            details=[{"min_at_risk": MIN_AT_RISK}],
        )
    basis = build_basis(customers, analysis_date, new_per_month, table=table)
    expected = project(basis, horizon, [1.0] * horizon, 1.0)
    seed = seed_for(fingerprint, str(horizon), repr(basis["new_per_month"]), str(draws))
    bands = monte_carlo(table, basis, horizon, draws, seed)
    start = forecast_start(analysis_date)
    points = []
    for e, b in zip(expected, bands, strict=True):
        points.append(
            {
                "month": month_key(add_months(start, e["month"] - 1)),
                "step": e["month"],
                "active": {"expected": round(e["active"], 3), **_rounded(b["active"], 3)},
                "churned": {"expected": round(e["churned"], 3), **_rounded(b["churned"], 3)},
                "mrr": {"expected": round(e["mrr"], 2), **_rounded(b["mrr"], 2)},
                "churn_rate": {
                    "expected": round(e["churned"] / e["start_active"], 6)
                    if e["start_active"]
                    else 0.0,
                    **_rounded(b["churn_rate"], 6),
                },
            }
        )
    warnings = []
    excluded = []
    if table.excluded:
        cohort, age = table.excluded
        excluded.append({"cohort": cohort, "month": age})
        warnings.append(f"COHORT_SPIKE_EXCLUDED: baseline omits {cohort} at age {age} only.")
    if start < analysis_date:
        warnings.append(
            f"PARTIAL_MONTH_GAP: history ends {start}, projection starts from {analysis_date}."
        )
    if table.max_age < horizon:
        warnings.append(
            f"Only {table.max_age} months of customer age have at least {MIN_AT_RISK} customers at risk; older ages reuse the last observed hazard."
        )
    return {
        "method": METHOD.format(draws=draws, min_at_risk=MIN_AT_RISK, tail=TAIL_AGES),
        "horizon_months": horizon,
        "interval_kind": "prediction",
        "assumptions": {
            "new_customers_per_month": round(basis["new_per_month"], 3),
            "new_customers_source": basis["new_per_month_source"],
            "avg_value_new": round(basis["avg_value_new"], 2),
            "arrival_dispersion_k": round(basis["arrival_dispersion"], 3)
            if basis["arrival_dispersion"]
            else None,
            "draws": draws,
            "excluded_cohort_cells": excluded,
            "tail_hazard": round(table.tail, 6),
            "max_reliable_age": table.max_age,
            "seed": seed,
        },
        "history": history(customers, analysis_date),
        "forecast": points,
        "simulation_basis": basis,
        "warnings": warnings,
    }


def _rounded(band: dict, digits: int) -> dict:
    return {k: round(v, digits) for k, v in band.items()}
