from fastapi import APIRouter, Request

from app.audit.backtest import backtest
from app.ingest.service import resolve
from app.platform import ratelimit
from app.platform.api import AnalysisRequest
from app.platform.cache import cached
from app.platform.signing import signed

router = APIRouter(prefix="/v1/analysis", tags=["analysis"])


@router.post("/backtest")
def backtest_route(body: AnalysisRequest, request: Request) -> dict:
    """Rolling-origin backtest: MAPE and prediction-interval coverage, reported as they are."""
    ratelimit.enforce(ratelimit.ANALYSIS, request)
    ds = resolve(body)
    request.state.rows = ds.rows_total

    def compute() -> dict:
        result = backtest(ds.customers, ds.analysis_date, ds.fingerprint)
        return signed(
            {"analysis_date": ds.analysis_date.isoformat(), "dataset": ds.describe(), **result}
        )

    return cached(ds.cacheable, ("backtest", ds.fingerprint), compute)
