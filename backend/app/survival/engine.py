"""Kaplan-Meier survival in whole months, with hazard rates and Greenwood log-log bands.

survival(t) = survival(t-1) * (1 - churned(t) / at_risk(t)). A customer still active at the
analysis date is right-censored after the last month of life that is fully observed. A churn
inside a month that is still running at the analysis date is held back the same way, so the
newest month of every cohort is not biased upward by counting its churners but not its survivors.
A curve stops before the first month with fewer than MIN_TAIL_AT_RISK customers at risk: the one or
two customers who joined on the 1st would otherwise draw a 0% or 100% step at the end.
"""

import math
from collections import defaultdict
from dataclasses import dataclass
from datetime import date

from app.ingest.csv_guard import Customer
from app.normalize.dates import churn_month, full_months_between, month_key

Z95 = 1.959963984540054
SMALL_COHORT = 30
MIN_TAIL_AT_RISK = 5


@dataclass(frozen=True, slots=True)
class Spell:
    duration: int  # month of churn when event, else complete months observed
    event: bool


def to_spell(c: Customer, analysis_date: date) -> Spell:
    observed = full_months_between(c.join, analysis_date)
    if c.churn is not None and c.churn <= analysis_date:
        month = churn_month(c.join, c.churn)
        if month <= observed:
            return Spell(month, True)
    return Spell(observed, False)


def _loglog_band(survival: float, greenwood: float) -> tuple[float, float]:
    if survival <= 0.0 or survival >= 1.0 or greenwood <= 0.0:
        return survival, survival
    se = math.sqrt(greenwood) / abs(math.log(survival))
    return survival ** math.exp(Z95 * se), survival ** math.exp(-Z95 * se)


@dataclass(frozen=True, slots=True)
class KMPoint:
    month: int
    at_risk: int
    churned: int
    censored: int
    survival: float
    ci_low: float
    ci_high: float

    @property
    def hazard(self) -> float:
        return self.churned / self.at_risk if self.month and self.at_risk else 0.0

    def as_dict(self) -> dict:
        return {
            "month": self.month,
            "at_risk": self.at_risk,
            "churned": self.churned,
            "censored": self.censored,
            "survival": round(self.survival, 6),
            "ci_low": round(self.ci_low, 6),
            "ci_high": round(self.ci_high, 6),
            "hazard": round(self.hazard, 6),
        }


def kaplan_meier(spells: list[Spell]) -> list[KMPoint]:
    if not spells:
        return []
    horizon = max(s.duration for s in spells)
    events = [0] * (horizon + 1)
    censored = [0] * (horizon + 1)
    for s in spells:
        if s.event:
            events[s.duration] += 1
        else:
            censored[s.duration] += 1
    at_risk = len(spells)
    survival = 1.0
    greenwood = 0.0
    curve: list[KMPoint] = []
    for t in range(horizon + 1):
        if at_risk <= 0:
            break
        d = events[t]
        if t > 0:
            survival *= 1.0 - d / at_risk
            if d < at_risk:
                greenwood += d / (at_risk * (at_risk - d))
        low, high = _loglog_band(survival, greenwood)
        curve.append(KMPoint(t, at_risk, d, censored[t], survival, low, high))
        at_risk -= d + censored[t]
    return curve


def trim_tail(curve: list[KMPoint]) -> list[KMPoint]:
    for i, p in enumerate(curve):
        if p.month and p.at_risk < MIN_TAIL_AT_RISK:
            return curve[:i]
    return curve


def median_lifetime(curve: list[KMPoint]) -> int | None:
    """First month where survival drops to 0.5 or below; None when the curve never gets there."""
    for p in curve:
        if p.survival <= 0.5:
            return p.month
    return None


@dataclass(frozen=True)
class CohortCurve:
    cohort: str
    customers: int
    curve: list[KMPoint]

    @property
    def small(self) -> bool:
        return self.customers < SMALL_COHORT

    def as_dict(self) -> dict:
        median = median_lifetime(self.curve)
        last = self.curve[-1].month if self.curve else 0
        return {
            "cohort": self.cohort,
            "customers": self.customers,
            "small": self.small,
            "median_lifetime_months": median,
            "median_note": None
            if median is not None
            else f"Survival stays above 50% for all {last} observed months.",
            "curve": [p.as_dict() for p in self.curve],
            "hazard": [round(p.hazard, 6) for p in self.curve],
        }


def cohort_curves(customers: list[Customer], analysis_date: date) -> list[CohortCurve]:
    groups: dict[str, list[Spell]] = defaultdict(list)
    for c in customers:
        groups[month_key(c.join)].append(to_spell(c, analysis_date))
    return [CohortCurve(k, len(v), trim_tail(kaplan_meier(v))) for k, v in sorted(groups.items())]


def pooled_curve(customers: list[Customer], analysis_date: date) -> list[KMPoint]:
    return trim_tail(kaplan_meier([to_spell(c, analysis_date) for c in customers]))
