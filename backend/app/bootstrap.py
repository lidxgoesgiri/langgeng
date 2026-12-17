import logging

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

from app.audit.handler import router as backtest_router
from app.demo.handler import router as demo_router
from app.export.handler import router as report_router
from app.forecast.handler import router as forecast_router
from app.ingest.handler import router as ingest_router
from app.platform.api import router as platform_router
from app.platform.apperr import INTERNAL, INVALID_PARAMETER, NOT_FOUND, AppError
from app.platform.config import API_VERSION, get_settings
from app.platform.middleware import GuardMiddleware
from app.simulate.handler import router as simulate_router
from app.survival.handler import router as survival_router

log = logging.getLogger("langgeng")

DESCRIPTION = (
    "Deterministic retention analysis for small subscription businesses: Kaplan-Meier cohorts, "
    "forecasts with prediction intervals, what-if simulation with ROI, backtests and signed "
    "reports. The engine decides every number; the optional language model only explains."
)


def _error(code: str, message: str, status: int, details: list | None = None) -> JSONResponse:
    return JSONResponse(
        {"error": {"code": code, "message": message, "details": details or []}}, status_code=status
    )


def create_app() -> FastAPI:
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(name)s %(message)s")
    settings = get_settings()
    app = FastAPI(
        title="Langgeng API",
        version=API_VERSION,
        description=DESCRIPTION,
        docs_url="/docs",
        redoc_url=None,
    )
    app.add_middleware(GuardMiddleware)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=list(settings.cors_origins),
        allow_methods=["GET", "POST"],
        allow_headers=["Content-Type"],
        max_age=600,
    )

    @app.exception_handler(AppError)
    async def app_error(_: Request, err: AppError) -> JSONResponse:
        return JSONResponse(err.body(), status_code=err.status, headers=err.headers)

    @app.exception_handler(RequestValidationError)
    async def invalid(_: Request, err: RequestValidationError) -> JSONResponse:
        # Never echo the submitted values back: they may contain customer data.
        details = [
            {
                "field": ".".join(str(p) for p in e.get("loc", ()) if p != "body"),
                "message": e.get("msg", ""),
            }
            for e in err.errors()
        ]
        return _error(INVALID_PARAMETER, "Some request fields are invalid.", 422, details)

    @app.exception_handler(StarletteHTTPException)
    async def http_error(_: Request, err: StarletteHTTPException) -> JSONResponse:
        code = NOT_FOUND if err.status_code == 404 else INVALID_PARAMETER
        return _error(code, str(err.detail), err.status_code)

    @app.exception_handler(Exception)
    async def crash(_: Request, err: Exception) -> JSONResponse:
        log.error("unhandled %s", type(err).__name__)
        return _error(INTERNAL, "Something went wrong on our side. Please try again.", 500)

    @app.get("/", include_in_schema=False)
    def root() -> dict:
        return {"name": "Langgeng API", "version": API_VERSION, "docs": "/docs"}

    for router in (
        platform_router,
        demo_router,
        ingest_router,
        survival_router,
        forecast_router,
        simulate_router,
        backtest_router,
        report_router,
    ):
        app.include_router(router)
    return app
