import assert from "node:assert/strict";
import test from "node:test";
import { analyzeCandidate, computeEma, computeRsi } from "../app/lib/analysis.ts";

function seriesFromBars(symbol, bars, marketState = "CLOSED") {
  return {
    meta: { symbol: `${symbol}.NS`, regularMarketPrice: bars.at(-1).close, marketState },
    timestamp: bars.map((bar) => bar.time),
    indicators: { quote: [{
      open: bars.map((bar) => bar.open), high: bars.map((bar) => bar.high),
      low: bars.map((bar) => bar.low), close: bars.map((bar) => bar.close),
      volume: bars.map((bar) => bar.volume),
    }] },
  };
}

function makeDaily(count, start = Date.UTC(2025, 0, 1) / 1000) {
  return Array.from({ length: count }, (_, index) => {
    const base = 100 + (index * 0.18) + (Math.sin(index / 7) * 2.2);
    return { time: start + (index * 86_400), open: base - .4, high: base + 1.5, low: base - 1.3, close: base, volume: 2_500_000 + ((index % 10) * 90_000) };
  });
}

function makeIntraday(count, start) {
  return Array.from({ length: count }, (_, index) => {
    const base = 150 + (index * .018) + Math.sin(index / 12);
    return { time: start + (index * 900), open: base - .1, high: base + .35, low: base - .3, close: base, volume: 120_000 + ((index % 20) * 2_000) };
  });
}

test("EMA and RSI calculations match known sequences", () => {
  assert.deepEqual(computeEma([1, 2, 3, 4, 5], 3), [null, null, 2, 3, 4]);
  assert.equal(computeRsi(Array.from({ length: 20 }, (_, index) => index + 1)), 100);
});

test("complete data produces a bounded, auditable candidate", () => {
  const daily = makeDaily(320);
  const intraday = makeIntraday(420, daily.at(-2).time);
  const benchmark = makeDaily(320).map((bar, index) => ({ ...bar, close: 100 + (index * .08) }));
  const result = analyzeCandidate({
    symbol: "TESTCO", dailySeries: seriesFromBars("TESTCO", daily),
    intradaySeries: seriesFromBars("TESTCO", intraday), benchmarkDaily: benchmark,
    strategy: "swing", now: new Date((daily.at(-1).time + 86_400) * 1000),
  });
  assert.ok("score" in result);
  assert.ok(result.score >= 0 && result.score <= 100);
  assert.deepEqual(Object.keys(result.metrics.ema), ["5", "10", "20", "50", "100", "150", "200"]);
  assert.ok(result.reasons.length >= 4);
  assert.ok(result.levels.entryGate.length > 20);
});

test("bad identity and incomplete history are rejected before scoring", () => {
  const daily = makeDaily(320);
  const intraday = makeIntraday(420, daily.at(-2).time);
  const common = { intradaySeries: seriesFromBars("TESTCO", intraday), benchmarkDaily: makeDaily(320), strategy: "swing", now: new Date((daily.at(-1).time + 86_400) * 1000) };
  const mismatch = analyzeCandidate({ ...common, symbol: "TESTCO", dailySeries: { ...seriesFromBars("OTHER", daily) } });
  assert.match(mismatch.reason, /identity mismatch/i);
  const short = makeDaily(40);
  const incomplete = analyzeCandidate({ ...common, symbol: "TESTCO", dailySeries: seriesFromBars("TESTCO", short), now: new Date((short.at(-1).time + 86_400) * 1000) });
  assert.match(incomplete.reason, /at least 220/i);
});
