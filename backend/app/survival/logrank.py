"""Log-rank test: do groups of customers (plans or segments) leave on different curves?

Mantel-Haenszel form over months of customer life. In month t each group expects its share of
that month's churn, E = at_risk_g * churned_all / at_risk_all. Summed over months, observed minus
expected churn per group gives chi2 = (O - E)' V^-1 (O - E) on k - 1 degrees of freedom, with V
the hypergeometric covariance. Groups under MIN_GROUP customers are left out of the test.
"""

import math

from app.ingest.csv_guard import Customer
from app.survival.engine import Spell, kaplan_meier, median_lifetime, to_spell, trim_tail

MIN_GROUP = 30
MAX_GROUPS = 8
TEST = "log-rank (Mantel-Haenszel) test over months of customer life"


def chi2_sf(x: float, df: int) -> float:
    """P(X >= x) for a chi-square variable with integer `df`, in closed form."""
    if x <= 0:
        return 1.0
    h = x / 2
    if df % 2 == 0:
        term = total = 1.0
        for i in range(1, df // 2):
            term *= h / i
            total += term
        return min(1.0, math.exp(-h) * total)
    total = math.erfc(math.sqrt(h))
    for i in range(1, (df + 1) // 2):
        total += math.exp((i - 0.5) * math.log(h) - h - math.lgamma(i + 0.5))
    return min(1.0, total)


def _quadratic_form(x: list[float], m: list[list[float]]) -> float | None:
    """x' M^-1 x by Gauss-Jordan elimination; None when M is singular."""
    n = len(x)
    a = [row[:] + [x[i]] for i, row in enumerate(m)]
    for col in range(n):
        pivot = max(range(col, n), key=lambda r: abs(a[r][col]))
        if abs(a[pivot][col]) < 1e-12:
            return None
        a[col], a[pivot] = a[pivot], a[col]
        for r in range(n):
            if r != col:
                f = a[r][col] / a[col][col]
                a[r] = [v - f * w for v, w in zip(a[r], a[col], strict=True)]
    return sum(x[i] * a[i][n] / a[i][i] for i in range(n))


def log_rank(spells: dict[str, list[Spell]]) -> dict | None:
    big = sorted((g for g in spells if len(spells[g]) >= MIN_GROUP), key=lambda g: -len(spells[g]))
    names = sorted(big[:MAX_GROUPS])
    if len(names) < 2:
        return None
    curves = [kaplan_meier(spells[g]) for g in names]
    k = len(names)
    observed, expected = [0.0] * k, [0.0] * k
    cov = [[0.0] * k for _ in range(k)]
    for t in range(1, max(len(c) for c in curves)):
        n = [c[t].at_risk if t < len(c) else 0 for c in curves]
        d = [c[t].churned if t < len(c) else 0 for c in curves]
        n_all, d_all = sum(n), sum(d)
        if n_all < 2 or d_all == 0:
            continue
        spread = d_all * (n_all - d_all) / (n_all - 1)
        for i in range(k):
            observed[i] += d[i]
            expected[i] += n[i] * d_all / n_all
            for j in range(k):
                cov[i][j] += spread * n[i] / n_all * ((i == j) - n[j] / n_all)
    diff = [observed[i] - expected[i] for i in range(k - 1)]
    chi2 = _quadratic_form(diff, [row[: k - 1] for row in cov[: k - 1]])
    if chi2 is None:
        return None
    groups = []
    for name, curve, o, e in zip(names, curves, observed, expected, strict=True):
        shown = trim_tail(curve)
        groups.append(
            {
                "name": name,
                "customers": len(spells[name]),
                "observed": o,
                "expected": round(e, 3),
                "median_lifetime_months": median_lifetime(shown),
                "curve": [{"month": p.month, "survival": round(p.survival, 6)} for p in shown],
            }
        )
    return {
        "groups": groups,
        "chi2": round(chi2, 3),
        "df": k - 1,
        "p_value": float(f"{chi2_sf(chi2, k - 1):.3g}"),
        "left_out": sorted(set(spells) - set(names)),
        "test": TEST,
    }


def compare(customers: list[Customer], analysis_date, by: str) -> dict | None:
    spells: dict[str, list[Spell]] = {}
    for c in customers:
        spells.setdefault(getattr(c, by), []).append(to_spell(c, analysis_date))
    result = log_rank(spells)
    return {"by": by, **result} if result else None
