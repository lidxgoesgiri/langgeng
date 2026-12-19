// Copies the precomputed demo analyses, the simulator parity cases and the eval summary from the
// backend (the single source of truth) so the static app ships the same numbers. Run after
// `uv run python cmd/export_demo.py` and `uv run python cmd/eval.py` in ../backend.
import { copyFileSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const backend = join(root, "..", "backend");
const demoFrom = join(backend, "app", "demo", "data");
const demoTo = join(root, "src", "lib", "demo", "data");

mkdirSync(demoTo, { recursive: true });
// Small landing previews keep the other two full analyses out of the initial bundle.
const previews = {};
for (const name of readdirSync(join(demoFrom, "analysis")).sort()) {
  const { survival, forecast } = JSON.parse(readFileSync(join(demoFrom, "analysis", name), "utf8"));
  previews[name.replace(".json", "")] = {
    rows: survival.dataset.rows_total,
    active: forecast.history.map((h) => h.active),
    start: forecast.history[0].month,
    end: forecast.history.at(-1).month,
  };
  copyFileSync(join(demoFrom, "analysis", name), join(demoTo, name));
}
writeFileSync(join(demoTo, "previews.json"), JSON.stringify(previews, null, 2) + "\n");
mkdirSync(join(root, "public", "samples"), { recursive: true });
for (const name of readdirSync(demoFrom).filter((n) => n.endsWith(".csv"))) {
  copyFileSync(join(demoFrom, name), join(root, "public", "samples", name));
}
copyFileSync(
  join(backend, "app", "simulate", "parity_cases.json"),
  join(root, "src", "lib", "engine", "parity_cases.json"),
);
const report = JSON.parse(readFileSync(join(backend, "evals", "benchmark_report.json"), "utf8"));
const evidence = join(root, "src", "lib", "evidence");
mkdirSync(evidence, { recursive: true });
copyFileSync(join(backend, "evals", "horizons.json"), join(evidence, "horizons.json"));
copyFileSync(join(backend, "evals", "seeds.json"), join(evidence, "seeds.json"));
const { engine_version, summary, forecast_backtest, cases } = report;
writeFileSync(
  join(evidence, "benchmark.json"),
  JSON.stringify(
    {
      engine_version,
      summary,
      forecast_backtest,
      cases: cases.map(({ name, description, passed }) => ({ name, description, passed })),
    },
    null,
    1,
  ) + "\n",
);
console.log(`synced demo analyses, sample CSVs, parity cases and eval summary`);
