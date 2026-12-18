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

/** Compact money for KPI cards: Rp150,8 jt / IDR 150.8M. */
export function moneyShort(v: number, l: Locale): string {
  const a = Math.abs(v);
  const sign = v < 0 ? "−" : "";
  let body: string;
  if (a >= 1e9) body = `${num(a / 1e9, l, 1)}${l === "id" ? " M" : "B"}`;
  else if (a >= 1e6) body = `${num(a / 1e6, l, 1)}${l === "id" ? " jt" : "M"}`;
  else if (a >= 1e3) body = `${num(a / 1e3, l, 0)}${l === "id" ? " rb" : "K"}`;
  else body = num(a, l, 0);
  return l === "id" ? `${sign}Rp${body}` : `${sign}IDR ${body}`;
}

/** Exact money for tooltips and tables. */
export function money(v: number, l: Locale): string {
  const sign = v < 0 ? "−" : "";
  return `${sign}${l === "id" ? "Rp" : "IDR "}${num(Math.abs(v), l, 0)}`;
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
