"""Horizon-specific active-customer intervals, for the synthetic demos only."""

import json
from functools import cache
from pathlib import Path

LEVELS = {80: ("p10", "p90"), 95: ("p2_5", "p97_5")}


def radius(point: dict, level: int) -> float:
    lo, hi = LEVELS[level]
    return max(1.0, (point[hi] - point[lo]) / 2)


def adjusted(point: dict, scales: dict) -> dict:
    """Only widen outer bounds. The point forecast and the central quantiles stay fixed."""
    result = point.copy()
    lower = upper = point["expected"]
    for level, (lo, hi) in LEVELS.items():
        width = scales[str(level)] * radius(point, level)
        lower = max(0, min(lower, point[lo], point["expected"] - width))
        upper = max(upper, point[hi], point["expected"] + width)
        result[lo], result[hi] = round(lower, 3), round(upper, 3)
    return result


@cache
def factors():
    return json.loads(Path(__file__).with_name("demo_scales.json").read_text(encoding="utf8"))


def calibrate_demo(result: dict, ds, arrivals=None) -> dict:
    if (
        not ds.cacheable
        or ds.segment_filter
        or arrivals is not None
        or result["horizon_months"] != 6
    ):
        return result
    scales = factors().get(ds.source.removeprefix("demo:"))
    if scales and ds.analysis_date.isoformat() == scales["analysis_date"]:
        for point, scale in zip(result["forecast"], scales["steps"], strict=True):
            point["active"] = adjusted(point["active"], scale)
        result["assumptions"]["active_calibration"] = "synthetic_by_horizon"
        result["method"] += (
            " Active 80% and 95% intervals widened by horizon on separate synthetic calibration runs."
        )
    return result
