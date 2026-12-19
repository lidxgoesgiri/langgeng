"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import { ApiError, api, type SourceBody } from "@/lib/api/client";
import type {
  Backtest,
  DemoBundle,
  DemoId,
  DemoMeta,
  Explain,
  Forecast,
  ScenarioParams,
  SimulationBasis,
  Survival,
} from "@/lib/api/types";
import { loadDemo } from "@/lib/demo";
import { costScale } from "@/lib/engine/simulate";
import { useI18n } from "@/lib/i18n";

export type LabSource = { kind: "demo"; id: DemoId } | { kind: "csv"; name: string };
export type LabData = {
  survival: Survival;
  forecast: Forecast | null;
  forecastError: ApiError | null;
  backtest: Backtest | null;
  backtestError: ApiError | null;
};
type Status = "idle" | "loading" | "ready" | "refreshing" | "error";

export const DEFAULT_SCENARIO: ScenarioParams = {
  churn_change_pct: -20,
  price_change_pct: 0,
  cost_per_customer: 3000,
  duration_months: 6,
  horizon_months: 12,
  target_age: null,
  margin_pct: 100,
  budget: null,
  max_duration_months: null,
};

const CSV_KEY = "langgeng:csv";
const CSV_NAME_KEY = "langgeng:csv-name";
const STATE_KEY = "langgeng:lab";

export function stashCsv(name: string, csv: string) {
  try {
    // A new upload may have the same name but different rows.
    sessionStorage.removeItem(STATE_KEY);
    sessionStorage.setItem(CSV_NAME_KEY, name);
    sessionStorage.setItem(CSV_KEY, csv);
    return true;
  } catch {
    return false;
  }
}

export type SavedLab = { launch?: string; source: LabSource; segments: string[]; scenario: ScenarioParams; currency?: string | null };

export function readSavedLab(): (SavedLab & { csv: string | null }) | null {
  try {
    const saved = JSON.parse(sessionStorage.getItem(STATE_KEY) ?? "null") as SavedLab | null;
    return saved ? { ...saved, csv: sessionStorage.getItem(CSV_KEY) } : null;
  } catch {
    return null;
  }
}

export function sourceBody(source: LabSource, csv: string | null): SourceBody | null {
  if (source.kind === "demo") return { kind: "demo", dataset_id: source.id };
  return csv ? { kind: "csv", csv } : null;
}

async function soft<T>(p: Promise<T>): Promise<[T | null, ApiError | null]> {
  try {
    return [await p, null];
  } catch (err) {
    if (err instanceof ApiError && err.code !== "NETWORK") return [null, err];
    throw err;
  }
}

type Lab = {
  source: LabSource | null;
  meta: DemoMeta | null;
  data: LabData | null;
  status: Status;
  error: ApiError | null;
  offline: boolean;
  segments: string[];
  highlight: string | null;
  scenario: ScenarioParams;
  explain: Explain | null;
  explainLoading: boolean;
  open: (source: LabSource, preset?: Partial<ScenarioParams>) => void;
  setSegments: (s: string[]) => void;
  setHighlight: (c: string | null) => void;
  setScenario: (p: Partial<ScenarioParams>) => void;
  retry: () => void;
  retryExplain: () => void;
};

const LabContext = createContext<Lab | null>(null);

export function LabProvider({ children }: { children: ReactNode }) {
  const { locale } = useI18n();
  const [source, setSource] = useState<LabSource | null>(null);
  const [bundle, setBundle] = useState<DemoBundle | null>(null);
  const [data, setData] = useState<LabData | null>(null);
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState<ApiError | null>(null);
  const [offline, setOffline] = useState(false);
  const [segments, setSegmentsState] = useState<string[]>([]);
  const [highlight, setHighlight] = useState<string | null>(null);
  const [scenario, setScenarioState] = useState<ScenarioParams>(DEFAULT_SCENARIO);
  const [version, setVersion] = useState(0);
  const [attempt, setAttempt] = useState(0);
  const csvRef = useRef<string | null>(null);
  const costFor = useRef<LabSource | null>(null);

  const launch = useRef<string | undefined>(undefined);
  const open = useCallback((next: LabSource, preset?: Partial<ScenarioParams>) => {
    const saved = readSavedLab();
    const key = preset ? JSON.stringify(preset) : undefined;
    const matches = saved && (next.kind === "demo"
      ? saved.source.kind === "demo" && saved.source.id === next.id
      : saved.source.kind === "csv" && saved.source.name === next.name && saved.csv);
    const restore = matches && (!key || key === saved?.launch) ? saved : null;
    launch.current = key ?? restore?.launch;
    csvRef.current = next.kind === "csv" ? sessionStorage.getItem(CSV_KEY) : null;
    costFor.current = restore ? next : null;
    setSource(next);
    setSegmentsState(restore?.segments ?? []);
    setScenarioState({ ...DEFAULT_SCENARIO, ...(restore?.scenario ?? preset) });
    setHighlight(null);
    setData(null);
    setBundle(null);
    setStatus("loading");
  }, []);

  // Load the analysis whenever the dataset or the segment filter changes.
  useEffect(() => {
    if (!source) return;
    // A new dataset starts from its own suggested cost, so a $29 plan never inherits a Rupiah one.
    const startCost = (basis: SimulationBasis) => {
      if (costFor.current === source) return;
      costFor.current = source;
      setScenarioState((s) => ({ ...s, cost_per_customer: costScale(basis).suggested }));
    };
    const ctrl = new AbortController();
    const run = async () => {
      setError(null);
      if (source.kind === "demo" && segments.length === 0) {
        const b = await loadDemo(source.id);
        if (ctrl.signal.aborted) return;
        setBundle(b);
        setData({ survival: b.survival, forecast: b.forecast, forecastError: null, backtest: b.backtest, backtestError: null });
        startCost(b.forecast.simulation_basis);
        setVersion((v) => v + 1);
        setStatus("ready");
        return;
      }
      const body = sourceBody(source, csvRef.current);
      if (!body) {
        setStatus("error");
        setError(new ApiError("CSV_NO_VALID_ROWS", "No CSV in this session.", 0));
        return;
      }
      setStatus((s) => (s === "ready" || s === "refreshing" ? "refreshing" : "loading"));
      try {
        const req = { source: body, segments };
        const survival = await api.survival(req, ctrl.signal);
        const [forecast, forecastError] = await soft(api.forecast(req, ctrl.signal));
        const [backtest, backtestError] = await soft(api.backtest(req, ctrl.signal));
        if (ctrl.signal.aborted) return;
        if (source.kind === "demo") setBundle(await loadDemo(source.id));
        setData({ survival, forecast, forecastError, backtest, backtestError });
        if (forecast) startCost(forecast.simulation_basis);
        setVersion((v) => v + 1);
        setOffline(false);
        setStatus("ready");
      } catch (err) {
        if (ctrl.signal.aborted || (err as Error).name === "AbortError") return;
        const e = err instanceof ApiError ? err : new ApiError("INTERNAL", String(err), 0);
        setOffline(e.code === "NETWORK");
        setError(e);
        setStatus((s) => (s === "refreshing" ? "ready" : "error"));
      }
    };
    void run();
    return () => ctrl.abort();
  }, [source, segments, attempt]);

  // Explanation: the bundled template shows at once; the live one (Claude when configured) replaces it.
  const localExplain = useMemo(
    () => (bundle && segments.length === 0 ? bundle.explain[locale] : null),
    [bundle, segments, locale],
  );
  const [explainAttempt, setExplainAttempt] = useState(0);
  const explainKey =
    source && data ? `${JSON.stringify(source)}|${segments.join(",")}|${locale}|${version}|${explainAttempt}` : null;
  const [live, setLive] = useState<{ key: string; explain: Explain | null } | null>(null);
  useEffect(() => {
    if (!explainKey || !source) return;
    const body = sourceBody(source, csvRef.current);
    if (!body) return;
    const ctrl = new AbortController();
    api
      .explain({ source: body, segments, locale, mode: "auto" }, ctrl.signal)
      .then((e) => {
        setLive({ key: explainKey, explain: e });
        setOffline(false);
      })
      .catch((err) => {
        if (ctrl.signal.aborted) return;
        if (err instanceof ApiError && err.code === "NETWORK") setOffline(true);
        setLive({ key: explainKey, explain: null });
      });
    return () => ctrl.abort();
  }, [explainKey, source, segments, locale]);
  const explain = (live?.key === explainKey ? live?.explain : null) ?? localExplain;
  const explainLoading = explainKey !== null && live?.key !== explainKey;

  const currency = data?.survival.dataset.currency ?? null;
  // Remember what the lab shows so /report can rebuild the same analysis.
  useEffect(() => {
    if (!source || !data || status !== "ready" || error) return;
    try {
      const budget = scenario.budget;
      const saved = budget != null && (budget < 0 || budget > Number.MAX_SAFE_INTEGER) ? { ...scenario, budget: null } : scenario;
      sessionStorage.setItem(STATE_KEY, JSON.stringify({ source, segments, scenario: saved, currency, launch: launch.current }));
    } catch {
      // Never show a report for a previous scenario when the current one could not be saved.
      try { sessionStorage.removeItem(STATE_KEY); } catch { /* Storage disabled */ }
    }
  }, [source, segments, scenario, currency, data, status, error]);

  const setScenario = useCallback((p: Partial<ScenarioParams>) => setScenarioState((s) => ({ ...s, ...p })), []);
  const setSegments = useCallback((s: string[]) => {
    setStatus("refreshing");
    setSegmentsState([...s].sort());
    // A different population can have a different flagged age, or no signal at all.
    setScenarioState(prev => ({ ...prev, target_age: null, budget: null }));
  }, []);
  const retry = useCallback(() => setAttempt((a) => a + 1), []);
  const retryExplain = useCallback(() => setExplainAttempt((a) => a + 1), []);

  return (
    <LabContext.Provider
      value={{
        source,
        meta: bundle?.meta ?? null,
        data,
        status,
        error,
        offline,
        segments,
        highlight,
        scenario,
        explain,
        explainLoading,
        open,
        setSegments,
        setHighlight,
        setScenario,
        retry,
        retryExplain,
      }}
    >
      {children}
    </LabContext.Provider>
  );
}

export function useLab(): Lab {
  const ctx = useContext(LabContext);
  if (!ctx) throw new Error("useLab must be used inside LabProvider");
  return ctx;
}
