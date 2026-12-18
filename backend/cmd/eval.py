"""Run every eval case through the HTTP API and fail if any check misses.

uv run python cmd/eval.py            writes evals/benchmark_report.json
uv run python cmd/eval.py --check    also fails if the committed report is stale
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))  # run as a script from backend/

import json  # noqa: E402
import os  # noqa: E402
from datetime import date  # noqa: E402

os.environ.setdefault("HMAC_SECRET", "eval-only-" + "x" * 32)
os.environ.pop("ANTHROPIC_API_KEY", None)

from fastapi.testclient import TestClient  # noqa: E402

from app.demo import catalog  # noqa: E402
from app.demo.generator import Plan, Segment, Spec, generate  # noqa: E402
from app.main import app  # noqa: E402
from app.platform.config import ENGINE_VERSION  # noqa: E402

ROOT = Path(__file__).resolve().parents[1] / "evals"
REPORT = ROOT / "benchmark_report.json"


def _source(case: dict) -> dict:
    src = case["source"]
    if src["kind"] != "generated":
        return src
    s = src["spec"]
    spec = Spec(
        seed=s["seed"],
        analysis_date=date.fromisoformat(s["analysis_date"]),
        first_cohort=date.fromisoformat(s["first_cohort"]),
        cohorts=s["cohorts"],
        base_size=s["base_size"],
        growth=s["growth"],
        hazard=tuple(s["hazard"]),
        plans=tuple(Plan(p["name"], p["weight"], tuple(p["prices"])) for p in s["plans"]),
        segments=tuple(Segment(x["name"], x["weight"]) for x in s["segments"]),
        id_prefix=s["id_prefix"],
    )
    return {"kind": "csv", "csv": generate(spec)}


def _lookup(data, path: str):
    for part in path.split("."):
        if "[" in part:  # list filter, e.g. issues[row=3] or warnings[code=SMALL_COHORT]
            name, cond = part[:-1].split("[")
            key, value = cond.split("=")
            items = [x for x in data[name] if str(x.get(key)) == value]
            if not items:
                return None
            data = items if len(items) > 1 else items[0]
            continue
        if isinstance(data, list):
            data = [x.get(part) for x in data]
        else:
            data = data.get(part) if isinstance(data, dict) else None
    return data


def _passes(actual, op: str, expected) -> bool:
    if op == "==":
        return actual == expected
    if op == ">=":
        return actual is not None and actual >= expected
    if op == "in":
        return actual in expected
    if op == "len>=":
        return actual is not None and len(actual) >= expected
    if op == "contains":
        return expected == actual or (isinstance(actual, list) and expected in actual)
    raise ValueError(op)


def run_case(client: TestClient, case: dict) -> dict:
    source = _source(case)
    body = {"source": source}
    results: dict = {}
    if source["kind"] == "csv":
        results["validate"] = client.post("/v1/ingest/validate", json={"csv": source["csv"]}).json()
    for name in ("survival", "forecast", "backtest"):
        r = client.post(f"/v1/analysis/{name}", json=body)
        results[name] = r.json()
    checks = []
    for check in case["checks"]:
        actual = _lookup(results, check["path"])
        checks.append(
            {**check, "actual": actual, "passed": _passes(actual, check["op"], check["value"])}
        )
    return {
        "name": case["name"],
        "description": case["description"],
        "passed": all(c["passed"] for c in checks),
        "checks": checks,
    }


def build_report() -> dict:
    client = TestClient(app)
    cases = [
        json.loads(p.read_text(encoding="utf-8")) for p in sorted((ROOT / "cases").glob("*.json"))
    ]
    outcomes = [run_case(client, c) for c in cases]
    accuracy = {}
    for dataset_id in catalog.dataset_ids():
        b = client.post(
            "/v1/analysis/backtest", json={"source": {"kind": "demo", "dataset_id": dataset_id}}
        ).json()
        accuracy[dataset_id] = {
            k: b[k]
            for k in (
                "mape",
                "coverage_80",
                "coverage_95",
                "verdict",
                "calibration",
                "points",
                "benchmark",
            )
        }
    return {
        "engine_version": ENGINE_VERSION,
        "summary": {"cases": len(outcomes), "passed": sum(o["passed"] for o in outcomes)},
        "cases": outcomes,
        "forecast_backtest": accuracy,
    }


def main() -> int:
    report = build_report()
    text = json.dumps(report, indent=1, ensure_ascii=False) + "\n"
    stale = REPORT.exists() and REPORT.read_text(encoding="utf-8") != text
    if "--check" not in sys.argv:
        REPORT.write_text(text, encoding="utf-8", newline="\n")
    for case in report["cases"]:
        print(("PASS " if case["passed"] else "FAIL ") + case["name"])
        for c in case["checks"]:
            if not c["passed"]:
                print(f"     {c['path']} {c['op']} {c['value']!r}, got {c['actual']!r}")
    for name, a in report["forecast_backtest"].items():
        print(
            f"backtest {name}: MAPE {a['mape']:.1%}, 80% coverage {a['coverage_80']:.0%} ({a['calibration']})"
        )
    ok = report["summary"]["passed"] == report["summary"]["cases"]
    if "--check" in sys.argv and stale:
        print("benchmark_report.json is stale: run `uv run python cmd/eval.py`")
        return 1
    return 0 if ok else 1


if __name__ == "__main__":
    raise SystemExit(main())
