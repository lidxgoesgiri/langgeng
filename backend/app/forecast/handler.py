from fastapi import APIRouter, Request
from pydantic import Field

from app.forecast.calibration import calibrate_demo
from app.forecast.engine import forecast
from app.ingest.service import resolve
from app.platform import ratelimit
from app.platform.api import AnalysisRequest
from app.platform.cache import cached
from app.platform.signing import signed

router = APIRouter(prefix="/v1/analysis", tags=["analysis"])


class ForecastRequest(AnalysisRequest):
    horizon_months: int = Field(default=6, ge=1, le=12)
    new_customers_per_month: float | None = Field(default=None, ge=0, le=100_000)


@router.post("/forecast")
def forecast_route(body: ForecastRequest, request: Request) -> dict:
    """Expected active customers, churn and MRR with 50/80/95% prediction intervals.

    assumptions.excluded_cohort_cells lists the isolated cohort and age omitted from
    baseline hazards. PARTIAL_MONTH_GAP identifies a mid-month snapshot in warnings."""
    ratelimit.enforce(ratelimit.ANALYSIS, request)
    ds = resolve(body)
    request.state.rows = ds.rows_total

    def compute() -> dict:
        result = forecast(
            ds.customers,
            ds.analysis_date,
            body.horizon_months,
            ds.fingerprint,
            body.new_customers_per_month,
        )
        calibrate_demo(result, ds, body.new_customers_per_month)
        return signed(
            {"analysis_date": ds.analysis_date.isoformat(), "dataset": ds.describe(), **result}
        )

    key = ("forecast", ds.fingerprint, body.horizon_months, body.new_customers_per_month)
    return cached(ds.cacheable, key, compute)
