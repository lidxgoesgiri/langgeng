import type { Locale } from "@/lib/api/types";

const tag = (l: Locale) => (l === "id" ? "id-ID" : "en-US");
const MONTHS: Record<Locale, string[]> = {
  id: ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"],
  en: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
};

export function num(v: number, l: Locale, digits = 0): string {
  return new Intl.NumberFormat(tag(l), { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(v);
}

export function pct(share: number | null | undefined, l: Locale, digits = 1): string {
  if (share === null || share === undefined || Number.isNaN(share)) return "–";
  return `${num(share * 100, l, digits)}%`;
}

/** Difference between two shares, written in percentage points. */
export function pp(delta: number, l: Locale, digits = 1): string {
  const sign = delta > 0 ? "+" : delta < 0 ? "−" : "±";
  return `${sign}${num(Math.abs(delta * 100), l, digits)} pp`;
}

export function signed(v: number, l: Locale, digits = 0): string {
  const sign = v > 0 ? "+" : v < 0 ? "−" : "±";
  return `${sign}${num(Math.abs(v), l, digits)}`;
}

const SYMBOL: Record<string, string | Record<Locale, string>> = { IDR: { id: "Rp", en: "IDR\u00a0" }, USD: "$", EUR: "€", GBP: "£" };

/** Symbol written before an amount; a CSV of plain numbers gets none. */
export function currencySymbol(currency: string | null, l: Locale): string {
  const s = currency ? SYMBOL[currency] : undefined;
  return s === undefined ? "" : typeof s === "string" ? s : s[l];
}

/** Compact money for KPI cards: Rp150,8 jt / IDR 150.8M / $1.2K. */
export function moneyShort(v: number, l: Locale, currency: string | null): string {
  const a = Math.abs(v);
  const sign = v < 0 ? "−" : "";
  let body: string;
  if (a >= 1e9) body = `${num(a / 1e9, l, 1)}${l === "id" ? " M" : "B"}`;
  else if (a >= 1e6) body = `${num(a / 1e6, l, 1)}${l === "id" ? " jt" : "M"}`;
  else if (a >= 1e3) body = `${num(a / 1e3, l, 0)}${l === "id" ? " rb" : "K"}`;
  else body = num(a, l, a < 100 && !Number.isInteger(a) ? 2 : 0);
  return `${sign}${currencySymbol(currency, l)}${body}`;
}

/** Exact money, for an input whose steps are finer than the compact form shows (Rp2.800, $0.90). */
export function money(v: number, l: Locale, currency: string | null, digits = 0): string {
  return `${v < 0 ? "−" : ""}${currencySymbol(currency, l)}${num(Math.abs(v), l, digits)}`;
}

export function monthLabel(key: string | null | undefined, l: Locale): string {
  if (!key) return "–";
  const [y, m] = key.split("-");
  return `${MONTHS[l][Number(m) - 1]} ${y}`;
}

export function dateLabel(iso: string, l: Locale): string {
  const [y, m, d] = iso.split("-").map(Number);
  return `${d} ${MONTHS[l][m - 1]} ${y}`;
}

export function addMonthsKey(key: string, n: number): string {
  const [y, m] = key.split("-").map(Number);
  const total = y * 12 + (m - 1) + n;
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, "0")}`;
}
