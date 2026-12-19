"""Bounded search over duration and eligible audiences. Mirrored in the browser."""

from app.platform.api import ScenarioParams
from app.simulate.engine import simulate


def plan(basis: dict, params: ScenarioParams, age: int | None) -> dict:
    budget = params.budget
    assert budget is not None
    inputs = params.model_dump(exclude={"budget", "target_age", "max_duration_months"})

    def run(target, months, *, reduction=None, arrivals=None):
        config = dict(inputs, duration_months=months, target_age=target)
        if reduction is not None:
            config["churn_change_pct"] = -reduction
        source = basis if arrivals is None else dict(basis, new_per_month=arrivals)
        return simulate(source, **config)["summary"]

    targets = {"all": None}
    if age:
        targets["target"] = age
    durations = (
        range(1, params.max_duration_months + 1)
        if params.max_duration_months
        else [params.duration_months]
    )
    options = {key: run(target, params.duration_months) for key, target in targets.items()}
    candidates = []
    for months in durations:
        for key, target in targets.items():
            s = options[key] if months == params.duration_months else run(target, months)
            if s["net_gain"] > 0:
                candidates.append(
                    {"choice": key, "target_age": target, "duration_months": months, "summary": s}
                )

    def choose(cap):
        return max(
            (o for o in candidates if o["summary"]["total_cost"] <= cap),
            key=lambda o: (o["summary"]["net_gain"], -o["summary"]["total_cost"]),
            default=None,
        )

    def diagnostics(target, months):
        # The slider has whole-percent steps. Scan instead of assuming monotonic returns.
        minimum = next(
            (v for v in range(61) if run(target, months, reduction=v)["net_gain"] >= 0), None
        )
        stress = run(target, months, arrivals=basis["new_per_month"] * 1.1)
        return {"min_reduction_pct": minimum, "stress_cost": stress["total_cost"]}

    winner = choose(budget)
    active = diagnostics(params.target_age, params.duration_months)
    if winner:
        target, months = winner["target_age"], winner["duration_months"]
        winner = dict(
            winner,
            **(
                active
                if (target, months) == (params.target_age, params.duration_months)
                else diagnostics(target, months)
            ),
        )
    return {
        "choice": winner["choice"] if winner else "skip",
        "target_age": age,
        "options": options,
        "evaluated": len(durations) * len(targets),
        "recommended": winner,
        "lower_budget": choose(budget * 0.8),
        "selected": active,
    }
