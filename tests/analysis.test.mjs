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

function makeCompressedDaily(count, start = Date.UTC(2025, 0, 1) / 1000) {
  return Array.from({ length: count }, (_, index) => {
    const base = 100 + (index * 0.01) + (Math.sin(index / 4) * 0.08);
    return { time: start + (index * 86_400), open: base - .05, high: base + .35, low: base - .35, close: base, volume: 3_000_000 - ((index % 8) * 40_000) };
  });
}

function addBreakoutAndContinuation(base, mode = "valid") {
  const pivot = Math.max(...base.slice(-20).map((bar) => bar.high));
  const t0 = {
    time: base.at(-1).time + 86_400,
    open: pivot - 1,
    high: pivot + 7,
    low: pivot - 2,
    close: pivot + 6,
    volume: 8_500_000,
  };
  if (mode === "t0") return [...base, t0];
  const t1 = mode === "failed"
    ? { time: t0.time + 86_400, open: t0.close - .5, high: t0.close, low: t0.low - 2, close: t0.low - 1, volume: 2_000_000 }
    : { time: t0.time + 86_400, open: t0.close - .5, high: t0.high + .4, low: t0.open + .3, close: t0.high - .4, volume: 2_200_000 };
  return [...base, t0, t1];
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
    strategy: "positional", now: new Date((daily.at(-1).time + 86_400) * 1000),
  });
  assert.ok("score" in result);
  assert.ok(result.score >= 0 && result.score <= 100);
  assert.equal(Object.values(result.scoreBreakdown).reduce((sum, value) => sum + value, 0), result.scoreBeforeCaps);
  assert.ok(result.setupQuality >= 0 && result.setupQuality <= 100);
  assert.deepEqual(Object.keys(result.metrics.ema), ["5", "10", "20", "50", "100", "150", "200"]);
  assert.ok(result.reasons.length >= 4);
  assert.ok(result.levels.entryGate.length > 20);
});

test("tight EMA compression is identified as a pre-breakout setup without inventing T0", () => {
  const daily = makeCompressedDaily(320);
  const intraday = makeIntraday(420, daily.at(-2).time);
  const result = analyzeCandidate({
    symbol: "SQUEEZE", dailySeries: seriesFromBars("SQUEEZE", daily),
    intradaySeries: seriesFromBars("SQUEEZE", intraday), benchmarkDaily: makeDaily(320),
    strategy: "positional", now: new Date((daily.at(-1).time + 86_400) * 1000),
  });
  assert.ok("score" in result);
  assert.equal(result.state, "pre_breakout");
  assert.equal(result.trigger.t0Date, null);
  assert.ok(result.metrics.emaSqueezeAtr < 0.8);
  assert.ok(result.patterns.some((pattern) => pattern.code === "ema_squeeze"));
});

test("tomorrow mode rejects pre-breakout charts instead of forcing a pick", () => {
  const daily = makeCompressedDaily(320);
  const intraday = makeIntraday(420, daily.at(-2).time);
  const result = analyzeCandidate({
    symbol: "NOTREADY", dailySeries: seriesFromBars("NOTREADY", daily),
    intradaySeries: seriesFromBars("NOTREADY", intraday), benchmarkDaily: [],
    strategy: "swing", now: new Date((daily.at(-1).time + 86_400) * 1000),
  });
  assert.ok("reason" in result);
  assert.match(result.reason, /latest completed daily bar is not a qualifying T0/i);
});

test("the latest qualifying completed breakout bar is assigned as T0", () => {
  const daily = addBreakoutAndContinuation(makeDaily(319), "t0");
  const intraday = makeIntraday(420, daily.at(-2).time);
  const result = analyzeCandidate({
    symbol: "BREAKOUT", dailySeries: seriesFromBars("BREAKOUT", daily),
    intradaySeries: seriesFromBars("BREAKOUT", intraday), benchmarkDaily: makeDaily(320),
    strategy: "swing", now: new Date((daily.at(-1).time + 86_400) * 1000),
  });
  assert.ok("score" in result);
  assert.equal(result.state, "t0_breakout");
  assert.equal(result.trigger.t0Date, new Date(daily.at(-1).time * 1000).toISOString().slice(0, 10));
  assert.equal(result.trigger.t1Date, null);
  assert.equal(result.model, "tomorrow_momentum");
  assert.ok(result.score >= 72);
  assert.deepEqual(result.scoreMaximums, {
    baseQuality: 25,
    trendRelativeStrength: 15,
    t0Impulse: 30,
    t1Hold: 0,
    volumeBehavior: 20,
    executionRisk: 10,
  });
  assert.equal(result.metrics.relativeStrength20d, null);
  assert.ok(result.trigger.t0VolumeRatio >= 1.5);
  assert.ok(result.metrics.volumeRatio50d >= 1.5);
  assert.match(result.levels.noChaseAbove, /Do not chase/i);
});

test("tomorrow mode rejects a breakout without institutional-grade volume", () => {
  const daily = addBreakoutAndContinuation(makeDaily(319), "t0");
  daily.at(-1).volume = 4_200_000;
  const intraday = makeIntraday(420, daily.at(-2).time);
  const result = analyzeCandidate({
    symbol: "THINVOL", dailySeries: seriesFromBars("THINVOL", daily),
    intradaySeries: seriesFromBars("THINVOL", intraday), benchmarkDaily: [],
    strategy: "swing", now: new Date((daily.at(-1).time + 86_400) * 1000),
  });
  assert.ok("reason" in result);
  assert.match(result.reason, /minimum is 1\.50x/i);
});

test("the next trading bar is T1 and its continuation audit is scored", () => {
  const daily = addBreakoutAndContinuation(makeDaily(318));
  const intraday = makeIntraday(420, daily.at(-2).time);
  const result = analyzeCandidate({
    symbol: "CONTINUE", dailySeries: seriesFromBars("CONTINUE", daily),
    intradaySeries: seriesFromBars("CONTINUE", intraday), benchmarkDaily: makeDaily(320),
    strategy: "positional", now: new Date((daily.at(-1).time + 86_400) * 1000),
  });
  assert.ok("score" in result);
  assert.equal(result.state, "t1_continuation");
  assert.equal(result.trigger.t1Date, new Date(daily.at(-1).time * 1000).toISOString().slice(0, 10));
  assert.ok(result.triggerScore > 0);
  assert.ok(result.scoreMaximums.t1Hold > 0);
});

test("T1 below the T0 low is hard-rejected before scoring", () => {
  const daily = addBreakoutAndContinuation(makeDaily(318), "failed");
  const intraday = makeIntraday(420, daily.at(-2).time);
  const result = analyzeCandidate({
    symbol: "FAILT1", dailySeries: seriesFromBars("FAILT1", daily),
    intradaySeries: seriesFromBars("FAILT1", intraday), benchmarkDaily: makeDaily(320),
    strategy: "positional", now: new Date((daily.at(-1).time + 86_400) * 1000),
  });
  assert.ok("reason" in result);
  assert.match(result.reason, /hard rejection.*below T0 low/i);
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
