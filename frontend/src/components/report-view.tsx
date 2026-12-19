"use client";

import { BadgeCheck, Download, LoaderCircle, Printer, RefreshCw, ShieldAlert } from "lucide-react";
import { Fragment, useEffect, useState, type ReactNode } from "react";

import { Button, ButtonLink } from "@/components/ui/button";
import { ApiError, api } from "@/lib/api/client";
import type { Report } from "@/lib/api/types";
import { money } from "@/lib/format";
import { useI18n, type MessageKey } from "@/lib/i18n";
import { readSavedLab, sourceBody } from "@/lib/store";
import { downloadText } from "@/lib/utils";

function inline(text: string): ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*|_[^_]+_)/g);
  return parts.map((part, i) => {
    if (part.startsWith("**") && part.endsWith("**")) return <strong key={i}>{part.slice(2, -2)}</strong>;
    // As in CommonMark, underscores inside a word (COHORT_SPIKE_EXCLUDED) are not emphasis.
    const intraword = /\w$/.test(parts[i - 1] ?? "") || /^\w/.test(parts[i + 1] ?? "");
    if (part.startsWith("_") && part.endsWith("_") && part.length > 2 && !intraword) return <em key={i}>{part.slice(1, -1)}</em>;
    return <Fragment key={i}>{part}</Fragment>;
  });
}

/** Renders the subset of Markdown the report uses, as React elements (no HTML injection). */
function Markdown({ text }: { text: string }) {
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  const out: ReactNode[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (line.startsWith("|")) {
      const block: string[] = [];
      while (i < lines.length && lines[i].startsWith("|")) block.push(lines[i++]);
      const cells = (l: string) => l.slice(1, -1).split("|").map((c) => c.trim());
      const align = cells(block[1] ?? "").map((c) => (c.endsWith(":") ? "right" : "left"));
      out.push(
        <div key={i} tabIndex={0} role="region" aria-label={cells(block[0]).join(", ")} className="my-3 overflow-x-auto focus-visible:outline-2 focus-visible:outline-brand">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr>
                {cells(block[0]).map((c, k) => (
                  <th key={k} className="border-b border-line px-2 py-2 font-semibold text-ink-2" style={{ textAlign: align[k] as "left" | "right" }}>
                    {c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {block.slice(2).map((r, j) => (
                <tr key={j} className="border-b border-hairline">
                  {cells(r).map((c, k) => (
                    <td key={k} className="num px-2 py-2" style={{ textAlign: align[k] as "left" | "right" }}>
                      {inline(c)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>,
      );
      continue;
    }
    if (line.startsWith("- ")) {
      const items: string[] = [];
      while (i < lines.length && lines[i].startsWith("- ")) items.push(lines[i++].slice(2));
      out.push(
        <ul key={i} className="my-2 list-disc space-y-1 pl-5">
          {items.map((it, k) => (
            <li key={k}>{inline(it)}</li>
          ))}
        </ul>,
      );
      continue;
    }
    if (line.startsWith("### ")) out.push(<h4 key={i} className="mt-4 font-semibold">{line.slice(4)}</h4>);
    else if (line.startsWith("## ")) out.push(<h3 key={i} className="mt-6 text-lg font-bold">{line.slice(3)}</h3>);
    else if (line.startsWith("# ")) out.push(<h2 key={i} className="text-2xl font-bold tracking-tight">{line.slice(2)}</h2>);
    else if (line === "---") out.push(<hr key={i} className="my-4 border-line" />);
    else if (line.trim()) out.push(<p key={i} className="my-2 break-words">{inline(line)}</p>);
    i++;
  }
  return <div className="num text-[15px] leading-relaxed">{out}</div>;
}

/** A copy of the report with its first digit changed (the signature line stays), to show that
 *  verification catches a one-character edit. */
function tamper(markdown: string): { text: string; from: string; to: string } | null {
  const end = markdown.lastIndexOf("Signature:");
  const i = markdown.slice(0, end < 0 ? undefined : end).search(/\d/);
  if (i < 0) return null;
  const from = markdown[i];
  const to = String((Number(from) + 1) % 10);
  return { text: markdown.slice(0, i) + to + markdown.slice(i + 1), from, to };
}

export function ReportView() {
  const { t, locale } = useI18n();
  const [state, setState] = useState<{ status: "loading" | "ready" | "error" | "missing"; report?: Report; error?: ApiError }>({ status: "loading" });
  const [verified, setVerified] = useState<boolean | null>(null);
  const [tampered, setTampered] = useState<{ from: string; to: string; valid: boolean } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [saved, setSaved] = useState<ReturnType<typeof readSavedLab>>(null);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- sessionStorage only exists after hydration
  useEffect(() => setSaved(readSavedLab()), []);

  useEffect(() => {
    const ctrl = new AbortController();
    const s = readSavedLab() ?? { source: { kind: "demo" as const, id: "umkm" as const }, segments: [], scenario: null, csv: null };
    const body = sourceBody(s.source, s.csv);
    const request = body
      ? api.report({ source: body, segments: s.segments, locale, scenario: s.scenario }, ctrl.signal)
      : Promise.reject(new ApiError("MISSING", "", 0));
    request.then(
      (report) => setState({ status: "ready", report }),
      (err) => {
        if (ctrl.signal.aborted) return;
        if (err instanceof ApiError && err.code === "MISSING") setState({ status: "missing" });
        else setState({ status: "error", error: err instanceof ApiError ? err : new ApiError("INTERNAL", String(err), 0) });
      },
    );
    return () => ctrl.abort();
  }, [locale, attempt]);

  const report = state.report ?? null;
  const error = state.status === "error" ? (state.error ?? null) : null;
  const missing = state.status === "missing";
  const retry = () => {
    setState({ status: "loading" });
    setVerified(null);
    setTampered(null);
    setAttempt((x) => x + 1);
  };
  const sc = saved?.scenario;
  return (
    <div className="mx-auto grid max-w-4xl grid-cols-1 gap-5 px-4 py-8 sm:px-6">
      <header className="no-print grid gap-2">
        <h1 className="text-3xl font-bold tracking-tight">{t("report.title")}</h1>
        <p className="text-ink-2">{t("report.sub")}</p>
        {sc && report?.scenario_included && (
          <p className="text-sm text-ink-3">
            {t("report.scenario", {
              churn: `${sc.churn_change_pct > 0 ? "+" : ""}${sc.churn_change_pct}%`,
              price: `${sc.price_change_pct > 0 ? "+" : ""}${sc.price_change_pct}%`,
              cost: money(sc.cost_per_customer, locale, saved?.currency ?? null),
              duration: sc.duration_months,
            })}{" "}
            {locale === "id" ? "Margin kontribusi" : "Contribution margin"} {sc.margin_pct ?? 100}% ·{" "}
            {sc.target_age ? t("sim.target.cost", { m: sc.target_age }) : t("sim.target.all")}
          </p>
        )}
      </header>
      {missing && (
        <div className="grid gap-3 rounded-2xl border border-line bg-surface p-5">
          <p>{t("report.noData")}</p>
          <div>
            <ButtonLink href="/lab?dataset=umkm">{t("lab.emptyCta")}</ButtonLink>
          </div>
        </div>
      )}
      {error && (
        <div className="grid gap-3 rounded-2xl border border-risk/40 bg-risk-soft p-5" role="alert">
          <p>{t(`err.${error.code}` as MessageKey, { missing: "" })}</p>
          <div>
            <Button onClick={retry}>
              <RefreshCw />
              {t("lab.retry")}
            </Button>
          </div>
        </div>
      )}
      {!report && !error && !missing && (
        <div className="grid gap-3" aria-busy="true">
          <p className="flex items-center gap-2 text-ink-2" role="status">
            <LoaderCircle aria-hidden className="size-4 animate-spin" />
            {t("report.loading")}
          </p>
          <div className="skeleton h-96" />
        </div>
      )}
      {report && (
        <>
          <div className="no-print flex flex-wrap gap-2">
            <Button onClick={() => downloadText(report.filename, report.markdown, "text/markdown")}>
              <Download />
              {t("report.download")}
            </Button>
            <Button variant="outline" onClick={() => window.print()}>
              <Printer />
              {t("report.print")}
            </Button>
            <Button variant="outline" onClick={() => { setTampered(null); api.verify(report.markdown).then((r) => setVerified(r.valid), () => setVerified(null)); }}>
              <BadgeCheck />
              {t("report.verify")}
            </Button>
            <Button
              variant="outline"
              onClick={() => {
                const copy = tamper(report.markdown);
                if (!copy) return;
                setVerified(null);
                api.verify(copy.text).then((r) => setTampered({ from: copy.from, to: copy.to, valid: r.valid }), () => setTampered(null));
              }}
            >
              <ShieldAlert />
              {t("report.tamper")}
            </Button>
            <ButtonLink href={saved?.source.kind === "csv" ? "/lab?source=upload#simulator" :
              saved ? "/lab?dataset=" + saved.source.id + "#simulator" : "/lab"} variant="ghost">
              {t("report.back")}
            </ButtonLink>
          </div>
          {verified !== null && (
            <p className={`no-print flex items-center gap-2 text-sm font-semibold ${verified ? "text-brand" : "text-risk"}`} role="status">
              {verified ? <BadgeCheck aria-hidden className="size-4" /> : <ShieldAlert aria-hidden className="size-4" />}
              {verified ? t("report.valid") : t("report.invalid")}
            </p>
          )}
          {tampered && (
            <p className={`no-print flex items-center gap-2 text-sm font-semibold ${tampered.valid ? "text-brand" : "text-risk"}`} role="status">
              <ShieldAlert aria-hidden className="size-4 shrink-0" />
              {t(tampered.valid ? "report.tamperMissed" : "report.tamperCaught", { from: tampered.from, to: tampered.to })}
            </p>
          )}
          <article className="min-w-0 rounded-2xl border border-line bg-surface p-5 sm:p-8">
            <Markdown text={report.markdown} />
          </article>
        </>
      )}
    </div>
  );
}
