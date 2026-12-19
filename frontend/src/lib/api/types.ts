// Shapes returned by the Langgeng API (see ../../../../api/openapi.yaml).

export type Locale = "id" | "en";
export type DemoId = "umkm" | "komunitas" | "saas";

export type DatasetInfo = {
  source: string;
  analysis_date: string;
  rows_total: number;
  rows_valid: number;
  rows_invalid: number;
  customers: number;
  segments: { name: string; customers: number }[];
  segment_filter: string[];
  synthetic: boolean;
  /** ISO code read from the CSV's money cells ("Rp", "$", "EUR"...); null when they are plain numbers. */
  currency: string | null;
};

export type Warning = { code: string; message: string; params: Record<string, unknown> };

export type KMPoint = {
  month: number;
  at_risk: number;
  churned: number;
  censored: number;
  survival: number;
  ci_low: number;
  ci_high: number;
  hazard: number;
};

export type Cohort = {
  cohort: string;
  customers: number;
  small: boolean;
  median_lifetime_months: number | null;
  median_note: string | null;
  curve: KMPoint[];
};

export type Finding = {
  cohort_range?: { count: number; low: number; high: number };
  type: "cohort_spike" | "age_spike" | "stable";
  cohort: string | null;
  month: number | null;
  lost_customers: number;
  at_risk: number;
  hazard: number | null;
  comparison_hazard: number | null;
  ratio: number | null;
  excess_customers: number | null;
  p_value: number | null;
  alpha_bonferroni: number | null;
  comparisons: number;
  test: string;
};

export type Kpis = {
  period: string;
  prev_period: string;
  active_customers: number;
  active_customers_prev: number;
  monthly_churn_rate: number | null;
  monthly_churn_rate_prev: number | null;
  churn_base: number;
  median_lifetime_months: number | null;
  mrr: number;
  mrr_at_risk: number;
  mrr_lost_last_month: number;
};

export type LogRankGroup = {
  name: string;
  customers: number;
  observed: number;
  expected: number;
  median_lifetime_months: number | null;
  curve: { month: number; survival: number }[];
};

export type LogRank = { by: "plan" | "segment"; groups: LogRankGroup[]; chi2: number; df: number; p_value: number; left_out: string[]; test: string };

export type Survival = {
  analysis_date: string;
  dataset: DatasetInfo;
  method: string;
  cohorts: Cohort[];
  pooled: { customers: number; median_lifetime_months: number | null; curve: KMPoint[] };
  anomalies: { cohort: string; month: number; hazard: number; baseline: number; excess_pp: number }[];
  anomaly_rule: { window_months: number; threshold_pp: number; min_at_risk: number };
  finding: Finding;
  kpis: Kpis;
  /** Log-rank comparison of plans and of segments; null when fewer than two groups are large enough. */
  log_rank?: { plan: LogRank | null; segment: LogRank | null };
  warnings: Warning[];
};

export type Band = {
  expected: number;
  p2_5: number;
  p10: number;
  p25: number;
  p50: number;
  p75: number;
  p90: number;
  p97_5: number;
};

export type SimulationBasis = {
  start_month: string;
  hazard: number[];
  tail_hazard: number;
  max_reliable_age?: number;
  groups: { age: number; count: number; value: number }[];
  new_per_month: number;
  new_per_month_source?: string;
  avg_value_new: number;
  arrival_dispersion?: number | null;
};

export type Forecast = {
  analysis_date: string;
  dataset: DatasetInfo;
  method: string;
  horizon_months: number;
  interval_kind: "prediction";
  assumptions: {
    new_customers_per_month: number;
    new_customers_source: string;
    avg_value_new: number;
    arrival_dispersion_k: number | null;
    active_calibration?: "synthetic_by_horizon";
    excluded_cohort_cells?: { cohort: string; month: number }[];
    draws: number;
    tail_hazard: number;
    max_reliable_age: number;
    seed: number;
  };
  history: { month: string; active: number; new: number; churned: number; churn_rate: number | null; mrr: number }[];
  forecast: { month: string; step: number; active: Band; churned: Band; mrr: Band; churn_rate: Band }[];
  simulation_basis: SimulationBasis;
  warnings: string[];
};

export type BacktestPoint = {
  month: string;
  horizon: number;
  predicted: number;
  actual: number;
  p10: number;
  p90: number;
  p2_5: number;
  p97_5: number;
  inside_80: boolean;
  inside_95: boolean;
  ape: number | null;
};

export type Backtest = {
  benchmark?: {
    unique_months: number;
    scored_points: number;
    last_mape: number | null;
    trend_mape: number | null;
  };
  method: string;
  cutoffs: { cutoff: string; points: BacktestPoint[] }[];
  points: number;
  mape: number | null;
  coverage_80: number;
  coverage_95: number;
  verdict: "good" | "fair" | "poor" | null;
  calibration: "calibrated" | "overconfident" | "conservative";
  warnings: string[];
};

export type ActionPreset = {
  churn_change_pct: number;
  price_change_pct: number;
  duration_months: number;
};

export type Explain = {
  source: "claude" | "template";
  model: string | null;
  fallback_reason: string | null;
  headline: string;
  summary: string;
  bullets: string[];
  actions: { id: string; label: string; preset: ActionPreset | null }[];
  finding_type: Finding["type"];
  cached?: boolean;
};

export type DemoMeta = {
  id: DemoId;
  name: Record<Locale, string>;
  kind: Record<Locale, string>;
  description: Record<Locale, string>;
  synthetic: boolean;
  currency: string;
  analysis_date: string;
  rows: number;
};

export type DemoBundle = {
  meta: DemoMeta;
  survival: Survival;
  forecast: Forecast;
  backtest: Backtest;
  explain: Record<Locale, Explain>;
};

export type ValidationIssue = {
  row: number;
  column: string;
  code: string;
  message: string;
  hint: string;
  value: string;
};

export type Validation = {
  ok: boolean;
  rows_total: number;
  rows_valid: number;
  rows_invalid: number;
  delimiter: string;
  columns: { found: string[]; mapped: Record<string, string>; ignored: string[] };
  issues: ValidationIssue[];
  issues_truncated: boolean;
  summary: {
    analysis_date: string;
    analysis_date_inferred: boolean;
    first_join: string;
    last_join: string;
    customers: number;
    active: number;
    churned: number;
    cohorts: number;
    small_cohorts: string[];
    segments: [string, number][];
    plans: [string, number][];
    history_months: number;
    forecast_ready: boolean;
    joined_after_analysis?: number;
  } | null;
};

export type ScenarioParams = {
  margin_pct?: number;
  budget?: number | null;
  max_duration_months?: number | null;
  churn_change_pct: number;
  price_change_pct: number;
  cost_per_customer: number;
  duration_months: number;
  horizon_months: number;
  /** Month of customer life the intervention reaches; null or absent reaches every customer. */
  target_age?: number | null;
};

export type Report = { markdown: string; filename: string; signature: string | null; analysis_date: string; scenario_included?: boolean };

export type ApiErrorBody = { error: { code: string; message: string; details: Record<string, unknown>[] } };
