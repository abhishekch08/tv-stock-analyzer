import { NextResponse } from "next/server";
import {
  analyzeCandidate,
  completedDailyBarsFromYahoo,
  type Bar,
  type CandidateResult,
  type RejectedCandidate,
  type Strategy,
  type YahooSeries,
} from "../../lib/analysis";

export const runtime = "edge";

const YAHOO_HOSTS = ["query1.finance.yahoo.com", "query2.finance.yahoo.com"];
const SYMBOL_PATTERN = /^[A-Z0-9][A-Z0-9&.-]{0,24}$/;

type YahooPayload = {
  chart?: {
    result?: YahooSeries[];
    error?: { description?: string } | null;
  };
};

async function fetchSeries(symbol: string, range: string, interval: string) {
  let lastError = "Market data was unavailable.";
  for (const host of YAHOO_HOSTS) {
    try {
      const url = `https://${host}/v8/finance/chart/${encodeURIComponent(symbol)}?range=${range}&interval=${interval}&events=div%2Csplits&includePrePost=false`;
      const response = await fetch(url, {
        headers: { Accept: "application/json", "User-Agent": "Mozilla/5.0 SignalDesk/1.0" },
        cache: "no-store",
        signal: AbortSignal.timeout(15_000),
      });
      if (!response.ok) {
        lastError = `Market-data request returned ${response.status}.`;
        continue;
      }
      const payload = await response.json() as YahooPayload;
      const series = payload.chart?.result?.[0];
      if (series) return series;
      lastError = payload.chart?.error?.description ?? "No chart history was returned.";
    } catch (error) {
      lastError = error instanceof Error ? error.message : lastError;
    }
  }
  throw new Error(lastError);
}

async function mapWithLimit<T, R>(items: T[], limit: number, callback: (item: T) => Promise<R>) {
  const output: R[] = [];
  let cursor = 0;
  async function worker() {
    while (cursor < items.length) {
      const index = cursor;
      cursor += 1;
      output[index] = await callback(items[index]);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, () => worker()));
  return output;
}

function normalizeSymbols(value: unknown) {
  if (!Array.isArray(value)) return [];
  return [...new Set(value
    .filter((item): item is string => typeof item === "string")
    .map((item) => item.trim().toUpperCase().replace(/^(NSE:|BSE:)/, "").replace(/\.NS$/, ""))
    .filter((item) => SYMBOL_PATTERN.test(item)))];
}

export async function POST(request: Request) {
  try {
    const body = await request.json() as { symbols?: unknown; strategy?: Strategy };
    const symbols = normalizeSymbols(body.symbols).slice(0, 25);
    const strategy: Strategy = body.strategy === "positional" ? "positional" : "swing";
    if (!symbols.length) {
      return NextResponse.json({ error: "No valid NSE symbols were supplied." }, { status: 400 });
    }

    const benchmarkSeries = await fetchSeries("^CRSLDX", "5y", "1d");
    const benchmarkDaily: Bar[] = completedDailyBarsFromYahoo(benchmarkSeries);
    if (benchmarkDaily.length < 220) {
      return NextResponse.json({ error: "Nifty 500 benchmark history is incomplete. Analysis was stopped rather than substituting the wrong regime index." }, { status: 503 });
    }

    const outcomes = await mapWithLimit(symbols, 4, async (symbol) => {
      try {
        const [dailySeries, intradaySeries] = await Promise.all([
          fetchSeries(`${symbol}.NS`, "5y", "1d"),
          fetchSeries(`${symbol}.NS`, "60d", "15m"),
        ]);
        return analyzeCandidate({ symbol, dailySeries, intradaySeries, benchmarkDaily, strategy });
      } catch (error) {
        return {
          symbol,
          reason: error instanceof Error ? error.message : "Market data could not be loaded.",
        } satisfies RejectedCandidate;
      }
    });

    const candidates = outcomes
      .filter((item): item is CandidateResult => "readinessScore" in item)
      .sort((a, b) => (b.rankTier - a.rankTier)
        || (b.funnel.technicalPasses - a.funnel.technicalPasses)
        || (b.readinessScore - a.readinessScore)
        || ((b.metrics.outperformance21d ?? -999) - (a.metrics.outperformance21d ?? -999))
        || ((b.metrics.averageTurnoverCrore50d ?? 0) - (a.metrics.averageTurnoverCrore50d ?? 0)));
    const rejected = outcomes.filter((item): item is RejectedCandidate => "reason" in item);

    return NextResponse.json({
      candidates,
      rejected,
      methodologyVersion: "4.1.0-triple-bible",
      generatedAt: new Date().toISOString(),
      source: "Yahoo Finance chart history; NSE symbols; Nifty 500 (^CRSLDX) benchmark",
    }, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return NextResponse.json({
      error: error instanceof Error ? error.message : "The analysis request was invalid.",
    }, { status: 500 });
  }
}
