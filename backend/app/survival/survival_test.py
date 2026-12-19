from datetime import date

import pytest

from app.demo.catalog import ANALYSIS_DATE, load_csv
from app.ingest.csv_guard import Customer, parse_csv
from app.survival.engine import (
    Spell,
    cohort_curves,
    kaplan_meier,
    median_lifetime,
    pooled_curve,
    to_spell,
)
from app.survival.findings import fisher_greater, headline_finding


def _customer(join: date, churn: date | None = None) -> Customer:
    return Customer("c", join, churn, 100.0, "A", "P")


def test_manual_kaplan_meier_matches_the_spec_example():
    # PRD worked example: 120 customers, 2 censored before month 1, 9 churn in month 1,
    # 14 churn in month 2. survival(1) = 1 - 9/118 = 0.924; survival(2) = 0.924 * (1 - 14/109) = 0.805
    spells = (
        [Spell(0, False)] * 2
        + [Spell(1, True)] * 9
        + [Spell(2, True)] * 14
        + [Spell(6, False)] * 95
    )
    curve = kaplan_meier(spells)
    assert [(p.month, p.at_risk, p.churned) for p in curve[:3]] == [
        (0, 120, 0),
        (1, 118, 9),
        (2, 109, 14),
    ]
    assert round(curve[1].survival, 3) == 0.924
    assert round(curve[2].survival, 3) == 0.805
    assert round(curve[1].hazard, 3) == 0.076
    assert round(curve[2].hazard, 3) == 0.128
    assert curve[0].survival == 1.0 and curve[0].ci_low == 1.0


def test_censoring_and_running_month_are_held_back():
    analysis = date(2026, 12, 1)
    assert to_spell(_customer(date(2026, 11, 20)), analysis) == Spell(0, False)
    assert to_spell(_customer(date(2026, 1, 15), date(2026, 4, 15)), analysis) == Spell(3, True)
    # churned on Nov 20 in its 11th month, which is still running on Dec 1: not yet comparable
    assert to_spell(_customer(date(2026, 1, 15), date(2026, 11, 20)), analysis) == Spell(10, False)
    # churn after the analysis date has not happened yet
    assert to_spell(_customer(date(2026, 1, 15), date(2026, 12, 20)), analysis) == Spell(10, False)


def test_median_is_none_when_survival_stays_above_half():
    curve = kaplan_meier([Spell(1, True)] + [Spell(5, False)] * 9)
    assert median_lifetime(curve) is None
    curve = kaplan_meier([Spell(1, True)] * 6 + [Spell(5, False)] * 4)
    assert median_lifetime(curve) == 1


def test_greenwood_band_brackets_the_estimate():
    curve = kaplan_meier([Spell(t % 7 + 1, t % 3 == 0) for t in range(200)])
    for p in curve:
        assert 0.0 <= p.ci_low <= p.survival <= p.ci_high <= 1.0


def test_fisher_exact_test():
    assert fisher_greater(0, 10, 0, 100) == 1.0
    assert 0.4 < fisher_greater(5, 50, 50, 500) < 0.7  # same rate: not significant
    assert fisher_greater(1, 33, 0, 500) > 0.05  # zero churn in the comparison group is not proof
    assert fisher_greater(30, 60, 20, 600) < 1e-10


def _finding(dataset_id: str) -> dict:
    customers = parse_csv(load_csv(dataset_id), 50_000).customers
    return headline_finding(
        cohort_curves(customers, ANALYSIS_DATE), pooled_curve(customers, ANALYSIS_DATE)
    )


def test_leaking_cohort_is_found():
    f = _finding("umkm")
    assert (f["type"], f["cohort"], f["month"]) == ("cohort_spike", "2026-03", 3)
    assert f["ratio"] > 4 and f["p_value"] < f["alpha_bonferroni"]


def test_age_cliff_is_found():
    f = _finding("komunitas")
    assert (f["type"], f["month"]) == ("age_spike", 2)


def test_healthy_dataset_stays_quiet():
    assert _finding("saas")["type"] == "stable"


def test_tail_months_with_under_five_at_risk_are_cut():
    from app.survival.engine import KMPoint, trim_tail

    curve = [
        KMPoint(0, 40, 0, 0, 1.0, 1.0, 1.0),
        KMPoint(1, 40, 4, 30, 0.9, 0.8, 0.95),
        KMPoint(2, 6, 1, 4, 0.75, 0.5, 0.9),
        KMPoint(3, 1, 1, 0, 0.0, 0.0, 0.0),  # one customer who joined on the 1st
    ]
    assert [p.month for p in trim_tail(curve)] == [0, 1, 2]


@pytest.mark.parametrize(
    ("x", "df"),
    [
        (3.841458820694124, 1),
        (5.991464547107979, 2),
        (7.814727903251178, 3),
        (9.487729036781154, 4),
    ],
)
def test_chi2_tail_matches_the_five_percent_critical_values(x, df):
    from app.survival.logrank import chi2_sf

    assert chi2_sf(x, df) == pytest.approx(0.05, abs=1e-9)


def test_log_rank_two_groups_matches_the_textbook_formula():
    from app.survival.logrank import log_rank

    a = [Spell(1, True)] * 10 + [Spell(2, True)] * 10 + [Spell(3, False)] * 20
    b = [Spell(2, True)] * 4 + [Spell(3, False)] * 36
    r = log_rank({"A": a, "B": b})
    # Hand computation: months 1 and 2 carry events.
    o = e = v = 0.0
    for n1, n2, d1, d2 in [(40, 40, 10, 0), (30, 40, 10, 4)]:
        n, d = n1 + n2, d1 + d2
        o += d1
        e += n1 * d / n
        v += d * (n - d) / (n - 1) * n1 / n * (1 - n1 / n)
    assert r["df"] == 1 and r["chi2"] == pytest.approx((o - e) ** 2 / v, abs=1e-3)
    assert r["p_value"] < 0.001


def test_identical_groups_do_not_differ():
    from app.survival.logrank import log_rank

    same = [Spell(1, True)] * 5 + [Spell(2, True)] * 5 + [Spell(4, False)] * 30
    r = log_rank({"A": same, "B": list(same), "C": list(same)})
    assert r["df"] == 2 and r["chi2"] == pytest.approx(0.0, abs=1e-9) and r["p_value"] == 1.0


def test_pooled_spike_can_include_a_cohort_with_no_loss():
    from app.survival.engine import CohortCurve

    cohorts = []
    pooled = []
    for i, lost in enumerate([40, 40, 40, 0]):
        spells = [Spell(1, True)] * 5 + [Spell(2, True)] * lost + [Spell(4, False)] * (95 - lost)
        cohorts.append(CohortCurve(str(i), 100, kaplan_meier(spells)))
        pooled.extend(spells)
    f = headline_finding(cohorts, kaplan_meier(pooled))
    assert (f["type"], f["lost_customers"], f["at_risk"]) == ("age_spike", 120, 380)
    assert f["cohort_range"] == {"count": 4, "low": 0, "high": 0.421053}
