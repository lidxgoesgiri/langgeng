"use client";

import { ArrowRight, CircleCheck, Circle, Download, LineChart, ShieldCheck, SlidersHorizontal } from "lucide-react";
import { stagger, useReducedMotion, type Variants } from "motion/react";
import * as m from "motion/react-m";
import Link from "next/link";
import { useEffect, useState } from "react";

import { UploadFlow } from "@/components/lab/upload-flow";
import { SurvivalChart } from "@/components/results/survival-chart";
import { ButtonLink } from "@/components/ui/button";
import { health } from "@/lib/api/client";
import type { DemoBundle } from "@/lib/api/types";
import { DEMO_IDS, loadDemo } from "@/lib/demo";
import { num, pct } from "@/lib/format";
import { useI18n } from "@/lib/i18n";

const CARDS = {
  umkm: { name: "Kopi Pagi", kind: { en: "Small-business subscription", id: "UMKM langganan" }, rows: 1836, desc: { en: "Coffee-bean subscription. A March promo cohort leaks when its 3-month price ends.", id: "Langganan biji kopi. Cohort promo Maret bocor saat harga 3 bulannya berakhir." } },
  komunitas: { name: { en: "Weekend Code Club", id: "Kelas Kode Akhir Pekan" }, kind: { en: "Learning community", id: "Komunitas belajar" }, rows: 1071, desc: { en: "Coding community memberships. Every cohort falls off a cliff in month 2.", id: "Keanggotaan komunitas coding. Setiap angkatan jatuh di bulan ke-2." } },
  saas: { name: "KasirKu", kind: { en: "Small SaaS", id: "SaaS kecil" }, rows: 1362, desc: { en: "Point-of-sale app for small shops. Healthy, steady retention: the lab stays calm.", id: "Aplikasi kasir toko kecil. Retensi sehat dan stabil: lab tetap tenang." } },
} as const;

// Rise 16 px and fade in once when seen; lists bring their items in 100 ms apart. Under reduced
// motion the same states apply instantly (the HTML starts hidden, so the end state still has to be set).
const rise = (instant: boolean): Variants => ({
  hidden: { opacity: 0, y: 16 },
  shown: { opacity: 1, y: 0, transition: instant ? { duration: 0 } : { duration: 0.4, ease: [0.22, 1, 0.36, 1] } },
});
const list = (instant: boolean): Variants => ({ hidden: {}, shown: { transition: { delayChildren: instant ? 0 : stagger(0.1) } } });
const seen = { once: true, amount: 0.3 } as const;

export function LandingView() {
  const { t, locale } = useI18n();
  const reduce = !!useReducedMotion();
  const item = rise(reduce);
  const group = list(reduce);
  const [demo, setDemo] = useState<DemoBundle | null>(null);
  useEffect(() => {
    void loadDemo("umkm").then(setDemo);
    // Wake the serverless API while the visitor reads, so the lab's first live call is not a cold start.
    void health();
  }, []);
  const finding = demo?.survival.finding;
  const lost = finding ? pct(finding.hazard, locale) : "40%";
  return (
    <div className="mx-auto grid max-w-7xl gap-16 px-4 py-10 sm:px-6 sm:py-14">
      <section className="grid items-center gap-8 lg:grid-cols-[1fr_1.1fr]">
        <div className="grid gap-5">
          <p className="text-sm font-bold uppercase tracking-wider text-brand">{t("landing.eyebrow")}</p>
          <h1 className="text-4xl font-bold leading-[1.08] tracking-tight text-balance sm:text-5xl">{t("landing.title")}</h1>
          <p className="max-w-xl text-lg text-ink-2">{t("landing.sub")}</p>
          <div className="flex flex-wrap gap-3">
            <ButtonLink href="/lab?dataset=umkm" size="lg">
              {t("landing.ctaDemo")}
              <ArrowRight className="transition-transform duration-300 ease-[cubic-bezier(0.36,-0.4,0.3,1)] group-hover/button:translate-x-1" />
            </ButtonLink>
            <ButtonLink href="#upload" variant="outline" size="lg">
              {t("landing.ctaUpload")}
            </ButtonLink>
          </div>
          <div className="grid gap-2 pt-2">
            <p className="text-sm font-semibold text-ink-2">{t("landing.checklistTitle")}</p>
            <ol className="grid gap-1.5 text-sm">
              {(["landing.check1", "landing.check2", "landing.check3"] as const).map((k, i) => (
                <li key={k} className="flex items-center gap-2">
                  {i === 0 ? <CircleCheck aria-hidden className="size-4 text-brand" /> : <Circle aria-hidden className="size-4 text-ink-3" />}
                  <span className={i === 0 ? "text-ink-3 line-through" : "text-ink"}>{t(k)}</span>
                  {i === 0 && <span className="sr-only">(done)</span>}
                </li>
              ))}
            </ol>
          </div>
        </div>
        <figure className="m-0 grid gap-3 rounded-2xl border border-line bg-surface p-4 shadow-sm sm:p-5">
          <div className="flex items-start gap-3 rounded-xl bg-risk-soft px-3 py-2.5">
            <span aria-hidden className="mt-1.5 size-2.5 shrink-0 rounded-full bg-risk" />
            <p className="num flex-1 text-sm font-semibold sm:text-base">{t("landing.heroBanner", { pct: lost })}</p>
            <Link href="/lab?dataset=umkm#simulator" className="min-h-11 shrink-0 content-center text-sm font-semibold text-brand underline-offset-4 hover:underline">
              {t("landing.heroBannerAction")}
            </Link>
          </div>
          <div aria-label={t("landing.heroCaption")} role="img">
            {demo && finding ? (
              <SurvivalChart cohorts={demo.survival.cohorts} highlight="2026-03" finding={finding} height={280} compact reveal="hero" />
            ) : (
              <div className="skeleton h-[280px]" />
            )}
          </div>
          <figcaption className="text-xs text-ink-3">{t("landing.heroCaption")}</figcaption>
        </figure>
      </section>

      <section aria-labelledby="examples" className="grid gap-5">
        <div className="grid gap-1">
          <h2 id="examples" className="text-2xl font-bold tracking-tight">
            {t("landing.datasetsTitle")}
          </h2>
          <p className="text-ink-2">{t("landing.datasetsSub")}</p>
        </div>
        <m.ul variants={group} initial="hidden" whileInView="shown" viewport={seen} className="grid gap-4 md:grid-cols-3">
          {DEMO_IDS.map((id) => {
            const c = CARDS[id];
            const name = typeof c.name === "string" ? c.name : c.name[locale];
            return (
              <m.li key={id} variants={item} data-reveal>
                <Link
                  href={`/lab?dataset=${id}`}
                  className="group grid h-full content-start gap-2 rounded-2xl border border-line bg-surface p-5 transition-[translate,border-color] duration-200 ease-out hover:-translate-y-0.5 hover:border-brand focus-visible:-translate-y-0.5"
                >
                  <span className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold uppercase tracking-wide text-ink-3">{c.kind[locale]}</span>
                    <span className="rounded-full bg-surface-2 px-2 py-0.5 text-xs font-semibold text-ink-2">{t("landing.synthetic")}</span>
                  </span>
                  <span className="text-xl font-bold">{name}</span>
                  <span className="text-sm text-ink-2">{c.desc[locale]}</span>
                  <span className="num text-sm text-ink-3">{t("landing.rows", { n: num(c.rows, locale) })}</span>
                  <span className="mt-1 inline-flex items-center gap-1 font-semibold text-brand">
                    {t("landing.open")}
                    <ArrowRight aria-hidden className="size-4 transition-transform duration-200 group-hover:translate-x-1" />
                  </span>
                </Link>
              </m.li>
            );
          })}
        </m.ul>
      </section>

      <m.section
        id="upload"
        aria-labelledby="upload-title"
        variants={item}
        initial="hidden"
        whileInView="shown"
        viewport={seen}
        data-reveal
        className="grid gap-5 lg:grid-cols-[1fr_1.2fr] lg:items-center"
      >
        <div className="grid gap-2">
          <h2 id="upload-title" className="text-2xl font-bold tracking-tight">
            {t("landing.uploadTitle")}
          </h2>
          <p className="text-ink-2">{t("landing.uploadSub")}</p>
          <pre tabIndex={0} aria-label="CSV example" className="overflow-x-auto rounded-lg border border-line bg-surface p-3 text-xs text-ink-2">
            {"customer_id,join_date,churn_date,monthly_value,segment,plan\nKP-00001,2025-06-03,,99000,WhatsApp,Reguler\nKP-00002,2025-06-07,2025-09-07,89000,Instagram,Reguler"}
          </pre>
          <a href="/samples/umkm.csv" download className="inline-flex min-h-11 items-center gap-2 font-semibold text-brand underline-offset-4 hover:underline">
            <Download aria-hidden className="size-4" />
            {t("landing.sample")}
          </a>
        </div>
        <UploadFlow />
      </m.section>

      <m.section variants={group} initial="hidden" whileInView="shown" viewport={seen} className="grid gap-4 md:grid-cols-3">
        {[
          { icon: LineChart, title: t("landing.how1Title"), body: t("landing.how1") },
          { icon: ShieldCheck, title: t("landing.how2Title"), body: t("landing.how2") },
          { icon: SlidersHorizontal, title: t("landing.how3Title"), body: t("landing.how3") },
        ].map(({ icon: Icon, title, body }) => (
          <m.div key={title} variants={item} data-reveal className="grid content-start gap-2 rounded-2xl border border-line bg-surface p-5">
            <Icon aria-hidden className="size-5 text-brand" />
            <h3 className="font-bold">{title}</h3>
            <p className="text-sm text-ink-2">{body}</p>
          </m.div>
        ))}
      </m.section>
    </div>
  );
}
