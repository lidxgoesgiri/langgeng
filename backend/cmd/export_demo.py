"""Precompute the demo analyses and the simulator parity cases for the browser.

uv run python cmd/export_demo.py   (then `pnpm sync:demo` in frontend/ copies them over)
The frontend opens a demo instantly from these files and still works if the API is down.
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))  # run as a script from backend/

import json
import os

os.environ.setdefault("HMAC_SECRET", "export-only-" + "x" * 32)
os.environ.pop("ANTHROPIC_API_KEY", None)

from fastapi.testclient import TestClient  # noqa: E402

from app.demo import catalog  # noqa: E402
from app.main import app  # noqa: E402
from app.simulate.engine import simulate  # noqa: E402

OUT = catalog.DATA_DIR / "analysis"
PARITY = catalog.DATA_DIR.parent.parent / "simulate" / "parity_cases.json"
SCENARIOS = [
    {
        "churn_change_pct": -20.0,
        "price_change_pct": 0.0,
        "cost_per_customer": 3000.0,
        "duration_months": 6,
        "horizon_months": 12,
    },
    {
        "churn_change_pct": -30.0,
        "price_change_pct": 5.0,
        "margin_pct": 35.0,
        "cost_per_customer": 7500.0,
        "duration_months": 3,
        "horizon_months": 18,
    },
    {
        "churn_change_pct": 15.0,
        "price_change_pct": 10.0,
        "cost_per_customer": 0.0,
        "duration_months": 12,
        "horizon_months": 12,
    },
]


# The cliff month only: the scenario a judge reaches with "Target month 2" on the community demo.
TARGETED = {
    "churn_change_pct": -30.0,
    "price_change_pct": 0.0,
    "cost_per_customer": 3000.0,
    "duration_months": 6,
    "horizon_months": 12,
    "target_age": 2,
}


def _strip(payload: dict) -> dict:
    return {k: v for k, v in payload.items() if k != "signature"}


def main() -> None:
    client = TestClient(app)
    OUT.mkdir(parents=True, exist_ok=True)
    parity = []
    bases = {}
    for i, dataset_id in enumerate(catalog.dataset_ids()):
        body = {"source": {"kind": "demo", "dataset_id": dataset_id}}
        survival = client.post("/v1/analysis/survival", json=body).json()
        forecast = client.post("/v1/analysis/forecast", json=body).json()
        backtest = client.post("/v1/analysis/backtest", json=body).json()
        explain = {
            loc: _strip(
                client.post("/v1/explain", json={**body, "locale": loc, "mode": "template"}).json()
            )
            for loc in ("id", "en")
        }
        bundle = {
            "meta": catalog.describe(dataset_id),
            "survival": _strip(survival),
            "forecast": _strip(forecast),
            "backtest": _strip(backtest),
            "explain": explain,
        }
        path = OUT / f"{dataset_id}.json"
        path.write_text(
            json.dumps(bundle, ensure_ascii=False, separators=(",", ":")), encoding="utf-8"
        )
        print(f"{dataset_id}: {path.stat().st_size // 1024} KB")
        basis = forecast["simulation_basis"]
        bases[dataset_id] = basis
        params = SCENARIOS[i % len(SCENARIOS)]
        parity.append(
            {"name": dataset_id, "basis": basis, "params": params, "expected": _run(basis, params)}
        )
    toy = {
        "hazard": [0.0, 0.1, 0.1],
        "tail_hazard": 0.1,
        "groups": [{"age": 1, "count": 100, "value": 10000.0}],
        "new_per_month": 3.5,
        "avg_value_new": 100.0,
    }
    parity.append(
        {"name": "toy", "basis": toy, "params": SCENARIOS[1], "expected": _run(toy, SCENARIOS[1])}
    )
    parity.append(
        {
            "name": "komunitas_target_month_2",
            "basis": bases["komunitas"],
            "params": TARGETED,
            "expected": _run(bases["komunitas"], TARGETED),
        }
    )
    PARITY.write_text(json.dumps(parity, indent=1) + "\n", encoding="utf-8", newline="\n")
    print(f"parity cases: {len(parity)} -> {PARITY}")


def _run(basis: dict, p: dict) -> dict:
    r = simulate(
        basis,
        p["churn_change_pct"],
        p["price_change_pct"],
        p["cost_per_customer"],
        p["duration_months"],
        p["horizon_months"],
        p.get("target_age"),
        p.get("margin_pct", 100),
    )
    return {"months": r["months"], "summary": r["summary"]}


if __name__ == "__main__":
    main()
