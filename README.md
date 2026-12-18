# Langgeng — retention lab for small subscription businesses

**See who will leave, when, and what silence will cost.** Langgeng turns a customer CSV into Kaplan–Meier cohort curves, a six-month forecast with honest prediction intervals, and a what-if simulator that shows customers saved, ROI and the break-even month as you move a slider.

Built for the owners who run a coffee subscription, a learning community or a small SaaS without an analyst. *Langgeng* is Indonesian for "lasting".

![Langgeng lab: finding banner, KPI strip, cohort heatmap and simulator](docs/screenshots/lab.png)

**Try it live:** [langgeng-lab.vercel.app](https://langgeng-lab.vercel.app) opens the lab with a synthetic example in one click, no login. API and its OpenAPI docs: [langgeng-api.vercel.app/docs](https://langgeng-api.vercel.app/docs). Locally: see [Run it](#run-it).

---

## The problem

Small subscription businesses track one number, monthly churn, and it hides the story. A promo that brings in 150 customers in March and loses 40% of them when the introductory price ends in June looks like "churn went up a bit". Survival analysis can show that cohort collapsing at month 3, but the tools that do it are built for data teams.

## What Langgeng does

1. **Finds the leak.** Kaplan–Meier survival per join-month cohort, a single-hue cohort heatmap and a headline finding: *"The Mar 2026 cohort lost 39.9% of the customers it still had in month 3, 8.9× the rate of other cohorts."* (65 of the 163 still active at the start of that month.) A log-rank test then compares plans and segments: in the coffee-shop example the 3-month promo plan loses 2.1× the churn its size predicts (χ² = 62.0, p = 3.5e-14).
2. **Forecasts with doubt included.** Active customers, churn and MRR for six months, with 50/80/95% prediction intervals, backtested on the business's own past and shown as-is when the bands are too narrow.
3. **Turns statistics into a decision.** Move the churn, price, cost and duration sliders and watch customers saved, cumulative ROI and the break-even month update on every pointer move. Aim the intervention at the month the finding names and only those customers change and pay: in the learning-community example, reaching month 2 instead of everyone turns a 283% ROI into 1,331% and moves break-even from month 3 to month 1. It saves fewer customers (10 instead of 32 by month 12) at a fraction of the cost, so the net gain is smaller (IDR 10.0M against IDR 27.4M): the simulator shows both, and the choice stays with the owner. Amounts follow the currency in the CSV (Rp, $, €, £), and the cost slider scales from what a customer pays.
4. **Explains in plain words, never inventing numbers.** Claude writes the explanation panel; every number in it comes from the engine (see [AI that cannot make up numbers](#ai-that-cannot-make-up-numbers)).
5. **Exports a signed report.** A Markdown report with the finding, plan and segment comparison, KPIs, cohorts, forecast, scenario, backtest and method, signed with HMAC-SHA256 and verifiable through the API. A one-click tamper test changes a single digit in a copy and shows the signature fail.

| | |
|---|---|
| ![Kaplan–Meier curves with the leaking cohort highlighted and the explanation written by Claude](docs/screenshots/lab-charts.png) | ![Plans compared: Kaplan–Meier curve per plan and the log-rank test](docs/screenshots/lab-compare.png) |
| ![Simulator aimed at the month-2 cliff of the learning community: ROI 1,331%, break-even in month 1](docs/screenshots/lab-target.png) | ![Learning community dataset in dark mode: every cohort drops in month 2](docs/screenshots/lab-dark.png) |

## How it works

```
frontend/ (Next.js 16 static export, React 19, Tailwind 4, shadcn/ui on Radix, Recharts 3)
  ├─ bundled demo analyses  → the example opens instantly, even if the API is down
  ├─ simulate.ts            → browser copy of the simulator, parity-tested against Python
  └─ HTTPS/JSON ──────────► backend/ (FastAPI, Python 3.12, pure-Python statistics engine)
                               ├─ ingest     CSV parsing, per-row validation, partial success
                               ├─ survival   Kaplan–Meier, Greenwood bands, hazards, finding, log-rank, KPIs
                               ├─ forecast   pooled age hazards, Monte Carlo prediction intervals
                               ├─ simulate   what-if, ROI, break-even
                               ├─ audit      rolling-origin backtest (MAPE, interval coverage)
                               ├─ export     signed Markdown report + verification
                               └─ platform   errors, CORS, security headers, rate limits, HMAC, Claude
api/openapi.yaml is the contract; a test fails if the running API drifts from it.
```

The API is stateless: every analysis is computed from the request payload, nothing is stored, and identical payloads return identical results (Monte Carlo seeds are derived from the payload hash).

## The math

| Step | Method |
|---|---|
| Survival | Kaplan–Meier in whole months of customer life. Customers still active are right-censored after their last fully observed month; a churn inside a month that is still running at the analysis date is held back the same way, so the newest month is not biased upward. 95% bands: Greenwood variance on the log-log scale. A curve stops before a month with fewer than 5 customers at risk. |
| Headline finding | For every cohort and age, a one-sided Fisher exact test against all *other* cohorts at the same age (leave-one-out), plus an age-cliff test against neighbouring ages. Bonferroni correction over every eligible test, counted before looking at which way each difference points; among significant cells, the one with the most excess customers lost wins. A healthy dataset produces "no cohort stands out" instead of a false alarm. |
| Forecast | Pooled age-specific hazards applied to today's customers by age, plus expected new customers. Central line in closed form; prediction intervals from 400 Monte Carlo paths with a parametric bootstrap of each age's hazard, binomial churn and Gamma-Poisson arrivals fitted to 12 months of joins. Refused with a reason when there are fewer than 3 months of history. |
| Plans and segments | Log-rank test (Mantel–Haenszel form) over months of customer life: per group, observed against expected churn, χ² = (O − E)ᵀ V⁻¹ (O − E) on k − 1 degrees of freedom, with per-group Kaplan–Meier curves. Groups under 30 customers are left out. |
| Simulator | The forecast's own expected-value projection run twice (baseline and scenario) from the same basis; churn change scales hazards while the intervention runs, price change scales MRR, cost is charged per active customer. A targeted run changes only the hazard of the month the finding names and charges only the customers entering it. |
| Backtest | Rolling origin: cut the data at six past months, forecast 1–3 months ahead, compare with what happened. |

Verified on the synthetic demos (`backend/evals/benchmark_report.json`):

| Dataset | Finding | Forecast MAPE | Actuals inside 80% interval |
|---|---|---|---|
| Kopi Pagi (small business) | Mar 2026 cohort, month 3: 39.9% vs 4.5% (Fisher p = 9.2e-34, Bonferroni α/m = 3.0e-4 over 168 tests). Plans differ: the 3-month promo lost 84 customers where 39 were expected (log-rank p = 3.5e-14) | 5.9% | 72% (calibrated) |
| Weekend Code Club (learning community) | Every cohort, month 2: 29.7% vs 6.8%. Plans do not differ clearly (log-rank p = 0.08) | 5.3% | 39% (overconfident: a July surge and a November dip the model cannot foresee) |
| KasirKu (small SaaS) | Stable, about 3.0% a month | 0.8% | 100% (conservative) |

The worked example from the spec (120 customers, 9 churned of 118 at risk in month 1, 14 of 109 in month 2) gives survival 0.924 and 0.805, checked in `backend/app/survival/survival_test.py`.

## AI that cannot make up numbers

The explanation panel uses Claude through the Anthropic API (`claude-opus-5-5` by default, low effort, server-side fallback enabled). Claude never sees CSV rows, only aggregate facts such as `{cohort} = Mar 2026` or `{lost_pct} = 39.9%`, and must write every number as a placeholder. The server rejects any digit Claude types itself, fills the placeholders from engine values, and falls back to a deterministic template on any error, refusal or guard failure. Suggested actions are chosen from a fixed catalog of simulator presets, so the model picks ids, never parameters. Without an API key the template answers every request. The guard is mechanical for digits only: number words and the reasoning between facts are not machine-checked, which is why every fact is sent with a one-line statement of what it measures and the limits page says so.

## Evidence

| Check | Command | Result |
|---|---|---|
| Backend unit, property (Hypothesis) and contract tests | `cd backend && uv run pytest` | 108 passed |
| Eval cases: healthy business, leaking cohort, age cliff, dirty data, too little history, small cohort | `cd backend && uv run python cmd/eval.py` | 6/6 pass |
| Browser simulator equals the Python engine, bit for bit, including a targeted scenario | `cd frontend && pnpm test` | 8 passed |
| Golden path (including the report on a phone-width screen and the tamper test), messy CSV upload, language switch; axe WCAG 2.2 AA (0 serious/critical) on `/`, `/lab` and `/limits`, desktop and mobile, light and dark | `cd frontend && pnpm build && pnpm test:e2e` | 20 passed |
| Golden path, messy CSV upload and language switch against the deployed app, desktop and mobile | `cd frontend && pnpm test:live` | 8 passed (18 Dec 2026) |
| Lint and types | `uv run ruff check .` · `pnpm lint` · `pnpm typecheck` | clean |

## Run it

Requirements: Python 3.12 with [uv](https://docs.astral.sh/uv/), Node 22+ with pnpm.

```bash
# API on http://127.0.0.1:8000 (docs at /docs)
cd backend
uv sync
HMAC_SECRET=$(python -c "import secrets;print(secrets.token_hex(32))") uv run uvicorn app.main:app --port 8000

# Web app on http://localhost:3000
cd frontend
pnpm install
pnpm dev            # or: pnpm build && pnpm start (static export)
```

Optional: set `ANTHROPIC_API_KEY` for the API to let Claude write the explanations; see `backend/.env.example`. The web app reads the API address from `NEXT_PUBLIC_API_URL` (`frontend/.env.example`).

Deploy: each folder is its own Vercel project (`backend/vercel.json` selects the FastAPI preset, `frontend/vercel.json` the Next.js preset). The API needs `HMAC_SECRET` and `LANGGENG_CORS_ORIGINS` (plus `ANTHROPIC_API_KEY` for Claude); the web app needs `NEXT_PUBLIC_API_URL`.

CSV format: one row per customer with `customer_id`, `join_date` (YYYY-MM-DD) and `monthly_value` (plain digits or marked like `Rp 99.000`, `$29.99`, `29 EUR`); optional `churn_date`, `last_active_date`, `segment`, `plan`. Limits: 4 MB, 50,000 rows, 20 segments. Problem rows are reported with their line number and a fix; valid rows are still analysed.

## Accessibility, language and privacy

- English and Bahasa Indonesia throughout (Indonesian browsers open in Indonesian), light and dark themes with separately validated chart colours, keyboard-operable charts and sliders, sliders paired with number inputs, a data-table tab with CSV download on every chart, KPI definitions on hover or focus, reduced-motion support.
- Uploaded CSVs are processed in memory and never written to disk or logged; logs keep row counts, durations and error codes only.
- All demo datasets are synthetic, generated by a seeded simulator (`backend/app/demo/generator.py`).
- Read the [limits page](frontend/src/components/limits-view.tsx) in the app for what the method cannot tell you.

## Acknowledgments

- Open-source libraries: FastAPI, Pydantic, Starlette, the Anthropic Python SDK, Next.js, React, Tailwind CSS, shadcn/ui, Radix UI, tw-animate-css, Motion, Recharts, lucide-react, Source Sans 3 (SIL Open Font License), Hypothesis, pytest, Vitest, Playwright and axe-core.
- Prior work: the author's earlier project ChurnSense was used only as a reference for the problem space; all code in this repository was written new during STEM for Tomorrow 2026. The folder layout follows the author's own Marrow project.

## License

MIT, see [LICENSE](LICENSE).
