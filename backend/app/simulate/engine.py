"""What-if simulation: what a retention intervention or price change does to customers and MRR.

Runs the forecast's own expected-value projection twice, baseline and scenario, from the same
simulation basis. The scenario scales every age's hazard by (1 + churn_change_pct/100) while the
intervention runs and multiplies every customer's monthly value by (1 + price_change_pct/100).
Costs are charged per customer active at the start of each intervention month. A targeted
intervention (target_age) changes only the hazard of that month of life and charges only the
customers entering it.
Mirrored in frontend/src/lib/engine/simulate.ts; a parity test keeps the two identical.
"""

from app.forecast.engine import project

ASSUMPTIONS = [
    "Baseline and scenario share the same new customers per month and the same pooled hazards.",
    "The assumed churn change applies only during the intervention and only to eligible customers.",
    "Price changes apply to all customers throughout the projection. They do not automatically change churn.",
    "Program costs apply to eligible customers active at the start of each intervention month.",
    "Revenue is approximated by end-of-month MRR. ROI uses incremental revenue less program costs, before other operating costs.",
]


def simulate(
    basis: dict,
    churn_change_pct: float,
    price_change_pct: float,
    cost_per_customer: float,
    duration_months: int,
    horizon_months: int,
    target_age: int | None = None,
) -> dict:
    factor = 1.0 + churn_change_pct / 100.0
    price = 1.0 + price_change_pct / 100.0
    multiplier = []
    for m in range(1, horizon_months + 1):
        multiplier.append(factor if m <= duration_months else 1.0)
    base = project(basis, horizon_months, [1.0] * horizon_months, 1.0)
    scen = project(basis, horizon_months, multiplier, price, target_age)
    months = []
    cum_delta = 0.0
    cum_cost = 0.0
    break_even = None
    for b, s in zip(base, scen, strict=True):
        m = b["month"]
        cost = cost_per_customer * s["start_targeted"] if m <= duration_months else 0.0
        delta = s["mrr"] - b["mrr"]
        cum_delta += delta
        cum_cost += cost
        net = cum_delta - cum_cost
        roi = net / cum_cost if cum_cost > 0 else None
        if break_even is None and cum_cost > 0 and net >= 0:
            break_even = m
        months.append(
            {
                "month": m,
                "active_baseline": b["active"],
                "active_scenario": s["active"],
                "customers_saved": s["active"] - b["active"],
                "mrr_baseline": b["mrr"],
                "mrr_scenario": s["mrr"],
                "delta_mrr": delta,
                "cost": cost,
                "cumulative_delta_mrr": cum_delta,
                "cumulative_cost": cum_cost,
                "net_cumulative": net,
                "roi_cumulative": roi,
            }
        )
    last = months[-1]
    return {
        "months": months,
        "summary": {
            "customers_saved_end": last["customers_saved"],
            "total_delta_mrr": last["cumulative_delta_mrr"],
            "total_cost": last["cumulative_cost"],
            "net_gain": last["net_cumulative"],
            "roi": last["roi_cumulative"],
            "break_even_month": break_even,
        },
        "assumptions": ASSUMPTIONS,
    }
