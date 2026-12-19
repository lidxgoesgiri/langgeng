import logging
import os
import re
import secrets
from dataclasses import dataclass
from functools import cache

API_VERSION = "0.1.0"
ENGINE_VERSION = "langgeng-engine-1.3"
# Simulation and copy changes must not resample forecast intervals for identical inputs.
FORECAST_SEED_VERSION = "langgeng-engine-1.1"
MAX_UPLOAD_BYTES = 4 * 1024 * 1024  # Vercel Functions reject request bodies over 4.5 MB
MAX_ROWS = 50_000
MAX_SEGMENTS = 20
DEFAULT_CLAUDE_MODEL = "claude-opus-5-5"
_MODEL_NAME = re.compile(r"[A-Za-z0-9._-]+")

log = logging.getLogger("langgeng")


@dataclass(frozen=True)
class Settings:
    hosted: bool
    hmac_secret: str
    cors_origins: tuple[str, ...]
    anthropic_api_key: str | None
    claude_model: str
    explain_llm: bool  # flag: use Claude for explanations when a key is present


@cache
def get_settings() -> Settings:
    hosted = os.environ.get("LANGGENG_ENV") == "production" or bool(os.environ.get("VERCEL"))
    secret = os.environ.get("HMAC_SECRET", "").strip()
    if (secret or hosted) and len(secret) < 32:
        raise RuntimeError("HMAC_SECRET must be at least 32 characters (required when hosted)")
    if not secret:
        log.warning(
            "HMAC_SECRET is not set: this process signs with a random key, so signatures do not "
            "verify on other workers or after a restart. Set it for any shared server."
        )
        secret = secrets.token_hex(32)
    model = os.environ.get("LANGGENG_CLAUDE_MODEL") or DEFAULT_CLAUDE_MODEL
    if not _MODEL_NAME.fullmatch(model):
        log.warning("LANGGENG_CLAUDE_MODEL is not a plain model id; using %s", DEFAULT_CLAUDE_MODEL)
        model = DEFAULT_CLAUDE_MODEL
    origins = os.environ.get("LANGGENG_CORS_ORIGINS", "http://localhost:3000,http://127.0.0.1:3000")
    key = os.environ.get("ANTHROPIC_API_KEY", "").strip() or None
    return Settings(
        hosted=hosted,
        hmac_secret=secret,
        cors_origins=tuple(o.strip() for o in origins.split(",") if o.strip()),
        anthropic_api_key=key,
        claude_model=model,
        explain_llm=os.environ.get("LANGGENG_EXPLAIN_LLM", "true").lower() == "true",
    )
