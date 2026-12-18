# Langgeng API

FastAPI service with a pure-Python statistics engine (no numpy). Every number comes from the engine; Claude, when configured, only writes the words around engine-computed facts.

```bash
uv sync
uv run uvicorn app.main:app --reload --port 8000   # http://127.0.0.1:8000/docs
uv run pytest                                      # unit, property and contract tests
uv run python cmd/eval.py                          # eval cases -> evals/benchmark_report.json
uv run python cmd/export_openapi.py                # refresh ../api/openapi.yaml
uv run python cmd/export_demo.py                   # precomputed demo analyses + simulator parity cases
uv run python cmd/generate_demo.py                 # regenerate the synthetic demo CSVs
```

Configuration lives in environment variables; see `.env.example`.

| Module | Responsibility |
|---|---|
| `app/ingest` | CSV parsing, row-level validation with line numbers, partial success |
| `app/normalize` | Dates (monthiversaries), money formats, segment labels |
| `app/survival` | Kaplan-Meier per cohort, Greenwood bands, hazards, anomalies, headline finding, KPIs |
| `app/forecast` | Pooled age hazards, expected path, Monte Carlo prediction intervals |
| `app/simulate` | What-if scenarios, ROI and break-even |
| `app/audit` | Rolling-origin backtest: MAPE and interval coverage |
| `app/export` | Signed Markdown report and verification |
| `app/demo` | Seeded synthetic datasets |
| `app/platform` | Config, errors, CORS/security headers, rate limits, HMAC signing, explanations |
