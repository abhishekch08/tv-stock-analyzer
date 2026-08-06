export type Strategy = "swing" | "positional";

export type Bar = {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
};

export type YahooSeries = {
  meta?: {
    symbol?: string;
    currency?: string;
    exchangeName?: string;
    fullExchangeName?: string;
    shortName?: string;
    longName?: string;
    regularMarketPrice?: number;
    marketState?: string;
  };
  timestamp?: number[];
  indicators?: {
    quote?: Array<{
      open?: Array<number | null>;
      high?: Array<number | null>;
      low?: Array<number | null>;
      close?: Array<number | null>;
      volume?: Array<number | null>;
    }>;
  };
};

export type RuleStatus = "pass" | "fail" | "unknown" | "not_applicable";
export type RulePhase = "structure" | "confirmation" | "execution" | "context";
export type RuleKind = "hard" | "trigger" | "support";
export type FamilyStatus = "qualified" | "watch" | "missing_evidence" | "rejected";

export type RuleCheck = {
  id: string;
  label: string;
  status: RuleStatus;
  phase: RulePhase;
  kind: RuleKind;
  observed: string;
  threshold: string;
  source: string;
  evidenceLevel: 1 | 2 | 3 | 4 | 5;
  weight: number;
};

export type SetupFamilyId =
  | "swing_high_breakout"
  | "pullback_10ema"
  | "pullback_20ema"
  | "pullback_50ema"
  | "momentum_rest"
  | "three_weeks_tight"
  | "high_tight_flag"
  | "ttm_squeeze"
  | "iv_pause"
  | "n_pattern"
  | "weekly_flag"
  | "fake_breakdown"
  | "reversal_50dema"
  | "support_bounce"
  | "end_pattern_squeeze_iv"
  | "earnings_gap_pause"
  | "buyer_urgency";

export type FamilyEvaluation = {
  id: SetupFamilyId;
  name: string;
  horizon: string;
  status: FamilyStatus;
  score: number;
  completeness: number;
  passedWeight: number;
  knownWeight: number;
  totalWeight: number;
  checks: RuleCheck[];
  summary: string;
  trigger: string;
  invalidation: string;
};

export type CandidateResult = {
  symbol: string;
  name?: string;
  strategy: Strategy;
  readinessScore: number;
  rankTier: number;
  classification: string;
  topFamily: FamilyEvaluation;
  families: FamilyEvaluation[];
  sharedChecks: RuleCheck[];
  funnel: {
    technicalPasses: number;
    technicalTotal: number;
    bucket: "actionable" | "extended_leader" | "emerging_leader" | "reject_cooldown";
    managementMa: "EMA10" | "EMA20" | "EMA50";
    reason: string;
  };
  asOf: string;
  price: number;
  changePct: number;
  metrics: {
    ema: Record<string, number | null>;
    weeklyEma: Record<string, number | null>;
    intradayEma: Record<string, number | null>;
    rsi14: number | null;
    weeklyRsi14: number | null;
    intradayRsi14: number | null;
    macdHistogram: number | null;
    weeklyMacdHistogram: number | null;
    intradayMacdHistogram: number | null;
    adx14: number | null;
    atrPct: number | null;
    dcr: number | null;
    upDownVolumeRatio21d: number | null;
    volumeRatio20d: number | null;
    volumeRatio50d: number | null;
    sessionVolumeRatio20d: number | null;
    relativeStrength20d: number | null;
    relativeStrength63d: number | null;
    outperformance21d: number | null;
    outperformance50d: number | null;
    outperformanceProxyState: string;
    averageTurnoverCrore20d: number | null;
    averageTurnoverCrore50d: number | null;
    percentBelow52WeekHigh: number | null;
    bollingerPctB: number | null;
    insideBarCount: number;
    weeklyInsideBarCount: number;
    demandGapCount63d: number;
    damageEvent: boolean;
    distance10EmaPct: number | null;
    distance20EmaPct: number | null;
    distance50EmaPct: number | null;
    emaSqueezeAtr: number | null;
    emaSqueezePercentile: number | null;
    emaSqueezeDuration: number;
    bollingerGapPct: number | null;
    ttmSqueeze: boolean | null;
    gmmaState: string;
    dailyTrendProxy: string;
    weeklyTrendProxy: string;
    stageProxy: string;
    lastIvProxyDate: string | null;
    lastIvProxyDaysAgo: number | null;
    ivProxyVolumeRatio: number | null;
    ivProxyDcr: number | null;
  };
  levels: {
    supports: number[];
    resistances: number[];
    entryGate: string;
    invalidation: string;
    positionRiskFormula: string;
  };
  reasons: string[];
  risks: string[];
  evidence: string[];
  unavailable: string[];
  methodologyVersion: string;
};

export type RejectedCandidate = { symbol: string; reason: string };

type AnalysisInput = {
  symbol: string;
  dailySeries: YahooSeries;
  intradaySeries: YahooSeries;
  benchmarkDaily: Bar[];
  strategy: Strategy;
  now?: Date;
};

type InternalCheck = RuleCheck & { value: boolean | null };

const EMA_PERIODS = [5, 10, 20, 50, 100, 150, 200];
const GMMA_SHORT = [3, 5, 8, 10, 12, 15];
const GMMA_LONG = [30, 35, 40, 45, 50, 60];
const PDF = "PDF Bible";
const MASTER = "Master Bible";
const OUTPERFORM = "OutperformX/Buyer Urgency KB";

const isNumber = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);
const round = (value: number, digits = 2) => {
  const scale = 10 ** digits;
  return Math.round(value * scale) / scale;
};
const average = (values: Array<number | null | undefined>) => {
  const clean = values.filter(isNumber);
  return clean.length ? clean.reduce((sum, value) => sum + value, 0) / clean.length : null;
};
const stdev = (values: number[]) => {
  if (!values.length) return null;
  const mean = average(values) as number;
  return Math.sqrt(values.reduce((sum, value) => sum + ((value - mean) ** 2), 0) / values.length);
};
const pct = (current: number, previous: number) => previous ? ((current / previous) - 1) * 100 : 0;
const isoDate = (time: number) => new Date(time * 1000).toISOString().slice(0, 10);
const dcr = (bar: Bar) => bar.high === bar.low ? 50 : ((bar.close - bar.low) / (bar.high - bar.low)) * 100;

export function barsFromYahoo(series: YahooSeries): Bar[] {
  const timestamps = series.timestamp ?? [];
  const quote = series.indicators?.quote?.[0];
  if (!quote) return [];
  return timestamps.flatMap((time, index) => {
    const open = quote.open?.[index];
    const high = quote.high?.[index];
    const low = quote.low?.[index];
    const close = quote.close?.[index];
    const volume = quote.volume?.[index] ?? 0;
    if (![open, high, low, close].every(isNumber)) return [];
    return [{ time, open: open as number, high: high as number, low: low as number, close: close as number, volume: isNumber(volume) ? volume : 0 }];
  });
}

export function completedDailyBarsFromYahoo(series: YahooSeries, now = new Date()) {
  return sessionCompletedBars(barsFromYahoo(series), series.meta, now);
}

export function computeEma(values: number[], period: number): Array<number | null> {
  const result: Array<number | null> = Array(values.length).fill(null);
  if (values.length < period) return result;
  result[period - 1] = values.slice(0, period).reduce((sum, value) => sum + value, 0) / period;
  const alpha = 2 / (period + 1);
  for (let index = period; index < values.length; index += 1) {
    result[index] = (values[index] * alpha) + ((result[index - 1] as number) * (1 - alpha));
  }
  return result;
}

export function computeRsi(values: number[], period = 14): number | null {
  if (values.length <= period) return null;
  let gain = 0;
  let loss = 0;
  for (let index = 1; index <= period; index += 1) {
    const change = values[index] - values[index - 1];
    gain += Math.max(change, 0);
    loss += Math.max(-change, 0);
  }
  gain /= period;
  loss /= period;
  let result = loss === 0 ? 100 : 100 - (100 / (1 + (gain / loss)));
  for (let index = period + 1; index < values.length; index += 1) {
    const change = values[index] - values[index - 1];
    gain = ((gain * (period - 1)) + Math.max(change, 0)) / period;
    loss = ((loss * (period - 1)) + Math.max(-change, 0)) / period;
    result = loss === 0 ? 100 : 100 - (100 / (1 + (gain / loss)));
  }
  return result;
}

function computeMacd(values: number[]) {
  if (values.length < 35) return null;
  const fast = computeEma(values, 12);
  const slow = computeEma(values, 26);
  const line = values.map((_, index) => isNumber(fast[index]) && isNumber(slow[index]) ? (fast[index] as number) - (slow[index] as number) : null);
  const clean = line.filter(isNumber);
  const signal = computeEma(clean, 9).at(-1);
  return isNumber(signal) ? (clean.at(-1) as number) - signal : null;
}

function atrSeries(bars: Bar[], period = 14) {
  const result: Array<number | null> = Array(bars.length).fill(null);
  if (bars.length <= period) return result;
  const tr = bars.map((bar, index) => index === 0 ? bar.high - bar.low : Math.max(
    bar.high - bar.low,
    Math.abs(bar.high - bars[index - 1].close),
    Math.abs(bar.low - bars[index - 1].close),
  ));
  let value = tr.slice(1, period + 1).reduce((sum, item) => sum + item, 0) / period;
  result[period] = value;
  for (let index = period + 1; index < bars.length; index += 1) {
    value = ((value * (period - 1)) + tr[index]) / period;
    result[index] = value;
  }
  return result;
}

function computeAdx(bars: Bar[], period = 14) {
  if (bars.length < 2 * period + 2) return null;
  const tr: number[] = [];
  const plusDm: number[] = [];
  const minusDm: number[] = [];
  for (let index = 1; index < bars.length; index += 1) {
    const up = bars[index].high - bars[index - 1].high;
    const down = bars[index - 1].low - bars[index].low;
    tr.push(Math.max(bars[index].high - bars[index].low, Math.abs(bars[index].high - bars[index - 1].close), Math.abs(bars[index].low - bars[index - 1].close)));
    plusDm.push(up > down && up > 0 ? up : 0);
    minusDm.push(down > up && down > 0 ? down : 0);
  }
  let smoothedTr = tr.slice(0, period).reduce((a, b) => a + b, 0);
  let plus = plusDm.slice(0, period).reduce((a, b) => a + b, 0);
  let minus = minusDm.slice(0, period).reduce((a, b) => a + b, 0);
  const dx: number[] = [];
  for (let index = period; index < tr.length; index += 1) {
    if (index > period) {
      smoothedTr = smoothedTr - (smoothedTr / period) + tr[index];
      plus = plus - (plus / period) + plusDm[index];
      minus = minus - (minus / period) + minusDm[index];
    }
    const plusDi = smoothedTr ? 100 * plus / smoothedTr : 0;
    const minusDi = smoothedTr ? 100 * minus / smoothedTr : 0;
    dx.push(plusDi + minusDi ? 100 * Math.abs(plusDi - minusDi) / (plusDi + minusDi) : 0);
  }
  if (dx.length < period) return null;
  let result = dx.slice(0, period).reduce((a, b) => a + b, 0) / period;
  for (let index = period; index < dx.length; index += 1) result = ((result * (period - 1)) + dx[index]) / period;
  return result;
}

function weeklyBars(daily: Bar[]) {
  const result: Array<Bar & { key: string }> = [];
  daily.forEach((bar) => {
    const date = new Date(bar.time * 1000);
    const mondayOffset = (date.getUTCDay() + 6) % 7;
    date.setUTCDate(date.getUTCDate() - mondayOffset);
    const key = date.toISOString().slice(0, 10);
    const current = result.at(-1);
    if (!current || current.key !== key) result.push({ ...bar, key });
    else {
      current.high = Math.max(current.high, bar.high);
      current.low = Math.min(current.low, bar.low);
      current.close = bar.close;
      current.volume += bar.volume;
      current.time = bar.time;
    }
  });
  return result.map((bar) => ({ time: bar.time, open: bar.open, high: bar.high, low: bar.low, close: bar.close, volume: bar.volume }));
}

function emaSnapshot(values: number[]) {
  return Object.fromEntries(EMA_PERIODS.map((period) => {
    const value = computeEma(values, period).at(-1);
    return [String(period), isNumber(value) ? round(value) : null];
  }));
}

function distancePct(price: number, reference: number | null) {
  return isNumber(reference) && reference !== 0 ? pct(price, reference) : null;
}

function upDownRatio(bars: Bar[], period = 21) {
  const sample = bars.slice(-(period + 1));
  if (sample.length < period + 1) return null;
  let up = 0;
  let down = 0;
  for (let index = 1; index < sample.length; index += 1) {
    if (sample[index].close > sample[index - 1].close) up += sample[index].volume;
    else if (sample[index].close < sample[index - 1].close) down += sample[index].volume;
  }
  return down ? up / down : up ? 99 : null;
}

function sessionVolumeRatio(intraday: Bar[]) {
  if (!intraday.length) return null;
  const formatter = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" });
  const sessions = new Map<string, number>();
  intraday.forEach((bar) => {
    const key = formatter.format(new Date(bar.time * 1000));
    sessions.set(key, (sessions.get(key) ?? 0) + bar.volume);
  });
  const totals = [...sessions.values()];
  const baseline = average(totals.slice(-21, -1));
  return isNumber(baseline) && baseline > 0 ? (totals.at(-1) as number) / baseline : null;
}

function trendProxy(bars: Bar[]) {
  if (bars.length < 60) return "unknown";
  const closes = bars.map((bar) => bar.close);
  const ema10 = computeEma(closes, 10);
  const ema20 = computeEma(closes, 20);
  const ema50 = computeEma(closes, 50);
  const current10 = ema10.at(-1);
  const current20 = ema20.at(-1);
  const current50 = ema50.at(-1);
  const prior50 = ema50.at(-11);
  if (![current10, current20, current50, prior50].every(isNumber)) return "unknown";
  if (closes.at(-1)! > current10! && current10! > current20! && current20! > current50! && current50! > prior50!) return "green";
  if (closes.at(-1)! < current50! && current50! < prior50!) return "red";
  return "yellow";
}

function squeezeStats(bars: Bar[], atr: Array<number | null>) {
  const closes = bars.map((bar) => bar.close);
  const periods = [5, 10, 20, 50];
  const emas = Object.fromEntries(periods.map((period) => [period, computeEma(closes, period)]));
  const spreads: number[] = [];
  for (let index = Math.max(50, bars.length - 126); index < bars.length; index += 1) {
    const values = periods.map((period) => emas[period][index]).filter(isNumber);
    if (values.length === periods.length && isNumber(atr[index]) && atr[index]! > 0) spreads.push((Math.max(...values) - Math.min(...values)) / atr[index]!);
  }
  const current = spreads.at(-1) ?? null;
  if (!isNumber(current)) return { spreadAtr: null, percentile: null, duration: 0 };
  const percentile = 100 * spreads.filter((value) => value <= current).length / spreads.length;
  let duration = 0;
  for (let index = spreads.length - 1; index >= 0 && spreads[index] <= 0.8; index -= 1) duration += 1;
  return { spreadAtr: current, percentile, duration };
}

function ttmStats(bars: Bar[], atr: Array<number | null>) {
  const closes = bars.map((bar) => bar.close);
  if (closes.length < 21) return { active: null, gapPct: null, percentB: null };
  const sample = closes.slice(-20);
  const mean = average(sample) as number;
  const deviation = stdev(sample) as number;
  const ema20 = computeEma(closes, 20).at(-1);
  const currentAtr = atr.at(-1);
  if (!isNumber(ema20) || !isNumber(currentAtr)) return { active: null, gapPct: null, percentB: null };
  const bbUpper = mean + (2 * deviation);
  const bbLower = mean - (2 * deviation);
  const kcUpper = ema20 + (1.5 * currentAtr);
  const kcLower = ema20 - (1.5 * currentAtr);
  return {
    active: bbUpper <= kcUpper && bbLower >= kcLower,
    gapPct: mean ? 100 * (bbUpper - bbLower) / mean : null,
    percentB: bbUpper === bbLower ? null : 100 * (closes.at(-1)! - bbLower) / (bbUpper - bbLower),
  };
}

function gmmaState(closes: number[]) {
  if (closes.length < 61) return "unknown";
  const short = GMMA_SHORT.map((period) => computeEma(closes, period).at(-1)).filter(isNumber);
  const long = GMMA_LONG.map((period) => computeEma(closes, period).at(-1)).filter(isNumber);
  if (short.length !== GMMA_SHORT.length || long.length !== GMMA_LONG.length) return "unknown";
  const shortAbove = Math.min(...short) > Math.max(...long);
  const shortSpread = (Math.max(...short) - Math.min(...short)) / (average(short) as number);
  const longSpread = (Math.max(...long) - Math.min(...long)) / (average(long) as number);
  if (shortAbove && shortSpread < longSpread * 0.65) return "constructive short-cloud compression above long cloud";
  if (shortAbove) return "blue-over-red uptrend proxy";
  if (Math.max(...short) > Math.min(...long)) return "cloud crossover / transition";
  return "short cloud below long cloud";
}

function relativeStrength(stock: Bar[], benchmark: Bar[], period: number) {
  if (stock.length <= period || benchmark.length <= period) return null;
  return pct(stock.at(-1)!.close, stock.at(-(period + 1))!.close) - pct(benchmark.at(-1)!.close, benchmark.at(-(period + 1))!.close);
}

function outperformanceProxyState(stock: Bar[], benchmark: Bar[]) {
  if (stock.length < 85 || benchmark.length < 85) return "unknown";
  const samples: number[] = [];
  for (let offset = 0; offset < 42; offset += 1) {
    const stockEnd = stock.length - 1 - offset;
    const benchmarkEnd = benchmark.length - 1 - offset;
    if (stockEnd < 21 || benchmarkEnd < 21) break;
    samples.unshift(
      pct(stock[stockEnd].close, stock[stockEnd - 21].close)
      - pct(benchmark[benchmarkEnd].close, benchmark[benchmarkEnd - 21].close),
    );
  }
  if (samples.length < 20) return "unknown";
  const current21 = samples.at(-1)!;
  const current50 = relativeStrength(stock, benchmark, 50);
  let signChanges = 0;
  for (let index = 1; index < samples.length; index += 1) {
    if ((samples[index] >= 0) !== (samples[index - 1] >= 0)) signChanges += 1;
  }
  const positiveShare = samples.filter((value) => value > 0).length / samples.length;
  const recentNegative = samples.slice(-10, -2).some((value) => value < 0);
  if (signChanges >= 5) return "choppy proxy";
  if (current21 > 0 && isNumber(current50) && current50 > 0 && recentNegative) return "healthy-reset/reclaim proxy";
  if (current21 > 0 && isNumber(current50) && current50 > 0 && positiveShare >= 0.65) return "linear-leader proxy";
  if (current21 > 0 && (!isNumber(current50) || current50 <= 0)) return "early-emerging proxy";
  if (current21 <= 0 && isNumber(current50) && current50 > 0) return "short-term reset proxy";
  return "underperforming proxy";
}

function countInsideBars(bars: Bar[], lookback = 5) {
  const sample = bars.slice(-(lookback + 1));
  let count = 0;
  for (let index = 1; index < sample.length; index += 1) {
    if (sample[index].high <= sample[index - 1].high && sample[index].low >= sample[index - 1].low) count += 1;
  }
  return count;
}

function sessionCompletedBars(bars: Bar[], meta: YahooSeries["meta"], now: Date) {
  if (!bars.length) return bars;
  const state = meta?.marketState?.toUpperCase();
  const nowIst = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
  const lastIst = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(bars.at(-1)!.time * 1000));
  return state && state !== "CLOSED" && lastIst === nowIst ? bars.slice(0, -1) : bars;
}

function pivotLevels(bars: Bar[], current: number, atr: number) {
  const sample = bars.slice(-180);
  const highs: number[] = [];
  const lows: number[] = [];
  for (let index = 3; index < sample.length - 3; index += 1) {
    const neighbours = sample.slice(index - 3, index + 4);
    if (neighbours.every((bar, offset) => offset === 3 || bar.high < sample[index].high)) highs.push(sample[index].high);
    if (neighbours.every((bar, offset) => offset === 3 || bar.low > sample[index].low)) lows.push(sample[index].low);
  }
  const tolerance = Math.max(current * 0.008, atr * 0.3);
  const cluster = (values: number[]) => {
    const groups: number[][] = [];
    values.sort((a, b) => a - b).forEach((value) => {
      const group = groups.find((items) => Math.abs((average(items) as number) - value) <= tolerance);
      if (group) group.push(value); else groups.push([value]);
    });
    return groups.map((items) => average(items) as number);
  };
  return {
    supports: cluster(lows).filter((level) => level < current * 1.01).sort((a, b) => b - a).slice(0, 3),
    resistances: cluster(highs).filter((level) => level > current * 0.99).sort((a, b) => a - b).slice(0, 3),
  };
}

function check(
  id: string,
  label: string,
  value: boolean | null,
  observed: string,
  threshold: string,
  source: string,
  phase: RulePhase,
  kind: RuleKind,
  weight: number,
  evidenceLevel: 1 | 2 | 3 | 4 | 5 = 1,
): InternalCheck {
  return { id, label, value, status: value === null ? "unknown" : value ? "pass" : "fail", observed, threshold, source, phase, kind, weight, evidenceLevel };
}

function unavailableCheck(id: string, label: string, source: string, kind: RuleKind = "support", weight = 3): InternalCheck {
  return check(id, label, null, "Unavailable from reproducible OHLCV data", "Manual or licensed-data verification", source, "context", kind, weight, 2);
}

function evaluateFamily(
  id: SetupFamilyId,
  name: string,
  horizon: string,
  checks: InternalCheck[],
  trigger: string,
  invalidation: string,
): FamilyEvaluation {
  const totalWeight = checks.reduce((sum, item) => sum + item.weight, 0);
  const known = checks.filter((item) => item.status !== "unknown" && item.status !== "not_applicable");
  const knownWeight = known.reduce((sum, item) => sum + item.weight, 0);
  const passedWeight = known.filter((item) => item.status === "pass").reduce((sum, item) => sum + item.weight, 0);
  const hardFail = checks.some((item) => item.kind === "hard" && item.status === "fail");
  const hardUnknown = checks.some((item) => item.kind === "hard" && item.status === "unknown");
  const triggers = checks.filter((item) => item.kind === "trigger");
  const triggerPass = triggers.length > 0 && triggers.every((item) => item.status === "pass");
  const score = knownWeight ? Math.round(100 * passedWeight / knownWeight) : 0;
  const completeness = totalWeight ? Math.round(100 * knownWeight / totalWeight) : 0;
  const status: FamilyStatus = hardFail ? "rejected" : hardUnknown ? "missing_evidence" : triggerPass ? "qualified" : "watch";
  const failed = checks.filter((item) => item.status === "fail").map((item) => item.label);
  const unknown = checks.filter((item) => item.status === "unknown").map((item) => item.label);
  const summary = status === "qualified"
    ? `All structural and trigger rules passed; ${score}% of known rule weight matched.`
    : status === "watch"
      ? `Structure remains viable but the trigger is incomplete. Failed now: ${failed.slice(0, 2).join("; ") || "confirmation pending"}.`
      : status === "missing_evidence"
        ? `A required input is unavailable: ${unknown.slice(0, 2).join("; ")}.`
        : `Rejected by a structural prerequisite: ${failed.slice(0, 2).join("; ")}.`;
  return { id, name, horizon, status, score, completeness, passedWeight, knownWeight, totalWeight, checks, summary, trigger, invalidation };
}

function latestIvProxy(bars: Bar[]) {
  for (let index = bars.length - 1; index >= Math.max(50, bars.length - 40); index -= 1) {
    const baseline = average(bars.slice(index - 50, index).map((bar) => bar.volume));
    if (!isNumber(baseline) || baseline <= 0) continue;
    const ratio = bars[index].volume / baseline;
    if (ratio >= 1.5 && dcr(bars[index]) >= 60 && pct(bars[index].close, bars[index].open) >= 1) {
      return { index, bar: bars[index], ratio, daysAgo: bars.length - 1 - index };
    }
  }
  return null;
}

function makeFamilies(context: {
  strategy: Strategy;
  daily: Bar[];
  weekly: Bar[];
  intraday: Bar[];
  benchmark: Bar[];
  ema: Record<string, number | null>;
  weeklyEma: Record<string, number | null>;
  intradayEma: Record<string, number | null>;
  atr: number;
  squeeze: { spreadAtr: number | null; percentile: number | null; duration: number };
  ttm: { active: boolean | null; gapPct: number | null };
  dailyTrend: string;
  weeklyTrend: string;
  marketGate: boolean | null;
  stage2: boolean;
  rising20: boolean;
  rising50: boolean;
  newRising50: boolean;
  ud: number | null;
  volume20: number | null;
  volume50: number | null;
  rs20: number | null;
  rs63: number | null;
  iv: ReturnType<typeof latestIvProxy>;
}) {
  const { daily, weekly, ema, intradayEma, strategy } = context;
  const last = daily.at(-1)!;
  const previous = daily.at(-2)!;
  const lastClose = last.close;
  const dist10 = distancePct(lastClose, ema["10"]);
  const dist20 = distancePct(lastClose, ema["20"]);
  const dist50 = distancePct(lastClose, ema["50"]);
  const prior20High = Math.max(...daily.slice(-21, -1).map((bar) => bar.high));
  const prior10High = Math.max(...daily.slice(-11, -1).map((bar) => bar.high));
  const prior3High = Math.max(...daily.slice(-4, -1).map((bar) => bar.high));
  const closeStrength = dcr(last);
  const dayGain = pct(last.close, previous.close);
  const bullishReversal = last.close > last.open && closeStrength >= 60;
  const threeDay = daily.slice(-3);
  const threeDayRange = 100 * (Math.max(...threeDay.map((bar) => bar.high)) - Math.min(...threeDay.map((bar) => bar.low))) / lastClose;
  const oneMonthChange = pct(lastClose, daily.at(-22)!.close);
  const threeWeek = daily.slice(-15);
  const threeWeekRange = 100 * (Math.max(...threeWeek.map((bar) => bar.high)) - Math.min(...threeWeek.map((bar) => bar.low))) / Math.min(...threeWeek.map((bar) => bar.low));
  const avgRecentVolume = average(daily.slice(-5).map((bar) => bar.volume));
  const avgPriorVolume = average(daily.slice(-25, -5).map((bar) => bar.volume));
  const dryVolume = isNumber(avgRecentVolume) && isNumber(avgPriorVolume) ? avgRecentVolume / avgPriorVolume : null;
  const marketObserved = context.marketGate === null ? "Benchmark unavailable" : context.marketGate ? "Nifty 500 proxy gate constructive" : "Nifty 500 proxy gate not constructive";
  const stageObserved = `${context.dailyTrend} daily / ${context.weeklyTrend} weekly; EMA50 ${context.rising50 ? "rising" : "not rising"}`;
  const iv = context.iv;
  const ivHold = iv ? last.close >= ((iv.bar.high + iv.bar.low) / 2) : null;
  const ivPause = iv ? iv.daysAgo >= 2 && iv.daysAgo <= 15 : false;
  const intradayConfirm = isNumber(intradayEma["20"]) && context.intraday.length > 0 ? context.intraday.at(-1)!.close > intradayEma["20"]! : null;

  const market = () => check("market_gate", "Nifty 500 long-regime gate", context.marketGate, marketObserved, "EMA10 > rising EMA20 and EMA50 rising", `${PDF} §2.2; ${MASTER} §4`, "context", "hard", 8);
  const stage = () => check("stage2", "Stage 2 / trend alignment", context.stage2, stageObserved, "Rising EMA50 with constructive daily and weekly trend", `${PDF} §§2.1–2.3; ${MASTER} §7.1`, "structure", "hard", 10);
  const rising50 = () => check("rising50", "Rising EMA50", context.rising50, `EMA50 ${context.rising50 ? "is" : "is not"} above its 10-session-ago value`, "Rising", `${PDF} §2.3`, "structure", "hard", 9);
  const intraday = () => check("intraday_confirm", "15-minute confirmation", intradayConfirm, intradayConfirm === null ? "15-minute EMA20 unavailable" : `Latest 15-minute close ${intradayConfirm ? "above" : "below"} EMA20`, "Close/reclaim above 15-minute EMA20", `${MASTER} §§8, 11.3`, "execution", "support", 4, 2);
  const exactRsUnknown = () => unavailableCheck("rs_rating", "Full-universe proprietary RS Rating", `${PDF} §§4.5, 5.2`, "support", 4);

  const breakout = evaluateFamily("swing_high_breakout", "Swing-high / pivot breakout", "1–10 sessions", [
    market(), stage(), rising50(),
    check("extension50", "Distance above EMA50", isNumber(dist50) ? dist50 <= 10 : null, isNumber(dist50) ? `${round(dist50, 2)}%` : "Unknown", "No more than 10% above EMA50", `${PDF} §5.2`, "structure", "hard", 7),
    check("ud_breakout", "21-day U/D volume ratio", isNumber(context.ud) ? context.ud >= 1.25 : null, isNumber(context.ud) ? `${round(context.ud, 2)}x` : "Unknown", "≥1.25 canonical (illustrated funnel >1)", `${PDF} §§4.4, 5.2, 15`, "confirmation", "hard", 8),
    check("tight_range", "Tight pre-breakout range", threeDayRange <= 6, `${round(threeDayRange, 2)}% over 3 days`, "Controlled/tight range", `${PDF} §5.2; ${MASTER} §§7.3, 8.6`, "structure", "support", 5, 2),
    check("pivot_break", "Buffered pivot breakout", last.close > prior20High * 1.001, `Close ${round(last.close)} vs prior-20d high ${round(prior20High)}`, "Close above pivot with buffer", `${PDF} §5; ${MASTER} §§3.6, 8`, "confirmation", "trigger", 10),
    check("breakout_volume", "Breakout participation", isNumber(context.volume20) ? context.volume20 >= 1.25 : null, isNumber(context.volume20) ? `${round(context.volume20, 2)}x 20-day volume` : "Unknown", "≥1.25x reproducible volume proxy", `${PDF} §§4.4, 5; ${MASTER} §§3.2–3.3`, "confirmation", "trigger", 9),
    check("breakout_dcr", "Breakout DCR", closeStrength >= 60, `${round(closeStrength, 1)}%`, "Strong close; threshold interpreted by setup, ≥60% support", `${MASTER} §§3.1, 9, 17.1; ${PDF} §4.4`, "confirmation", "support", 5, 2),
    exactRsUnknown(), intraday(),
  ], `A completed close above ${round(prior20High)} with participation; next session must hold/reclaim the pivot without an uncontrolled gap.`, `Setup invalidates on a close back below the pivot/base support; position risk = allocation × stop distance.`);

  const pullback = (period: 10 | 20 | 50) => {
    const distance = period === 10 ? dist10 : period === 20 ? dist20 : dist50;
    const minDistance = period === 10 ? 0 : period === 20 ? 0.21 : 0.15;
    const maxDistance = period === 10 ? 1 : period === 20 ? 2 : 3;
    const udMinimum = period === 10 ? 2 : period === 20 ? 1.2 : null;
    const priceAbove50 = period === 10 ? 3.13 : period === 20 ? 3 : null;
    return evaluateFamily(`pullback_${period}ema` as SetupFamilyId, `${period}-EMA pullback`, period === 50 ? "1–8 weeks" : "1–10 sessions", [
      market(), stage(), rising50(),
      check(`ema10_20_${period}`, "EMA10 above rising EMA20", isNumber(ema["10"]) && isNumber(ema["20"]) ? ema["10"]! > ema["20"]! && context.rising20 : null, `EMA10 ${round(ema["10"] ?? 0)} / EMA20 ${round(ema["20"] ?? 0)}`, "EMA10 > rising EMA20", `${PDF} §§7.2–7.3`, "structure", "hard", 8),
      check(`distance_${period}`, `Distance from EMA${period}`, isNumber(distance) ? distance >= minDistance && distance <= maxDistance : null, isNumber(distance) ? `${round(distance, 2)}%` : "Unknown", `${minDistance}% to ${maxDistance}% above EMA${period}`, `${PDF} §7.3`, "structure", "hard", 10),
      check(`ud_${period}`, "21-day U/D volume ratio", udMinimum === null ? null : isNumber(context.ud) ? context.ud >= udMinimum : null, isNumber(context.ud) ? `${round(context.ud, 2)}x` : "Unknown", udMinimum === null ? "No fixed 50-EMA threshold stated" : `≥${udMinimum}x`, `${PDF} §§4.4, 7.3, 15`, "confirmation", udMinimum === null ? "support" : "hard", 8),
      check(`extension_${period}`, "Price buffer above EMA50", priceAbove50 === null ? true : isNumber(dist50) ? dist50 >= priceAbove50 : null, isNumber(dist50) ? `${round(dist50, 2)}%` : "Unknown", priceAbove50 === null ? "Not required for 50-EMA pullback" : `≥${priceAbove50}%`, `${PDF} §7.3`, "structure", "hard", 6),
      check(`volume_dry_${period}`, "Pullback volume contraction", isNumber(dryVolume) ? dryVolume <= 0.9 : null, isNumber(dryVolume) ? `${round(dryVolume, 2)}x prior volume` : "Unknown", "Volume should contract on the pullback", `${PDF} §§7.1, 7.5; ${MASTER} §9.2`, "confirmation", "support", 6, 2),
      check(`reversal_${period}`, "Reversal candle trigger", bullishReversal, `DCR ${round(closeStrength, 1)}%; ${last.close > last.open ? "bullish" : "bearish"} body`, "Bullish reversal/hold at EMA zone", `${PDF} §§7.1–7.4; ${MASTER} §8.1`, "confirmation", "trigger", 10),
      intraday(), exactRsUnknown(),
    ], `Enter only after a completed reversal/hold at EMA${period}; do not buy a falling candle merely because it touched the average.`, `Close below the pullback swing low or loss of the rising EMA${period} structure.`);
  };

  const momentumRest = evaluateFamily("momentum_rest", "Strong momentum resting for a pause", "1–10 sessions", [
    market(), stage(), rising50(),
    check("momentum_basic", "Basic momentum structure", isNumber(ema["10"]) && isNumber(ema["20"]) ? ema["10"]! > ema["20"]! && context.rising20 && last.close > ema["20"]! : null, `EMA10 ${round(ema["10"] ?? 0)} / EMA20 ${round(ema["20"] ?? 0)}`, "EMA10 > rising EMA20; price > EMA20", `${PDF} §8.2`, "structure", "hard", 9),
    check("momentum_extension", "Strong momentum distance from EMA50", isNumber(dist50) ? dist50 >= 10 : null, isNumber(dist50) ? `${round(dist50, 2)}%` : "Unknown", "≥10% above rising EMA50", `${PDF} §8.2`, "structure", "hard", 9),
    check("momentum_impulse", "Prior impulse", oneMonthChange > 20 || threeWeekRange > 30, `1-month ${round(oneMonthChange, 1)}%; 3-week range ${round(threeWeekRange, 1)}%`, "1-month >20% OR 3-week range >30%", `${PDF} §8.2`, "structure", "hard", 10),
    check("momentum_ud", "21-day U/D volume ratio", isNumber(context.ud) ? context.ud > 3 : null, isNumber(context.ud) ? `${round(context.ud, 2)}x` : "Unknown", ">3x", `${PDF} §§4.4, 8.2`, "confirmation", "hard", 9),
    check("momentum_pause", "Resting-pause compression", (isNumber(dist10) && Math.abs(dist10) <= 3) || threeDayRange < 3, `Distance EMA10 ${round(dist10 ?? 0, 2)}%; 3-day range ${round(threeDayRange, 2)}%`, "Within 3% of EMA10 OR 3-day H-L <3%", `${PDF} §8.2`, "structure", "hard", 10),
    unavailableCheck("momentum_rs90", "Full-universe one-month RS Rating >90", `${PDF} §8.2`, "support", 5),
    check("momentum_trigger", "Pause breakout trigger", last.close > prior3High && closeStrength >= 60, `Close ${round(last.close)} / prior-3d high ${round(prior3High)} / DCR ${round(closeStrength, 1)}%`, "Break pause high with a strong close", `${PDF} §§8.1–8.3; ${MASTER} §§8.5–8.6`, "confirmation", "trigger", 10),
    intraday(),
  ], `Buy only the controlled pause breakout above ${round(prior3High)}; the pause, not the already-extended impulse, is the entry location.`, "Close below the pause low or decisive loss of the moving average that defined the setup.");

  const lastThreeWeeks = weekly.slice(-3);
  const weeklyCloses = lastThreeWeeks.map((bar) => bar.close);
  const weeklyTightPct = weeklyCloses.length === 3 ? 100 * (Math.max(...weeklyCloses) - Math.min(...weeklyCloses)) / Math.min(...weeklyCloses) : null;
  const weeklyRangePct = lastThreeWeeks.length === 3 ? 100 * (Math.max(...lastThreeWeeks.map((bar) => bar.high)) - Math.min(...lastThreeWeeks.map((bar) => bar.low))) / last.close : null;
  const weeklyVolumeContract = weekly.length >= 6 ? (average(weekly.slice(-3).map((bar) => bar.volume)) as number) < (average(weekly.slice(-6, -3).map((bar) => bar.volume)) as number) : null;
  const priorWinner = weekly.length >= 9 ? pct(weekly.at(-4)!.close, weekly.at(-9)!.close) >= 15 : null;
  const threeWeeksTight = evaluateFamily("three_weeks_tight", "Three Weeks Tight Close (3WTC)", "Add-on / 2–8 weeks", [
    market(), stage(), rising50(),
    check("3wtc_prior", "Existing post-breakout winner", priorWinner, priorWinner === null ? "Insufficient weekly context" : priorWinner ? "Prior five-week gain ≥15% proxy" : "No clear prior winner", "Continuation/add-on after a prior breakout winner", `${PDF} §6.1`, "context", "hard", 8, 2),
    check("3wtc_closes", "Three weekly closes tight", isNumber(weeklyTightPct) ? weeklyTightPct <= 1.5 : null, isNumber(weeklyTightPct) ? `${round(weeklyTightPct, 2)}%` : "Unknown", "≤1.5%", `${PDF} §6.1`, "structure", "hard", 12),
    check("3wtc_range", "Narrow full three-week range", isNumber(weeklyRangePct) ? weeklyRangePct <= 8 : null, isNumber(weeklyRangePct) ? `${round(weeklyRangePct, 2)}%` : "Unknown", "Narrow; 8% transparent implementation ceiling", `${PDF} §6.1`, "structure", "support", 6, 5),
    check("3wtc_volume", "Weekly volume contraction", weeklyVolumeContract, weeklyVolumeContract === null ? "Unknown" : weeklyVolumeContract ? "Contracting" : "Not contracting", "Contracting volume", `${PDF} §6.1`, "confirmation", "hard", 9),
    check("3wtc_trigger", "Range-break add-on", last.close > Math.max(...lastThreeWeeks.slice(0, -1).map((bar) => bar.high)), `Close ${round(last.close)}`, "Break the tight three-week range", `${PDF} §6.1`, "confirmation", "trigger", 10),
    intraday(),
  ], "Add only after the tight three-week range breaks; use a smaller add-on size.", `Stop at the tight-range low near ${round(Math.min(...lastThreeWeeks.map((bar) => bar.low)))}.`);

  const sixty = daily.slice(-60);
  const sixtyLow = Math.min(...sixty.map((bar) => bar.low));
  const sixtyHigh = Math.max(...sixty.map((bar) => bar.high));
  const sixtyRangeGain = pct(sixtyHigh, sixtyLow);
  const flag = daily.slice(-25);
  const flagHigh = Math.max(...flag.map((bar) => bar.high));
  const flagLow = Math.min(...flag.map((bar) => bar.low));
  const flagCorrection = 100 * (flagHigh - flagLow) / flagHigh;
  const highTightFlag = evaluateFamily("high_tight_flag", "High Tight Flag / Powerplay", "2–8 weeks", [
    market(), stage(),
    check("htf_pole", "Explosive pole", sixtyRangeGain >= 100, `${round(sixtyRangeGain, 1)}% 60-session low-to-high`, "≥100% in 4–8 weeks (80% scan is only a funnel)", `${PDF} §6.2`, "structure", "hard", 13),
    check("htf_flag_depth", "Flag correction", flagCorrection >= 10 && flagCorrection <= 25, `${round(flagCorrection, 1)}%`, "10–25%", `${PDF} §6.2`, "structure", "hard", 10),
    check("htf_flag_time", "Flag duration", true, "25-session transparent window", "3–6 weeks", `${PDF} §6.2`, "structure", "support", 4, 5),
    check("htf_volume", "Flag volume contraction", isNumber(dryVolume) ? dryVolume < 1 : null, isNumber(dryVolume) ? `${round(dryVolume, 2)}x` : "Unknown", "Lower volume after the pole", `${PDF} §6.2`, "confirmation", "hard", 8),
    check("htf_hold", "Holds EMA10/20", isNumber(dist20) ? dist20 >= -1 : null, isNumber(dist20) ? `${round(dist20, 2)}% from EMA20` : "Unknown", "Mostly hold EMA10/20", `${PDF} §6.2`, "structure", "hard", 7),
    check("htf_trigger", "Flag breakout", last.close > Math.max(...flag.slice(0, -1).map((bar) => bar.high)), `Close ${round(last.close)} / flag high ${round(flagHigh)}`, "Break flag high", `${PDF} §6.2`, "confirmation", "trigger", 10),
  ], `Break above the flag high ${round(flagHigh)} with renewed participation.`, `Close below the flag low ${round(flagLow)} or loss of the supporting EMA.`);

  const ttm = evaluateFamily("ttm_squeeze", "TTM Squeeze release", "1–10 sessions", [
    market(), stage(), rising50(),
    check("ttm_active", "Bollinger bands inside Keltner channel", context.ttm.active, context.ttm.active === null ? "Unknown" : context.ttm.active ? "Standard squeeze active" : "Not active", "Squeeze active", `${PDF} §6.4`, "structure", "hard", 11),
    check("ttm_gap", "Bollinger gap", isNumber(context.ttm.gapPct) ? context.ttm.gapPct <= 13 : null, isNumber(context.ttm.gapPct) ? `${round(context.ttm.gapPct, 2)}%` : "Unknown", "About ≤12–13% for swing", `${PDF} §6.4`, "structure", "hard", 8),
    check("ttm_release", "Price release", last.close > prior10High && dayGain > 0, `Close ${round(last.close)} / prior-10d high ${round(prior10High)}`, "Break contraction high; do not use squeeze alone", `${PDF} §6.4`, "confirmation", "trigger", 11),
    check("ttm_volume", "Release participation", isNumber(context.volume20) ? context.volume20 >= 1.2 : null, isNumber(context.volume20) ? `${round(context.volume20, 2)}x` : "Unknown", "Expansion versus 20-day baseline", `${MASTER} §§3.2, 9.2`, "confirmation", "support", 6, 2),
    intraday(),
  ], `Wait for release above ${round(prior10High)}; squeeze alone is direction-neutral.`, "Close back inside the contraction or below its structural low.");

  const ivPauseMove = evaluateFamily("iv_pause", "Institutional-volume proxy pause", "1–10 sessions", [
    market(), rising50(),
    check("iv_present", "Fresh abnormal-volume event", iv !== null, iv ? `${round(iv.ratio, 2)}x volume on ${isoDate(iv.bar.time)}` : "No qualifying proxy in 40 sessions", "Fresh IV event; implemented as transparent abnormal-volume proxy", `${MASTER} §§3.2, 8.5; ${PDF} §4.4`, "context", "hard", 10, 2),
    check("iv_pause_window", "Pause after IV", ivPause, iv ? `${iv.daysAgo} sessions after proxy IV` : "No IV proxy", "2–15-session pause", `${MASTER} §8.5 and L32`, "structure", "hard", 8, 2),
    check("iv_hold", "Holds IV support", ivHold, iv ? `Close ${round(last.close)} vs IV midpoint ${round((iv.bar.high + iv.bar.low) / 2)}` : "Unknown", "Hold IV candle support/midpoint", `${MASTER} §§3.6, 8.5`, "structure", "hard", 8, 2),
    check("iv_dcr", "IV-day DCR quality", iv ? dcr(iv.bar) >= 70 : null, iv ? `${round(dcr(iv.bar), 1)}%` : "Unknown", "≥70% preferred; 70–79 conflict preserved", `${MASTER} §§17.1 and L33`, "confirmation", "support", 5, 2),
    check("iv_dry", "Pause volume dries up", isNumber(dryVolume) ? dryVolume <= 0.8 : null, isNumber(dryVolume) ? `${round(dryVolume, 2)}x` : "Unknown", "Controlled lower volume", `${MASTER} §§8.5, 9.2`, "confirmation", "hard", 7, 2),
    check("iv_move", "Pause-move trigger", last.close > prior3High && closeStrength >= 60, `Close ${round(last.close)} / prior-3d high ${round(prior3High)}`, "Break pause high with strong DCR", `${MASTER} §§8.5–8.6`, "confirmation", "trigger", 10, 2),
    unavailableCheck("iv_identity", "Actual institutional participant identity", `${MASTER} §§3.2, 17.2`, "support", 3), intraday(),
  ], `Act only on the pause breakout above ${round(prior3High)}; abnormal volume is a participation proxy, not participant identification.`, iv ? `Close below IV support ${round(iv.bar.low)}.` : "Below the pause low / invalidated abnormal-volume structure.");

  const recent = daily.slice(-30);
  const impulseStart = Math.min(...recent.slice(0, 12).map((bar) => bar.low));
  const impulseHigh = Math.max(...recent.slice(5, 20).map((bar) => bar.high));
  const pullbackLow = Math.min(...recent.slice(15).map((bar) => bar.low));
  const impulsePct = pct(impulseHigh, impulseStart);
  const retracePct = impulseHigh > impulseStart ? 100 * (impulseHigh - pullbackLow) / (impulseHigh - impulseStart) : 100;
  const higherLow = pullbackLow > impulseStart;
  const nPattern = evaluateFamily("n_pattern", "N-pattern continuation", "1–10 sessions", [
    market(), rising50(),
    check("n_impulse", "First leg up", impulsePct >= 10, `${round(impulsePct, 1)}%`, "Clear prior expansion leg", `${MASTER} §8.3`, "structure", "hard", 9, 2),
    check("n_pullback", "Controlled higher-low pullback", higherLow && retracePct <= 65, `Retracement ${round(retracePct, 1)}%; ${higherLow ? "higher" : "lower"} low`, "Higher low; controlled retracement", `${MASTER} §8.3`, "structure", "hard", 10, 2),
    check("n_volume", "Pullback volume contraction", isNumber(dryVolume) ? dryVolume < 1 : null, isNumber(dryVolume) ? `${round(dryVolume, 2)}x` : "Unknown", "Supply contracts on the pullback", `${MASTER} §§8.3, 9.2`, "confirmation", "support", 6, 2),
    check("n_break", "Second leg trigger", last.close > impulseHigh, `Close ${round(last.close)} / first-leg high ${round(impulseHigh)}`, "Break first-leg high", `${MASTER} §8.3`, "confirmation", "trigger", 11, 2),
    intraday(),
  ], `Second-leg entry only above ${round(impulseHigh)} after the higher low is established.`, `Close below the pullback low ${round(pullbackLow)}.`);

  const lastFiveWeeks = weekly.slice(-5);
  const priorEightWeeks = weekly.slice(-13, -5);
  const weeklyImpulse = priorEightWeeks.length ? pct(Math.max(...priorEightWeeks.map((bar) => bar.high)), Math.min(...priorEightWeeks.map((bar) => bar.low))) : 0;
  const weeklyFlagHigh = Math.max(...lastFiveWeeks.map((bar) => bar.high));
  const weeklyFlagLow = Math.min(...lastFiveWeeks.map((bar) => bar.low));
  const weeklyFlagDepth = 100 * (weeklyFlagHigh - weeklyFlagLow) / weeklyFlagHigh;
  const weeklyFlag = evaluateFamily("weekly_flag", "Weekly momentum flag", "2–8 weeks", [
    market(), stage(),
    check("wf_impulse", "Weekly momentum leg", weeklyImpulse >= 20, `${round(weeklyImpulse, 1)}%`, "Clear momentum leg before pause", `${MASTER} §8.4 and L35`, "structure", "hard", 10, 2),
    check("wf_pause", "Controlled weekly pause", weeklyFlagDepth <= 20, `${round(weeklyFlagDepth, 1)}% depth`, "Shallow/controlled pause", `${MASTER} §8.4 and L35`, "structure", "hard", 9, 2),
    check("wf_volume", "Weekly supply contraction", weeklyVolumeContract, weeklyVolumeContract === null ? "Unknown" : weeklyVolumeContract ? "Contracting" : "Not contracting", "Volume contracts through pause", `${MASTER} §§8.4, 9.2`, "confirmation", "support", 7, 2),
    check("wf_dcr", "Latest close quality", closeStrength >= 60, `${round(closeStrength, 1)}% DCR`, "Prefer repeated strong closes; ~60–70% contextual", `${MASTER} §§17.1 and L35`, "confirmation", "support", 5, 2),
    check("wf_break", "Weekly flag breakout", last.close > Math.max(...lastFiveWeeks.slice(0, -1).map((bar) => bar.high)), `Close ${round(last.close)} / flag high ${round(weeklyFlagHigh)}`, "Break flag high", `${MASTER} §8.4`, "confirmation", "trigger", 10, 2),
  ], `Break the weekly flag high ${round(weeklyFlagHigh)} after a controlled pause.`, `Close below weekly flag low ${round(weeklyFlagLow)} or structural trend failure.`);

  let breakdownIndex = -1;
  for (let index = daily.length - 7; index < daily.length; index += 1) {
    if (index < 5) continue;
    const priorLow = Math.min(...daily.slice(index - 5, index).map((bar) => bar.low));
    if (daily[index].low < priorLow) { breakdownIndex = index; break; }
  }
  const breakdown = breakdownIndex >= 0 ? daily[breakdownIndex] : null;
  const reclaim = breakdown ? last.close > breakdown.high : false;
  const fakeBreakdown = evaluateFamily("fake_breakdown", "Fake breakdown / undercut reclaim", "1–10 sessions", [
    check("fb_uptrend", "Undercut occurs in an uptrend", context.rising50 && context.weeklyTrend !== "red", stageObserved, "Use undercuts only inside an uptrend", `${PDF} §§7.4, 9`, "context", "hard", 10),
    check("fb_break", "Recent five-day-low undercut", breakdown !== null, breakdown ? `${isoDate(breakdown.time)} undercut` : "None in latest seven sessions", "New five-day low", `${PDF} §9`, "structure", "hard", 10),
    check("fb_reclaim", "Reclaim breakdown-day high", reclaim, breakdown ? `Close ${round(last.close)} vs breakdown high ${round(breakdown.high)}` : "Unknown", "Within 7 days close above breakdown-day high", `${PDF} §9`, "confirmation", "trigger", 12),
    check("fb_dcr", "Reclaim DCR", closeStrength >= 70, `${round(closeStrength, 1)}%`, "High DCR", `${PDF} §9`, "confirmation", "support", 6),
    check("fb_volume", "Reclaim volume", isNumber(context.volume20) ? context.volume20 >= 1.2 : null, isNumber(context.volume20) ? `${round(context.volume20, 2)}x` : "Unknown", "High volume", `${PDF} §9`, "confirmation", "support", 6), intraday(),
  ], breakdown ? `Reclaim ${round(breakdown.high)} on a completed bar; no anticipatory buy while below it.` : "Wait for an undercut and completed reclaim.", breakdown ? `Close below the undercut low ${round(breakdown.low)}.` : "Below the eventual undercut low.");

  const recentBelow50 = daily.slice(-10, -1).some((bar) => isNumber(ema["50"]) && bar.low <= ema["50"]!);
  const reversal50 = evaluateFamily("reversal_50dema", "50-DEMA positional reversal", "2–8 weeks", [
    check("r50_context", "50-DEMA zone tested", recentBelow50, recentBelow50 ? "EMA50 tested in prior nine sessions" : "No recent test", "Entry/reversal near 50 DEMA", `${MASTER} §§3.5, 8.1`, "structure", "hard", 10, 2),
    check("r50_slope", "EMA50 rising or newly rising", context.rising50 || context.newRising50, context.rising50 ? "Rising" : context.newRising50 ? "Newly rising" : "Falling", "Rising/new-rising EMA50", `${MASTER} §§8.1, 8.2; ${PDF} §2.3`, "structure", "hard", 9, 2),
    check("r50_reclaim", "Close reclaims EMA50", isNumber(ema["50"]) ? last.close > ema["50"]! : null, `Close ${round(last.close)} / EMA50 ${round(ema["50"] ?? 0)}`, "Close above EMA50", `${MASTER} §8.1`, "confirmation", "trigger", 11, 2),
    check("r50_dcr", "Reversal DCR", closeStrength >= 70, `${round(closeStrength, 1)}%`, "Prefer strong closing range; threshold contextual", `${MASTER} §§3.1, 17.1`, "confirmation", "support", 6, 2),
    check("r50_volume", "Reversal participation", isNumber(context.volume20) ? context.volume20 >= 1.2 : null, isNumber(context.volume20) ? `${round(context.volume20, 2)}x` : "Unknown", "Price-volume confirmation", `${MASTER} §§8.1, 9.2`, "confirmation", "support", 6, 2), intraday(),
  ], `Enter only after EMA50 is reclaimed near ${round(ema["50"] ?? last.close)}; do not chase an already extended candle.`, `Close below the reversal low ${round(last.low)} or decisive EMA50 loss.`);

  const supportBounce = evaluateFamily("support_bounce", "Support-zone bounce", "1–10 sessions", [
    market(), rising50(),
    check("sb_near50", "Near rising EMA50 support", isNumber(dist50) ? dist50 >= -1 && dist50 <= 3 : null, isNumber(dist50) ? `${round(dist50, 2)}%` : "Unknown", "Within -1% to +3% transparent support zone", `${PDF} §§3, 7; ${MASTER} §§3.6, 8.1`, "structure", "hard", 10, 5),
    check("sb_reversal", "Support reversal", bullishReversal, `DCR ${round(closeStrength, 1)}%; ${last.close > last.open ? "bullish" : "bearish"}`, "Bullish candle and strong close", `${PDF} §§3, 7; ${MASTER} §9.1`, "confirmation", "trigger", 10, 2),
    check("sb_volume", "Bounce participation", isNumber(context.volume20) ? context.volume20 >= 1 : null, isNumber(context.volume20) ? `${round(context.volume20, 2)}x` : "Unknown", "At/above normal volume", `${MASTER} §9.2`, "confirmation", "support", 5, 2), intraday(),
  ], `Require the completed bounce candle to hold EMA50 near ${round(ema["50"] ?? last.close)}.`, `Close below the support-zone swing low ${round(last.low)}.`);

  const endPattern = evaluateFamily("end_pattern_squeeze_iv", "End Pattern + EMA squeeze + IV", "1–10 sessions", [
    check("ep_base", "Right-hand-side / end-pattern structure", threeDayRange <= 6 && isNumber(context.squeeze.percentile) ? context.squeeze.percentile! <= 40 : null, `3-day range ${round(threeDayRange, 2)}%; squeeze percentile ${round(context.squeeze.percentile ?? 0)}`, "Tight right-hand side after base development", `${MASTER} §§3.6, 7.3, 8.2`, "structure", "hard", 10, 2),
    check("ep_squeeze", "EMA 5/10/20/50 squeeze", isNumber(context.squeeze.spreadAtr) ? context.squeeze.spreadAtr! <= 0.8 : null, isNumber(context.squeeze.spreadAtr) ? `${round(context.squeeze.spreadAtr!, 2)} ATR` : "Unknown", "Tight compression; direction unconfirmed", `${MASTER} §§7.3, 8.2`, "structure", "hard", 10, 2),
    check("ep_trend", "Trend not in Stage 4", context.dailyTrend !== "red" && context.weeklyTrend !== "red", `${context.dailyTrend} daily / ${context.weeklyTrend} weekly`, "Avoid declining Stage 4", `${PDF} §§2.1, 3`, "context", "hard", 8),
    check("ep_iv", "Fresh IV proxy", iv !== null, iv ? `${round(iv.ratio, 2)}x on ${isoDate(iv.bar.time)}` : "None", "Fresh abnormal participation", `${MASTER} §8.2`, "confirmation", "hard", 8, 2),
    check("ep_break", "End-pattern breakout", last.close > prior10High && closeStrength >= 60, `Close ${round(last.close)} / prior-10d high ${round(prior10High)}`, "Break the compressed right-hand side", `${MASTER} §8.2`, "confirmation", "trigger", 11, 2), intraday(),
  ], `Break the end-pattern high ${round(prior10High)} after compression and abnormal participation appear.`, "Close below the compressed structure / IV support.");

  let gapIndex = -1;
  for (let index = daily.length - 21; index < daily.length; index += 1) {
    if (index <= 0) continue;
    const gap = pct(daily[index].open, daily[index - 1].close);
    const baseline = average(daily.slice(Math.max(0, index - 50), index).map((bar) => bar.volume));
    if (gap >= 4 && isNumber(baseline) && daily[index].volume / baseline >= 2 && dcr(daily[index]) >= 70) gapIndex = index;
  }
  const gapBar = gapIndex >= 0 ? daily[gapIndex] : null;
  const gapHold = gapBar ? last.close >= gapBar.low : null;
  const earningsGap = evaluateFamily("earnings_gap_pause", "Power Earnings Gap pause", "Event-driven / 1–8 weeks", [
    stage(),
    check("peg_gap", "Strong gap-volume-DCR event", gapBar !== null, gapBar ? `${isoDate(gapBar.time)}; DCR ${round(dcr(gapBar), 1)}%` : "No proxy event in 21 sessions", "Gap, huge volume, strong close", `${PDF} §6.3; ${MASTER} §8.7`, "context", "hard", 10, 2),
    unavailableCheck("peg_earnings", "Verified earnings-event attribution", `${PDF} §§6.3, 10; ${MASTER} §§8.7, 14`, "hard", 10),
    check("peg_hold", "Gap structure holds", gapHold, gapBar ? `Close ${round(last.close)} vs gap low ${round(gapBar.low)}` : "Unknown", "Hold PEG structure", `${PDF} §6.3`, "structure", "hard", 8),
    check("peg_pause", "Waited for a pause", gapBar ? daily.length - 1 - gapIndex >= 1 : null, gapBar ? `${daily.length - 1 - gapIndex} sessions after gap` : "Unknown", "Do not chase gap; wait for flag/wedge/inside day/IV pause/EMA10 pullback", `${PDF} §6.3`, "execution", "hard", 8),
    check("peg_trigger", "Post-gap pause breakout", gapBar ? last.close > prior3High : false, `Close ${round(last.close)} / prior-3d high ${round(prior3High)}`, "Break pause high", `${PDF} §6.3`, "confirmation", "trigger", 10), intraday(),
  ], "Only after an earnings calendar confirms the event and a post-gap pause breaks; never chase the gap itself.", gapBar ? `Close below the gap-day low ${round(gapBar.low)}.` : "Below the eventual PEG structure low.");

  const all = [breakout, pullback(10), pullback(20), pullback(50), momentumRest, threeWeeksTight, highTightFlag, ttm, ivPauseMove, nPattern, weeklyFlag, fakeBreakdown, reversal50, supportBounce, endPattern, earningsGap];
  const allowed = strategy === "swing"
    ? new Set<SetupFamilyId>(["swing_high_breakout", "pullback_10ema", "pullback_20ema", "momentum_rest", "ttm_squeeze", "iv_pause", "n_pattern", "fake_breakdown", "reversal_50dema", "support_bounce", "end_pattern_squeeze_iv", "earnings_gap_pause"])
    : new Set<SetupFamilyId>(["swing_high_breakout", "pullback_20ema", "pullback_50ema", "momentum_rest", "three_weeks_tight", "high_tight_flag", "ttm_squeeze", "iv_pause", "weekly_flag", "reversal_50dema", "end_pattern_squeeze_iv", "earnings_gap_pause"]);
  return all.filter((family) => allowed.has(family.id));
}

function rankFamilies(a: FamilyEvaluation, b: FamilyEvaluation) {
  const priority: Record<FamilyStatus, number> = { qualified: 4, watch: 3, missing_evidence: 2, rejected: 1 };
  return (priority[b.status] - priority[a.status]) || (b.score - a.score) || (b.completeness - a.completeness);
}

export function analyzeCandidate(input: AnalysisInput): CandidateResult | RejectedCandidate {
  const symbol = input.symbol.trim().toUpperCase();
  const metaSymbol = (input.dailySeries.meta?.symbol ?? "").toUpperCase().replace(/\.NS$/, "");
  if (metaSymbol && metaSymbol !== symbol) return { symbol, reason: `Security identity mismatch: requested ${symbol}, but the data source returned ${metaSymbol}.` };
  let daily = barsFromYahoo(input.dailySeries);
  const intraday = sessionCompletedBars(barsFromYahoo(input.intradaySeries), input.intradaySeries.meta, input.now ?? new Date());
  daily = sessionCompletedBars(daily, input.dailySeries.meta, input.now ?? new Date());
  if (daily.length < 220) return { symbol, reason: `Incomplete daily history: ${daily.length} completed bars were returned; at least 220 are required for EMA200 and stage analysis.` };
  if (intraday.length < 80) return { symbol, reason: `Incomplete 15-minute history: ${intraday.length} bars were returned; at least 80 are required.` };
  const last = daily.at(-1)!;
  if ((input.now ?? new Date()).getTime() - (last.time * 1000) > 12 * 86_400_000) return { symbol, reason: `Stale market data: latest completed daily candle is ${isoDate(last.time)}.` };
  const avgVolume20 = average(daily.slice(-21, -1).map((bar) => bar.volume));
  if (!isNumber(avgVolume20) || avgVolume20 <= 0) return { symbol, reason: "Liquidity/data gate failed: recent daily volume is missing or zero." };

  const closes = daily.map((bar) => bar.close);
  const weekly = weeklyBars(daily);
  const weeklyCloses = weekly.map((bar) => bar.close);
  const intradayCloses = intraday.map((bar) => bar.close);
  const ema = emaSnapshot(closes);
  const weeklyEma = emaSnapshot(weeklyCloses);
  const intradayEma = emaSnapshot(intradayCloses);
  const ema20Series = computeEma(closes, 20);
  const ema50Series = computeEma(closes, 50);
  const rising20 = isNumber(ema20Series.at(-1)) && isNumber(ema20Series.at(-11)) && ema20Series.at(-1)! > ema20Series.at(-11)!;
  const rising50 = isNumber(ema50Series.at(-1)) && isNumber(ema50Series.at(-11)) && ema50Series.at(-1)! > ema50Series.at(-11)!;
  const newRising50 = isNumber(ema50Series.at(-1)) && isNumber(ema50Series.at(-6)) && isNumber(ema50Series.at(-21)) && ema50Series.at(-1)! > ema50Series.at(-6)! && ema50Series.at(-6)! <= ema50Series.at(-21)!;
  const dailyTrend = trendProxy(daily);
  const weeklyTrend = trendProxy(weekly);
  const stage2 = rising50 && last.close > (ema["50"] ?? Number.POSITIVE_INFINITY) && dailyTrend !== "red" && weeklyTrend !== "red";
  const stageProxy = stage2 ? "Stage 2 proxy" : !rising50 && last.close < (ema["50"] ?? 0) ? "Stage 4 risk proxy" : "Stage 1/3 transition proxy";
  const benchmark = input.benchmarkDaily;
  const benchmarkCloses = benchmark.map((bar) => bar.close);
  const benchmark10 = computeEma(benchmarkCloses, 10);
  const benchmark20 = computeEma(benchmarkCloses, 20);
  const benchmark50 = computeEma(benchmarkCloses, 50);
  const marketGate = benchmark.length < 60 ? null : benchmark10.at(-1)! > benchmark20.at(-1)!
    && benchmark20.at(-1)! > benchmark20.at(-11)!
    && benchmark50.at(-1)! > benchmark50.at(-11)!;
  const atr = atrSeries(daily);
  const atr14 = atr.at(-1);
  if (!isNumber(atr14) || atr14 <= 0) return { symbol, reason: "ATR could not be calculated from the completed daily history." };
  const squeeze = squeezeStats(daily, atr);
  const ttm = ttmStats(daily, atr);
  const ud = upDownRatio(daily, 21);
  const volume20 = last.volume / (average(daily.slice(-21, -1).map((bar) => bar.volume)) as number);
  const volume50 = last.volume / (average(daily.slice(-51, -1).map((bar) => bar.volume)) as number);
  const turnover = (average(daily.slice(-20).map((bar) => bar.close * bar.volume)) as number) / 10_000_000;
  const turnover50 = ((average(daily.slice(-50).map((bar) => bar.volume)) as number) * last.close) / 10_000_000;
  const rs20 = relativeStrength(daily, benchmark, 20);
  const rs63 = relativeStrength(daily, benchmark, 63);
  const outperformance21 = relativeStrength(daily, benchmark, 21);
  const outperformance50 = relativeStrength(daily, benchmark, 50);
  const outperformanceState = outperformanceProxyState(daily, benchmark);
  const high52 = Math.max(...daily.slice(-252).map((bar) => bar.high));
  const percentBelow52WeekHigh = high52 > 0 ? 100 * (high52 - last.close) / high52 : 100;
  const dist20 = distancePct(last.close, ema["20"]);
  const dist50 = distancePct(last.close, ema["50"]);
  const oneMonthChange = pct(last.close, daily.at(-22)!.close);
  const threeMonthChange = pct(last.close, daily.at(-64)!.close);
  const atrPct = 100 * atr14 / last.close;
  const extended = (isNumber(dist20) && dist20 > 15)
    || (isNumber(dist50) && dist50 > 25)
    || (isNumber(ttm.percentB) && ttm.percentB > 100 && oneMonthChange > 20)
    || oneMonthChange >= 40;
  const damageEvent = daily.slice(-10).some((bar, index, sample) => {
    const originalIndex = daily.length - sample.length + index;
    if (originalIndex <= 0) return false;
    const previous = daily[originalIndex - 1];
    const baseline = average(daily.slice(Math.max(0, originalIndex - 20), originalIndex).map((item) => item.volume));
    const abnormalFall = pct(bar.close, previous.close) <= -8 && bar.close < bar.open;
    const heavyVolume = isNumber(baseline) && baseline > 0 && bar.volume / baseline >= 1.2;
    return abnormalFall && heavyVolume && dcr(bar) <= 35;
  }) || (last.close < (ema["20"] ?? 0) && last.close < (ema["50"] ?? 0) && volume20 >= 1.5);
  const insideBarCount = countInsideBars(daily, 5);
  const weeklyInsideBarCount = countInsideBars(weekly, 5);
  let demandGapCount63d = 0;
  for (let index = daily.length - 63; index < daily.length; index += 1) {
    if (index <= 20) continue;
    const baseline = average(daily.slice(index - 20, index).map((bar) => bar.volume));
    if (pct(daily[index].open, daily[index - 1].close) >= 3 && isNumber(baseline) && daily[index].volume / baseline >= 1.25 && dcr(daily[index]) >= 60) demandGapCount63d += 1;
  }
  const lastFive = daily.slice(-5);
  const fiveDayHigh = Math.max(...lastFive.map((bar) => bar.high));
  const fiveDayLow = Math.min(...lastFive.map((bar) => bar.low));
  const fiveDayRangePct = 100 * (fiveDayHigh - fiveDayLow) / fiveDayHigh;
  const recentHigherLow = Math.min(...daily.slice(-5).map((bar) => bar.low)) > Math.min(...daily.slice(-10, -5).map((bar) => bar.low));
  const dryVolume = (average(daily.slice(-5).map((bar) => bar.volume)) as number) / (average(daily.slice(-20, -5).map((bar) => bar.volume)) as number);
  const priorExplosiveMove = oneMonthChange >= 20 || threeMonthChange >= 30;
  const recognizableStructure = (isNumber(squeeze.spreadAtr) && squeeze.spreadAtr <= 1.2)
    || ttm.active === true || insideBarCount > 0 || weeklyInsideBarCount > 0
    || (isNumber(dist20) && Math.abs(dist20) <= 3) || (isNumber(dist50) && Math.abs(dist50) <= 4);
  const iv = latestIvProxy(daily);
  const levels = pivotLevels(daily, last.close, atr14);
  const nearestSupport = levels.supports[0] ?? Math.min(...daily.slice(-20).map((bar) => bar.low));
  const stopDistancePct = 100 * (last.close - nearestSupport) / last.close;
  const technicalChecks: InternalCheck[] = [
    check("funnel_turnover", "50-day average turnover", turnover50 >= 20, `₹${round(turnover50, 1)} crore`, "≥₹20 crore; ₹50–100 crore good; ≥₹100 crore preferred", `${OUTPERFORM} §§4.2–4.3`, "context", "hard", 1, 2),
    check("funnel_above50", "Close above EMA50", isNumber(ema["50"]) ? last.close > ema["50"]! : null, `Close ${round(last.close)} / EMA50 ${round(ema["50"] ?? 0)}`, "Close > EMA50", `${OUTPERFORM} §§4.2–4.3`, "structure", "hard", 1, 2),
    check("funnel_above200", "Close above EMA200", isNumber(ema["200"]) ? last.close > ema["200"]! : null, `Close ${round(last.close)} / EMA200 ${round(ema["200"] ?? 0)}`, "Close > EMA200", `${OUTPERFORM} §§4.2–4.3`, "structure", "hard", 1, 2),
    check("funnel_rising50", "EMA50 flat or rising", rising50 || newRising50, rising50 ? "Rising" : newRising50 ? "Newly rising" : "Falling", "EMA50 flat/rising", `${OUTPERFORM} §§4.2–4.3`, "structure", "hard", 1, 2),
    check("funnel_near_high", "Leadership territory", percentBelow52WeekHigh <= 25, `${round(percentBelow52WeekHigh, 1)}% below 52-week high`, "Within 20–25%; strongest within 10–15%", `${OUTPERFORM} §§4.2–4.3`, "context", "hard", 1, 2),
    check("funnel_not_extended", "Not dangerously extended", !extended, `EMA20 ${round(dist20 ?? 0, 1)}%; EMA50 ${round(dist50 ?? 0, 1)}%; 21d ${round(oneMonthChange, 1)}%`, "Avoid >12–15% above EMA20, >20–25% above EMA50, or 40–50% without a base", `${OUTPERFORM} §§4.2–4.3`, "execution", "hard", 1, 2),
    check("funnel_no_damage", "No recent technical damage", !damageEvent, damageEvent ? "Abnormal downside/volume damage detected" : "No damage proxy in latest 10 sessions", "No 8–10% abnormal fall, high-volume break, or EMA20/50 damage", `${OUTPERFORM} §§4.2–4.3`, "structure", "hard", 1, 2),
    check("funnel_structure", "Recognizable setup structure", recognizableStructure, `5d range ${round(fiveDayRangePct, 1)}%; ${insideBarCount} daily / ${weeklyInsideBarCount} weekly inside bars`, "Tight base, squeeze, inside bar, mini-coil, or MA setup", `${OUTPERFORM} §§4.2–4.3`, "structure", "hard", 1, 2),
    check("funnel_stop", "Logical structural stop", stopDistancePct > 0 && stopDistancePct <= 10, `${round(stopDistancePct, 1)}% to nearest mapped support`, "A recognizable support level with a manageable stop", `${OUTPERFORM} §§4.2–4.3`, "execution", "hard", 1, 2),
  ];
  const technicalPasses = technicalChecks.filter((item) => item.status === "pass").length;
  const emergingLeader = newRising50 && last.close > (ema["50"] ?? Number.POSITIVE_INFINITY) && rising20 && technicalPasses >= 5;
  if (turnover50 < 20) return { symbol, reason: `Liquidity gate failed: 50-day average volume × current price is ₹${round(turnover50, 1)} crore, below the conservative ₹20 crore hard floor.` };
  if (damageEvent) return { symbol, reason: `Reject/Cooldown: technical damage proxy detected after a recent abnormal downside/volume event. A fresh base is required before re-entry into the ranking funnel.` };
  if (technicalPasses < 7 && !emergingLeader) {
    return { symbol, reason: `Technical acceptance failed (${technicalPasses}/9). At least 7/9 tests are required unless a newly emerging leader passes the separate transition rule.` };
  }

  const prior3High = Math.max(...daily.slice(-4, -1).map((bar) => bar.high));
  const buyerUrgency = evaluateFamily("buyer_urgency", "Buyer Urgency / MTAR", "1–10 sessions / 2–8 weeks", [
    check("bu_acceptance", "Nine-test technical acceptance", technicalPasses >= 7, `${technicalPasses}/9 passed`, "At least 7/9; 8–9 stronger", `${OUTPERFORM} §§4.2–4.3`, "context", "hard", 12, 2),
    check("bu_trend", "Established or newly emerging uptrend", stage2 || emergingLeader, stage2 ? "Stage 2 proxy" : emergingLeader ? "Emerging-leader transition" : stageProxy, "Uptrend before the base; emerging leaders tracked separately", `${OUTPERFORM} §§5–7`, "structure", "hard", 10, 2),
    check("bu_impulse", "Prior demand impulse", priorExplosiveMove, `21d ${round(oneMonthChange, 1)}%; 63d ${round(threeMonthChange, 1)}%`, "Transparent proxy: ≥20%/21d or ≥30%/63d", `${OUTPERFORM} §§5–7`, "context", "support", 7, 2),
    check("bu_base", "Proper tight base / mini-coil", fiveDayRangePct <= Math.max(8, atrPct * 3) || insideBarCount > 0 || weeklyInsideBarCount > 0, `5d range ${round(fiveDayRangePct, 1)}%; inside bars D${insideBarCount}/W${weeklyInsideBarCount}`, "At least 4–5 daily bars or 2–3+ weekly bars; tight/inside preferred", `${OUTPERFORM} §§5–7`, "structure", "hard", 11, 2),
    check("bu_higher_low", "Decreasing drawdown / higher low", recentHigherLow, recentHigherLow ? "Latest 5-session low is higher" : "No higher-low proxy", "Higher lows or decreasing drawdown", `${OUTPERFORM} §§5–7`, "structure", "support", 7, 2),
    check("bu_dry_volume", "Supply dries during pause", dryVolume <= 0.9, `${round(dryVolume, 2)}x recent/prior volume`, "Down/pause volume contracts", `${OUTPERFORM} §§5–7`, "confirmation", "support", 8, 2),
    check("bu_up_volume", "Demand dominates supply", isNumber(ud) ? ud > 1 : null, isNumber(ud) ? `${round(ud, 2)}x U/D` : "Unknown", "Up-volume expansion relative to down volume", `${OUTPERFORM} §§5–7`, "confirmation", "support", 7, 2),
    check("bu_iv", "Institutional-volume event proxy", iv !== null, iv ? `${round(iv.ratio, 2)}x on ${isoDate(iv.bar.time)}; ${iv.daysAgo} days ago` : "No fresh IV proxy", "Abnormal participation followed by a constructive hold/pause", `${OUTPERFORM} §§5–7`, "confirmation", "support", 7, 2),
    check("bu_iv_hold", "IV event hold / pause", iv ? iv.daysAgo >= 2 && last.close >= iv.bar.low && dryVolume <= 1 : null, iv ? `${iv.daysAgo} days since IV; close ${last.close >= iv.bar.low ? "holds" : "lost"} IV low; pause volume ${round(dryVolume, 2)}x` : "No IV event to test", "After an IV/upper-circuit event, wait 2–3 days, require lower volume and hold the event range", `${OUTPERFORM} §§6–8`, "confirmation", "support", 7, 2),
    check("bu_gaps", "Repeated demand-gap evidence", demandGapCount63d >= 2, `${demandGapCount63d} qualifying gap-volume events in 63 sessions`, "Multiple constructive gaps/circuits are demand evidence, never a chase signal", `${OUTPERFORM} §§5–7`, "context", "support", 4, 2),
    check("bu_ma_hold", "Fast/positional MA support", (isNumber(dist20) && dist20 >= -1 && dist20 <= 5) || (isNumber(dist50) && dist50 >= -1 && dist50 <= 5), `EMA20 ${round(dist20 ?? 0, 1)}%; EMA50 ${round(dist50 ?? 0, 1)}%`, "Tightness or reversal around EMA10/20/50 according to stock speed", `${OUTPERFORM} §§5–8`, "structure", "support", 7, 2),
    check("bu_outperformance", "21/50-day outperformance proxy", isNumber(outperformance21) && isNumber(outperformance50) ? outperformance21 > 0 && outperformance50 > 0 : null, `${round(outperformance21 ?? 0, 1)}pp / ${round(outperformance50 ?? 0, 1)}pp; ${outperformanceState}`, "Both transparent excess-return windows positive", `${OUTPERFORM} §§2–3`, "confirmation", "support", 9, 2),
    unavailableCheck("bu_exact_alpha", "Exact modified Alpha / OutperformX plot state", `${OUTPERFORM} §§2–3`, "support", 0),
    unavailableCheck("bu_sector", "Sector leadership confirmation", `${OUTPERFORM} §§4–7`, "support", 0),
    check("bu_trigger", "Price confirms urgency", last.close > prior3High && dcr(last) >= 60 && volume20 >= 1, `Close ${round(last.close)} / pivot ${round(prior3High)}; DCR ${round(dcr(last), 1)}%; volume ${round(volume20, 2)}x`, "Close above short pivot with DCR ≥60% and volume ≥1x", `${OUTPERFORM} §§7–8`, "confirmation", "trigger", 13, 2),
  ], `Buy only after a completed close above ${round(prior3High)} with demand confirmation; do not anticipate inside the base.`, `Close below mapped support ${round(nearestSupport)} or failure of the setup's EMA support.`);

  const families = [...makeFamilies({ strategy: input.strategy, daily, weekly, intraday, benchmark, ema, weeklyEma, intradayEma, atr: atr14, squeeze, ttm, dailyTrend, weeklyTrend, marketGate, stage2, rising20, rising50, newRising50, ud, volume20, volume50, rs20, rs63, iv }), buyerUrgency].sort(rankFamilies);
  const topFamily = families[0];
  if (!topFamily || topFamily.status === "rejected") {
    const failures = topFamily?.checks.filter((item) => item.kind === "hard" && item.status === "fail").slice(0, 3).map((item) => item.label).join(", ");
    return { symbol, reason: `No Bible-defined setup family remains structurally viable${failures ? `; strongest family failed: ${failures}` : ""}.` };
  }

  const sharedChecks: RuleCheck[] = [
    ...technicalChecks,
    check("shared_market", "Market regime", marketGate, marketGate === null ? "Unknown" : marketGate ? "Constructive Nifty 500 proxy" : "Non-constructive Nifty 500 proxy", "Index/breadth context before aggression", `${MASTER} §4; ${PDF} §2.2`, "context", "support", 1),
    check("shared_liquidity", "Rupee turnover context", turnover >= 1, `${round(turnover, 1)} crore average daily turnover (20d)`, "Contextual 20d reference; the acceptance gate uses the 50d bands", `${MASTER} §§3.4, 6.5, 17.3; ${OUTPERFORM} §4.2`, "context", "support", 1, 2),
    unavailableCheck("shared_sector", "Sector/industry leadership", `${MASTER} §5`, "support", 1),
    unavailableCheck("shared_breadth", "Market breadth and India VIX", `${MASTER} §4`, "support", 1),
    unavailableCheck("shared_fundamental", "Catalyst, quarterly results and business quality", `${MASTER} §14; ${PDF} §§10–12`, "support", 1),
    unavailableCheck("shared_event_risk", "Upcoming earnings/corporate-event risk", `${MASTER} §§8.7, 14; ${PDF} §10`, "support", 1),
  ];
  const statusTier: Record<FamilyStatus, number> = { qualified: 3, watch: 2, missing_evidence: 1, rejected: 0 };
  const bucket: CandidateResult["funnel"]["bucket"] = damageEvent ? "reject_cooldown"
    : extended ? "extended_leader"
      : emergingLeader ? "emerging_leader"
        : "actionable";
  const managementMa: CandidateResult["funnel"]["managementMa"] = oneMonthChange >= 20 || (isNumber(distancePct(last.close, ema["10"])) && Math.abs(distancePct(last.close, ema["10"])!) <= 3)
    ? "EMA10" : stage2 ? "EMA20" : "EMA50";
  const classification = bucket === "extended_leader" ? "Extended leader — wait for a fresh base or reset"
    : bucket === "emerging_leader" ? "Emerging leader — transition setup, trigger required"
      : topFamily.status === "qualified" ? "OHLCV trigger qualified — external checks pending"
    : topFamily.status === "watch" ? "Watchlist — structure valid, trigger pending"
      : "Manual evidence required before qualification";
  if (!levels.supports.length) levels.supports.push(Math.min(...daily.slice(-20).map((bar) => bar.low)));
  if (!levels.resistances.length) levels.resistances.push(Math.max(...daily.slice(-20).map((bar) => bar.high)));
  const unavailable = [
    "Exact proprietary Pro-Setups trend bars, GMMA coloration, Fundamental Score and IV labels",
    "Full-market RS Rating and licensed cross-sectional ranking; RS line excess returns are computed separately",
    "Sector/industry membership and leadership breadth",
    "Verified filings, earnings calendar, corporate actions, insider transactions and news catalysts",
    "Beneficial-owner identity behind volume; IV is only a transparent abnormal-volume proxy",
    "Exact modified Alpha formula, OutperformX dots/colors/H markers and a SmallMidcap 400 benchmark feed",
    "Exchange-specific circuit-limit metadata; repeated gaps/circuits are evidence, never automatic entries",
  ];
  const reasons = [
    `Technical acceptance is ${technicalPasses}/9; funnel bucket is ${bucket.replaceAll("_", " ")}. ${technicalPasses >= 8 ? "Eight or more tests passed, the stronger acceptance band." : "Seven tests is the minimum general acceptance band."}`,
    `${topFamily.name} is the strongest applicable family: ${topFamily.summary}`,
    `${dailyTrend} daily trend proxy, ${weeklyTrend} weekly trend proxy, ${stageProxy}; EMA50 is ${rising50 ? "rising" : newRising50 ? "newly rising" : "not rising"}.`,
    `DCR is ${round(dcr(last), 1)}%; 21-day U/D volume ratio is ${isNumber(ud) ? `${round(ud, 2)}x` : "unknown"}; latest volume is ${round(volume20, 2)}x its prior 20-session baseline.`,
    `Relative-strength line excess return is ${isNumber(rs20) ? `${round(rs20, 1)}pp over 20 sessions` : "unknown"} and ${isNumber(rs63) ? `${round(rs63, 1)}pp over 63 sessions` : "unknown"} versus Nifty 500. This is not an RS Rating.`,
    `Transparent outperformance proxy: ${isNumber(outperformance21) ? `${round(outperformance21, 1)}pp over 21 sessions` : "unknown"} and ${isNumber(outperformance50) ? `${round(outperformance50, 1)}pp over 50 sessions` : "unknown"}; state ${outperformanceState}. It is not the protected OutperformX formula.`,
    `Standard GMMA proxy: ${gmmaState(closes)}. Proprietary cloud colors are not reconstructed.`,
  ];
  const risks = [
    ...(marketGate === false ? ["Nifty 500 proxy fails the stated long-regime gate; aggression should be reduced."] : []),
    ...(dailyTrend === "red" || weeklyTrend === "red" ? ["At least one trend timeframe is red under the transparent proxy."] : []),
    ...(pct(last.close, ema["50"] ?? last.close) > 10 ? ["Price is more than 10% above EMA50; extension and gap risk are elevated."] : []),
    ...(extended ? ["The third-Bible extension gate is active; leadership evidence is preserved, but the stock belongs in Extended Leaders until it builds a fresh base."] : []),
    ...(damageEvent ? ["Recent price-volume damage was detected; the stock belongs in Reject/Cooldown until a fresh structure forms."] : []),
    ...(dcr(last) < 60 ? ["Latest DCR is below 60%, showing a weaker close within the daily range."] : []),
    ...unavailable.slice(0, 3).map((item) => `Unknown: ${item}.`),
  ];

  return {
    symbol,
    name: input.dailySeries.meta?.longName ?? input.dailySeries.meta?.shortName,
    strategy: input.strategy,
    readinessScore: topFamily.score,
    rankTier: bucket === "actionable" ? statusTier[topFamily.status] : bucket === "extended_leader" ? Math.min(2, statusTier[topFamily.status]) : Math.min(1, statusTier[topFamily.status]),
    classification,
    topFamily,
    families,
    sharedChecks,
    funnel: {
      technicalPasses,
      technicalTotal: technicalChecks.length,
      bucket,
      managementMa,
      reason: bucket === "actionable" ? "Passed the general technical funnel without extension or damage."
        : bucket === "extended_leader" ? "Leadership remains visible, but price is beyond the third-Bible extension bands."
          : bucket === "emerging_leader" ? "EMA50 has newly turned up with improving structure; it is monitored separately from mature leaders."
            : "Damage or acceptance failure requires cooldown and a fresh base.",
    },
    asOf: new Date(last.time * 1000).toISOString(),
    price: round(last.close),
    changePct: round(pct(last.close, daily.at(-2)!.close)),
    metrics: {
      ema,
      weeklyEma,
      intradayEma,
      rsi14: isNumber(computeRsi(closes)) ? round(computeRsi(closes)!, 1) : null,
      weeklyRsi14: isNumber(computeRsi(weeklyCloses)) ? round(computeRsi(weeklyCloses)!, 1) : null,
      intradayRsi14: isNumber(computeRsi(intradayCloses)) ? round(computeRsi(intradayCloses)!, 1) : null,
      macdHistogram: isNumber(computeMacd(closes)) ? round(computeMacd(closes)!, 2) : null,
      weeklyMacdHistogram: isNumber(computeMacd(weeklyCloses)) ? round(computeMacd(weeklyCloses)!, 2) : null,
      intradayMacdHistogram: isNumber(computeMacd(intradayCloses)) ? round(computeMacd(intradayCloses)!, 2) : null,
      adx14: isNumber(computeAdx(daily)) ? round(computeAdx(daily)!, 1) : null,
      atrPct: round(atrPct, 2),
      dcr: round(dcr(last), 1),
      upDownVolumeRatio21d: isNumber(ud) ? round(ud, 2) : null,
      volumeRatio20d: round(volume20, 2),
      volumeRatio50d: round(volume50, 2),
      sessionVolumeRatio20d: isNumber(sessionVolumeRatio(intraday)) ? round(sessionVolumeRatio(intraday)!, 2) : null,
      relativeStrength20d: isNumber(rs20) ? round(rs20, 1) : null,
      relativeStrength63d: isNumber(rs63) ? round(rs63, 1) : null,
      outperformance21d: isNumber(outperformance21) ? round(outperformance21, 1) : null,
      outperformance50d: isNumber(outperformance50) ? round(outperformance50, 1) : null,
      outperformanceProxyState: outperformanceState,
      averageTurnoverCrore20d: round(turnover, 1),
      averageTurnoverCrore50d: round(turnover50, 1),
      percentBelow52WeekHigh: round(percentBelow52WeekHigh, 1),
      bollingerPctB: isNumber(ttm.percentB) ? round(ttm.percentB, 1) : null,
      insideBarCount,
      weeklyInsideBarCount,
      demandGapCount63d,
      damageEvent,
      distance10EmaPct: isNumber(distancePct(last.close, ema["10"])) ? round(distancePct(last.close, ema["10"])!, 2) : null,
      distance20EmaPct: isNumber(distancePct(last.close, ema["20"])) ? round(distancePct(last.close, ema["20"])!, 2) : null,
      distance50EmaPct: isNumber(distancePct(last.close, ema["50"])) ? round(distancePct(last.close, ema["50"])!, 2) : null,
      emaSqueezeAtr: isNumber(squeeze.spreadAtr) ? round(squeeze.spreadAtr, 2) : null,
      emaSqueezePercentile: isNumber(squeeze.percentile) ? round(squeeze.percentile, 0) : null,
      emaSqueezeDuration: squeeze.duration,
      bollingerGapPct: isNumber(ttm.gapPct) ? round(ttm.gapPct, 2) : null,
      ttmSqueeze: ttm.active,
      gmmaState: gmmaState(closes),
      dailyTrendProxy: dailyTrend,
      weeklyTrendProxy: weeklyTrend,
      stageProxy,
      lastIvProxyDate: iv ? isoDate(iv.bar.time) : null,
      lastIvProxyDaysAgo: iv?.daysAgo ?? null,
      ivProxyVolumeRatio: iv ? round(iv.ratio, 2) : null,
      ivProxyDcr: iv ? round(dcr(iv.bar), 1) : null,
    },
    levels: {
      supports: levels.supports.map((value) => round(value)),
      resistances: levels.resistances.map((value) => round(value)),
      entryGate: topFamily.trigger,
      invalidation: topFamily.invalidation,
      positionRiskFormula: "Position risk = allocation × stop distance. Size only after the structural stop is known; the setup timeframe owns the exit.",
    },
    reasons,
    risks,
    evidence: [
      "Five-year daily and 60-day 15-minute Yahoo chart history; completed candles only",
      "Nifty 500 benchmark (^CRSLDX) for regime and RS-line calculations",
      "Transparent 21/50-session benchmark excess-return proxy; this is intentionally not labeled as the protected OutperformX formula",
      "Third-Bible nine-test funnel, turnover bands, 52-week leadership distance, extension/damage buckets and Buyer Urgency family",
      "All moving averages labeled DEMA in the source are implemented as Daily EMA, not double EMA",
      "DCR = (close − low) / (high − low) × 100",
      "U/D ratio = 21-session up-day volume / down-day volume",
      "Standard GMMA and standard Bollinger-inside-Keltner calculations are explicitly labeled proxies where proprietary definitions are unavailable",
    ],
    unavailable,
    methodologyVersion: "4.1.0-triple-bible",
  };
}
