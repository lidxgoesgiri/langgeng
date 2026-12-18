"""The four KPI cards: active customers, monthly churn, median lifetime, MRR at risk."""

from datetime import date

from app.forecast.engine import HazardTable, is_active
from app.ingest.csv_guard import Customer
from app.normalize.dates import add_months, full_months_between, month_key, previous_complete_month


def _month_churn(
    customers: list[Customer], start: date, stop: date
) -> tuple[float | None, float, int]:
    """Share of customers active at `start` who churned by `stop`, their MRR, and the base size."""
    base = [c for c in customers if is_active(c, start)]
    lost = [c for c in base if c.churn is not None and c.churn <= stop]
    rate = len(lost) / len(base) if base else None
    return rate, sum(c.value for c in lost), len(base)


def kpis(
    customers: list[Customer], analysis_date: date, table: HazardTable, median: int | None
) -> dict:
    active = [c for c in customers if is_active(c, analysis_date)]
    month_ago = add_months(analysis_date, -1)
    active_prev = sum(1 for c in customers if is_active(c, month_ago))
    start, stop = previous_complete_month(analysis_date)
    rate, lost_mrr, base = _month_churn(customers, start, stop)
    rate_prev, _, _ = _month_churn(customers, add_months(start, -1), start)
    at_risk = 0.0
    for c in active:
        at_risk += c.value * table.at(full_months_between(c.join, analysis_date) + 1)
    mrr = 0.0
    for c in active:
        mrr += c.value
    return {
        "period": month_key(start),
        "prev_period": month_key(add_months(start, -1)),
        "active_customers": len(active),
        "active_customers_prev": active_prev,
        "monthly_churn_rate": round(rate, 6) if rate is not None else None,
        "monthly_churn_rate_prev": round(rate_prev, 6) if rate_prev is not None else None,
        "churn_base": base,
        "median_lifetime_months": median,
        "mrr": round(mrr, 2),
        "mrr_at_risk": round(at_risk, 2),
        "mrr_lost_last_month": round(lost_mrr, 2),
    }
