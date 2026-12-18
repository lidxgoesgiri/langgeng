"use client";

import { Fragment, useEffect, useRef, type ReactNode } from "react";
import { scroll } from "motion";
import { useI18n } from "@/lib/i18n";

// Word ranges overlap so a short title and a long one finish at the same viewport position.
export function ScrubHeading({
  as: Tag = "h2", id, className = "tour-title", children, suffix,
}: {
  as?: "h1" | "h2" | "h3";
  id?: string;
  className?: string;
  children: string;
  suffix?: ReactNode;
}) {
  const ref = useRef<HTMLHeadingElement>(null);
  const words = children.trim().split(/\s+/);
  const hero = Tag === "h1";
  useEffect(() => {
    // Older browsers without view timelines share Motion's frame-scheduled scroll listener.
    if (CSS.supports("animation-timeline: view()") && CSS.supports("animation-range: cover 1% cover 40%")) return;
    const target = ref.current!;
    const nodes = Array.from(target.querySelectorAll<HTMLElement>(".scrub-word"));
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    let stop: (() => void) | undefined;
    const sync = () => {
      stop?.();
      if (media.matches) return;
      stop = scroll((progress) => {
        const phase = hero ? 1 - progress : progress;
        nodes.forEach((node, i) => {
          const start = (i / Math.max(1, nodes.length - 1)) * (hero ? 0.34 : 0.5);
          const t = Math.min(1, Math.max(0, (phase - start) / (hero ? 0.66 : 0.5)));
          const amount = hero ? t : 1 - (1 - t) ** 2;
          node.style.opacity = String(0.7 + amount * 0.3);
          const lift = hero ? 0.38 : i === 0 ? 0 : 0.95;
          node.style.transform = `translateY(${(1 - amount) * lift}em)`;
          if (!hero) {
            const edge = (1 - amount) * 105 - 5;
            node.style.clipPath = i === 0 ? `inset(-5% ${edge}% -5% -5%)` : `inset(-5% -5% ${edge}% -5%)`;
          }
        });
      }, { target, offset: hero ? ["start 105px", "end 65px"] : ["start 0.98", "end 0.60"] });
    };
    sync();
    media.addEventListener("change", sync);
    return () => {
      stop?.();
      media.removeEventListener("change", sync);
    };
  }, [hero, children]);

  return (
    <Tag id={id} ref={ref} className={"scrub-title " + className}>
      {words.map((word, i) => {
        const order = i / Math.max(1, words.length - 1);
        // The hero is already on screen. Scrub its exit instead of hiding it at scroll zero.
        const start = hero ? (1 - order) * 38 : 2 + order * 19;
        return (
          <Fragment key={i}>
            {i > 0 && " "}
            <span className="scrub-word" style={{ animationRange: hero ? `${start}px ${start + 75}px` : `cover ${start}% cover ${start + 19}%` }}>{word}</span>
          </Fragment>
        );
      })}
      {suffix}
    </Tag>
  );
}

// Inspired by Magic UI Dot Pattern. Round dashes keep each row to one SVG path.
const dotRows = Array.from({ length: 16 }, (_, row) => (
  <path
    key={row}
    d={`M -100 ${240 + row * 9} C 160 ${-100 + row * 19} 330 ${490 - row * 9} 780 ${45 + row * 18}`}
    strokeWidth={row % 4 === 0 ? 3.4 : 2.4}
    strokeDasharray="0.01 16"
    strokeDashoffset={row % 2 ? 8 : 0}
  />
));

export function useCardScroll() {
  useEffect(() => {
    if (CSS.supports("animation-timeline: view()") &&
        CSS.supports("animation-range: cover 0px cover 38svh")) return;
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const cards = Array.from(document.querySelectorAll<HTMLElement>(".landing-page .scroll-card"));
    let stops: (() => void)[] = [];
    const sync = () => {
      stops.forEach(stop => stop());
      if (media.matches) {
        cards.forEach(card => card.style.removeProperty("transform"));
        return;
      }
      stops = cards.map(target => {
        const delay = parseFloat(getComputedStyle(target).getPropertyValue("--card-start")) || 0;
        return scroll(progress => {
          const remaining = (1 - progress) ** 2;
          target.style.transform = progress === 1 ? "none"
            : `translateY(${64 * remaining}px) scale(${1 - 0.08 * remaining})`;
        }, { target: target.closest<HTMLElement>("#story") ?? target, offset: [`start ${100 - delay}%`, `start ${62 - delay}%`] });
      });
    };
    sync();
    media.addEventListener("change", sync);
    return () => {
      stops.forEach(stop => stop());
      media.removeEventListener("change", sync);
    };
  }, []);
}

export function AmbientField() {
  return (
    <div aria-hidden="true" className="ambient-field">
      {["start", "end"].map(side => (
        <svg key={side} className={`dot-wave dot-wave-${side}`} viewBox="0 0 680 440"
          fill="none" stroke="currentColor" strokeLinecap="round" focusable="false">
          {dotRows}
        </svg>
      ))}
    </div>
  );
}

export function SectionRibbon() {
  const { t, locale } = useI18n();
  const id = locale === "id";
  const links = [
    ["story", id ? "Pelanggan yang pergi" : "Customer losses"],
    ["cohorts", id ? "Perbandingan cohort" : "Cohort comparison"],
    ["projection", t("fc.expected")],
    ["experiment", id ? "Simulasi" : "Simulation"],
    ["examples", id ? "Data contoh" : "Examples"],
    ["upload", "CSV"],
  ];
  return (
    <nav aria-label={id ? "Jelajahi analisis" : "Explore the analysis"} className="section-ribbon border-y border-line py-3">
      <div className="ribbon-track">
        {[false, true].map((copy) => (
          <div key={String(copy)} aria-hidden={copy || undefined} className="ribbon-group">
            {links.map(([target, label], i) => (
              <a key={target} href={"#" + target} tabIndex={copy ? -1 : undefined}
                className="inline-flex min-h-11 items-center gap-2 whitespace-nowrap font-semibold hover:text-brand">
                <span className="num text-xs text-brand">0{i + 1}</span>{label}
              </a>
            ))}
          </div>
        ))}
      </div>
    </nav>
  );
}
