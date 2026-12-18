import os

import pytest

# Deterministic test environment: fixed signing key, no LLM provider.
os.environ["HMAC_SECRET"] = "test-secret-" + "x" * 32
os.environ.pop("ANTHROPIC_API_KEY", None)
os.environ.pop("VERCEL", None)
os.environ["LANGGENG_ENV"] = "test"

from fastapi.testclient import TestClient  # noqa: E402

from app.main import app  # noqa: E402


@pytest.fixture(scope="session")
def client() -> TestClient:
    return TestClient(app)


def demo(dataset_id: str, **extra) -> dict:
    return {"source": {"kind": "demo", "dataset_id": dataset_id}, **extra}
