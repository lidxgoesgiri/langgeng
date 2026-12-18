import type { Metadata, Viewport } from "next";

import "./globals.css";

import { MotionProvider } from "@/components/motion-provider";
import { SiteFooter, SiteHeader } from "@/components/site-header";
import { TooltipProvider } from "@/components/ui/tooltip";
import { I18nProvider } from "@/lib/i18n";

const TITLE = "Langgeng — retention lab for small subscription businesses";
const DESCRIPTION =
  "Kaplan–Meier cohorts, forecasts with honest prediction intervals and a what-if simulator with ROI, from a customer CSV. Numbers from a deterministic engine; Claude only explains.";
const OG_IMAGE = { url: "/og.png", width: 1200, height: 630, alt: "Langgeng: the March 2026 cohort of a coffee subscription lost 39.9% of the customers it still had in month 3." };

export const metadata: Metadata = {
  metadataBase: new URL("https://langgeng-lab.vercel.app"),
  title: { default: TITLE, template: "%s · Langgeng" },
  description: DESCRIPTION,
  applicationName: "Langgeng",
  openGraph: { type: "website", url: "/", siteName: "Langgeng", title: TITLE, description: DESCRIPTION, images: [OG_IMAGE] },
  twitter: { card: "summary_large_image", title: TITLE, description: DESCRIPTION, images: [OG_IMAGE] },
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
        {/* Entrances start hidden in the HTML; without JavaScript they must still read. */}
        <noscript dangerouslySetInnerHTML={{ __html: "<style>[data-reveal]{opacity:1!important;transform:none!important}</style>" }} />
      </head>
      <body className="min-h-dvh">
        <I18nProvider>
          <MotionProvider>
            <TooltipProvider>
              <SiteHeader />
              <main id="main" tabIndex={-1} className="outline-none">
                {children}
              </main>
              <SiteFooter />
            </TooltipProvider>
          </MotionProvider>
        </I18nProvider>
      </body>
    </html>
  );
}
