import type { Metadata } from "next";
import { Archivo, DM_Mono, Fraunces } from "next/font/google";
import "./globals.css";

const archivo = Archivo({ variable: "--font-sans", subsets: ["latin"] });
const fraunces = Fraunces({ variable: "--font-display", subsets: ["latin"], style: ["normal", "italic"] });
const mono = DM_Mono({ variable: "--font-mono", subsets: ["latin"], weight: ["400", "500"] });

export const metadata: Metadata = {
  title: "SignalDesk — TradingView Watchlist Analyzer",
  description: "Verify a TradingView watchlist and rank NSE technical setups across 15-minute, daily and weekly structure.",
  icons: { icon: "/favicon.svg", shortcut: "/favicon.svg" },
  openGraph: {
    title: "SignalDesk — From watchlist to clean shortlist",
    description: "A fail-closed NSE technical screener with transparent ranking reasons.",
    images: ["/og.png"],
  },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body className={`${archivo.variable} ${fraunces.variable} ${mono.variable}`}>{children}</body></html>;
}
