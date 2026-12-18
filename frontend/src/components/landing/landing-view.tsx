"use client";

import { ArrowRight, Download, LineChart, ShieldCheck, SlidersHorizontal } from "lucide-react";
import { useReducedMotion, useScroll, useTransform } from "motion/react";
import * as m from "motion/react-m";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { Questions, Tour } from "./tour";
import { UploadFlow } from "@/components/lab/upload-flow";
import { SurvivalChart } from "@/components/results/survival-chart";
import { ButtonLink } from "@/components/ui/button";
import { health } from "@/lib/api/client";
import type { DemoBundle } from "@/lib/api/types";
import { DEMO_IDS } from "@/lib/demo";
import coffee from "@/lib/demo/data/umkm.json";
import previews from "@/lib/demo/data/previews.json";
import { moneyShort, monthLabel, num, pct } from "@/lib/format";
import { useI18n } from "@/lib/i18n";

const demo = coffee as DemoBundle;

const CARDS = {
  umkm: { name: "Kopi Pagi", kind: { en: "Small-business subscription", id: "UMKM langganan" }, desc: { en: "Coffee-bean subscription. A March promo cohort leaks when its 3-month price ends.", id: "Langganan biji kopi. Cohort promo Maret bocor saat harga 3 bulannya berakhir." } },
  komunitas: { name: { en: "Weekend Code Club", id: "Kelas Kode Akhir Pekan" }, kind: { en: "Learning community", id: "Komunitas belajar" }, desc: { en: "Coding community memberships. Every cohort falls off a cliff in month 2.", id: "Keanggotaan komunitas coding. Setiap angkatan jatuh di bulan ke-2." } },
  saas: { name: "KasirKu", kind: { en: "Small SaaS", id: "SaaS kecil" }, desc: { en: "Point-of-sale app for small shops. Healthy, steady retention: the lab stays calm.", id: "Aplikasi kasir toko kecil. Retensi sehat dan stabil: lab tetap tenang." } },
} as const;

const phrases = ["landing.when", "landing.loss", "landing.offer"] as const;
const steps = [
  { icon: LineChart, title: "landing.how1Title", body: "landing.how1" },
  { icon: ShieldCheck, title: "landing.how2Title", body: "landing.how2" },
  { icon: SlidersHorizontal, title: "landing.how3Title", body: "landing.how3" },
] as const;

function Typewriter() {
  const { t } = useI18n();
  const [index, setIndex] = useState(0);
  const [count, setCount] = useState(0);
  const [erasing, setErasing] = useState(false);
  const text = t(phrases[index]);
  useEffect(() => {
    const complete = count === text.length;
    const timer = window.setTimeout(() => {
      if (!erasing && complete) setErasing(true);
      else if (erasing && count === 0) {
        setIndex((i) => (i + 1) % phrases.length);
        setErasing(false);
      } else setCount(count + (erasing ? -1 : 1));
    }, erasing ? (count ? 36 : 140) : complete ? 1900 : 74);
    return () => window.clearTimeout(timer);
  }, [count, erasing, text]);

  return (
    <span aria-hidden="true" className="grid py-1 text-brand">
      {phrases.map((key) => (
        <span key={key} className="invisible col-start-1 row-start-1">{t(key)}<span className="inline-block w-[.12em]" /></span>
      ))}
      <span data-testid="typed-phrase" className="col-start-1 row-start-1">
        {text.slice(0, count)}<span className="typing-caret" />
      </span>
    </span>
  );
}

function Headline() {
  const { t, locale } = useI18n();
  return (
    <div>
      <p className="text-xs font-bold uppercase tracking-wider text-brand sm:text-sm">{t("landing.eyebrow")}</p>
      <h1 className="mt-1 text-[clamp(1.875rem,8.4vw,3.25rem)] leading-[1.08] font-bold tracking-tight lg:text-[clamp(2.45rem,4vw,3.25rem)]">
        {t("landing.title")}{" "}
        <span className="sr-only">{phrases.map((key) => t(key)).join(" ")}</span>
        <Typewriter key={locale} />
      </h1>
    </div>
  );
}

function ActiveTrend({ id }: { id: keyof typeof previews }) {
  const { locale, t } = useI18n();
  const { active, start, end } = previews[id];
  const ref = useRef<HTMLSpanElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "end center"] });
  const length = useTransform(scrollYProgress, [0, 1], [0.08, 1]);
  const max = Math.max(...active);
  const points = active.map((v, i) => [i * 160 / (active.length - 1), 42 - 38 * v / max].map(n => n.toFixed(2)).join(",")).join(" ");
  return (
    <span ref={ref} className="flex items-end justify-between gap-3 border-b border-hairline pb-3">
      <span className="grid text-xs text-ink-2">
        {t("kpi.active")}
        <strong className="num text-2xl leading-tight text-ink">{num(active[active.length - 1], locale)}</strong>
        {monthLabel(end, locale)}
      </span>
      <svg className="w-[48%] text-brand" viewBox="-2 0 164 46" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round">
        <title>{[monthLabel(start, locale), monthLabel(end, locale)].join(" – ")}</title>
        <polyline points={points} strokeOpacity="0.23" />
        <m.polyline points={points} style={{ pathLength: reduce ? 1 : length }} />
      </svg>
    </span>
  );
}

export function LandingView() {
  const { t, locale } = useI18n();
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({ trackContentSize: true });
  const heroY = useTransform(scrollYProgress, [0, 0.1], [0, 18]);
  const upload = useRef<HTMLElement>(null);
  const { scrollYProgress: uploadProgress } = useScroll({ target: upload, offset: ["start end", "center center"] });
  const uploadY = useTransform(uploadProgress, [0, 1], [26, 0]);
  const stepsProgress = useTransform(scrollYProgress, [0.65, 1], [0, 1]);
  useEffect(() => {
    // Wake the serverless API while the visitor reads, so the lab's first live call is not a cold start.
    void health();
  }, []);
  const finding = demo.survival.finding;
  const kpis = demo.survival.kpis;
  return (
    <div className="mx-auto grid max-w-7xl grid-cols-1 px-4 sm:px-6">
      {!reduce && <m.div aria-hidden="true" data-testid="scroll-progress"
        className="pointer-events-none fixed inset-x-0 top-16 z-40 h-0.5 origin-left bg-brand"
        style={{ scaleX: scrollYProgress }} />}
      <section className="grid grid-cols-1 items-center gap-8 py-12 lg:min-h-[min(82svh,820px)] lg:grid-cols-[1fr_1.1fr] lg:gap-10">
        <div className="grid gap-6">
          <Headline />
          <p className="max-w-xl text-base text-ink-2 sm:text-lg">{t("landing.sub")}</p>
          <div className="flex flex-wrap gap-2">
            <ButtonLink href="/lab?dataset=umkm" size="lg" className="max-sm:px-3 max-sm:text-sm">
              {t("landing.ctaDemo")} <ArrowRight aria-hidden />
            </ButtonLink>
            <ButtonLink href="#upload" variant="outline" size="lg" className="max-sm:px-3 max-sm:text-sm">
              {t("landing.ctaUpload")}
            </ButtonLink>
          </div>
          <div className="border-t border-line pt-3">
            <p className="mb-2 text-xs font-semibold text-ink-2">Kopi Pagi · {t("landing.synthetic")} · {monthLabel(previews.umkm.end, locale)}</p>
            <dl className="grid grid-cols-[1fr_1fr_1.35fr] gap-2">
              {([
                ["kpi.active", num(kpis.active_customers, locale)],
                ["kpi.churn", pct(kpis.monthly_churn_rate, locale)],
                ["kpi.atRisk", moneyShort(kpis.mrr_at_risk, locale, demo.survival.dataset.currency ?? null)],
              ] as const).map(([key, value]) => (
                <div key={key} className="flex flex-col-reverse justify-end">
                  <dt className="text-xs text-ink-2 sm:text-sm">{t(key)}</dt>
                  <dd className="num text-xl leading-tight font-bold sm:text-2xl">{value}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
        <m.figure style={{ y: reduce ? 0 : heroY }} className="m-0 grid min-w-0 grid-cols-1 gap-2 rounded-2xl border border-line bg-surface p-3 shadow-sm sm:p-4">
          <div className="flex flex-wrap items-center gap-x-2 rounded-xl bg-risk-soft px-3 py-2">
            <span aria-hidden className="size-2.5 shrink-0 rounded-full bg-risk" />
            <p className="num min-w-44 flex-1 text-sm font-semibold sm:text-base">
              {t("landing.heroBanner", { pct: pct(finding.hazard, locale), lost: finding.lost_customers, total: finding.at_risk })}
            </p>
            <Link href="/lab?dataset=umkm#simulator" className="min-h-11 content-center text-sm font-semibold text-brand underline-offset-4 hover:underline">
              {t("landing.heroBannerAction")}
            </Link>
          </div>
          <div aria-label={t("landing.heroCaption")} role="img">
            <SurvivalChart cohorts={demo.survival.cohorts} highlight={finding.cohort} finding={finding} height={288} compact />
          </div>
          <figcaption className="text-xs text-ink-3">{t("landing.heroCaption")}</figcaption>
        </m.figure>
      </section>

      <nav aria-label={locale === "id" ? "Jelajahi analisis" : "Explore the analysis"} className="flex flex-wrap justify-between gap-x-4 border-y border-line py-3">
        {[
          ["story", locale === "id" ? "Pelanggan yang pergi" : "Customer losses"],
          ["cohorts", locale === "id" ? "Perbandingan cohort" : "Cohort comparison"],
          ["projection", t("fc.expected")],
          ["experiment", locale === "id" ? "Simulasi" : "Simulation"],
          ["examples", locale === "id" ? "Data contoh" : "Examples"],
          ["upload", "CSV"],
        ].map(([id, label], i) => (
          <a key={id} href={"#" + id} className="inline-flex min-h-11 items-center gap-2 font-semibold hover:text-brand">
            <span className="num text-xs text-brand">0{i + 1}</span>{label}
          </a>
        ))}
      </nav>
      <Tour demo={demo} />

      <section aria-labelledby="examples" className="grid gap-8 border-t border-line py-16 lg:py-24">
        <div>
          <h2 id="examples" className="tour-title mb-4">{t("landing.datasetsTitle")}</h2>
          <p className="text-ink-2">{t("landing.datasetsSub")}</p>
        </div>
        <ul className="grid grid-cols-1 gap-3 md:grid-cols-3">
          {DEMO_IDS.map((id) => {
            const c = CARDS[id];
            return (
              <li key={id}>
                <Link href={`/lab?dataset=${id}`}
                  className="group grid h-full grid-rows-[auto_auto_auto_1fr_auto] gap-2 rounded-2xl border border-line bg-surface p-4 transition-[translate,border-color] duration-200 hover:-translate-y-0.5 hover:border-brand">
                  <span className="text-xs font-semibold uppercase tracking-wide text-ink-3">{c.kind[locale]}</span>
                  <span className="text-xl font-bold">{typeof c.name === "string" ? c.name : c.name[locale]}</span>
                  <ActiveTrend id={id} />
                  <span className="text-sm text-ink-2">{c.desc[locale]}</span>
                  <span className="flex flex-wrap items-center justify-between gap-1 text-sm">
                    <span className="num text-ink-3">{t("landing.rows", { n: num(previews[id].rows, locale) })}</span>
                    <span className="inline-flex items-center gap-1 font-semibold text-brand">
                      {t("landing.open")}
                      <ArrowRight aria-hidden className="size-4 transition-transform duration-200 group-hover:translate-x-1" />
                    </span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </section>

      <section ref={upload} id="upload" aria-labelledby="upload-title" className="grid grid-cols-1 gap-5 border-t border-line py-16 lg:py-24 lg:grid-cols-[1fr_1.2fr] lg:items-center">
        <div className="grid min-w-0 grid-cols-1 gap-2">
          <h2 id="upload-title" className="tour-title mb-4">
            {t("landing.uploadTitle")}
          </h2>
          <p className="text-ink-2">{t("landing.uploadSub")}</p>
          <pre tabIndex={0} aria-label={t("landing.csvExample")} className="overflow-x-auto rounded-lg border border-line bg-surface p-3 text-xs text-ink-2">
            {"customer_id,join_date,churn_date,monthly_value,segment,plan\nKP-00001,2025-06-03,,99000,WhatsApp,Reguler\nKP-00002,2025-06-07,2025-09-07,89000,Instagram,Reguler"}
          </pre>
          <a href="/samples/umkm.csv" download className="inline-flex min-h-11 items-center gap-2 font-semibold text-brand underline-offset-4 hover:underline">
            <Download aria-hidden className="size-4" />
            {t("landing.sample")}
          </a>
        </div>
        <m.div className="min-w-0" style={{ y: reduce ? 0 : uploadY }}><UploadFlow /></m.div>
      </section>

      <section className="relative grid gap-5 border-t border-line py-12 md:grid-cols-3">
        {!reduce && <m.div aria-hidden="true" className="absolute inset-x-0 -top-px h-0.5 origin-left bg-brand" style={{ scaleX: stepsProgress }} />}
        {steps.map(({ icon: Icon, title, body }) => (
          <div key={title} className="grid grid-cols-[auto_1fr] content-start gap-x-3 gap-y-1">
            <Icon aria-hidden className="mt-0.5 size-5 text-brand" />
            <h3 className="font-bold">{t(title)}</h3>
            <p className="col-start-2 text-sm text-ink-2">{t(body)}</p>
          </div>
        ))}
      </section>
      <Questions />
    </div>
  );
}
