"""HMAC-SHA256 over canonical JSON, so an exported result can be checked for tampering."""

import hashlib
import hmac
import json
from typing import Any

from app.platform.config import get_settings

PREFIX = "hmac-sha256:"


def canonical(payload: Any) -> bytes:
    return json.dumps(
        payload, sort_keys=True, separators=(",", ":"), ensure_ascii=False, allow_nan=False
    ).encode("utf-8")


def _mac(data: bytes) -> str:
    key = get_settings().hmac_secret.encode("utf-8")
    return PREFIX + hmac.new(key, data, hashlib.sha256).hexdigest()


def sign(payload: dict) -> str:
    return _mac(canonical({k: v for k, v in payload.items() if k != "signature"}))


def signed(payload: dict) -> dict:
    return {**payload, "signature": sign(payload)}


def verify(payload: dict, signature: str) -> bool:
    return hmac.compare_digest(sign(payload), signature or "")


def sign_text(text: str) -> str:
    return _mac(text.encode("utf-8"))


def verify_text(text: str, signature: str) -> bool:
    return hmac.compare_digest(sign_text(text), signature or "")
