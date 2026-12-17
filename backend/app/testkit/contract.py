"""The committed api/openapi.yaml is the contract; the running app must match it exactly."""

from pathlib import Path

import yaml

from app.main import app

CONTRACT = Path(__file__).resolve().parents[3] / "api" / "openapi.yaml"


def live_schema() -> dict:
    return app.openapi()


def render(schema: dict) -> str:
    return yaml.safe_dump(schema, sort_keys=False, allow_unicode=True, width=100)


def committed_schema() -> dict:
    return yaml.safe_load(CONTRACT.read_text(encoding="utf-8"))
