"use client";

import { ArrowRight, ChevronDown } from "lucide-react";
import { useScroll, useTransform } from "motion/react";
import * as m from "motion/react-m";
import Link from "next/link";
import { useRef, useState, useSyncExternalStore, type ReactNode } from "react";

import { ScrubHeading } from "./landing-motion";
import { ForecastEvidence, TargetBasis } from "@/components/results/forecast-evidence";
import { ForecastChart } from "@/components/results/forecast-chart";
import { ButtonLink } from "@/components/ui/button";
import type { DemoBundle } from "@/lib/api/types";
import { costScale, simulate } from "@/lib/engine/simulate";
import { money as exactMoney, moneyShort, monthLabel, num, pct } from "@/lib/format";
import { useI18n } from "@/lib/i18n";

type Props = { demo: DemoBundle };

function Chapter({ id, children, reverse = false }: { id: string; children: ReactNode; reverse?: boolean }) {
  return (
    <section id={id} className={"tour-chapter " + (reverse ? "tour-reverse" : "")}>
      {children}
    </section>
  );
}

function Story({ demo }: Props) {
  const { locale, t } = useI18n();
  const id = locale === "id";
  const target = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({ target, offset: ["start start", "end end"] });
  const f = demo.survival.finding;
  const region = useTransform(scrollYProgress, [0.08, 0.53], ["inset(0% 0% 100% 0%)", "inset(0% 0% 0% 0%)"]);
  const width = useTransform(scrollYProgress, [0.48, 0.88], [0, 1]);
  const { at_risk: total, lost_customers: lost } = f;
  const dots = Array.from({ length: total }, (_, i) => (
    <circle key={i} cx={8 + (i % 20) * 16} cy={8 + Math.floor(i / 20) * 16} r="5.3" />
  ));
  return (
    <section id="story" ref={target} className="relative grid grid-cols-1 items-start gap-x-16 py-10 lg:grid-cols-[1fr_1.06fr] lg:py-16">
      <div className="sticky top-16 z-10 bg-page py-3 lg:top-[max(5rem,calc(50svh-14rem))] lg:col-start-2 lg:row-start-1">
        <figure className="tour-panel scroll-card">
          <figcaption className="flex items-center justify-between gap-2 text-sm font-semibold">
            <span>Kopi Pagi · {monthLabel(f.cohort, locale)}</span>
            <span className="text-ink-2">{t("landing.synthetic")}</span>
          </figcaption>
          <svg aria-hidden="true" viewBox="0 0 320 144" className="my-4 max-h-[21svh] w-full lg:my-8 lg:max-h-60">
            <g fill="var(--brand)">{dots}</g>
            <m.g fill="var(--risk)" style={{ clipPath: region }}>{dots.slice(0, lost)}</m.g>
          </svg>
          <div className="flex justify-between gap-2 text-sm font-semibold">
            <span className="text-brand">{total - lost} {id ? "bertahan" : "stayed"}</span>
            <span className="text-risk">{lost} {id ? "berhenti" : "left"}</span>
          </div>
          <div className="mt-4 grid gap-2 border-t border-line pt-3 text-xs sm:text-sm">
            {[[id ? "Maret" : "March", f.hazard], [id ? "Cohort lain" : "Other cohorts", f.comparison_hazard]].map(([label, share], i) => (
              <div className="grid grid-cols-[6.5em_1fr_4em] items-center gap-2" key={i}>
                <span>{label}</span>
                <div className="h-2 rounded-full bg-surface-2">
                  <m.div className={"h-full origin-left rounded-full " + (i ? "bg-brand" : "bg-risk")}
                    style={{ scaleX: width, width: (Number(share) / (f.hazard || 1)) * 100 + "%" }} />
                </div>
                <strong className="num text-right">{pct(Number(share), locale)}</strong>
              </div>
            ))}
          </div>
        </figure>
      </div>
      <div className="lg:col-start-1 lg:row-start-1">
        <div className="tour-scene">
          <p className="tour-kicker">Kopi Pagi · {t("landing.synthetic")}</p>
          <ScrubHeading>{id ? "Siapa yang masih berlangganan?" : "Who made it to month three?"}</ScrubHeading>
          <p>{id ? "Setiap titik mewakili satu pelanggan yang mulai berlangganan kopi pada Maret 2026 dan masih aktif saat bulan ketiga dimulai." : "Each dot is one coffee subscriber who joined in March 2026 and was still active when their third month began."}</p>
          <strong className="tour-stat">{total}</strong>
          <p>{id ? "pelanggan memasuki bulan ketiga." : "customers entered their third month."}</p>
        </div>
        <div className="tour-scene">
          <p className="tour-kicker">{id ? "Saat harga promo berakhir" : "When the introductory price ended"}</p>
          <ScrubHeading>{id ? "Dalam satu bulan, " + lost + " orang berhenti." : lost + " left in a single month."}</ScrubHeading>
          <p>{id ? "Titik oranye menunjukkan pelanggan yang berhenti. Tingkat churn kelompok ini jauh di atas angka bulanan seluruh kedai." : "Orange dots mark the exits. This group's loss rate was much higher than the latest monthly churn rate for the whole shop."}</p>
          <strong className="tour-stat text-risk">{pct(f.hazard, locale)}</strong>
          <p>{id ? "dari pelanggan yang memasuki bulan ketiga." : "of the customers who started month three."}</p>
        </div>
        <div className="tour-scene">
          <p className="tour-kicker">{id ? "Bandingkan umur langganan yang sama" : "Compare the same subscription age"}</p>
          <ScrubHeading>{id ? "Apakah ini biasa terjadi?" : "Is that normal for month three?"}</ScrubHeading>
          <p>{id ? "Pada kelompok lain, hanya " : "Across other eligible cohorts, just "}{pct(f.comparison_hazard, locale)}{id ? " yang berhenti di bulan ketiga. Selisih ini memberi alasan untuk memeriksa promo Maret." : " left in their third month. That gap gives the owner a reason to investigate the March offer."}</p>
          <strong className="tour-stat text-brand">{num(f.ratio ?? 0, locale, 1)}×</strong>
          <p>{id ? "tingkat churn cohort lain pada umur yang sama." : "the loss rate of other cohorts at the same age."}</p>
        </div>
      </div>
    </section>
  );
}

function CohortExplorer({ demo }: Props) {
  const { locale, t } = useI18n();
  const id = locale === "id";
  const cohorts = demo.survival.cohorts.filter(c => c.curve.length > 6).slice(-7);
  const [selected, setSelected] = useState(demo.survival.finding.cohort);
  const current = cohorts.find(c => c.cohort === selected) ?? cohorts[0];
  const third = current.curve[3];
  return (
    <Chapter id="cohorts" reverse>
      <div className="tour-copy">
        <p className="tour-kicker">{id ? "Peta retensi" : "Retention heatmap"}</p>
        <ScrubHeading>{id ? "Coba bulan bergabung yang berbeda." : "What if they joined a month later?"}</ScrubHeading>
        <p>{id ? "Pilih satu baris untuk membandingkan enam bulan pertama. Warna yang lebih terang menunjukkan lebih sedikit pelanggan yang bertahan." : "Pick a row to compare the first six months. Lighter cells show a smaller share of subscribers remaining."}</p>
        <Link className="tour-link" href="/lab?dataset=umkm#heatmap">{t("landing.open")} <ArrowRight /></Link>
      </div>
      <div className="tour-panel scroll-card">
        <p className="mb-4 font-semibold">{id ? "Persentase bertahan per bulan langganan" : "Share retained by month of membership"}</p>
        <div className="heat-row" aria-hidden="true"><span />{[1,2,3,4,5,6].map(n => <span key={n}>{n}</span>)}</div>
        {cohorts.map(c => (
          <button type="button" key={c.cohort} aria-pressed={c === current} className="heat-row min-h-11 rounded-md hover:bg-surface-2 aria-pressed:ring-2 aria-pressed:ring-brand" onClick={() => setSelected(c.cohort)}>
            <span>{monthLabel(c.cohort, locale)}</span>
            {c.curve.slice(1,7).map(p => {
              const level = Math.max(0, Math.min(6, Math.round((p.survival - 0.4) * 10)));
              return <span key={p.month} className="rounded py-2" style={{ background: "var(--heat-" + level + ")", color: "var(--heat-ink-" + level + ")" }}>{pct(p.survival, locale, 0)}</span>;
            })}
          </button>
        ))}
        <p aria-live="polite" className="mt-5 border-t border-line pt-4 text-sm">
          <strong>{monthLabel(current.cohort, locale)}</strong> · {id ? "Bulan ke-3" : "Month 3"} · {third.churned} {id ? "dari" : "of"} {third.at_risk} {id ? "berhenti" : "left"} ({pct(third.hazard, locale)})
        </p>
      </div>
    </Chapter>
  );
}

function PlanComparison({ demo }: Props) {
  const { locale, t } = useI18n();
  const id = locale === "id";
  const groups = demo.survival.log_rank?.plan?.groups ?? [];
  const promo = groups.find(g => g.name === "Promo 3 bulan");
  if (!promo) return null;
  const max = Math.max(...groups.flatMap(g => [g.expected, g.observed])) * 1.05;
  return (
    <Chapter id="plans">
      <div className="tour-copy">
        <p className="tour-kicker">{id ? "Perbandingan paket" : "Plan comparison"}</p>
        <ScrubHeading>{id ? "Apa yang berbeda di bulan Maret?" : "What changed in March?"}</ScrubHeading>
        <p>{id ? "Kopi Pagi menawarkan harga khusus selama tiga bulan. Jika pola retensi semua paket sama, kita memperkirakan " : "Kopi Pagi offered an introductory price for three months. If all plans shared the same retention pattern, we would expect about "}{num(promo.expected, locale)}{id ? " pelanggan promo berhenti. Ternyata ada " : " exits on the promo plan. The actual count was "}<strong>{promo.observed}.</strong></p>
        <p>{id ? "Paket ini hanya ditawarkan pada Maret. Periksa juga kanal akuisisi dan pesan perpanjangan sebelum menyimpulkan penyebabnya." : "Only the March cohort had this offer. Check the acquisition channel and renewal message before blaming the price change."}</p>
      </div>
      <div className="tour-panel scroll-card">
        <div className="flex flex-wrap gap-4 border-b border-line pb-5 text-sm">
          <span>● {t("cmp.observed")}</span><span>│ {t("cmp.expected")}</span>
        </div>
        {groups.map(g => {
          return (
            <div className="mt-6 grid gap-3" key={g.name}>
              <div className="flex flex-wrap justify-between gap-1 font-semibold">
                <span>{g.name}</span>
                <span className="num">{num(g.observed, locale)} / {num(g.expected, locale, 1)}</span>
              </div>
              <div className="relative h-3 rounded-full bg-surface-2">
                <div className={"h-full rounded-full " + (g.observed > g.expected ? "bg-risk" : "bg-brand")} style={{width: g.observed / max * 100 + "%"}} />
                <div className="absolute -top-1 h-5 w-0.5 bg-ink" style={{left: g.expected / max * 100 + "%"}} />
              </div>
            </div>
          );
        })}
        <p className="mt-6 text-sm text-ink-2">{id ? "Garis tegak menandai perkiraan jumlah pelanggan yang berhenti sepanjang masa pengamatan." : "The vertical mark shows expected exits over the full observation period."}</p>
      </div>
    </Chapter>
  );
}

function Outlook({ demo }: Props) {
  const { locale, t } = useI18n();
  const id = locale === "id";
  const [band, setBand] = useState<80 | 95>(80);
  const last = demo.forecast.forecast.at(-1)!;
  const active = last.active;
  const [low, high] = band === 80 ? [active.p10, active.p90] : [active.p2_5, active.p97_5];
  const points = demo.backtest.cutoffs.flatMap(c => c.points);
  const hits = points.filter(p => band === 80 ? p.inside_80 : p.inside_95).length;
  return (
    <>
      <Chapter id="projection" reverse>
        <div className="tour-copy">
          <p className="tour-kicker">{id ? "Proyeksi enam bulan" : "Six-month outlook"}</p>
          <ScrubHeading>{id ? "Berapa pelanggan yang perlu dilayani?" : "How many subscribers should you plan for?"}</ScrubHeading>
          <p>{id ? "Perkiraan pelanggan aktif pada " : "The expected active count in "}{monthLabel(last.month, locale)}{id ? " adalah " : " is "}<strong>{num(active.expected, locale)}.</strong> {id ? "Rentang di grafik membantu pemilik kedai memperkirakan kebutuhan stok jika permintaan berbeda." : "The shaded ranges help the owner plan inventory for higher or lower demand."}</p>
          <p>{id ? "Proyeksi mengasumsikan lonjakan Maret tidak berulang dan pelanggan baru datang mengikuti rata-rata tiga bulan terakhir." : "The model assumes the March spike will not recur and uses the last three months of signups to estimate new arrivals."}</p>
        </div>
        <div className="tour-panel scroll-card">
          <p className="font-semibold">{t("kpi.active")} · Kopi Pagi</p>
          <ForecastChart forecast={demo.forecast} height={265} />
          <div className="flex flex-wrap justify-between gap-3 border-t border-line pt-4">
            <div className="flex gap-1 self-center rounded-lg bg-surface-2 p-1">
              {([80, 95] as const).map(v => (
                <button type="button" key={v} onClick={() => setBand(v)} aria-pressed={v === band}
                  className="min-h-10 rounded-md px-4 font-bold aria-pressed:bg-brand aria-pressed:text-on-brand">{v}%</button>
              ))}
            </div>
            <div aria-live="polite">
              <span className="text-sm text-ink-2">{t("fc.band", { p: band })}</span>
              <strong className="num block text-2xl">{num(low, locale)} – {num(high, locale)}</strong>
            </div>
          </div>
        </div>
      </Chapter>
      <Chapter id="accuracy">
        <div className="tour-copy">
          <p className="tour-kicker">{id ? "Uji dengan data lampau" : "Check against past results"}</p>
          <ScrubHeading>{id ? "Seberapa sering prediksi meleset?" : "How often did the forecast miss?"}</ScrubHeading>
          <p>{id ? "Kami mundur ke enam tanggal dalam riwayat kedai. Di setiap tanggal, mesin hanya melihat data yang sudah tersedia dan memprediksi tiga bulan berikutnya." : "We rewound the shop’s history to six different dates. At each date, the engine used only the data available then to forecast the next three months."}</p>
          <ForecastEvidence backtest={demo.backtest} />
          <Link className="tour-link" href="/limits">{t("footer.method")} <ArrowRight /></Link>
        </div>
        <div className="tour-panel scroll-card">
          <p className="tour-kicker">{t("fc.band", { p: band })}</p>
          <p className="my-5 flex items-baseline gap-3"><strong className="tour-stat">{pct(hits / points.length, locale, 0)}</strong>
            <span>{hits} / {points.length} {id ? "masuk rentang" : "within range"}</span></p>
          <div aria-hidden="true" className="grid grid-cols-6 gap-2">
            {points.map((p, i) => {
              const inside = band === 80 ? p.inside_80 : p.inside_95;
              return <span key={i} className={"grid aspect-[1.35] place-items-center rounded-md font-bold " + (inside ? "bg-brand-soft text-brand-strong" : "bg-risk-soft text-ink")}>{inside ? "✓" : "×"}</span>;
            })}
          </div>
          <p className="mt-4 text-sm text-ink-2">{id ? "Setiap kotak mewakili satu prediksi. Tanda silang berarti hasil aktual di luar rentang." : "Each square is one prediction. A cross means the actual result fell outside its range."}</p>
        </div>
      </Chapter>
    </>
  );
}

// A server-rendered range can move before React is ready to update its link.
const subscribeToHydration = () => () => {};

function Experiment({ demo }: Props) {
  const { locale, t } = useI18n();
  const id = locale === "id";
  const basis = demo.forecast.simulation_basis;
  const hydrated = useSyncExternalStore(subscribeToHydration, () => true, () => false);
  const [reduction, setReduction] = useState(20);
  const cost = costScale(basis).suggested;
  const money = (value: number) => moneyShort(value, locale, demo.survival.dataset.currency);
  return (
    <section id="experiment" className="my-6 rounded-3xl bg-brand-soft p-5 sm:p-10 lg:p-16">
      <div className="grid items-end gap-6 lg:grid-cols-2 lg:gap-16">
        <div className="tour-copy">
          <p className="tour-kicker">{id ? "Simulasi Kopi Pagi" : "Kopi Pagi simulator"}</p>
          <ScrubHeading>{id ? "Siapa yang sebaiknya mendapat penawaran?" : "Who should get the offer?"}</ScrubHeading>
          <p>{id ? "Coba program selama enam bulan dengan biaya " : "Try a six-month program costing "}{exactMoney(cost, locale, demo.survival.dataset.currency)}{id ? " per pelanggan yang dijangkau per bulan. Geser untuk mengubah asumsi penurunan churn relatif." : " per customer reached each month. Adjust the assumed relative reduction in churn."}</p>
        </div>
        <div className="grid gap-3">
          <label className="scroll-card grid gap-3 rounded-2xl bg-surface p-5 font-semibold">
            <span className="flex items-center justify-between gap-3">{t("sim.churn")}<strong className="num text-3xl">−{reduction}%</strong></span>
            <input disabled={!hydrated} type="range" min="0" max="50" step="5" value={reduction} onChange={e => setReduction(Number(e.currentTarget.value))}
              aria-label={id ? "Penurunan churn relatif" : "Relative churn reduction"} className="h-8 w-full cursor-pointer accent-brand" />
            <span className="flex justify-between text-sm text-ink-2"><span>0%</span><span>−50%</span></span>
          </label>
          <TargetBasis finding={demo.survival.finding} forecast={demo.forecast} />
        </div>
      </div>
      <div className="mt-8 grid gap-4 md:grid-cols-2" data-testid="offers">
        {[null, demo.survival.finding.month].map(target => {
          const result = simulate(basis, {churn_change_pct: -reduction, cost_per_customer: cost, duration_months: 6,
            price_change_pct: 0, horizon_months: 12, target_age: target}).summary;
          return (
            <div className="scroll-card rounded-2xl border border-line bg-surface p-5 sm:p-7" key={target ?? "all"}>
              <p className="text-xl font-bold">{target ? t("sim.target.cliff", {m: target}) : t("sim.target.all")}</p>
              <p className="num mt-5 text-4xl font-bold tracking-tight">{money(result.net_gain)}</p>
              <p className="mb-5 text-ink-2">{id ? "Tambahan pendapatan setelah biaya program selama 12 bulan" : "12-month added revenue after program costs"}</p>
              <dl>
                {[
                  [t("sim.deltaTotal"), money(result.total_delta_mrr)],
                  [t("sim.costTotal"), money(result.total_cost)],
                  [t("sim.saved"), num(result.customers_saved_end, locale)],
                  [t("sim.roi"), pct(result.roi, locale, 0)],
                  [t("sim.breakEven"), result.break_even_month ? t("sim.breakEvenMonth", {m:result.break_even_month}) : t("sim.breakEvenNever")],
                ].map(([label,value]) => <div key={label} className="flex justify-between gap-2 border-t border-line py-3">
                  <dt>{label}</dt><dd className="num text-right font-bold">{value}</dd>
                </div>)}
              </dl>
            </div>
          );
        })}
      </div>
      <p className="mt-5 text-sm text-ink-2">{t("sim.scope")} {id ? "Contoh ini memakai margin 100%. Uji penawaran pada kelompok kecil terlebih dahulu." : "This example uses a 100% margin. Test the offer with a small group first."}</p>
      <Link href={`/lab?dataset=umkm&reduction=${reduction}#simulator`} className="tour-link mt-3">{id ? "Atur harga, biaya, dan durasi di lab" : "Adjust pricing, cost and duration in the lab"} <ArrowRight /></Link>
    </section>
  );
}

export function Tour({ demo }: Props) {
  return <>
    <Story demo={demo} />
    <CohortExplorer demo={demo} />
    <PlanComparison demo={demo} />
    <Outlook demo={demo} />
    <Experiment demo={demo} />
  </>;
}

const questions = [
  {
    en: ["What counts as churn?", "A customer leaves on the churn date in your CSV. If that field is blank, the lab counts complete months of membership up to the analysis date. An empty field does not mean a lifetime subscription."],
    id: ["Kapan pelanggan dianggap berhenti?", "Pelanggan dianggap berhenti pada churn_date dalam CSV. Jika kosong, lab menghitung bulan langganan yang sudah lengkap sampai tanggal analisis. Pelanggan itu masih bisa berhenti setelahnya."],
  },
  {
    en: ["What if my CSV has mistakes?", "The upload preview shows the row, column and suggested correction. You can analyse valid rows separately. Use YYYY-MM-DD for dates to avoid swapping the day and month."],
    id: ["Bagaimana jika ada kesalahan di CSV?", "Pratinjau unggahan menampilkan baris, kolom, dan saran perbaikan. Anda bisa menganalisis baris yang valid saja. Gunakan tanggal YYYY-MM-DD agar hari dan bulan tidak tertukar."],
  },
  {
    en: ["Who sees my customer records?", "The browser stores your CSV in this tab’s session storage. The API processes it in memory. Claude receives aggregate statistics for explanations, without individual customer rows. Use anonymous customer IDs."],
    id: ["Siapa yang melihat data pelanggan saya?", "Browser menyimpan CSV dalam sesi tab ini. API memprosesnya di memori. Claude menerima statistik agregat untuk menyusun penjelasan tanpa baris pelanggan individual. Gunakan ID pelanggan anonim."],
  },
  {
    en: ["Can a colleague check my report?", "Download the signed Markdown report from the lab. The API can verify its signature and detect edits. The signature confirms the report is unchanged. It cannot verify the accuracy of your original CSV."],
    id: ["Bisakah rekan saya memeriksa laporan?", "Unduh laporan Markdown bertanda tangan dari lab. API dapat memverifikasi tanda tangan untuk mendeteksi perubahan isi. Keakuratan CSV sumber tetap perlu diperiksa secara terpisah."],
  },
] as const;

export function Questions() {
  const { locale } = useI18n();
  const id = locale === "id";
  return <>
    <Chapter id="questions">
      <div className="tour-copy">
        <p className="tour-kicker">{id ? "Data dan metode" : "Data and methods"}</p>
        <ScrubHeading>{id ? "Sebelum mengunggah CSV" : "Before you upload a CSV"}</ScrubHeading>
        <Link className="tour-link" href="/limits">{id ? "Pelajari batas analisis" : "Read the analysis limits"} <ArrowRight /></Link>
      </div>
      <div>
        {questions.map(q => (
          <details key={q.en[0]} className="group border-b border-line">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 py-6 text-xl font-semibold">
              {q[locale][0]} <ChevronDown className="size-5 shrink-0 transition-transform group-open:rotate-180" />
            </summary>
            <p className="pb-6 text-base text-ink-2">{q[locale][1]}</p>
          </details>
        ))}
      </div>
    </Chapter>
    <section className="border-t border-line py-16 md:py-24">
      <ScrubHeading className="tour-title max-w-3xl">{id ? "Pilih strategi untuk Kopi Pagi." : "Choose an offer for Kopi Pagi."}</ScrubHeading>
      <p className="my-6 max-w-xl text-lg text-ink-2">{id ? "Bandingkan paket promo, ubah biaya penawaran, lalu simpan laporan untuk dibahas bersama tim." : "Compare the promo plan, adjust the offer cost and take a signed report back to your team."}</p>
      <div className="flex flex-wrap gap-3">
        <ButtonLink size="lg" href="/lab?dataset=umkm">{id ? "Coba Kopi Pagi" : "Explore Kopi Pagi"} <ArrowRight /></ButtonLink>
        <ButtonLink size="lg" variant="outline" href="#upload">{id ? "Pakai CSV sendiri" : "Use my own CSV"}</ButtonLink>
      </div>
    </section>
  </>;
}
