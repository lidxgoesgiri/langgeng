from fastapi import APIRouter, Request
from pydantic import Field

from app.forecast.engine import build_basis, hazard_table, require_history
from app.ingest.service import resolve
from app.normalize.dates import add_months, forecast_start, month_key
from app.platform import ratelimit
from app.platform.api import AnalysisRequest, ScenarioParams
from app.platform.apperr import INSUFFICIENT_HISTORY, AppError
from app.platform.signing import signed
from app.simulate.engine import simulate
from app.survival.service import survival_payload

router = APIRouter(prefix="/v1/analysis", tags=["analysis"])


class SimulateRequest(AnalysisRequest):
    params: ScenarioParams = Field(default_factory=ScenarioParams)
    new_customers_per_month: float | None = Field(default=None, ge=0, le=100_000)


def run_scenario(ds, params: ScenarioParams, new_per_month: float | None = None) -> dict:
    require_history(ds.customers, ds.analysis_date)
    table = hazard_table(ds.customers, ds.analysis_date)
    if table.max_age < 1:
        raise AppError(INSUFFICIENT_HISTORY, "Too few customers to estimate monthly churn.")
    basis = build_basis(ds.customers, ds.analysis_date, new_per_month, table=table)
    inputs = params.model_dump(exclude={"budget", "target_age"})
    result = simulate(basis, **inputs, target_age=params.target_age)
    if params.budget is not None:
        age = survival_payload(ds)["finding"]["month"]
        options = {}
        for name, target in [("all", None)] + ([("target", age)] if age else []):
            if target == params.target_age:
                summary = result["summary"]
            else:
                summary = simulate(basis, **inputs, target_age=target)["summary"]
            options[name] = summary
        affordable = [
            name
            for name, s in options.items()
            if s["total_cost"] <= params.budget and s["net_gain"] > 0
        ]
        choice = max(
            affordable,
            key=lambda k: (options[k]["net_gain"], -options[k]["total_cost"]),
            default="skip",
        )
        result["allocation"] = {"choice": choice, "target_age": age, "options": options}
    start = forecast_start(ds.analysis_date)
    for row in result["months"]:
        row["label"] = month_key(add_months(start, row["month"] - 1))
    return {"params": params.model_dump(), **result}


@router.post("/simulate")
def simulate_route(body: SimulateRequest, request: Request) -> dict:
    """Compare prices and retention at a fixed margin. Optional budget selects the largest
    positive program contribution among affordable full-audience and flagged-month offers.
    """
    ratelimit.enforce(ratelimit.ANALYSIS, request)
    ds = resolve(body)
    request.state.rows = ds.rows_total
    result = run_scenario(ds, body.params, body.new_customers_per_month)
    return signed(
        {"analysis_date": ds.analysis_date.isoformat(), "dataset": ds.describe(), **result}
    )
