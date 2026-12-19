# Langgeng — retention lab for small subscription businesses

[![Live demo](https://img.shields.io/badge/live_demo-langgeng--lab.vercel.app-1f7a4d)](https://langgeng-lab.vercel.app) [![Demo video](https://img.shields.io/badge/demo_video-2%3A38-c4302b)](https://youtu.be/GDbZMCq_UCs) [![API docs](https://img.shields.io/badge/API_docs-OpenAPI-0b7285)](https://langgeng-api.vercel.app/docs) [![Backend tests](https://img.shields.io/badge/backend_tests-145_passed-2f9e44)](#evidence) [![License: MIT](https://img.shields.io/badge/license-MIT-555555)](LICENSE)

See when customers leave: survival curves, honest forecasts and a budget optimizer from one customer CSV.

<a id="demo-video"></a>
## 🎬 Demo video

[![Langgeng cover image, opens the demo video on YouTube](docs/screenshots/cover.png)](https://youtu.be/GDbZMCq_UCs)

▶️ [Watch the 2:38 demo](https://youtu.be/GDbZMCq_UCs) on YouTube. English narration, synthetic data.

<details>
<summary>Video chapters</summary>

- [0:00](https://youtu.be/GDbZMCq_UCs?t=0) 39.9% gone in month 3
- [0:11](https://youtu.be/GDbZMCq_UCs?t=11) Why monthly churn hides the story
- [0:24](https://youtu.be/GDbZMCq_UCs?t=24) One CSV in: survival curves and Fisher tests
- [1:03](https://youtu.be/GDbZMCq_UCs?t=63) Forecast with prediction intervals and a backtest
- [1:17](https://youtu.be/GDbZMCq_UCs?t=77) An IDR 1M retention budget, 24 offers compared
- [1:44](https://youtu.be/GDbZMCq_UCs?t=104) Claude explains, the engine supplies every number
- [1:58](https://youtu.be/GDbZMCq_UCs?t=118) Signed report and a one-digit tamper test
- [2:08](https://youtu.be/GDbZMCq_UCs?t=128) On a phone, in English and Indonesian
- [2:19](https://youtu.be/GDbZMCq_UCs?t=139) Evidence and links

</details>

<a id="in-60-seconds"></a>
## ⚡ In 60 seconds

- **What it is:** a retention lab for a small subscription business. One customer CSV (or a synthetic demo) shows which join-month cohort leaks, in which month of life, the next six months with prediction intervals, and which retention offer fits a budget.
- **Try it, no login:** [coffee-shop demo](https://langgeng-lab.vercel.app/lab?dataset=umkm) · [optimize an IDR 1M budget](https://langgeng-lab.vercel.app/lab?dataset=komunitas&plan=budget#budget) · [limits and evidence](https://langgeng-lab.vercel.app/limits)
- **Three numbers:** in the coffee demo the Mar 2026 cohort loses 39.9% in month 3 against 4.5% in other cohorts (Fisher p = 9.2e-34, Bonferroni over 168 tests). The forecast beats a three-month trend in 141 of 180 synthetic runs. With an IDR 1M budget the optimizer compares 24 offers and picks month 2 only for seven months (IDR 880,724), which breaks even at a 2% churn reduction.
- **AI with a guard:** Claude writes the explanation in English or Indonesian. Every number comes from the engine, and the server rejects any digit the model writes itself.
- **Check it yourself:** `cd backend && uv run pytest` (145 passed). The signed report has a one-click tamper test. All demo data is synthetic and labelled.
- **Not proven yet:** the effect of an offer on a real business. Field outcomes have not been measured.

Langgeng groups subscribers by the month they joined, estimates when retention drops and compares retention offers against a budget. A six-month forecast shows the expected active count and its prediction intervals. The analysis works at group level and does not identify individual customers likely to leave.

Built for the owners who run a coffee subscription, a learning community or a small SaaS without an analyst. *Langgeng* is Indonesian for "lasting".

![Langgeng lab: finding banner, KPI strip, cohort heatmap and simulator](docs/screenshots/lab.png)

<a id="the-problem"></a>
## 🧩 The problem

Small subscription businesses track one number, monthly churn, and it hides the story. A promo that brings in 150 customers in March and loses 40% of them when the introductory price ends in June looks like "churn went up a bit". Survival analysis can show that cohort collapsing at month 3, but the tools that do it are built for data teams.

<a id="what-langgeng-does"></a>
## 🔬 What Langgeng does

1. 🔍 **Finds the leak.** Kaplan–Meier survival per join-month cohort, a single-hue cohort heatmap and a headline finding: *"The Mar 2026 cohort lost 39.9% of the customers it still had in month 3, 8.9× the rate of other cohorts."* (65 of the 163 still active at the start of that month.) A log-rank test then compares plans and segments: in the coffee-shop example the 3-month promo plan loses 2.1× the churn its size predicts (χ² = 62.0, p = 3.5e-14).
2. 📈 **Checks forecast accuracy.** Compare projections for active subscribers against two simple baselines. The backtest checks months 1–3. The chart also shows months 4–6, which this test cannot validate.
3. 💸 **Chooses an offer within budget.** The optimizer compares reaching every customer with reaching only the flagged month of life, at a fixed duration or across 1 to 12 months (24 offers), and keeps the largest positive contribution after costs. It also reports the churn reduction needed to break even. [Worked example](#budget-example).
4. 💬 **Explains the results.** Claude refers to named facts. The server fills in numbers and rejects model-written digits. [How the number guard works](#how-the-number-guard-works) describes its limits.
5. 🔏 **Exports a signed report.** A Markdown report with the finding, plan and segment comparison, KPIs, cohorts, forecast, scenario, backtest and method, signed with HMAC-SHA256 and verifiable through the API. A one-click tamper test changes a single digit in a copy and shows the signature fail.

| | |
|---|---|
| ![Kaplan–Meier curves with the leaking cohort highlighted and the explanation written by Claude](docs/screenshots/lab-charts.png) | ![Plans compared: Kaplan–Meier curve per plan and the log-rank test](docs/screenshots/lab-compare.png) |
| ![Simulator aimed at the month-2 cliff of the learning community: ROI 1,331%, break-even in month 1](docs/screenshots/lab-target.png) | ![Learning community dataset in dark mode: pooled churn rises in month 2](docs/screenshots/lab-dark.png) |

<a id="budget-example"></a>
## 💸 Budget example

In the [synthetic learning community](https://langgeng-lab.vercel.app/lab?dataset=komunitas&plan=budget#budget) (Weekend Code Club), pooled churn in month 2 is 29.7% (269 of 907) against 6.8% in nearby months. The optimizer uses the simulator defaults: a 20% relative churn reduction, unchanged prices and a 100% contribution margin. The live lab shows these values for an IDR 1M budget.

| Budget search: IDR 1M, durations 1–12 months | Live lab value |
|---|---|
| Offers compared | 24 (two audiences × 12 durations) |
| Recommendation | Month 2 only · 7 months |
| Estimated cost | IDR 880,724 |
| Contribution after costs over 12 months | IDR 11.2M |
| Program ROI | 1,266% |
| Churn reduction needed to break even | 2% |
| Cost if sign-ups rise 10% | IDR 946,554 |
| With 20% less budget (IDR 800K) | Month 2 only · 6 months · IDR 749,066 |

The default margin assumes zero variable costs, so try a lower margin and read the sensitivity table before planning a pilot. The lab and the signed report keep this recommendation apart from the active scenario. Automated tests cover the scenario, but field outcomes have not been measured ([decision test protocol in Indonesian](docs/uji-keputusan.md)).

<a id="how-it-works"></a>
## ⚙️ How it works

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

The API is stateless: every analysis is computed from the request payload, nothing is stored, and identical payloads return identical results (Monte Carlo seeds use a [versioned input fingerprint](backend/app/ingest/service.py) that stays fixed across simulator-only releases).

<a id="the-math"></a>
## 📐 The math

| Step | Method |
|---|---|
| Survival | Kaplan–Meier in whole months of customer life. Customers still active are right-censored after their last fully observed month; a churn inside a month that is still running at the analysis date is held back the same way, so the newest month is not biased upward. 95% bands: Greenwood variance on the log-log scale. A curve stops before a month with fewer than 5 customers at risk. |
| Headline finding | For each eligible cohort and age, a one-sided Fisher exact test against all *other* cohorts at the same age (leave-one-out), plus an age-cliff test against neighbouring ages. Bonferroni correction over every eligible test, counted before looking at which way each difference points; among significant cells, the one with the most excess customers lost wins. The cross-cohort age test skips month one, so inspect early onboarding losses separately. |
| Forecast | Pooled age-specific hazards applied to today's customers by age, plus expected new customers. Central line in closed form; prediction intervals from 400 Monte Carlo paths with a parametric bootstrap of each age's hazard, binomial churn and Gamma-Poisson arrivals fitted to 12 months of joins. Refused with a reason when there are fewer than 3 months of history. |
| Plans and segments | Log-rank test (Mantel–Haenszel form) over months of customer life: per group, observed against expected churn, χ² = (O − E)ᵀ V⁻¹ (O − E) on k − 1 degrees of freedom, with per-group Kaplan–Meier curves. We compare up to eight groups with at least 30 customers each. The UI uses a Bonferroni threshold of 0.025 when both tests run. The demo promo appears only in the March cohort, so join dates may explain part of the difference. |
| Simulator | Baseline and offer use the same starting customers and arrivals. Targeting limits the churn change and cost to customers entering the selected subscription month while the offer runs. A price change applies to all customers over the entire projection. Version 1.2 computes program ROI and break-even against the same price without an offer. Sum the incremental end-of-month MRR, multiply by the assumed contribution margin, subtract program costs and divide by those costs for ROI. Zero cost leaves ROI undefined. Price effects on churn are unknown. |
| [Budget optimizer](backend/app/simulate/planner.py) | Optional `budget`, `margin_pct` and `max_duration_months` inputs on `/v1/analysis/simulate` and `/v1/report`. Compare all customers and, where available, the flagged subscription age at fixed assumptions. Duration stays fixed unless `max_duration_months` asks for a search from one month to that limit (24 offers at 12). Use unrounded projected costs. Maximize positive program contribution after costs, prefer lower spend on ties, otherwise skip. Each answer adds the smallest whole-percent churn reduction that breaks even, the cost if new arrivals rise 10% and the choice with 20% less budget. The browser repeats the same search. This is a planning estimate. Participation can vary. The signed report distinguishes the active scenario from the budget recommendation. |
| Backtest | Refit at up to six monthly cutoffs. For each cutoff, repeat the last active count and separately extend the average monthly change over the previous three months, floored at zero. Compare both with Langgeng on the same 1–3 month horizons. All three MAPE calculations skip zero actual counts. With no nonzero actual counts, MAPE and the accuracy verdict are null. |

The [baseline](backend/app/forecast/engine.py) assumes the single flagged cohort spike will not recur. Only that age in that cohort is removed from projected hazards, including MRR at risk and the simulator. Historical curves stay intact.

For Kopi Pagi, month three then has 53 exits among 1,184 at risk (4.48%), including small cohorts whose tails are hidden in the chart. Shared age spikes stay in the model. Each [backtest cutoff](backend/app/audit/backtest.py) refits this rule on the history available then, and repeated shocks could make projections optimistic.

Results on [synthetic demos](backend/evals/benchmark_report.json) with engine 1.3:

| Dataset | Finding | Forecast MAPE | Actuals inside 80% interval |
|---|---|---|---|
| Kopi Pagi (small business) | Mar 2026 cohort, month 3: 39.9% vs 4.5% (Fisher p = 9.2e-34, Bonferroni α/m = 3.0e-4 over 168 tests). Plans differ: the 3-month promo lost 84 customers where 39 were expected (log-rank p = 3.5e-14) | 5.5% | 67% (overconfident) |
| Weekend Code Club (learning community) | Pooled month 2 churn was 269/907 (29.7%) vs 6.8% in nearby months. The 13 visible cohorts ranged from 22.58% to 39.06%. Plans do not differ clearly (log-rank p = 0.08) | 5.3% | 50% (overconfident: a July surge and a November dip the model cannot foresee) |
| KasirKu (small SaaS) | No significant spike detected, about 3.0% a month | 0.8% | 100% (conservative) |

Each demo covers 18 overlapping predictions across eight distinct calendar months. The table below lists mean absolute percentage errors from the same [benchmark data](backend/evals/benchmark_report.json). Lower is better.

| Synthetic business | Last count | Three-month trend | Langgeng | Actuals inside 95% interval |
|---|---:|---:|---:|---:|
| Kopi Pagi | 8.84% | 7.51% | 5.48% | 16/18 |
| Weekend Code Club | 11.67% | 6.33% | 5.30% | 10/18 |
| KasirKu | 10.46% | 1.26% | 0.78% | 18/18 |

These results are specific to the synthetic datasets. A lower average error can coexist with intervals that miss too often. Neither metric tests the effect of an offer.

### Repeating the test on 180 synthetic datasets

Run `cd backend && uv run python cmd/benchmark_seeds.py` to regenerate the [six group summaries](backend/evals/seeds.json). Each business uses seeds 150000–150029 twice: once with the original settings and once with level signups, extra spikes removed and no cohort size or plan overrides. Each run has equal weight, and the [limits page](https://langgeng-lab.vercel.app/limits) includes the comparison and interval coverage.

| 180 runs | Result |
|---|---|
| Langgeng beat the last count | 180/180 |
| Langgeng beat the three-month trend | 141/180 |
| Original KasirKu: trend MAPE vs Langgeng MAPE | 1.14% vs 1.30% (Langgeng won 14/30) |
| Original community: mean coverage of nominal 95% intervals | 80.74% |

These overlapping tests describe the generator and provide no evidence for offer effectiveness or later horizons. The model was not recalibrated on these runs.

### Interval calibration by forecast month

Run `cd backend && uv run python cmd/validate_horizons.py`. It fits one widening factor per demo and forecast month on seeds 160000–160029, then scores seeds 180000–180029 at three cutoffs each, 90 forecasts per month ([results](backend/evals/horizons.json)). Factors only widen the 80% and 95% bands for the three demos at their analysis date; uploaded CSVs keep the raw intervals.

| Month 6, 95% interval | Actuals inside, before | Actuals inside, after | Average band width |
|---|---:|---:|---|
| Weekend Code Club | 74/90 | 84/90 | 110 → 177 customers |
| KasirKu | 56/90 | 81/90 | 107 → 159 customers |

Overlapping cutoffs rule out a coverage guarantee. The [limits page](https://langgeng-lab.vercel.app/limits) shows every month.

The worked example from the spec (120 customers, 9 churned of 118 at risk in month 1, 14 of 109 in month 2) gives survival 0.924 and 0.805, checked in `backend/app/survival/survival_test.py`.

<a id="an-external-sample-with-reconstructed-dates"></a>
## 🧪 An external sample with reconstructed dates

The [IBM Telco sample](https://github.com/IBM-Labs/telco-customer-churn-on-icp4d) contains 7,043 rows. In the [aggregate results](backend/evals/public_benchmark.json), estimated Kaplan–Meier survival at month 12 was 84.32%. Month-to-month contracts had 1,655 observed exits against 708.4 expected under equal survival across the three contract types (log-rank χ² = 2,352.9, df = 2).

The sample provides integer tenure. We reconstructed join dates and put all exits on the snapshot date, which creates artificial cohort spikes. The exercise checks ingestion and calculation only: it cannot establish a contract effect or measure historical forecast accuracy.

Run `cd backend && uv run python cmd/eval_public.py` to reproduce it. The [script](backend/cmd/eval_public.py) checks the pinned CSV digest and saves only aggregates. The source repository uses Apache-2.0.

<a id="how-the-number-guard-works"></a>
## 🛡️ How the number guard works

The explanation panel uses Claude through the Anthropic API (`claude-opus-5-5` by default, low effort, server-side fallback enabled). Claude never sees CSV rows, only the finding type and [allowed business metrics](backend/app/platform/explain.py) such as `{active_customers} = 1,238`, and must write every number as a placeholder. The server rejects any digit Claude types itself, fills the placeholders from engine values, and falls back to a deterministic template on any error, refusal or guard failure.

Suggested actions come from a fixed catalog of simulator presets, so the model picks ids, never parameters. Without an API key the template answers every request. The engine supplies the statistical headline, observed range and timing of a possible pilot, and Claude adds business context using only named KPI and forecast values.

The guard rejects unsupported placeholders and common causal or outreach phrases. It cannot verify every inference or number written as a word.

<a id="evidence"></a>
## ✅ Evidence

| Check | Command | Result |
|---|---|---|
| Backend unit, property (Hypothesis) and contract tests | `cd backend && uv run pytest` | 145 passed |
| Eval cases: healthy business, leaking cohort, age cliff, dirty data, too little history, small cohort | `cd backend && uv run python cmd/eval.py` | 6/6 pass ([report](backend/evals/benchmark_report.json)) |
| Browser simulator equals the Python engine, bit for bit, including a targeted scenario ([parity test](frontend/src/lib/engine/simulate.test.ts)). Also tests the budget search against the backend result, request size, HTTP 413 and cancellation | `cd frontend && pnpm test` | 17 passed |
| Direct links, scenario handoff, the scenario kept after the report and a reload, budget comparisons and duration search, golden path (including the report on a phone-width screen and the tamper test), messy CSV upload, language switching, scroll progress, reversible heading and card animations, ribbon continuity, reduced motion, typewriter stability and the interactive coffee walkthrough. Tests include axe WCAG 2.2 AA (0 serious/critical) on `/`, `/lab`, `/limits`, a generated `/report` and the upload dialog, desktop and mobile, light and dark | `cd frontend && pnpm build && pnpm test:e2e` | 60 passed |
| Production checks for landing links, simulator, signed report, CSV upload and languages | `cd frontend && pnpm test:live` | Runs against the live site after a deploy; no saved log in the repo |
| Lint and types | `uv run ruff check .` · `pnpm lint` · `pnpm typecheck` | clean |

<a id="run-it"></a>
## 🚀 Run it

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

CSV format: one row per customer with `customer_id`, `join_date` (YYYY-MM-DD) and `monthly_value` (plain digits or marked like `Rp 99.000`, `$29.99`, `29 EUR`); optional `churn_date`, `last_active_date`, `segment`, `plan`. ISO timestamps keep the written calendar date. Ambiguous slash dates are rejected.

The optional last activity can advance the dataset cutoff but does not censor individual customers. Limits are 4 MB per file, 4,300,000 bytes per encoded request, 50,000 rows and 20 segments. Problem rows are reported with their line number and a fix; valid rows are still analysed.

<a id="accessibility-language-and-privacy"></a>
## ♿ Accessibility, language and privacy

- English and Bahasa Indonesia throughout (Indonesian browsers open in Indonesian), light and dark themes with separately validated chart colours, keyboard-operable charts and sliders, sliders paired with number inputs, a data-table tab with CSV download on every chart, KPI definitions on hover or focus, reduced-motion support.
- The browser keeps uploads in tab session storage. The API processes them in memory and does not save CSV rows to disk or logs. Logs keep row counts, durations and error codes only.
- All demo datasets are synthetic, generated by a seeded simulator (`backend/app/demo/generator.py`).
- Read the [limits page](frontend/src/components/limits-view.tsx) in the app for what the method cannot tell you.

<a id="acknowledgments"></a>
## 🙏 Acknowledgments

- Open-source libraries: FastAPI, Pydantic, Starlette, the Anthropic Python SDK, Next.js, React, Tailwind CSS, shadcn/ui, Radix UI, tw-animate-css, Motion, Recharts, lucide-react, Source Sans 3 (SIL Open Font License), Hypothesis, pytest, Vitest, Playwright and axe-core.
- Prior work: the author's earlier project ChurnSense was used only as a reference for the problem space; all code in this repository was written new during STEM for Tomorrow 2026. The folder layout follows the author's own Marrow project.

<a id="license"></a>
## 📄 License

MIT, see [LICENSE](LICENSE).
