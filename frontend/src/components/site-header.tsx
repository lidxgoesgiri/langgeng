"use client";

import { ArrowUp, Moon, Sun } from "lucide-react";
import { useScroll, useTransform } from "motion/react";
import * as m from "motion/react-m";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";

import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";

const onScroll = (cb: () => void) => {
  window.addEventListener("scroll", cb, { passive: true });
  return () => window.removeEventListener("scroll", cb);
};

function HeaderTip({ label, children }: { label: string; children: ReactNode }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent side="bottom">{label}</TooltipContent>
    </Tooltip>
  );
}

export function BrandMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" className={className}>
      <rect width="32" height="32" rx="8" fill="var(--brand)" />
      <path d="M7 9h6v5h5v4h4v5h3" fill="none" stroke="var(--on-brand)" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

export function SiteHeader() {
  const { t, locale, setLocale } = useI18n();
  const path = usePathname();
  const scrolled = useSyncExternalStore(onScroll, () => window.scrollY > 4, () => false);
  const [dark, setDark] = useState(false);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read the theme the boot script applied
    setDark(document.documentElement.classList.contains("dark"));
  }, []);
  const toggleTheme = () => {
    const next = !dark;
    document.documentElement.classList.toggle("dark", next);
    localStorage.setItem("langgeng-theme", next ? "dark" : "light");
    setDark(next);
  };
  const links = [
    { href: "/lab", label: t("nav.lab") },
    { href: "/report", label: t("nav.report") },
    { href: "/limits", label: t("nav.limits") },
  ];
  return (
    <header
      data-scrolled={scrolled}
      className="no-print sticky top-0 z-30 border-b border-line bg-page/90 backdrop-blur supports-[backdrop-filter]:bg-page/75 after:pointer-events-none after:absolute after:inset-x-0 after:top-full after:h-3 after:bg-linear-to-b after:from-black/8 after:to-transparent dark:after:from-black/40 after:opacity-0 after:transition-opacity after:duration-200 data-[scrolled=true]:after:opacity-100"
    >
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-surface focus:px-4 focus:py-3">
        {t("nav.skip")}
      </a>
      <div className="mx-auto flex h-16 max-w-7xl items-center gap-0 px-2 min-[420px]:gap-1 min-[420px]:px-4 sm:gap-2 sm:px-6">
        <Link href="/" className="flex min-h-11 items-center gap-1.5 rounded-lg min-[420px]:pr-2" aria-label="Langgeng">
          <BrandMark className="size-8" />
          <span className="text-base font-bold tracking-tight max-[359px]:sr-only sm:text-lg">Langgeng</span>
          <span className="hidden text-sm text-ink-3 md:inline">{t("brand.tag")}</span>
        </Link>
        <nav aria-label="Main" className="ml-auto flex items-center">
          {links.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              aria-current={path === l.href ? "page" : undefined}
              className={cn(
                "flex min-h-11 items-center gap-1 rounded-lg px-1.5 text-sm min-[420px]:px-2.5 font-semibold text-ink-2 transition-colors hover:bg-surface-2 hover:text-ink sm:px-3",
                path === l.href && "bg-surface-2 text-ink",
              )}
            >
              {path === l.href && <span aria-hidden className="size-1.5 rounded-full bg-brand" />}
              {l.label}
            </Link>
          ))}
        </nav>
        <HeaderTip label={t("toggle.lang")}>
          <button
            type="button"
            onClick={() => setLocale(locale === "id" ? "en" : "id")}
            aria-label={t("toggle.lang")}
            className="flex size-11 shrink-0 items-center justify-center rounded-lg text-sm font-bold text-ink-2 transition-colors hover:bg-surface-2 hover:text-ink"
          >
            {t("toggle.langShort")}
          </button>
        </HeaderTip>
        <HeaderTip label={t("toggle.theme")}>
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={t("toggle.theme")}
            aria-pressed={dark}
            className="grid size-11 shrink-0 place-items-center rounded-lg text-ink-2 transition-colors hover:bg-surface-2 hover:text-ink"
          >
            {/* Both icons stay mounted so the swap can cross-fade and turn a quarter. */}
            <span className="grid size-5 *:col-start-1 *:row-start-1 *:size-5 *:transition-[opacity,rotate] *:duration-200 *:ease-out">
              <Sun className={cn(dark ? "rotate-0 opacity-100" : "-rotate-90 opacity-0")} />
              <Moon className={cn(dark ? "rotate-90 opacity-0" : "rotate-0 opacity-100")} />
            </span>
          </button>
        </HeaderTip>
      </div>
    </header>
  );
}

function FooterMark() {
  const ref = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "end end"] });
  const y = useTransform(scrollYProgress, [0, 1], [32, 0]);
  const length = useTransform(scrollYProgress, [0, 1], [0, 1]);
  return (
    <div ref={ref} aria-hidden="true" className="footer-mark overflow-hidden pt-6">
      <m.svg viewBox="0 0 1100 259" className="w-full text-brand" style={{ y }}>
        <defs>
          <text id="footer-name" x="550" y="190" textAnchor="middle" textLength="1074" lengthAdjust="spacingAndGlyphs"
            fontSize="265" fontWeight="850" letterSpacing="-12">Langgeng</text>
          <clipPath id="footer-letters"><use href="#footer-name" /></clipPath>
        </defs>
        <use href="#footer-name" fill="currentColor" fillOpacity="0.045" stroke="currentColor" strokeOpacity="0.38" strokeWidth="1.5" />
        <g clipPath="url(#footer-letters)">
          <m.path d="M0 66H180V85H315V102H470V119H640V145H820V161H995V178H1100" fill="none"
            stroke="currentColor" strokeWidth="7" style={{ pathLength: length }} />
        </g>
      </m.svg>
    </div>
  );
}

export function SiteFooter() {
  const { t, locale } = useI18n();
  const landing = usePathname() === "/";
  return (
    <footer className="no-print border-t border-line">
      <div className="mx-auto max-w-7xl px-4 py-6 text-sm text-ink-2 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
          <div className="flex flex-wrap items-center gap-x-5">
            <span className="font-semibold text-ink">© 2026 Langgeng</span>
            <a className="content-center py-3 hover:underline" href="https://github.com/lidxgoesgiri/langgeng">GitHub</a>
            <Link href="/limits" className="py-3 hover:underline">{t("footer.method")}</Link>
            <a href="#main" className="inline-flex items-center gap-1 py-3 hover:underline">
              {locale === "id" ? "Ke atas" : "Back to top"} <ArrowUp aria-hidden className="size-4" />
            </a>
          </div>
          <p className="max-w-md lg:text-right">{t("footer.line")}</p>
        </div>
        {landing && <FooterMark />}
      </div>
    </footer>
  );
}
