from fastapi import APIRouter, Request

from app.ingest.service import resolve
from app.platform import ratelimit
from app.platform.api import AnalysisRequest
from app.platform.cache import cached
from app.platform.signing import signed
from app.survival.service import survival_payload

router = APIRouter(prefix="/v1/analysis", tags=["analysis"])


@router.post("/survival")
def survival(body: AnalysisRequest, request: Request) -> dict:
    """Kaplan-Meier curve per cohort, hazards, anomalies, the headline finding and KPIs."""
    ratelimit.enforce(ratelimit.ANALYSIS, request)
    ds = resolve(body)
    request.state.rows = ds.rows_total
    return cached(ds.cacheable, ("survival", ds.fingerprint), lambda: signed(survival_payload(ds)))
