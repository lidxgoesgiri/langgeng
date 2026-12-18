"""Security headers, request size guard and metadata-only access logs (never CSV content)."""

import logging
import time

from starlette.middleware.base import BaseHTTPMiddleware, RequestResponseEndpoint
from starlette.requests import Request
from starlette.responses import JSONResponse, Response

from app.platform.apperr import CSV_TOO_LARGE, AppError
from app.platform.config import MAX_UPLOAD_BYTES, get_settings

log = logging.getLogger("langgeng.access")

SECURITY_HEADERS = {
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
    "X-Frame-Options": "DENY",
    "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'",
    "Cross-Origin-Resource-Policy": "cross-origin",
    "Cache-Control": "no-store",
}
# Swagger UI loads from jsDelivr and boots with an inline script; that page shows no user input,
# so it alone gets a policy that allows them. Every other response keeps default-src 'none'.
DOCS_CSP = (
    "default-src 'none'; script-src https://cdn.jsdelivr.net 'unsafe-inline'; "
    "style-src https://cdn.jsdelivr.net 'unsafe-inline'; img-src https://fastapi.tiangolo.com data:; "
    "connect-src 'self'; frame-ancestors 'none'"
)


class GuardMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next: RequestResponseEndpoint) -> Response:
        started = time.perf_counter()
        length = request.headers.get("content-length")
        if length and length.isdigit() and int(length) > MAX_UPLOAD_BYTES + 64 * 1024:
            err = AppError(
                CSV_TOO_LARGE,
                f"Upload is larger than {MAX_UPLOAD_BYTES // (1024 * 1024)} MB.",
                status=413,
                details=[{"max_bytes": MAX_UPLOAD_BYTES}],
            )
            response: Response = JSONResponse(err.body(), status_code=413)
        else:
            response = await call_next(request)
        if request.url.path == "/docs":
            response.headers["Content-Security-Policy"] = DOCS_CSP
        for k, v in SECURITY_HEADERS.items():
            response.headers.setdefault(k, v)
        if get_settings().hosted:
            response.headers.setdefault(
                "Strict-Transport-Security", "max-age=63072000; includeSubDomains"
            )
        log.info(
            "%s %s %s %.0fms rows=%s",
            request.method,
            request.url.path,
            response.status_code,
            (time.perf_counter() - started) * 1000,
            getattr(request.state, "rows", "-"),
        )
        return response
