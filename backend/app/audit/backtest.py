"""Backtest: forecast from data cut at month t, compare with what actually happened in t+1..t+3.

Reports MAPE of active customers and the share of actual values that landed inside the 80% and
95% prediction intervals. Shown as-is, including when it is bad.
"""

from datetime import date

from app.forecast.engine import (
    MIN_PERIODS,
    build_basis,
    hazard_table,
    history_periods,
    is_active,
    monte_carlo,
    project,
    seed_for,
)
from app.ingest.csv_guard import Customer
from app.normalize.dates import add_months, month_key, month_start
from app.platform.apperr import INSUFFICIENT_HISTORY, AppError

HORIZON = 3
MAX_CUTOFFS = 6
DRAWS = 200
METHOD = (
    "Rolling-origin backtest: for each cutoff the data is truncated (later joins removed, later "
    "churns treated as still active), the forecast is rebuilt with {draws} draws, and months "
    "1-{h} are compared with the customers actually active. MAPE = mean |forecast - actual| / actual."
)


def truncate(customers: list[Customer], cutoff: date) -> list[Customer]:
    out = []
    for c in customers:
        if c.join > cutoff:
            continue
        if c.churn is not None and c.churn > cutoff:
            c = Customer(c.customer_id, c.join, None, c.value, c.segment, c.plan, c.last_active)
        out.append(c)
    return out


def _verdict(mape: float) -> str:
    if mape < 0.05:
        return "good"
    if mape < 0.10:
        return "fair"
    return "poor"


def _calibration(coverage_80: float) -> str:
    if coverage_80 < 0.7:
        return "overconfident"
    if coverage_80 > 0.9:
        return "conservative"
    return "calibrated"


def backtest(customers: list[Customer], analysis_date: date, fingerprint: str) -> dict:
    cutoffs = []
    c = add_months(month_start(analysis_date), -HORIZON)
    while len(cutoffs) < MAX_CUTOFFS:
        trunc = truncate(customers, c)
        if not trunc or history_periods(trunc, c) < MIN_PERIODS:
            break
        cutoffs.append((c, trunc))
        c = add_months(c, -1)
    if not cutoffs:
        raise AppError(
            INSUFFICIENT_HISTORY,
            f"A backtest needs {MIN_PERIODS} months of history before a cutoff plus {HORIZON} months after it.",
            details=[{"required_months": MIN_PERIODS + HORIZON}],
        )
    results = []
    apes: list[float] = []
    flat_errors: list[float] = []
    trend_errors: list[float] = []
    months: set[str] = set()
    inside_80 = inside_95 = total = 0
    for cutoff, trunc in reversed(cutoffs):
        table = hazard_table(trunc, cutoff)
        if table.max_age < 1:
            continue
        basis = build_basis(trunc, cutoff, table=table)
        expected = project(basis, HORIZON, [1.0] * HORIZON, 1.0)
        bands = monte_carlo(table, basis, HORIZON, DRAWS, seed_for(fingerprint, cutoff.isoformat()))
        # Both baselines use the same truncated history and calendar boundaries as the model.
        last = sum(is_active(x, cutoff) for x in trunc)
        previous = add_months(cutoff, -3)
        slope = (last - sum(is_active(x, previous) for x in trunc)) / 3
        points = []
        for e, b in zip(expected, bands, strict=True):
            at = add_months(cutoff, e["month"])
            actual = sum(1 for x in customers if is_active(x, at))
            band = b["active"]
            in80 = band["p10"] <= actual <= band["p90"]
            in95 = band["p2_5"] <= actual <= band["p97_5"]
            ape = abs(e["active"] - actual) / actual if actual else None
            month = month_key(add_months(cutoff, e["month"] - 1))
            months.add(month)
            if ape is not None:
                apes.append(ape)
                flat_errors.append(abs(last - actual) / actual)
                trend = max(0, last + e["month"] * slope)
                trend_errors.append(abs(trend - actual) / actual)
            inside_80 += in80
            inside_95 += in95
            total += 1
            points.append(
                {
                    "month": month,
                    "horizon": e["month"],
                    "predicted": round(e["active"], 3),
                    "actual": actual,
                    "p10": round(band["p10"], 3),
                    "p90": round(band["p90"], 3),
                    "p2_5": round(band["p2_5"], 3),
                    "p97_5": round(band["p97_5"], 3),
                    "inside_80": in80,
                    "inside_95": in95,
                    "ape": round(ape, 6) if ape is not None else None,
                }
            )
        results.append({"cutoff": cutoff.isoformat(), "points": points})
    if not total:
        raise AppError(INSUFFICIENT_HISTORY, "No cutoff had enough active customers to test.")
    mape = sum(apes) / len(apes) if apes else None
    coverage_80 = inside_80 / total
    return {
        "method": METHOD.format(draws=DRAWS, h=HORIZON),
        "cutoffs": results,
        "points": total,
        "mape": round(mape, 6) if mape is not None else None,
        "benchmark": {
            "unique_months": len(months),
            "scored_points": len(apes),
            "last_mape": round(sum(flat_errors) / len(apes), 6) if apes else None,
            "trend_mape": round(sum(trend_errors) / len(apes), 6) if apes else None,
        },
        "coverage_80": round(coverage_80, 6),
        "coverage_95": round(inside_95 / total, 6),
        "verdict": _verdict(mape) if mape is not None else None,
        "calibration": _calibration(coverage_80),
        "warnings": [f"Only {total} forecast points were testable; coverage is a rough estimate."]
        if total < 12
        else [],
    }
