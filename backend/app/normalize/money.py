"""Parse monthly values written the way small businesses actually type them.

"Rp 99.000", "99,000", "IDR 1.250.000", "$29.99", "29 EUR" and "99000.50" all parse. A single separator followed by
exactly three digits is a thousands separator (99.000 -> 99000); otherwise it is a decimal point.
When both "." and "," appear, the last one is the decimal separator.
"""

import math
import re

_PREFIX = re.compile(r"(?i)^(rp\.?|idr|usd|us\$|\$|eur|€|gbp|£)")
_SUFFIX = re.compile(r"(?i)(rp|idr|usd|eur|€|gbp|£)$")
_NUMBER = re.compile(r"^-?\d+(\.\d+)?$")
_CURRENCY = {"rp": "IDR", "rp.": "IDR", "idr": "IDR", "usd": "USD", "us$": "USD", "$": "USD"}
_CURRENCY |= {"eur": "EUR", "€": "EUR", "gbp": "GBP", "£": "GBP"}


def money_currency(text: str) -> str | None:
    """ISO code of the currency a value is marked with ("Rp 99.000" -> IDR); None when plain."""
    s = text.strip().replace("\u00a0", "").replace(" ", "").lstrip("-")
    m = _PREFIX.match(s) or _SUFFIX.search(s)
    return _CURRENCY[m.group(1).lower()] if m else None


def parse_money(text: str) -> float | None:
    s = text.strip().replace("\u00a0", "").replace(" ", "")
    negative = s.startswith("-")
    s = _SUFFIX.sub("", _PREFIX.sub("", s.lstrip("-")))
    if s.startswith("-"):
        negative, s = True, s[1:]
    if not s:
        return None
    if "." in s and "," in s:
        decimal = "." if s.rfind(".") > s.rfind(",") else ","
        thousands = "," if decimal == "." else "."
        s = s.replace(thousands, "").replace(decimal, ".")
    else:
        for sep in (".", ","):
            if sep not in s:
                continue
            parts = s.split(sep)
            s = s.replace(sep, "") if len(parts) > 2 or len(parts[-1]) == 3 else s.replace(sep, ".")
    if not _NUMBER.match(s):
        return None
    value = float(s)
    if not math.isfinite(value):
        return None
    return -value if negative else value
