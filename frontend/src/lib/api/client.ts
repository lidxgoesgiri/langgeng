import type {
  ApiErrorBody,
  Backtest,
  Explain,
  Forecast,
  Locale,
  Report,
  ScenarioParams,
  Survival,
  Validation,
} from "./types";

export const API_URL = (process.env.NEXT_PUBLIC_API_URL ?? "http://127.0.0.1:8000").replace(/\/$/, "");

export class ApiError extends Error {
  constructor(
    public code: string,
    message: string,
    public status: number,
    public details: Record<string, unknown>[] = [],
  ) {
    super(message);
  }
}

export type SourceBody =
  | { kind: "demo"; dataset_id: string }
  | { kind: "csv"; csv: string };

async function post<T>(path: string, body: unknown, signal?: AbortSignal): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal,
    });
  } catch (err) {
    if ((err as Error).name === "AbortError") throw err;
    throw new ApiError("NETWORK", "The analysis server could not be reached.", 0);
  }
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const e = (data as ApiErrorBody | null)?.error;
    throw new ApiError(e?.code ?? "INTERNAL", e?.message ?? `HTTP ${res.status}`, res.status, e?.details ?? []);
  }
  return data as T;
}

type Common = { source: SourceBody; segments?: string[] };

export const api = {
  validate: (csv: string, signal?: AbortSignal) => post<Validation>("/v1/ingest/validate", { csv }, signal),
  survival: (b: Common, signal?: AbortSignal) => post<Survival>("/v1/analysis/survival", b, signal),
  forecast: (b: Common, signal?: AbortSignal) => post<Forecast>("/v1/analysis/forecast", b, signal),
  backtest: (b: Common, signal?: AbortSignal) => post<Backtest>("/v1/analysis/backtest", b, signal),
  explain: (b: Common & { locale: Locale; mode?: "auto" | "template" }, signal?: AbortSignal) =>
    post<Explain>("/v1/explain", b, signal),
  report: (b: Common & { locale: Locale; scenario: ScenarioParams | null }, signal?: AbortSignal) =>
    post<Report>("/v1/report", b, signal),
  verify: (markdown: string) => post<{ valid: boolean }>("/v1/report/verify", { markdown }),
};

export async function health(signal?: AbortSignal): Promise<{ explain_provider: string; model: string | null } | null> {
  try {
    const res = await fetch(`${API_URL}/v1/health`, { signal });
    return res.ok ? await res.json() : null;
  } catch {
    return null;
  }
}
