# Langgeng web app

Next.js 16 static export (React 19, Tailwind CSS 4, shadcn/ui on Radix, Recharts 3). See the repository README for the product overview.

```bash
pnpm install
pnpm dev                  # http://localhost:3000, expects the API at NEXT_PUBLIC_API_URL (default http://127.0.0.1:8000)
pnpm build && pnpm start  # static export in out/, served by e2e/serve.mjs
pnpm test                 # simulator parity with the Python engine
pnpm test:e2e             # Playwright golden path, CSV upload, i18n and axe checks (build first)
pnpm test:live            # golden path against the deployed app (set LIVE_URL to override)
pnpm sync:demo            # copy demo analyses, parity cases and eval summary from ../backend
```

| Folder | Contents |
|---|---|
| `src/app` | Routes: `/` landing, `/lab`, `/report`, `/limits` |
| `src/components/lab` | Dataset bar, finding banner, KPI strip, simulator, explanation panel, backtest, upload flow |
| `src/components/results` | Chart card with chart/data-table tabs, Kaplan–Meier chart, cohort heatmap, forecast fan chart, scenario chart |
| `src/components/ui` | shadcn/ui primitives (button, dialog, slider, tabs, toggle group, tooltip), themed with the Langgeng palette in `globals.css` |
| `src/lib/engine` | Browser copy of the simulator and its parity test |
| `src/lib/demo` | Precomputed demo analyses (synced from the backend) |
| `src/lib/evidence` | Eval summary shown on the limits page |
