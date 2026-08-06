import type { Metadata } from "next";
import { Archivo, DM_Mono, Fraunces } from "next/font/google";
import "./globals.css";

const archivo = Archivo({ variable: "--font-sans", subsets: ["latin"] });
const fraunces = Fraunces({ variable: "--font-display", subsets: ["latin"], style: ["normal", "italic"] });
const mono = DM_Mono({ variable: "--font-mono", subsets: ["latin"], weight: ["400", "500"] });
const themeScript = `(function(){try{var saved=localStorage.getItem('signaldesk-theme');var theme=saved==='dark'||saved==='light'?saved:(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light');document.documentElement.dataset.theme=theme;}catch(e){document.documentElement.dataset.theme='light';}})();`;

export const metadata: Metadata = {
  title: "SignalDesk — Bible-Rule TradingView Watchlist Analyzer",
  description: "Verify a TradingView watchlist and classify NSE setups across 15-minute, daily and weekly structure.",
  icons: { icon: "/favicon.svg", shortcut: "/favicon.svg" },
  openGraph: {
    title: "SignalDesk — Family-specific setup classification",
    description: "A fail-closed NSE research screener with complete pass, fail and unknown rule audits.",
    images: ["/og.png"],
  },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en" suppressHydrationWarning><head><script dangerouslySetInnerHTML={{ __html: themeScript }} /></head><body className={`${archivo.variable} ${fraunces.variable} ${mono.variable}`}>{children}</body></html>;
}
