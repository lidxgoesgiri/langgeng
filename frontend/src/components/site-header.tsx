"use client";

import { Moon, Sun } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";

export function BrandMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" className={className}>
      <rect width="32" height="32" rx="8" fill="var(--accent)" />
      <path d="M7 9h6v5h5v4h4v5h3" fill="none" stroke="var(--on-accent)" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

export function SiteHeader() {
  const { t, locale, setLocale } = useI18n();
  const path = usePathname();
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
    <header className="no-print sticky top-0 z-30 border-b border-line bg-page/90 backdrop-blur supports-[backdrop-filter]:bg-page/75">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-surface focus:px-4 focus:py-3">
        {t("nav.skip")}
      </a>
      <div className="mx-auto flex h-16 max-w-7xl items-center gap-2 px-4 sm:px-6">
        <Link href="/" className="flex min-h-11 items-center gap-2 rounded-lg pr-2" aria-label="Langgeng">
          <BrandMark className="size-8" />
          <span className="text-lg font-bold tracking-tight">Langgeng</span>
          <span className="hidden text-sm text-ink-3 md:inline">{t("brand.tag")}</span>
        </Link>
        <nav aria-label="Main" className="ml-auto flex items-center">
          {links.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              aria-current={path === l.href ? "page" : undefined}
              className={cn(
                "flex min-h-11 items-center rounded-lg px-2.5 text-sm font-semibold text-ink-2 hover:bg-surface-2 hover:text-ink sm:px-3",
                path === l.href && "text-ink underline decoration-accent decoration-2 underline-offset-8",
              )}
            >
              {l.label}
            </Link>
          ))}
        </nav>
        <button
          type="button"
          onClick={() => setLocale(locale === "id" ? "en" : "id")}
          aria-label={t("toggle.lang")}
          title={t("toggle.lang")}
          className="flex size-11 items-center justify-center rounded-lg text-sm font-bold text-ink-2 hover:bg-surface-2"
        >
          {t("toggle.langShort")}
        </button>
        <button
          type="button"
          onClick={toggleTheme}
          aria-label={t("toggle.theme")}
          aria-pressed={dark}
          className="grid size-11 place-items-center rounded-lg text-ink-2 hover:bg-surface-2"
        >
          {dark ? <Sun className="size-5" /> : <Moon className="size-5" />}
        </button>
      </div>
    </header>
  );
}

export function SiteFooter() {
  const { t } = useI18n();
  return (
    <footer className="no-print border-t border-line">
      <div className="mx-auto flex max-w-7xl flex-col gap-2 px-4 py-8 text-sm text-ink-3 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <p className="max-w-2xl">{t("footer.line")}</p>
        <Link href="/limits" className="min-h-11 content-center font-semibold text-ink-2 underline-offset-4 hover:underline">
          {t("footer.method")}
        </Link>
      </div>
    </footer>
  );
}
