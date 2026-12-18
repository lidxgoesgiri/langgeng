"""One error shape for the whole API: {"error": {"code", "message", "details"}}."""

from typing import Any

CSV_TOO_LARGE = "CSV_TOO_LARGE"
CSV_TOO_MANY_ROWS = "CSV_TOO_MANY_ROWS"
CSV_TOO_MANY_SEGMENTS = "CSV_TOO_MANY_SEGMENTS"
CSV_MISSING_COLUMNS = "CSV_MISSING_COLUMNS"
CSV_NO_VALID_ROWS = "CSV_NO_VALID_ROWS"
INSUFFICIENT_HISTORY = "INSUFFICIENT_HISTORY"
INVALID_PARAMETER = "INVALID_PARAMETER"
NOT_FOUND = "NOT_FOUND"
RATE_LIMITED = "RATE_LIMITED"
INTERNAL = "INTERNAL"


class AppError(Exception):
    def __init__(
        self,
        code: str,
        message: str,
        status: int = 422,
        details: list[dict[str, Any]] | None = None,
        headers: dict[str, str] | None = None,
    ):
        super().__init__(message)
        self.code = code
        self.message = message
        self.status = status
        self.details = details or []
        self.headers = headers or {}

    def body(self) -> dict[str, Any]:
        return {"error": {"code": self.code, "message": self.message, "details": self.details}}
