"""Seeded generator for the synthetic demo datasets. Same spec + seed -> byte-identical CSV.

Every customer walks month by month through a hazard curve (base hazard by age x segment and plan
multipliers, plus optional spikes such as a promo that ends in month 3). Most cancellations land
on a renewal date, the rest inside the month, the way subscription churn looks in practice.
"""

import calendar
import csv
import io
import random
from dataclasses import dataclass, field
from datetime import date, timedelta

from app.normalize.dates import add_months, month_key


@dataclass(frozen=True)
class Plan:
    name: str
    weight: float
    prices: tuple[int, ...]
    hazard_mult: float = 1.0


@dataclass(frozen=True)
class Segment:
    name: str
    weight: float
    hazard_mult: float = 1.0


@dataclass(frozen=True)
class Spike:
    """Extra hazard at one age, for one cohort (or all cohorts) and optionally one plan."""

    age: int
    extra: float
    cohort: str | None = None
    plan: str | None = None


@dataclass(frozen=True)
class Spec:
    seed: int
    analysis_date: date
    first_cohort: date
    cohorts: int
    base_size: float
    growth: float  # multiplicative growth of cohort size per month
    hazard: tuple[float, ...]  # index 0 = month 1; the last value repeats
    plans: tuple[Plan, ...]
    segments: tuple[Segment, ...]
    id_prefix: str
    size_overrides: dict[str, float] = field(default_factory=dict)
    plan_overrides: dict[str, tuple[Plan, ...]] = field(default_factory=dict)
    spikes: tuple[Spike, ...] = ()


def _pick(rng: random.Random, items):
    r = rng.random() * sum(i.weight for i in items)
    for item in items:
        r -= item.weight
        if r <= 0:
            return item
    return items[-1]


def generate(spec: Spec) -> str:
    rng = random.Random(spec.seed)  # noqa: S311 - seeded synthetic data, not security
    out = io.StringIO()
    writer = csv.writer(out, lineterminator="\n")
    writer.writerow(["customer_id", "join_date", "churn_date", "monthly_value", "segment", "plan"])
    serial = 0
    for k in range(spec.cohorts):
        start = add_months(spec.first_cohort, k)
        key = month_key(start)
        days = calendar.monthrange(start.year, start.month)[1]
        mean = spec.base_size * (spec.growth**k) * spec.size_overrides.get(key, 1.0)
        size = max(1, round(rng.gauss(mean, mean * 0.08)))
        plans = spec.plan_overrides.get(key, spec.plans)
        for _ in range(size):
            join = start + timedelta(days=rng.randrange(days))
            if join >= spec.analysis_date:
                continue
            serial += 1
            plan = _pick(rng, plans)
            segment = _pick(rng, spec.segments)
            price = rng.choice(plan.prices)
            churn = None
            age = 1
            while True:
                month_end = add_months(join, age)
                month_begin = add_months(join, age - 1)
                if month_begin > spec.analysis_date:
                    break
                h = (
                    spec.hazard[min(age, len(spec.hazard)) - 1]
                    * plan.hazard_mult
                    * segment.hazard_mult
                )
                for s in spec.spikes:
                    if s.age == age and (s.cohort in (None, key)) and (s.plan in (None, plan.name)):
                        h += s.extra
                if rng.random() < min(h, 0.95):
                    if rng.random() < 0.7:
                        churn = month_end
                    else:
                        span = (month_end - month_begin).days
                        churn = month_begin + timedelta(days=1 + rng.randrange(max(span - 1, 1)))
                    break
                age += 1
            if churn is not None and churn > spec.analysis_date:
                churn = None  # has not happened yet at the analysis date
            writer.writerow(
                [
                    f"{spec.id_prefix}-{serial:05d}",
                    join.isoformat(),
                    churn.isoformat() if churn else "",
                    price,
                    segment.name,
                    plan.name,
                ]
            )
    return out.getvalue()
