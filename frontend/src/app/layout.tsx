import type { Metadata, Viewport } from "next";

import "./globals.css";

import { SiteFooter, SiteHeader } from "@/components/site-header";
import { TooltipProvider } from "@/components/ui/tooltip";
import { I18nProvider } from "@/lib/i18n";

export const metadata: Metadata = {
  title: { default: "Langgeng — retention lab for small subscription businesses", template: "%s · Langgeng" },
  description:
    "Kaplan–Meier cohorts, forecasts with honest prediction intervals and a what-if simulator with ROI, from a customer CSV. Numbers from a deterministic engine; Claude only explains.",
  applicationName: "Langgeng",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f6f3ec" },
    { media: "(prefers-color-scheme: dark)", color: "#121512" },
  ],
};

// Applies the saved or system theme before first paint, so dark mode never flashes light.
const THEME_BOOT = `try{var t=localStorage.getItem('langgeng-theme');if(t?t==='dark':matchMedia('(prefers-color-scheme: dark)').matches)document.documentElement.classList.add('dark')}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT }} />
      </head>
      <body className="min-h-dvh">
        <I18nProvider>
          <TooltipProvider>
            <SiteHeader />
            <main id="main" tabIndex={-1} className="outline-none">
              {children}
            </main>
            <SiteFooter />
          </TooltipProvider>
        </I18nProvider>
      </body>
    </html>
  );
}
