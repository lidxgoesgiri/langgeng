"""Turn survival curves into the one finding a business owner should act on.

Candidates, each tested with a one-sided Fisher exact test against a comparison group and a
Bonferroni threshold over every eligible test, counted before looking at which way each
difference points, so a healthy dataset stays quiet:

1. cohort_spike: a cohort loses more customers at some age than all other cohorts did at that
   same age (leave-one-out comparison).
2. age_spike: one age (month 2 or later) has elevated pooled churn compared with the two months
   on each side. Month 1 is skipped: early churn is the normal shape of a survival curve.

Among significant candidates the headline is the one with the most excess customers lost
(churned minus what the comparison hazard predicts): the biggest problem, not the strangest one.
If nothing passes, the finding is "stable".

Anomalies are the simpler, explicitly-thresholded rule from the spec: a month whose hazard beats
the cohort's own trailing 3-month average by at least `threshold_pp` percentage points.
"""

import math
from collections import defaultdict

from app.survival.engine import CohortCurve, KMPoint

ALPHA = 0.05
MIN_COHORT_AT_RISK = 20
MIN_OTHERS_AT_RISK = 50
ANOMALY_RULE = {"window_months": 3, "threshold_pp": 5.0, "min_at_risk": 20}


def fisher_greater(d1: int, n1: int, d0: int, n0: int) -> float:
    """One-sided Fisher exact test: P(X >= d1) when the d1 + d0 churns are spread at random
    over the n1 + n0 customers at risk (hypergeometric). Exact for small counts and still honest
    when the comparison group happens to have zero churn."""
    total, churned = n1 + n0, d1 + d0
    hi = min(churned, n1)
    if d1 <= 0:
        return 1.0
    if d1 > hi:
        return 0.0

    def log_choose(n: int, k: int) -> float:
        return math.lgamma(n + 1) - math.lgamma(k + 1) - math.lgamma(n - k + 1)

    denom = log_choose(total, n1)
    terms = [
        log_choose(churned, x) + log_choose(total - churned, n1 - x) - denom
        for x in range(d1, hi + 1)
        if n1 - x <= total - churned
    ]
    if not terms:
        return 0.0
    top = max(terms)
    return min(1.0, math.exp(top) * math.fsum(math.exp(t - top) for t in terms))


def anomalies(cohorts: list[CohortCurve]) -> list[dict]:
    window = ANOMALY_RULE["window_months"]
    out = []
    for c in cohorts:
        pts = c.curve
        for p in pts:
            t = p.month
            if t < 3 or p.at_risk < ANOMALY_RULE["min_at_risk"]:
                continue
            prev = [pts[j].hazard for j in range(max(1, t - window), t) if pts[j].at_risk > 0]
            if len(prev) < 2:
                continue
            baseline = sum(prev) / len(prev)
            excess_pp = (p.hazard - baseline) * 100
            if excess_pp >= ANOMALY_RULE["threshold_pp"]:
                out.append(
                    {
                        "cohort": c.cohort,
                        "month": t,
                        "hazard": round(p.hazard, 6),
                        "baseline": round(baseline, 6),
                        "excess_pp": round(excess_pp, 2),
                        "at_risk": p.at_risk,
                    }
                )
    out.sort(key=lambda a: -a["excess_pp"])
    return out


def _cohort_cells(cohorts: list[CohortCurve]) -> list[tuple]:
    total_n: dict[int, int] = defaultdict(int)
    total_d: dict[int, int] = defaultdict(int)
    for c in cohorts:
        for p in c.curve[1:]:
            total_n[p.month] += p.at_risk
            total_d[p.month] += p.churned
    cells = []
    for c in cohorts:
        for p in c.curve[1:]:
            n0 = total_n[p.month] - p.at_risk
            d0 = total_d[p.month] - p.churned
            if p.at_risk >= MIN_COHORT_AT_RISK and n0 >= MIN_OTHERS_AT_RISK:
                cells.append(("cohort_spike", c.cohort, p, d0, n0, p.hazard > d0 / n0))
    return cells


def _age_cells(pooled: list[KMPoint]) -> list[tuple]:
    usable = {p.month: p for p in pooled[1:] if p.at_risk >= MIN_OTHERS_AT_RISK}
    cells = []
    for t, p in usable.items():
        if t < 2:
            continue
        around = [usable[m] for m in range(t - 2, t + 3) if m != t and m in usable]
        if len(around) < 2:
            continue
        d0 = sum(a.churned for a in around)
        n0 = sum(a.at_risk for a in around)
        prev = usable[t - 1].hazard if t - 1 in usable else 0.0
        cells.append(("age_spike", None, p, d0, n0, p.hazard > prev and p.hazard > d0 / n0))
    return cells


def headline_finding(cohorts: list[CohortCurve], pooled: list[KMPoint]) -> dict:
    cells = _cohort_cells(cohorts) + _age_cells(pooled)
    # m counts every eligible test; dropping the ones that point the wrong way first would
    # shrink m after seeing the data and make the threshold too loose.
    threshold = ALPHA / max(len(cells), 1)
    best = None
    for kind, cohort, p, d0, n0, rising in cells:
        if not rising:
            continue  # one-sided: a lower rate can never be the spike
        p_value = fisher_greater(p.churned, p.at_risk, d0, n0)
        if p_value > threshold:
            continue
        rate = d0 / n0
        excess = p.churned - p.at_risk * rate
        if best is None or excess > best[0]:
            best = (excess, kind, cohort, p, rate, p_value)
    if best is not None:
        excess, kind, cohort, p, rate, p_value = best
        # Descriptive range uses visible cells only. The test itself uses the pooled curve,
        # which can also include the small tails suppressed on individual curves.
        rates = [c.curve[p.month].hazard for c in cohorts if len(c.curve) > p.month]
        spread = {}
        if kind == "age_spike" and rates:
            spread["cohort_range"] = {
                "count": len(rates),
                "low": round(min(rates), 6),
                "high": round(max(rates), 6),
            }
        return {
            **spread,
            "type": kind,
            "cohort": cohort,
            "month": p.month,
            "lost_customers": p.churned,
            "at_risk": p.at_risk,
            "hazard": round(p.hazard, 6),
            "comparison_hazard": round(rate, 6),
            # Four decimals, so every reader rounds the true ratio once (4.3479 -> 4.3, not 4.35 -> 4.4).
            "ratio": round(p.hazard / rate, 4) if rate > 0 else None,
            "excess_customers": round(excess, 1),
            "p_value": float(f"{p_value:.3g}"),
            "alpha_bonferroni": float(f"{threshold:.3g}"),
            "comparisons": len(cells),
            "test": (
                "one-sided Fisher exact test vs all other cohorts at the same age"
                if kind == "cohort_spike"
                else "one-sided Fisher exact test vs the two months on each side, all cohorts"
            )
            + "; Bonferroni-corrected; largest excess loss wins",
        }
    steady = [p for p in pooled[1:] if p.at_risk >= MIN_OTHERS_AT_RISK]
    d = sum(p.churned for p in steady)
    n = sum(p.at_risk for p in steady)
    return {
        "type": "stable",
        "cohort": None,
        "month": None,
        "lost_customers": d,
        "at_risk": n,
        "hazard": round(d / n, 6) if n else None,
        "comparison_hazard": None,
        "ratio": None,
        "excess_customers": None,
        "p_value": None,
        "alpha_bonferroni": float(f"{threshold:.3g}"),
        "comparisons": len(cells),
        "test": "no cohort-age cell or age passed the Bonferroni-corrected Fisher exact test",
    }
