UNSPECIFIED = "Unspecified"
MAX_LABEL = 40


def normalize_label(text: str | None) -> str:
    """Collapse whitespace and cap length so labels stay readable as filter chips."""
    s = " ".join((text or "").split())
    return s[:MAX_LABEL] if s else UNSPECIFIED
