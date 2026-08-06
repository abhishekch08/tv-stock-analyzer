import assert from "node:assert/strict";
import test from "node:test";
import { analyzeCandidate, computeEma, computeRsi } from "../app/lib/analysis.ts";

function seriesFromBars(symbol, bars, marketState = "CLOSED") {
  return {
    meta: { symbol: `${symbol}.NS`, regularMarketPrice: bars.at(-1).close, marketState, longName: `${symbol} Limited` },
    timestamp: bars.map((bar) => bar.time),
    indicators: { quote: [{
      open: bars.map((bar) => bar.open), high: bars.map((bar) => bar.high),
      low: bars.map((bar) => bar.low), close: bars.map((bar) => bar.close),
      volume: bars.map((bar) => bar.volume),
    }] },
  };
}

function makeDaily(count, slope = 0.22, start = Date.UTC(2025, 0, 1) / 1000) {
  return Array.from({ length: count }, (_, index) => {
    const base = 100 + (index * slope) + (Math.sin(index / 8) * 1.15);
    const upDay = index % 5 !== 0;
    return {
      time: start + (index * 86_400), open: base - (upDay ? 0.45 : -0.25),
      high: base + 1.1, low: base - 1, close: base,
      volume: upDay ? 3_200_000 + ((index % 7) * 80_000) : 1_900_000 + ((index % 5) * 50_000),
    };
  });
}

function makeIntraday(count, start) {
  return Array.from({ length: count }, (_, index) => {
    const base = 150 + (index * 0.018) + (Math.sin(index / 11) * 0.4);
    return { time: start + (index * 900), open: base - 0.08, high: base + 0.25, low: base - 0.22, close: base, volume: 90_000 + ((index % 18) * 1_500) };
  });
}

function run(symbol = "TESTCO", daily = makeDaily(340), strategy = "swing") {
  const intraday = makeIntraday(420, daily.at(-2).time);
  const benchmark = makeDaily(340, 0.11);
  return analyzeCandidate({
    symbol,
    dailySeries: seriesFromBars(symbol, daily),
    intradaySeries: seriesFromBars(symbol, intraday),
    benchmarkDaily: benchmark,
    strategy,
    now: new Date((daily.at(-1).time + 86_400) * 1000),
  });
}

test("EMA and RSI calculations match known sequences", () => {
  assert.deepEqual(computeEma([1, 2, 3, 4, 5], 3), [null, null, 2, 3, 4]);
  assert.equal(computeRsi(Array.from({ length: 20 }, (_, index) => index + 1)), 100);
});

test("complete data produces a bounded family-classified candidate", () => {
  const result = run();
  assert.ok("readinessScore" in result, result.reason);
  assert.ok(result.readinessScore >= 0 && result.readinessScore <= 100);
  assert.ok(result.rankTier >= 1 && result.rankTier <= 3);
  assert.ok(result.families.length >= 10);
  assert.equal(result.methodologyVersion, "4.1.0-triple-bible");
  assert.equal(result.funnel.technicalTotal, 9);
  assert.ok(result.funnel.technicalPasses >= 7);
  assert.deepEqual(Object.keys(result.metrics.ema), ["5", "10", "20", "50", "100", "150", "200"]);
  assert.ok(result.topFamily.checks.every((rule) => ["pass", "fail", "unknown", "not_applicable"].includes(rule.status)));
  assert.ok(result.levels.positionRiskFormula.includes("allocation × stop distance"));
  assert.ok(!("scoreBreakdown" in result));
});

test("third-Bible funnel and Buyer Urgency remain auditable without cloning protected Alpha", () => {
  const result = run("URGENCY", makeDaily(340), "swing");
  assert.ok("readinessScore" in result, result.reason);
  const urgency = result.families.find((family) => family.id === "buyer_urgency");
  assert.ok(urgency);
  assert.equal(result.sharedChecks.filter((rule) => rule.id.startsWith("funnel_")).length, 9);
  assert.equal(urgency.checks.find((rule) => rule.id === "bu_exact_alpha").status, "unknown");
  assert.match(result.metrics.outperformanceProxyState, /proxy|unknown/);
  assert.ok(result.unavailable.some((item) => item.includes("Exact modified Alpha formula")));
});

test("setup-specific U/D thresholds are preserved instead of blended", () => {
  const result = run("THRESHOLDS", makeDaily(340), "swing");
  assert.ok("readinessScore" in result, result.reason);
  const breakout = result.families.find((family) => family.id === "swing_high_breakout");
  const pullback10 = result.families.find((family) => family.id === "pullback_10ema");
  const pullback20 = result.families.find((family) => family.id === "pullback_20ema");
  const momentum = result.families.find((family) => family.id === "momentum_rest");
  assert.equal(breakout.checks.find((rule) => rule.id === "ud_breakout").threshold, "≥1.25 canonical (illustrated funnel >1)");
  assert.equal(pullback10.checks.find((rule) => rule.id === "ud_10").threshold, "≥2x");
  assert.equal(pullback20.checks.find((rule) => rule.id === "ud_20").threshold, "≥1.2x");
  assert.equal(momentum.checks.find((rule) => rule.id === "momentum_ud").threshold, ">3x");
});

test("pullback EMA distance thresholds remain family-specific", () => {
  const result = run("DISTANCE", makeDaily(340), "positional");
  assert.ok("readinessScore" in result, result.reason);
  const pullback20 = result.families.find((family) => family.id === "pullback_20ema");
  const pullback50 = result.families.find((family) => family.id === "pullback_50ema");
  assert.equal(pullback20.checks.find((rule) => rule.id === "distance_20").threshold, "0.21% to 2% above EMA20");
  assert.equal(pullback50.checks.find((rule) => rule.id === "distance_50").threshold, "0.15% to 3% above EMA50");
});

test("DCR is calculated as close position within the daily range", () => {
  const daily = makeDaily(340);
  const close = daily.at(-1).close;
  daily.at(-1).low = close - 15;
  daily.at(-1).high = close + 5;
  daily.at(-1).open = close - 2;
  const result = run("DCRTEST", daily);
  assert.ok("readinessScore" in result, result.reason);
  assert.equal(result.metrics.dcr, 75);
  assert.ok(result.evidence.some((item) => item.includes("DCR = (close − low) / (high − low) × 100")));
});

test("proprietary and external fields remain unknown rather than fabricated failures", () => {
  const result = run("UNKNOWN", makeDaily(340));
  assert.ok("readinessScore" in result, result.reason);
  assert.ok(result.unavailable.some((item) => item.includes("proprietary Pro-Setups")));
  assert.ok(result.sharedChecks.some((rule) => rule.id === "shared_sector" && rule.status === "unknown"));
  assert.ok(result.families.flatMap((family) => family.checks).some((rule) => rule.id === "rs_rating" && rule.status === "unknown"));
  assert.ok(result.reasons.some((reason) => reason.includes("This is not an RS Rating")));
});

test("earnings gap family cannot qualify without verified event attribution", () => {
  const daily = makeDaily(340);
  const baseline = daily.slice(-50).reduce((sum, bar) => sum + bar.volume, 0) / 50;
  const preGap = daily.at(-3);
  const gap = daily.at(-2);
  gap.open = preGap.close * 1.06;
  gap.low = preGap.close * 1.055;
  gap.high = preGap.close * 1.12;
  gap.close = preGap.close * 1.115;
  gap.volume = baseline * 3;
  daily.at(-1).open = gap.close * 0.995;
  daily.at(-1).low = gap.low * 1.01;
  daily.at(-1).high = gap.high * 0.995;
  daily.at(-1).close = gap.close * 1.002;
  daily.at(-1).volume = baseline * 0.65;
  const result = run("PEGPROXY", daily, "positional");
  assert.ok("readinessScore" in result, result.reason);
  const peg = result.families.find((family) => family.id === "earnings_gap_pause");
  assert.equal(peg.checks.find((rule) => rule.id === "peg_earnings").status, "unknown");
  assert.equal(peg.status, "missing_evidence");
});

test("bad identity and incomplete history fail before family scoring", () => {
  const daily = makeDaily(340);
  const intraday = makeIntraday(420, daily.at(-2).time);
  const benchmark = makeDaily(340, 0.1);
  const mismatch = analyzeCandidate({ symbol: "TESTCO", dailySeries: seriesFromBars("OTHER", daily), intradaySeries: seriesFromBars("TESTCO", intraday), benchmarkDaily: benchmark, strategy: "swing", now: new Date((daily.at(-1).time + 86_400) * 1000) });
  assert.match(mismatch.reason, /identity mismatch/i);
  const short = makeDaily(40);
  const incomplete = analyzeCandidate({ symbol: "TESTCO", dailySeries: seriesFromBars("TESTCO", short), intradaySeries: seriesFromBars("TESTCO", intraday), benchmarkDaily: benchmark, strategy: "swing", now: new Date((short.at(-1).time + 86_400) * 1000) });
  assert.match(incomplete.reason, /at least 220/i);
});
