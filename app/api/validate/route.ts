import { NextResponse } from "next/server";
import bundledNseEquities from "../../data/nse-equities.csv?raw";

export const runtime = "edge";

const NSE_EQUITY_MASTER = "https://nsearchives.nseindia.com/content/equities/EQUITY_L.csv";
const YAHOO_HOSTS = ["query1.finance.yahoo.com", "query2.finance.yahoo.com"];
const SYMBOL_PATTERN = /^[A-Z0-9][A-Z0-9&.-]{0,24}$/;

function normalize(value: string) {
  return value.trim().toUpperCase().replace(/^(NSE:|BSE:)/, "").replace(/\.NS$/, "");
}

function parseFirstColumn(csv: string) {
  return new Set(csv
    .split(/\r?\n/)
    .slice(1)
    .map((line) => line.match(/^\s*"?([^",]+)"?/)?.[1]?.trim().toUpperCase())
    .filter((item): item is string => Boolean(item)));
}

function editDistance(left: string, right: string) {
  const previous = Array.from({ length: right.length + 1 }, (_, index) => index);
  for (let leftIndex = 1; leftIndex <= left.length; leftIndex += 1) {
    const current = [leftIndex];
    for (let rightIndex = 1; rightIndex <= right.length; rightIndex += 1) {
      current[rightIndex] = Math.min(
        current[rightIndex - 1] + 1,
        previous[rightIndex] + 1,
        previous[rightIndex - 1] + (left[leftIndex - 1] === right[rightIndex - 1] ? 0 : 1),
      );
    }
    previous.splice(0, previous.length, ...current);
  }
  return previous[right.length];
}

function correctionSuggestions(candidate: string, symbols: Set<string>) {
  return [...symbols]
    .filter((symbol) => Math.abs(symbol.length - candidate.length) <= 3)
    .map((symbol) => ({ symbol, distance: editDistance(candidate, symbol) }))
    .filter((item) => item.distance <= Math.min(3, Math.max(2, Math.ceil(candidate.length * .35))))
    .sort((a, b) => (a.distance - b.distance)
      || (Math.abs(a.symbol.length - candidate.length) - Math.abs(b.symbol.length - candidate.length))
      || a.symbol.localeCompare(b.symbol))
    .slice(0, 3)
    .map((item) => item.symbol);
}

function masterResponse(candidates: string[], symbols: Set<string>, source: string, warning: string | null) {
  const valid = candidates.filter((symbol) => symbols.has(symbol));
  const invalid = candidates.filter((symbol) => !symbols.has(symbol));
  return NextResponse.json({
    valid,
    invalid,
    suggestions: Object.fromEntries(invalid.map((symbol) => [symbol, correctionSuggestions(symbol, symbols)])),
    source,
    warning,
  }, { headers: { "Cache-Control": "no-store" } });
}

async function validateWithYahoo(symbol: string) {
  for (const host of YAHOO_HOSTS) {
    const url = `https://${host}/v8/finance/chart/${encodeURIComponent(`${symbol}.NS`)}?range=5d&interval=1d`;
    try {
      const response = await fetch(url, {
        headers: { Accept: "application/json", "User-Agent": "Mozilla/5.0 SignalDesk/1.0" },
        cache: "no-store",
        signal: AbortSignal.timeout(12_000),
      });
      if (!response.ok) continue;
      const payload = await response.json() as {
        chart?: { result?: Array<{ meta?: { symbol?: string }; timestamp?: number[] }> };
      };
      const result = payload.chart?.result?.[0];
      if (result?.meta?.symbol?.toUpperCase() === `${symbol}.NS` && result.timestamp?.length) return true;
    } catch {
      // Try the second Yahoo chart host before failing closed.
    }
  }
  return false;
}

async function validateInBatches(symbols: string[]) {
  const output: Array<readonly [string, boolean]> = [];
  let cursor = 0;
  async function worker() {
    while (cursor < symbols.length) {
      const index = cursor;
      cursor += 1;
      output[index] = [symbols[index], await validateWithYahoo(symbols[index])] as const;
    }
  }
  await Promise.all(Array.from({ length: Math.min(8, symbols.length) }, () => worker()));
  return output;
}

export async function POST(request: Request) {
  const body = await request.json() as { candidates?: unknown };
  const supplied = Array.isArray(body.candidates) ? body.candidates : [];
  const candidates = [...new Set(supplied
    .filter((item): item is string => typeof item === "string")
    .map(normalize)
    .filter((item) => SYMBOL_PATTERN.test(item)))].slice(0, 300);

  if (!candidates.length) {
    return NextResponse.json({ valid: [], invalid: [], source: "No candidates", warning: "No ticker-like text was found." });
  }

  try {
    const response = await fetch(NSE_EQUITY_MASTER, {
      headers: {
        Accept: "text/csv,*/*",
        Referer: "https://www.nseindia.com/",
        "User-Agent": "Mozilla/5.0 SignalDesk/1.0",
      },
      cache: "no-store",
    });
    if (!response.ok) throw new Error(`NSE master returned ${response.status}`);
    const symbols = parseFirstColumn(await response.text());
    if (symbols.size < 1000) throw new Error("NSE master was unexpectedly small");
    return masterResponse(candidates, symbols, "Official NSE equity master", null);
  } catch {
    try {
      const symbols = parseFirstColumn(bundledNseEquities);
      if (symbols.size < 1000) throw new Error("Bundled master was unexpectedly small");
      return masterResponse(
        candidates,
        symbols,
        "Official NSE equity master snapshot",
        "Live NSE lookup was unavailable; validation used the official master snapshot bundled on 2 August 2026.",
      );
    } catch {
      // Fall through to individual identity checks when neither NSE master can be read.
    }
    const checks = await validateInBatches(candidates);
    return NextResponse.json({
      valid: checks.filter(([, valid]) => valid).map(([symbol]) => symbol),
      invalid: checks.filter(([, valid]) => !valid).map(([symbol]) => symbol),
      suggestions: {},
      source: "Yahoo Finance identity fallback",
      warning: "The official NSE master was unavailable. Every symbol was individually checked against Yahoo Finance.",
    }, { headers: { "Cache-Control": "no-store" } });
  }
}
