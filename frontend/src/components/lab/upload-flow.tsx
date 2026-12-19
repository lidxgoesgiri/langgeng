"use client";

import { CircleCheck, FileUp, LoaderCircle } from "lucide-react";
import { useReducedMotion } from "motion/react";
import * as m from "motion/react-m";
import { useRouter } from "next/navigation";
import { useRef, useState, type DragEvent } from "react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ApiError, api } from "@/lib/api/client";
import type { Validation } from "@/lib/api/types";
import { dateLabel, num } from "@/lib/format";
import { useI18n, type MessageKey } from "@/lib/i18n";
import { stashCsv } from "@/lib/store";

const MAX_BYTES = 4 * 1024 * 1024;

/** Drop zone + validation report. Valid rows go on to the lab; the file never leaves memory. */
export function UploadFlow({ compact = false, onAnalysed }: { compact?: boolean; onAnalysed?: (name: string) => void }) {
  const { t, locale } = useI18n();
  const router = useRouter();
  const reduce = useReducedMotion();
  const input = useRef<HTMLInputElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const [drag, setDrag] = useState(false);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [file, setFile] = useState<{ name: string; text: string } | null>(null);
  const [report, setReport] = useState<Validation | null>(null);
  const [error, setError] = useState<string | null>(null);

  const errText = (err: unknown) => {
    if (err instanceof ApiError) {
      const key = `err.${err.code}` as MessageKey;
      const missing = (err.details[0]?.missing as string[] | undefined)?.join(", ") ?? "";
      return t(key, { missing });
    }
    return t("err.INTERNAL");
  };

  const handle = async (f: File | undefined) => {
    if (!f) return;
    setOpen(true);
    setReport(null);
    setError(null);
    if (!/\.(csv|txt)$/i.test(f.name)) return setError(t("upload.wrongType"));
    if (f.size > MAX_BYTES) return setError(t("upload.tooBig"));
    setBusy(true);
    try {
      const text = await f.text();
      setFile({ name: f.name, text });
      setReport(await api.validate(text));
    } catch (err) {
      setError(errText(err));
    } finally {
      setBusy(false);
    }
  };

  const analyse = () => {
    if (!file) return;
    if (!stashCsv(file.name, file.text)) {
      setReport(null);
      return setError(t("upload.storage"));
    }
    setOpen(false);
    if (onAnalysed) onAnalysed(file.name);
    else router.push("/lab?source=upload");
  };

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDrag(false);
    void handle(e.dataTransfer.files[0]);
  };

  const s = report?.summary;
  return (
    <>
      {compact ? (
        <Button ref={opener} variant="outline" onClick={() => input.current?.click()}>
          <FileUp />
          {t("lab.upload")}
        </Button>
      ) : (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDrag(true);
          }}
          onDragLeave={() => setDrag(false)}
          onDrop={onDrop}
          data-drag={drag}
          className="group grid place-items-center gap-3 rounded-2xl border-2 border-dashed border-line bg-surface px-3 py-6 text-center sm:px-6 transition-[scale,border-color,background-color] duration-200 ease-out hover:border-ink-3 data-[drag=true]:scale-[1.01] data-[drag=true]:border-brand data-[drag=true]:bg-brand-soft"
        >
          <span className="grid size-12 place-items-center rounded-full bg-surface-2 text-ink-3 transition-colors duration-200 group-hover:text-brand group-data-[drag=true]:bg-surface group-data-[drag=true]:text-brand">
            <FileUp aria-hidden className="size-6" />
          </span>
          <Button ref={opener} variant="outline" size="lg" className="max-sm:px-3 max-sm:text-sm" onClick={() => input.current?.click()}>
            {t("landing.uploadDrop")}
          </Button>
          <p className="text-sm text-ink-3">{t("landing.uploadPrivacy")}</p>
        </div>
      )}
      <input
        ref={input}
        type="file"
        accept=".csv,text/csv"
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        onChange={(e) => {
          void handle(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          closeLabel={t("upload.cancel")}
          // Opened from a file picker, not a trigger: hand focus back to the button that started it.
          onCloseAutoFocus={(e) => {
            e.preventDefault();
            opener.current?.focus();
          }}
          className="max-h-[calc(100dvh-2rem)] grid-cols-1 grid-rows-[auto_minmax(0,1fr)] gap-0 p-0 sm:max-w-4xl"
        >
          <DialogHeader className="gap-1 border-b border-line py-3 pr-16 pl-5">
            <DialogTitle className="text-lg leading-snug font-semibold">{t("upload.title")}</DialogTitle>
            <DialogDescription className="text-ink-3">{t("landing.uploadPrivacy")}</DialogDescription>
          </DialogHeader>
          <div className="min-w-0 overflow-y-auto px-5 [overflow-wrap:anywhere] py-4 text-[15px]">
        {busy && (
          <p className="flex items-center gap-2 text-ink-2" role="status">
            <LoaderCircle className="size-4 animate-spin" aria-hidden />
            {t("upload.reading")}
          </p>
        )}
        {error && (
          <div className="grid gap-3" role="alert">
            <p className="rounded-lg border border-risk/40 bg-risk-soft px-3 py-2 text-ink">{error}</p>
            <div>
              <Button variant="outline" onClick={() => input.current?.click()}>
                {t("upload.choose")}
              </Button>
            </div>
          </div>
        )}
        {report && (
          <div className="grid gap-4">
            <p className="flex items-center gap-2 text-base font-semibold" role="status">
              {report.rows_valid > 0 && (
                <m.span initial={reduce ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.15, ease: "easeOut" }} className="shrink-0">
                  <CircleCheck aria-hidden className="size-5 text-brand" />
                </m.span>
              )}
              {report.rows_valid > 0
                ? t("upload.ok", { valid: num(report.rows_valid, locale), total: num(report.rows_total, locale) })
                : t("upload.allBad", { total: num(report.rows_total, locale) })}
            </p>
            {s && (
              <p className="text-sm text-ink-2">
                {t("upload.summary", {
                  customers: num(s.customers, locale),
                  cohorts: s.cohorts,
                  months: s.history_months,
                  date: dateLabel(s.analysis_date, locale),
                })}
              </p>
            )}
            {s && !!s.joined_after_analysis && <p className="text-sm text-risk">{t("warn.JOIN_AFTER_ANALYSIS", { count: num(s.joined_after_analysis, locale) })}</p>}
            {s && !s.forecast_ready && <p className="text-sm text-risk">{t("upload.noForecast")}</p>}
            {Object.keys(report.columns.mapped).length > 0 && (
              <p className="text-xs text-ink-3">
                {t("upload.mapped", {
                  cols: Object.entries(report.columns.mapped)
                    .map(([a, b]) => `${a} → ${b}`)
                    .join(", "),
                })}
              </p>
            )}
            {report.columns.ignored.length > 0 && <p className="text-xs text-ink-3">{t("upload.ignored", { cols: report.columns.ignored.join(", ") })}</p>}
            {report.issues.length > 0 && (
              <div className="grid gap-2">
                <h3 className="font-semibold">{t("upload.issues")}</h3>
                <div className="max-h-72 overflow-auto rounded-lg border border-line">
                  <ul className="divide-y divide-line text-sm [overflow-wrap:anywhere] sm:hidden">
                    {report.issues.slice(0, 100).map((i, k) => (
                      <li key={k} className="grid gap-1 p-3">
                        <strong>{t("upload.row")} {i.row} · {t("upload.column")} {i.column}</strong>
                        <span>{t(`issue.${i.code}` as MessageKey)} {i.value && <code>“{i.value}”</code>}</span>
                        <span className="text-ink-2">{t("upload.fix")} · {t(`fix.${i.code}` as MessageKey)}</span>
                      </li>
                    ))}
                  </ul>
                  <table className="hidden w-full border-collapse text-sm sm:table">
                    <thead className="sticky top-0 bg-surface-2 text-left text-ink-2">
                      <tr>
                        <th scope="col" className="px-3 py-2 text-right">
                          {t("upload.row")}
                        </th>
                        <th scope="col" className="px-3 py-2">
                          {t("upload.column")}
                        </th>
                        <th scope="col" className="px-3 py-2">
                          {t("upload.problem")}
                        </th>
                        <th scope="col" className="px-3 py-2">
                          {t("upload.fix")}
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {report.issues.slice(0, 100).map((i, k) => (
                        <tr key={k} className="border-t border-hairline align-top">
                          <td className="num px-3 py-2 text-right">{i.row}</td>
                          <td className="px-3 py-2 font-mono text-xs">{i.column}</td>
                          <td className="px-3 py-2">
                            {t(`issue.${i.code}` as MessageKey)}
                            {i.value && <span className="block font-mono text-xs text-ink-3">“{i.value}”</span>}
                          </td>
                          <td className="px-3 py-2 text-ink-2">{t(`fix.${i.code}` as MessageKey)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {(report.issues_truncated || report.issues.length > 100) && (
                  <p className="text-xs text-ink-3">{t("upload.issuesMore", { n: Math.min(100, report.issues.length) })}</p>
                )}
              </div>
            )}
            <div className="flex flex-wrap gap-2">
              {report.rows_valid > 0 && (
                <Button onClick={analyse}>{t("upload.analyse", { n: num(report.rows_valid, locale) })}</Button>
              )}
              <Button variant="outline" onClick={() => input.current?.click()}>
                {t("upload.choose")}
              </Button>
            </div>
          </div>
        )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
