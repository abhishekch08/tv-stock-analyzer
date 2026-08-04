export type Strategy = "swing" | "positional";

export type SetupState = "pre_breakout" | "t0_breakout" | "t1_continuation" | "post_breakout_hold";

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

export type PatternSignal = {
  code: "ema_squeeze" | "mini_coil" | "vcp" | "bull_flag" | "n_pattern" | "breakout_retest" | "high_tight_flag";
  name: string;
  confidence: number;
  primary: boolean;
  evidence: string[];
};

type ScoreBreakdown = {
  baseQuality: number;
  trendRelativeStrength: number;
  t0Impulse: number;
  t1Hold: number;
  volumeBehavior: number;
  executionRisk: number;
};

export type CandidateResult = {
  symbol: string;
  name?: string;
  model: "tomorrow_momentum" | "positional";
  score: number;
  scoreBeforeCaps: number;
  setupQuality: number;
  triggerScore: number | null;
  grade: "A" | "B" | "C";
  status: "Tomorrow research candidate" | "Advance to deeper work" | "Watchlist / needs trigger" | "Screen flag only";
  setup: "Pre-breakout watchlist" | "T0 breakout confirmation" | "T1 continuation" | "Post-breakout hold";
  state: SetupState;
  stateLabel: string;
  asOf: string;
  price: number;
  changePct: number;
  scoreBreakdown: ScoreBreakdown;
  scoreMaximums: ScoreBreakdown;
  scoreCaps: string[];
  patterns: PatternSignal[];
  trigger: {
    t0Date: string | null;
    t1Date: string | null;
    pivot: number | null;
    breakoutBuffer: number | null;
    t0VolumeRatio: number | null;
    t0RangeAtr: number | null;
    t0CloseLocation: number | null;
    t0StrengthPct: number | null;
    t1GapPct: number | null;
    t1RetracementPct: number | null;
    t1VolumeDryUpRatio: number | null;
    t1CloseLocation: number | null;
    t1RecoveryPct: number | null;
    distanceFromT0HighPct: number | null;
    audit: string[];
  };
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
    atr14: number | null;
    atrPct: number | null;
    volumeRatio20d: number | null;
    volumeRatio50d: number | null;
    sessionVolumeRatio20d: number | null;
    cmf20: number | null;
    relativeStrength20d: number | null;
    averageTurnoverCrore: number | null;
    emaSqueezeAtr: number | null;
    emaSqueezePercentile: number | null;
    emaSqueezeDuration: number;
    baseDepthPct: number | null;
    rangeContractionRatio: number | null;
    accumulationDays20: number;
    distributionDays20: number;
    upDownVolumeRatio20d: number | null;
  };
  levels: {
    supports: number[];
    resistances: number[];
    entryGate: string;
    noChaseAbove: string;
    invalidation: string;
    targets: number[];
  };
  reasons: string[];
  risks: string[];
  evidence: string[];
};

export type RejectedCandidate = {
  symbol: string;
  reason: string;
};

const EMA_PERIODS = [5, 10, 20, 50, 100, 150, 200];
const SHORT_EMA_PERIODS = [5, 10, 20, 50];

const isNumber = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value);

const clamp = (value: number, minimum = 0, maximum = 1) => Math.min(maximum, Math.max(minimum, value));

const round = (value: number, digits = 2) => {
  const scale = 10 ** digits;
  return Math.round(value * scale) / scale;
};

const average = (values: Array<number | null | undefined>) => {
  const clean = values.filter(isNumber);
  return clean.length ? clean.reduce((sum, value) => sum + value, 0) / clean.length : null;
};

const percentChange = (current: number, previous: number) =>
  previous === 0 ? 0 : ((current / previous) - 1) * 100;

const isoDate = (time: number) => new Date(time * 1000).toISOString().slice(0, 10);

const closeLocation = (bar: Bar) => {
  const range = bar.high - bar.low;
  return range ? (((bar.close - bar.low) - (bar.high - bar.close)) / range) : 0;
};

const positionInRange = (bar: Bar) => {
  const range = bar.high - bar.low;
  return range ? ((bar.close - bar.low) / range) * 100 : 50;
};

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
    return [{
      time,
      open: open as number,
      high: high as number,
      low: low as number,
      close: close as number,
      volume: isNumber(volume) ? volume : 0,
    }];
  });
}

export function computeEma(values: number[], period: number): Array<number | null> {
  if (!values.length) return [];
  const result: Array<number | null> = Array(values.length).fill(null);
  if (values.length < period) return result;
  const seed = values.slice(0, period).reduce((sum, value) => sum + value, 0) / period;
  result[period - 1] = seed;
  const alpha = 2 / (period + 1);
  for (let index = period; index < values.length; index += 1) {
    result[index] = (values[index] * alpha) + ((result[index - 1] as number) * (1 - alpha));
  }
  return result;
}

export function computeRsi(values: number[], period = 14): number | null {
  if (values.length <= period) return null;
  let averageGain = 0;
  let averageLoss = 0;
  for (let index = 1; index <= period; index += 1) {
    const change = values[index] - values[index - 1];
    averageGain += Math.max(change, 0);
    averageLoss += Math.max(-change, 0);
  }
  averageGain /= period;
  averageLoss /= period;
  let value = averageLoss === 0 ? 100 : 100 - (100 / (1 + (averageGain / averageLoss)));
  for (let index = period + 1; index < values.length; index += 1) {
    const change = values[index] - values[index - 1];
    averageGain = ((averageGain * (period - 1)) + Math.max(change, 0)) / period;
    averageLoss = ((averageLoss * (period - 1)) + Math.max(-change, 0)) / period;
    value = averageLoss === 0 ? 100 : 100 - (100 / (1 + (averageGain / averageLoss)));
  }
  return value;
}

function computeMacd(values: number[]) {
  if (values.length < 35) return { line: null, signal: null, histogram: null };
  const fast = computeEma(values, 12);
  const slow = computeEma(values, 26);
  const macdValues: number[] = [];
  values.forEach((_, index) => {
    if (isNumber(fast[index]) && isNumber(slow[index])) {
      macdValues.push((fast[index] as number) - (slow[index] as number));
    }
  });
  const signals = computeEma(macdValues, 9);
  const last = macdValues.length - 1;
  const signal = signals[last];
  return {
    line: macdValues[last] ?? null,
    signal,
    histogram: isNumber(signal) ? macdValues[last] - signal : null,
  };
}

function computeAtrSeries(bars: Bar[], period = 14) {
  const result: Array<number | null> = Array(bars.length).fill(null);
  if (bars.length <= period) return result;
  const trueRanges = bars.map((bar, index) => {
    if (index === 0) return bar.high - bar.low;
    return Math.max(
      bar.high - bar.low,
      Math.abs(bar.high - bars[index - 1].close),
      Math.abs(bar.low - bars[index - 1].close),
    );
  });
  let value = trueRanges.slice(1, period + 1).reduce((sum, item) => sum + item, 0) / period;
  result[period] = value;
  for (let index = period + 1; index < trueRanges.length; index += 1) {
    value = ((value * (period - 1)) + trueRanges[index]) / period;
    result[index] = value;
  }
  return result;
}

function computeAdx(bars: Bar[], period = 14) {
  if (bars.length < (period * 2) + 2) return null;
  const trueRanges: number[] = [];
  const plusDm: number[] = [];
  const minusDm: number[] = [];
  for (let index = 1; index < bars.length; index += 1) {
    const upMove = bars[index].high - bars[index - 1].high;
    const downMove = bars[index - 1].low - bars[index].low;
    plusDm.push(upMove > downMove && upMove > 0 ? upMove : 0);
    minusDm.push(downMove > upMove && downMove > 0 ? downMove : 0);
    trueRanges.push(Math.max(
      bars[index].high - bars[index].low,
      Math.abs(bars[index].high - bars[index - 1].close),
      Math.abs(bars[index].low - bars[index - 1].close),
    ));
  }
  let tr = trueRanges.slice(0, period).reduce((sum, value) => sum + value, 0);
  let plus = plusDm.slice(0, period).reduce((sum, value) => sum + value, 0);
  let minus = minusDm.slice(0, period).reduce((sum, value) => sum + value, 0);
  const dx: number[] = [];
  for (let index = period; index < trueRanges.length; index += 1) {
    if (index > period) {
      tr = tr - (tr / period) + trueRanges[index];
      plus = plus - (plus / period) + plusDm[index];
      minus = minus - (minus / period) + minusDm[index];
    }
    const plusDi = tr ? (100 * plus) / tr : 0;
    const minusDi = tr ? (100 * minus) / tr : 0;
    dx.push((plusDi + minusDi) ? (100 * Math.abs(plusDi - minusDi)) / (plusDi + minusDi) : 0);
  }
  if (dx.length < period) return null;
  let value = dx.slice(0, period).reduce((sum, item) => sum + item, 0) / period;
  for (let index = period; index < dx.length; index += 1) {
    value = ((value * (period - 1)) + dx[index]) / period;
  }
  return value;
}

function computeCmf(bars: Bar[], period = 20) {
  const sample = bars.slice(-period);
  const totalVolume = sample.reduce((sum, bar) => sum + bar.volume, 0);
  if (!totalVolume) return null;
  const moneyFlowVolume = sample.reduce((sum, bar) => sum + (closeLocation(bar) * bar.volume), 0);
  return moneyFlowVolume / totalVolume;
}

function weeklyBars(daily: Bar[]) {
  const result: Array<Bar & { weekKey: string }> = [];
  for (const bar of daily) {
    const date = new Date(bar.time * 1000);
    const day = (date.getUTCDay() + 6) % 7;
    date.setUTCDate(date.getUTCDate() - day);
    const weekKey = date.toISOString().slice(0, 10);
    const previous = result.at(-1);
    if (!previous || previous.weekKey !== weekKey) {
      result.push({ ...bar, weekKey });
    } else {
      previous.high = Math.max(previous.high, bar.high);
      previous.low = Math.min(previous.low, bar.low);
      previous.close = bar.close;
      previous.volume += bar.volume;
      previous.time = bar.time;
    }
  }
  return result.map((bar) => ({
    time: bar.time,
    open: bar.open,
    high: bar.high,
    low: bar.low,
    close: bar.close,
    volume: bar.volume,
  }));
}

function emaSnapshot(values: number[]) {
  return Object.fromEntries(EMA_PERIODS.map((period) => {
    const calculated = computeEma(values, period).at(-1);
    return [String(period), isNumber(calculated) ? calculated : null];
  }));
}

function sessionVolumeRatio(intraday: Bar[]) {
  if (!intraday.length) return null;
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  const sessions = new Map<string, number>();
  intraday.forEach((bar) => {
    const key = formatter.format(new Date(bar.time * 1000));
    sessions.set(key, (sessions.get(key) ?? 0) + bar.volume);
  });
  const values = [...sessions.values()];
  if (values.length < 6) return null;
  const baseline = average(values.slice(-21, -1));
  return baseline ? (values.at(-1) as number) / baseline : null;
}

function pivotLevels(bars: Bar[], current: number, atr: number) {
  const sample = bars.slice(-180);
  const highs: number[] = [];
  const lows: number[] = [];
  const window = 3;
  for (let index = window; index < sample.length - window; index += 1) {
    const bar = sample[index];
    const neighbours = sample.slice(index - window, index + window + 1);
    if (neighbours.every((item) => item === bar || item.high < bar.high)) highs.push(bar.high);
    if (neighbours.every((item) => item === bar || item.low > bar.low)) lows.push(bar.low);
  }
  const tolerance = Math.max(current * 0.008, atr * 0.28);
  const cluster = (values: number[]) => {
    const groups: number[][] = [];
    values.sort((a, b) => a - b).forEach((value) => {
      const group = groups.find((items) => Math.abs((average(items) as number) - value) <= tolerance);
      if (group) group.push(value);
      else groups.push([value]);
    });
    return groups.map((items) => ({ value: average(items) as number, touches: items.length }));
  };
  return {
    supports: cluster(lows).filter((level) => level.value < current * 1.008)
      .sort((a, b) => (b.value - a.value) || (b.touches - a.touches)).slice(0, 3).map((level) => level.value),
    resistances: cluster(highs).filter((level) => level.value > current * 0.992)
      .sort((a, b) => (a.value - b.value) || (b.touches - a.touches)).slice(0, 3).map((level) => level.value),
  };
}

type SqueezeStats = { spreadAtr: number; percentile: number; duration: number; confidence: number };

function emaSqueezeStats(bars: Bar[], endIndex: number, atrSeries: Array<number | null>): SqueezeStats {
  const closes = bars.map((bar) => bar.close);
  const series = Object.fromEntries(SHORT_EMA_PERIODS.map((period) => [period, computeEma(closes, period)]));
  const spreads: Array<{ index: number; value: number }> = [];
  for (let index = Math.max(50, endIndex - 126); index <= endIndex; index += 1) {
    const values = SHORT_EMA_PERIODS.map((period) => series[period][index]).filter(isNumber);
    const atr = atrSeries[index];
    if (values.length === SHORT_EMA_PERIODS.length && isNumber(atr) && atr > 0) {
      spreads.push({ index, value: (Math.max(...values) - Math.min(...values)) / atr });
    }
  }
  const current = spreads.find((item) => item.index === endIndex)?.value ?? 9;
  const percentile = spreads.length
    ? (spreads.filter((item) => item.value <= current).length / spreads.length) * 100
    : 100;
  let duration = 0;
  for (let index = spreads.length - 1; index >= 0; index -= 1) {
    if (spreads[index].value <= 0.8) duration += 1;
    else break;
  }
  const tightness = clamp((1.05 - current) / 0.75);
  const rarity = clamp((45 - percentile) / 40);
  const persistence = clamp(duration / 6);
  return { spreadAtr: current, percentile, duration, confidence: round((tightness * 50) + (rarity * 30) + (persistence * 20)) };
}

function detectPatterns(bars: Bar[], endIndex: number, atrSeries: Array<number | null>, squeeze: SqueezeStats): PatternSignal[] {
  const history = bars.slice(0, endIndex + 1);
  const current = history.at(-1) as Bar;
  const atr = atrSeries[endIndex] ?? Math.max(current.close * 0.02, 0.01);
  const results: PatternSignal[] = [];
  const add = (code: PatternSignal["code"], name: string, confidence: number, evidence: string[]) => {
    if (confidence >= 52) results.push({ code, name, confidence: Math.min(95, Math.round(confidence)), primary: false, evidence });
  };

  const ema20 = computeEma(history.map((bar) => bar.close), 20);
  const ema50 = computeEma(history.map((bar) => bar.close), 50);
  const ema20Rising = isNumber(ema20.at(-1)) && isNumber(ema20.at(-11)) && (ema20.at(-1) as number) >= (ema20.at(-11) as number);
  const ema50Rising = isNumber(ema50.at(-1)) && isNumber(ema50.at(-11)) && (ema50.at(-1) as number) >= (ema50.at(-11) as number) * 0.995;
  const squeezeContext = ema20Rising && ema50Rising ? 10 : 0;
  add("ema_squeeze", "EMA squeeze", squeeze.confidence + squeezeContext, [
    `EMA 5/10/20/50 spread is ${round(squeeze.spreadAtr, 2)} ATR (${round(squeeze.percentile, 0)}th percentile of the recent six-month sample).`,
    `Compression persisted for ${squeeze.duration} completed daily bars.`,
  ]);

  const coil = history.slice(-6);
  const prior = history.slice(-18, -6);
  if (coil.length === 6 && prior.length >= 10) {
    const coilRange = Math.max(...coil.map((bar) => bar.high)) - Math.min(...coil.map((bar) => bar.low));
    const priorRange = Math.max(...prior.map((bar) => bar.high)) - Math.min(...prior.map((bar) => bar.low));
    const overlapCount = coil.slice(1).filter((bar, index) => bar.low <= coil[index].high && bar.high >= coil[index].low).length;
    const volumeRatio = (average(coil.map((bar) => bar.volume)) ?? 0) / Math.max(average(prior.map((bar) => bar.volume)) ?? 1, 1);
    const confidence = (clamp((0.75 - (coilRange / Math.max(priorRange, atr))) / 0.5) * 40)
      + (clamp(overlapCount / 5) * 30) + (clamp((1.05 - volumeRatio) / 0.45) * 30);
    add("mini_coil", "Mini coil", confidence, [
      `Six-bar range contracted to ${round(coilRange / atr, 2)} ATR with ${overlapCount}/5 overlapping transitions.`,
      `Coil volume is ${round(volumeRatio, 2)}x the preceding baseline.`,
    ]);
  }

  const ranges = [20, 10, 5].map((window) => {
    const sample = history.slice(-window);
    return sample.length === window ? (Math.max(...sample.map((bar) => bar.high)) - Math.min(...sample.map((bar) => bar.low))) : null;
  });
  const volumes = [20, 10, 5].map((window) => average(history.slice(-window).map((bar) => bar.volume)) ?? 0);
  if (ranges.every(isNumber)) {
    const rangeContracting = (ranges[2] as number) < (ranges[1] as number) * 0.72 && (ranges[1] as number) < (ranges[0] as number) * 0.78;
    const volumeContracting = volumes[2] < volumes[1] * 0.9 && volumes[1] < volumes[0] * 0.95;
    add("vcp", "Volatility contraction", (rangeContracting ? 65 : 20) + (volumeContracting ? 25 : 0), [
      `Twenty/ten/five-bar ranges: ${ranges.map((value) => round((value as number) / atr, 1)).join(" / ")} ATR.`,
      `Twenty/ten/five-bar average volume: ${volumes.map((value) => round(value / 1_000_000, 2)).join(" / ")}m.`,
    ]);
  }

  if (history.length >= 24) {
    const flag = history.slice(-8);
    const impulse = history.slice(-18, -8);
    const impulseLow = Math.min(...impulse.map((bar) => bar.low));
    const impulseHigh = Math.max(...impulse.map((bar) => bar.high));
    const impulseGain = percentChange(impulseHigh, impulseLow);
    const flagLow = Math.min(...flag.map((bar) => bar.low));
    const retrace = (impulseHigh - flagLow) / Math.max(impulseHigh - impulseLow, atr);
    const flagVolume = (average(flag.map((bar) => bar.volume)) ?? 0) / Math.max(average(impulse.map((bar) => bar.volume)) ?? 1, 1);
    const confidence = (clamp((impulseGain - 5) / 12) * 35) + (clamp((0.65 - retrace) / 0.5) * 35) + (clamp((1 - flagVolume) / 0.45) * 30);
    add("bull_flag", "Bull flag", confidence, [
      `Prior impulse advanced ${round(impulseGain, 1)}%; the pause retraced ${round(retrace * 100, 1)}%.`,
      `Pause volume is ${round(flagVolume, 2)}x impulse volume.`,
    ]);

    const nBars = history.slice(-24);
    const leg1 = nBars.slice(0, 8);
    const pullback = nBars.slice(8, 16);
    const leg2 = nBars.slice(16);
    const firstLow = Math.min(...leg1.map((bar) => bar.low));
    const firstHigh = Math.max(...leg1.map((bar) => bar.high));
    const pullbackLow = Math.min(...pullback.map((bar) => bar.low));
    const secondHigh = Math.max(...leg2.map((bar) => bar.high));
    const firstAdvance = percentChange(firstHigh, firstLow);
    const pullbackFraction = (firstHigh - pullbackLow) / Math.max(firstHigh - firstLow, atr);
    const recovery = secondHigh / firstHigh;
    const nConfidence = (clamp((firstAdvance - 3) / 10) * 35)
      + (clamp((0.72 - pullbackFraction) / 0.55) * 30)
      + (clamp((recovery - 0.92) / 0.1) * 35);
    add("n_pattern", "N-pattern continuation", nConfidence, [
      `First leg gained ${round(firstAdvance, 1)}%, pullback retraced ${round(pullbackFraction * 100, 1)}%, and the second leg recovered ${round(recovery * 100, 1)}% of the prior high.`,
    ]);
  }

  for (let index = Math.max(22, history.length - 8); index < history.length - 1; index += 1) {
    const pivot = Math.max(...history.slice(index - 20, index).map((bar) => bar.high));
    const breakout = history[index];
    const later = history.slice(index + 1);
    const retest = later.some((bar) => bar.low <= pivot + (atr * 0.35) && bar.low >= pivot - (atr * 0.65));
    const holds = current.close > pivot;
    if (breakout.close > pivot + (atr * 0.2) && retest && holds) {
      const pauseVolume = (average(later.map((bar) => bar.volume)) ?? breakout.volume) / Math.max(breakout.volume, 1);
      add("breakout_retest", "Breakout and retest", 62 + (pauseVolume <= 0.7 ? 25 : 5), [
        `Price broke Rs ${round(pivot)}, retested the level, and still closes above it.`,
        `Post-breakout volume is ${round(pauseVolume, 2)}x the breakout bar.`,
      ]);
      break;
    }
  }

  if (history.length >= 32) {
    const advance = history.slice(-30, -10);
    const shelf = history.slice(-10);
    const advanceLow = Math.min(...advance.map((bar) => bar.low));
    const advanceHigh = Math.max(...advance.map((bar) => bar.high));
    const gain = percentChange(advanceHigh, advanceLow);
    const shelfLow = Math.min(...shelf.map((bar) => bar.low));
    const drawdown = Math.max(0, ((advanceHigh - shelfLow) / Math.max(advanceHigh, 0.01)) * 100);
    add("high_tight_flag", "High-tight flag", (clamp((gain - 18) / 30) * 55) + (clamp((20 - drawdown) / 16) * 45), [
      `The preceding advance was ${round(gain, 1)}%; the ten-bar shelf drew down ${round(drawdown, 1)}%.`,
    ]);
  }

  results.sort((a, b) => b.confidence - a.confidence);
  if (results[0]) results[0].primary = true;
  return results;
}

type TriggerDetection = {
  index: number;
  bar: Bar;
  pivot: number;
  buffer: number;
  volumeRatio: number;
  rangeAtr: number;
  clv: number;
  strengthPct: number;
  rangePct: number;
};

function detectLatestT0(bars: Bar[], atrSeries: Array<number | null>): TriggerDetection | null {
  const lastIndex = bars.length - 1;
  for (let index = lastIndex; index >= Math.max(30, lastIndex - 5); index -= 1) {
    const bar = bars[index];
    const atr = atrSeries[index];
    const prior = bars.slice(index - 20, index);
    const avgVolume = average(prior.map((item) => item.volume));
    if (!isNumber(atr) || !avgVolume || prior.length < 20) continue;
    const pivot = Math.max(...prior.map((item) => item.high));
    const buffer = Math.max(atr * 0.25, bar.close * 0.003);
    const volumeRatio = bar.volume / avgVolume;
    const rangeAtr = (bar.high - bar.low) / atr;
    const clv = closeLocation(bar);
    const strengthPct = percentChange(bar.close, bar.open);
    const rangePct = ((bar.high - bar.low) / bar.open) * 100;
    if (bar.close >= pivot + buffer && clv >= 0.5 && rangeAtr >= 1.05 && volumeRatio >= 1.25 && strengthPct >= 0.6) {
      return { index, bar, pivot, buffer, volumeRatio, rangeAtr, clv, strengthPct, rangePct };
    }
  }
  return null;
}

function volumeProfile(bars: Bar[]) {
  const sample = bars.slice(-20);
  let accumulationDays = 0;
  let distributionDays = 0;
  let upVolume = 0;
  let downVolume = 0;
  sample.forEach((bar, index) => {
    const previous = bars[bars.length - sample.length + index - 1];
    if (!previous) return;
    const baseline = average(bars.slice(Math.max(0, bars.length - sample.length + index - 20), bars.length - sample.length + index).map((item) => item.volume));
    const ratio = baseline ? bar.volume / baseline : 1;
    const change = bar.close - previous.close;
    if (change > 0) upVolume += bar.volume;
    if (change < 0) downVolume += bar.volume;
    if (ratio >= 1.1 && change > 0 && closeLocation(bar) >= 0.5) accumulationDays += 1;
    if (ratio >= 1.1 && change < 0 && closeLocation(bar) <= -0.25) distributionDays += 1;
  });
  return {
    accumulationDays,
    distributionDays,
    upDownRatio: downVolume > 0 ? upVolume / downVolume : upVolume > 0 ? 4 : null,
  };
}

function stateMaximums(state: SetupState): ScoreBreakdown {
  if (state === "pre_breakout") return { baseQuality: 35, trendRelativeStrength: 25, t0Impulse: 0, t1Hold: 0, volumeBehavior: 20, executionRisk: 20 };
  if (state === "t0_breakout") return { baseQuality: 25, trendRelativeStrength: 18, t0Impulse: 20, t1Hold: 0, volumeBehavior: 17, executionRisk: 20 };
  if (state === "t1_continuation") return { baseQuality: 18, trendRelativeStrength: 15, t0Impulse: 15, t1Hold: 25, volumeBehavior: 12, executionRisk: 15 };
  return { baseQuality: 20, trendRelativeStrength: 16, t0Impulse: 15, t1Hold: 15, volumeBehavior: 14, executionRisk: 20 };
}

function scorePart(raw: number, maximum: number) {
  return Math.round(clamp(raw / 100) * maximum);
}

function explainEmaStack(price: number, ema: Record<string, number | null>) {
  if ([ema["20"], ema["50"], ema["200"]].every(isNumber)
    && price > (ema["20"] as number)
    && (ema["20"] as number) > (ema["50"] as number)
    && (ema["50"] as number) > (ema["200"] as number)) {
    return "Daily structure is bullish: price > EMA20 > EMA50 > EMA200.";
  }
  if (isNumber(ema["50"]) && price > ema["50"]) {
    return "Price remains above the daily EMA50, but the shorter EMA stack is not fully aligned.";
  }
  return "Price is below the daily EMA50; trend confirmation is incomplete.";
}

export function analyzeCandidate(input: {
  symbol: string;
  dailySeries: YahooSeries;
  intradaySeries: YahooSeries;
  benchmarkDaily: Bar[];
  strategy: Strategy;
  now?: Date;
}): CandidateResult | RejectedCandidate {
  const symbol = input.symbol.toUpperCase();
  const now = input.now ?? new Date();
  const daily = barsFromYahoo(input.dailySeries);
  const intraday = barsFromYahoo(input.intradaySeries).filter((bar) => bar.volume > 0);
  const weekly = weeklyBars(daily);

  if (daily.length < 220) return { symbol, reason: `Only ${daily.length} daily bars; at least 220 are required.` };
  if (intraday.length < 100) return { symbol, reason: `Only ${intraday.length} complete 15-minute bars; at least 100 are required.` };
  if (weekly.length < 40) return { symbol, reason: `Only ${weekly.length} weekly bars; long-horizon trend is not reliable.` };
  if (input.dailySeries.meta?.marketState?.toUpperCase() === "REGULAR") {
    return { symbol, reason: "The cash-market session is still open; the daily candle is incomplete." };
  }

  const lastIndex = daily.length - 1;
  const last = daily[lastIndex];
  const previous = daily[lastIndex - 1];
  const latestAgeDays = (now.getTime() - (last.time * 1000)) / 86_400_000;
  if (latestAgeDays > 7.5) return { symbol, reason: `Latest daily bar is ${round(latestAgeDays, 1)} days old.` };

  const returnedSymbol = input.dailySeries.meta?.symbol?.toUpperCase();
  if (returnedSymbol && returnedSymbol !== `${symbol}.NS`) {
    return { symbol, reason: `Market-data identity mismatch: received ${returnedSymbol}.` };
  }
  const marketPrice = input.dailySeries.meta?.regularMarketPrice;
  if (isNumber(marketPrice) && Math.abs(percentChange(last.close, marketPrice)) > 0.75) {
    return { symbol, reason: "Daily close and market-data snapshot differ by more than 0.75%." };
  }

  const closes = daily.map((bar) => bar.close);
  const weeklyCloses = weekly.map((bar) => bar.close);
  const intradayCloses = intraday.map((bar) => bar.close);
  const benchmarkCloses = input.benchmarkDaily.map((bar) => bar.close);
  const ema = emaSnapshot(closes);
  const weeklyEma = emaSnapshot(weeklyCloses);
  const intradayEma = emaSnapshot(intradayCloses);
  const ema20Series = computeEma(closes, 20);
  const ema50Series = computeEma(closes, 50);
  const atrSeries = computeAtrSeries(daily);
  const atr14 = atrSeries.at(-1);
  if (!isNumber(atr14) || atr14 <= 0) return { symbol, reason: "ATR could not be calculated from the completed daily bars." };
  const rsi14 = computeRsi(closes);
  const weeklyRsi14 = computeRsi(weeklyCloses);
  const intradayRsi14 = computeRsi(intradayCloses);
  const macd = computeMacd(closes);
  const weeklyMacd = computeMacd(weeklyCloses);
  const intradayMacd = computeMacd(intradayCloses);
  const adx14 = computeAdx(daily);
  const cmf20 = computeCmf(daily);
  const avgVolume20 = average(daily.slice(-21, -1).map((bar) => bar.volume));
  const volumeRatio20d = avgVolume20 ? last.volume / avgVolume20 : null;
  const avgVolume50 = average(daily.slice(-51, -1).map((bar) => bar.volume));
  const volumeRatio50d = avgVolume50 ? last.volume / avgVolume50 : null;
  const sessionRatio = sessionVolumeRatio(intraday);
  const avgTurnover = average(daily.slice(-20).map((bar) => bar.close * bar.volume));
  const averageTurnoverCrore = avgTurnover ? avgTurnover / 10_000_000 : null;
  if (!averageTurnoverCrore || averageTurnoverCrore < 2) {
    return { symbol, reason: `Average 20-day turnover is only Rs ${round(averageTurnoverCrore ?? 0, 1)} crore.` };
  }

  const stock20 = percentChange(closes.at(-1) as number, closes.at(-21) as number);
  const benchmark20 = benchmarkCloses.length > 20
    ? percentChange(benchmarkCloses.at(-1) as number, benchmarkCloses.at(-21) as number)
    : stock20;
  const relativeStrength20d = input.strategy === "positional" ? stock20 - benchmark20 : null;
  const benchmarkEma20 = computeEma(benchmarkCloses, 20).at(-1);
  const benchmarkConstructive = input.strategy === "positional" && benchmarkCloses.length > 0 && isNumber(benchmarkEma20)
    ? (benchmarkCloses.at(-1) as number) >= benchmarkEma20
    : null;

  const t0 = detectLatestT0(daily, atrSeries);
  const barsSinceT0 = t0 ? lastIndex - t0.index : null;
  const state: SetupState = !t0
    ? "pre_breakout"
    : barsSinceT0 === 0
      ? "t0_breakout"
      : barsSinceT0 === 1
        ? "t1_continuation"
        : "post_breakout_hold";
  const setupEndIndex = t0 ? Math.max(50, t0.index - 1) : lastIndex;
  const squeeze = emaSqueezeStats(daily, setupEndIndex, atrSeries);
  const patterns = detectPatterns(daily, setupEndIndex, atrSeries, squeeze);
  const primaryPattern = patterns.find((pattern) => pattern.primary);

  if (input.strategy === "swing") {
    if (state !== "t0_breakout" || !t0) {
      return { symbol, reason: "Tomorrow-momentum exclusion: the latest completed daily bar is not a qualifying T0 breakout." };
    }
    const candleRange = Math.max(t0.bar.high - t0.bar.low, 0.01);
    const bodyRatio = Math.abs(t0.bar.close - t0.bar.open) / candleRange;
    const upperWickRatio = (t0.bar.high - Math.max(t0.bar.open, t0.bar.close)) / candleRange;
    const closePosition = positionInRange(t0.bar);
    const pivotExtensionAtr = (t0.bar.close - t0.pivot) / atr14;
    const dailyAligned = isNumber(ema["5"]) && isNumber(ema["10"]) && isNumber(ema["20"]) && isNumber(ema["50"])
      && ema["5"] > ema["10"] && ema["10"] > ema["20"] && t0.bar.close > ema["20"] && t0.bar.close > ema["50"];
    const weeklyAligned = isNumber(weeklyEma["20"]) && weekly.at(-1)!.close > weeklyEma["20"];
    if (!dailyAligned) return { symbol, reason: "Tomorrow-momentum exclusion: daily EMA 5/10/20 alignment or price-above-EMA20/50 test failed." };
    if (!weeklyAligned) return { symbol, reason: "Tomorrow-momentum exclusion: weekly price is not above EMA20." };
    if (closePosition < 75) return { symbol, reason: `Tomorrow-momentum exclusion: T0 closed at only ${round(closePosition, 0)}% of its range; minimum is 75%.` };
    if (bodyRatio < 0.55) return { symbol, reason: `Tomorrow-momentum exclusion: T0 body is only ${round(bodyRatio * 100, 0)}% of its range; minimum is 55%.` };
    if (upperWickRatio > 0.25) return { symbol, reason: `Tomorrow-momentum exclusion: T0 upper wick is ${round(upperWickRatio * 100, 0)}% of its range; maximum is 25%.` };
    if (t0.volumeRatio < 1.5) return { symbol, reason: `Tomorrow-momentum exclusion: T0 volume is ${round(t0.volumeRatio, 2)}x; minimum is 1.50x.` };
    if (t0.rangeAtr < 1.15) return { symbol, reason: `Tomorrow-momentum exclusion: T0 range is ${round(t0.rangeAtr, 2)} ATR; minimum is 1.15 ATR.` };
    if (pivotExtensionAtr > 2.5) return { symbol, reason: `Tomorrow-momentum exclusion: T0 is already ${round(pivotExtensionAtr, 2)} ATR above its pivot.` };
  }

  const t1 = t0 && t0.index + 1 <= lastIndex ? daily[t0.index + 1] : null;
  const currentHold = t0 && barsSinceT0 && barsSinceT0 >= 1 ? last : null;
  const t1GapPct = t0 && t1 ? percentChange(t1.open, t0.bar.close) : null;
  const t1RetracementPct = t0 && t1
    ? clamp((t0.bar.high - t1.close) / Math.max(t0.bar.high - t0.bar.low, 0.01), 0, 2) * 100
    : null;
  const t1VolumeDryUpRatio = t0 && t1 ? t1.volume / Math.max(t0.bar.volume, 1) : null;
  const t1CloseLocation = t1 ? positionInRange(t1) : null;
  const t1RecoveryPct = t1 ? percentChange(t1.close, t1.open) : null;
  const distanceFromT0HighPct = t0 && t1 ? percentChange(t1.close, t0.bar.high) : null;
  const currentRetracementPct = t0 && currentHold
    ? clamp((t0.bar.high - currentHold.close) / Math.max(t0.bar.high - t0.bar.low, 0.01), 0, 2) * 100
    : null;

  if (t0 && currentHold && currentHold.close < t0.bar.low) {
    return { symbol, reason: `Hard rejection: CMP Rs ${round(currentHold.close)} is below T0 low Rs ${round(t0.bar.low)} (${isoDate(t0.bar.time)}).` };
  }
  if (t0 && currentHold && isNumber(currentRetracementPct) && currentRetracementPct > 80) {
    return { symbol, reason: `Hard rejection: ${round(currentRetracementPct, 1)}% of the T0 candle has been retraced; maximum is 80%.` };
  }
  if (t0 && currentHold && input.strategy === "swing" && currentHold.close < t0.bar.open) {
    return { symbol, reason: `Hard rejection for next-session swing: CMP Rs ${round(currentHold.close)} is below T0 open Rs ${round(t0.bar.open)}.` };
  }

  const baseBars = daily.slice(Math.max(0, setupEndIndex - 19), setupEndIndex + 1);
  const baseHigh = Math.max(...baseBars.map((bar) => bar.high));
  const baseLow = Math.min(...baseBars.map((bar) => bar.low));
  const baseDepthPct = ((baseHigh - baseLow) / Math.max(baseHigh, 0.01)) * 100;
  const recentRanges = daily.slice(Math.max(0, setupEndIndex - 4), setupEndIndex + 1).map((bar) => bar.high - bar.low);
  const earlierRanges = daily.slice(Math.max(0, setupEndIndex - 24), Math.max(0, setupEndIndex - 5)).map((bar) => bar.high - bar.low);
  const rangeContractionRatio = (average(recentRanges) ?? atr14) / Math.max(average(earlierRanges) ?? atr14, 0.01);
  const basePosition = (daily[setupEndIndex].close - baseLow) / Math.max(baseHigh - baseLow, 0.01);
  const ema20Rising = isNumber(ema20Series[setupEndIndex]) && isNumber(ema20Series[setupEndIndex - 10])
    && (ema20Series[setupEndIndex] as number) >= (ema20Series[setupEndIndex - 10] as number);
  const ema50Rising = isNumber(ema50Series[setupEndIndex]) && isNumber(ema50Series[setupEndIndex - 10])
    && (ema50Series[setupEndIndex] as number) >= (ema50Series[setupEndIndex - 10] as number) * 0.995;

  const patternQuality = primaryPattern?.confidence ?? 25;
  const squeezeQuality = squeeze.confidence;
  const depthQuality = baseDepthPct <= 10 ? 100 : baseDepthPct <= 15 ? 78 : baseDepthPct <= 20 ? 48 : 18;
  const contractionQuality = rangeContractionRatio <= 0.55 ? 100 : rangeContractionRatio <= 0.75 ? 78 : rangeContractionRatio <= 1 ? 46 : 15;
  const baseRaw = clamp(((patternQuality * 0.35) + (squeezeQuality * 0.25) + (depthQuality * 0.15)
    + (contractionQuality * 0.15) + (clamp((basePosition - 0.35) / 0.5) * 5)
    + ((ema20Rising && ema50Rising) ? 5 : ema20Rising ? 3 : 0)) / 100) * 100;

  let trendRaw = 0;
  if (input.strategy === "swing") {
    if (isNumber(ema["20"]) && last.close > ema["20"]) trendRaw += 15;
    if (isNumber(ema["50"]) && last.close > ema["50"]) trendRaw += 15;
    if (isNumber(ema["200"]) && last.close > ema["200"]) trendRaw += 10;
    if (isNumber(ema["5"]) && isNumber(ema["10"]) && isNumber(ema["20"]) && ema["5"] > ema["10"] && ema["10"] > ema["20"]) trendRaw += 25;
    if (isNumber(ema["20"]) && isNumber(ema["50"]) && ema["20"] > ema["50"]) trendRaw += 15;
    if (isNumber(weeklyEma["20"]) && weekly.at(-1)!.close > weeklyEma["20"]) trendRaw += 10;
    if (isNumber(weeklyEma["20"]) && isNumber(weeklyEma["50"]) && weeklyEma["20"] > weeklyEma["50"]) trendRaw += 5;
    if (isNumber(intradayEma["20"]) && intraday.at(-1)!.close > intradayEma["20"]) trendRaw += 5;
  } else {
    if (isNumber(ema["20"]) && last.close > ema["20"]) trendRaw += 10;
    if (isNumber(ema["50"]) && last.close > ema["50"]) trendRaw += 10;
    if (isNumber(ema["100"]) && last.close > ema["100"]) trendRaw += 6;
    if (isNumber(ema["200"]) && last.close > ema["200"]) trendRaw += 6;
    if (isNumber(ema["5"]) && isNumber(ema["10"]) && isNumber(ema["20"]) && ema["5"] > ema["10"] && ema["10"] > ema["20"]) trendRaw += 12;
    if (isNumber(ema["20"]) && isNumber(ema["50"]) && ema["20"] > ema["50"]) trendRaw += 8;
    if (isNumber(weeklyEma["20"]) && weekly.at(-1)!.close > weeklyEma["20"]) trendRaw += 8;
    if (isNumber(weeklyEma["20"]) && isNumber(weeklyEma["50"]) && weeklyEma["20"] > weeklyEma["50"]) trendRaw += 6;
    trendRaw += clamp(((relativeStrength20d ?? 0) + 1) / 9) * 12;
    if (isNumber(rsi14) && rsi14 >= 50 && rsi14 <= 70) trendRaw += 6;
    if (isNumber(macd.histogram) && macd.histogram > 0) trendRaw += 6;
    if (benchmarkConstructive) trendRaw += 10;
  }
  trendRaw = Math.min(100, trendRaw);

  const profile = volumeProfile(daily);
  if (input.strategy === "swing" && profile.distributionDays >= 3) {
    return { symbol, reason: `Tomorrow-momentum exclusion: ${profile.distributionDays} recent distribution-pressure days were detected.` };
  }
  const flowBalance = clamp((profile.accumulationDays - profile.distributionDays + 3) / 7);
  const upDownQuality = isNumber(profile.upDownRatio) ? clamp((profile.upDownRatio - 0.65) / 1.35) : 0.4;
  const cmfQuality = isNumber(cmf20) ? clamp((cmf20 + 0.12) / 0.32) : 0.35;
  let stateVolumeQuality = 0.45;
  if (state === "pre_breakout" && isNumber(volumeRatio20d)) stateVolumeQuality = clamp((1.15 - volumeRatio20d) / 0.55);
  if (state === "t0_breakout" && t0) stateVolumeQuality = clamp((t0.volumeRatio - 1.1) / 1.2);
  if ((state === "t1_continuation" || state === "post_breakout_hold") && t0 && currentHold) {
    stateVolumeQuality = clamp((1.05 - (currentHold.volume / Math.max(t0.bar.volume, 1))) / 0.75);
  }
  const volumeRaw = input.strategy === "swing" && t0
    ? (clamp((t0.volumeRatio - 1.25) / 1.75) * 45)
      + (clamp(((volumeRatio50d ?? 0) - 1.2) / 1.8) * 25)
      + (flowBalance * 10) + (upDownQuality * 10) + (cmfQuality * 10)
    : (cmfQuality * 25) + (flowBalance * 20) + (upDownQuality * 20)
      + (stateVolumeQuality * 25) + (clamp(profile.accumulationDays / 4) * 10);

  let t0Raw = 0;
  if (t0) {
    const clearance = (t0.bar.close - (t0.pivot + t0.buffer)) / Math.max(atrSeries[t0.index] ?? atr14, 0.01);
    const rangePctQuality = t0.rangePct >= 3 && t0.rangePct <= 8 ? 1 : t0.rangePct >= 2 && t0.rangePct <= 10 ? 0.6 : 0.2;
    const t0Gap = percentChange(t0.bar.open, daily[t0.index - 1].close);
    t0Raw = (clamp(clearance / 0.8) * 10)
      + (clamp((t0.clv - 0.35) / 0.65) * 15)
      + (clamp((t0.rangeAtr - 0.9) / 1.1) * 15)
      + (clamp((t0.volumeRatio - 1.1) / 1.4) * 20)
      + (clamp((t0.strengthPct - 0.5) / 3) * 15)
      + (rangePctQuality * 10)
      + (Math.abs(t0Gap) <= 4 ? 5 : Math.abs(t0Gap) <= 7 ? 2 : 0)
      + (patternQuality / 10);
  }

  const levels = pivotLevels(daily, last.close, atr14);
  if (!levels.supports.length) levels.supports.push(Math.min(...daily.slice(-20).map((bar) => bar.low)));
  if (!levels.resistances.length) levels.resistances.push(Math.max(...daily.slice(-20).map((bar) => bar.high)));
  const nearestSupport = levels.supports[0];
  const nearestResistance = levels.resistances[0];
  const downside = Math.max(last.close - nearestSupport, atr14 * 0.45);
  const upside = Math.max(nearestResistance - last.close, 0);
  const rewardRisk = downside ? upside / downside : 0;
  const extensionFromEma20 = isNumber(ema["20"]) ? (last.close - ema["20"]) / atr14 : 9;
  const setupPivot = t0?.pivot ?? baseHigh;
  const pivotDistancePct = Math.abs(percentChange(setupPivot, last.close));
  const pivotExtensionAtr = t0 ? (t0.bar.close - t0.pivot) / atr14 : 9;
  const t0CandleRange = t0 ? Math.max(t0.bar.high - t0.bar.low, 0.01) : 1;
  const t0BodyRatio = t0 ? Math.abs(t0.bar.close - t0.bar.open) / t0CandleRange : 0;
  const t0UpperWickRatio = t0 ? (t0.bar.high - Math.max(t0.bar.open, t0.bar.close)) / t0CandleRange : 1;

  let t1Raw = 0;
  if (t0 && t1) {
    const gapScore = (t1GapPct as number) >= -2 ? 8 : (t1GapPct as number) >= -4 ? 4 : 0;
    const retracementScore = (t1RetracementPct as number) <= 40 ? 25 : (t1RetracementPct as number) <= 70 ? 14 : 4;
    const openScore = t1.close >= t0.bar.open ? 10 : input.strategy === "positional" ? 3 : 0;
    const lowScore = t1.close >= t0.bar.low ? 10 : 0;
    const dryUpScore = (t1VolumeDryUpRatio as number) <= 0.25 ? 12 : (t1VolumeDryUpRatio as number) <= 0.4 ? 8 : 2;
    const trendRatioScore = isNumber(volumeRatio20d) && volumeRatio20d <= 0.9 ? 5 : isNumber(volumeRatio20d) && volumeRatio20d <= 1.1 ? 3 : 0;
    const positionScore = (t1CloseLocation as number) >= 60 ? 8 : (t1CloseLocation as number) >= 40 ? 4 : 0;
    const recoveryScore = (t1RecoveryPct as number) >= 0.5 ? 5 : (t1RecoveryPct as number) >= 0.2 ? 3 : 0;
    const rsScore = (relativeStrength20d ?? 0) >= 0 ? 7 : (relativeStrength20d ?? 0) >= -0.5 ? 3 : 0;
    const highScore = (distanceFromT0HighPct as number) >= -4 ? 4 : (distanceFromT0HighPct as number) >= -6 ? 2 : 0;
    const rrScore = rewardRisk >= 2 ? 6 : rewardRisk >= 1.5 ? 4 : rewardRisk >= 1 ? 2 : 0;
    t1Raw = gapScore + retracementScore + openScore + lowScore + dryUpScore + trendRatioScore
      + positionScore + recoveryScore + rsScore + highScore + rrScore;
  }

  const atrPct = (atr14 / last.close) * 100;
  const rrQuality = rewardRisk >= 2.5 ? 1 : rewardRisk >= 2 ? 0.85 : rewardRisk >= 1.5 ? 0.62 : rewardRisk >= 1 ? 0.35 : 0.08;
  const extensionQuality = extensionFromEma20 >= -0.5 && extensionFromEma20 <= 1 ? 1 : extensionFromEma20 <= 1.75 ? 0.62 : extensionFromEma20 <= 2.25 ? 0.25 : 0;
  const atrQuality = atrPct <= 3.5 ? 1 : atrPct <= 5 ? 0.62 : atrPct <= 7 ? 0.25 : 0;
  const turnoverQuality = clamp((averageTurnoverCrore - 2) / 28);
  const proximityQuality = state === "pre_breakout" ? clamp((5 - pivotDistancePct) / 5) : clamp((last.close - (t0?.pivot ?? last.close) + atr14) / (2 * atr14));
  const intradayQuality = ((isNumber(intradayRsi14) && intradayRsi14 >= 48 && intradayRsi14 <= 70) ? 0.5 : 0)
    + ((isNumber(intradayMacd.histogram) && intradayMacd.histogram > 0) ? 0.5 : 0);
  const tomorrowExtensionQuality = clamp((2.5 - pivotExtensionAtr) / 1.75);
  const tomorrowBodyQuality = clamp((t0BodyRatio - 0.45) / 0.4);
  const tomorrowWickQuality = clamp((0.3 - t0UpperWickRatio) / 0.25);
  const tomorrowRangeQuality = t0 ? clamp(1 - (Math.abs(t0.rangeAtr - 2) / 1.8)) : 0;
  const intradayPriceQuality = ((isNumber(intradayEma["20"]) && intraday.at(-1)!.close > intradayEma["20"]) ? 0.5 : 0)
    + ((isNumber(intradayEma["50"]) && intraday.at(-1)!.close > intradayEma["50"]) ? 0.5 : 0);
  const executionRaw = input.strategy === "swing"
    ? (tomorrowExtensionQuality * 35) + (tomorrowBodyQuality * 20) + (tomorrowWickQuality * 20)
      + (tomorrowRangeQuality * 15) + (intradayPriceQuality * 10)
    : (rrQuality * 25) + (extensionQuality * 20) + (atrQuality * 15)
      + (turnoverQuality * 15) + (proximityQuality * 15) + (intradayQuality * 10);

  const maximums = input.strategy === "swing"
    ? { baseQuality: 25, trendRelativeStrength: 15, t0Impulse: 30, t1Hold: 0, volumeBehavior: 20, executionRisk: 10 }
    : stateMaximums(state);
  const scoreBreakdown: ScoreBreakdown = {
    baseQuality: scorePart(baseRaw, maximums.baseQuality),
    trendRelativeStrength: scorePart(trendRaw, maximums.trendRelativeStrength),
    t0Impulse: scorePart(t0Raw, maximums.t0Impulse),
    t1Hold: scorePart(t1Raw, maximums.t1Hold),
    volumeBehavior: scorePart(volumeRaw, maximums.volumeBehavior),
    executionRisk: scorePart(executionRaw, maximums.executionRisk),
  };
  const scoreBeforeCaps = Object.values(scoreBreakdown).reduce((sum, value) => sum + value, 0);
  const scoreCaps: string[] = [];
  let totalScore = scoreBeforeCaps;
  const applyCap = (cap: number, reason: string) => {
    if (totalScore > cap) {
      totalScore = cap;
      scoreCaps.push(reason);
    }
  };
  if (input.strategy === "positional" && t0 && t0.volumeRatio < 1.5) applyCap(69, `Score capped at 69: T0 volume was only ${round(t0.volumeRatio, 2)}x its 20-day baseline.`);
  if (profile.distributionDays >= 2) applyCap(74, `Score capped at 74: ${profile.distributionDays} recent distribution-pressure days were detected.`);
  if (input.strategy === "positional" && extensionFromEma20 > 2) applyCap(72, `Score capped at 72: price is ${round(extensionFromEma20, 1)} ATR above EMA20.`);
  if (input.strategy === "positional" && !primaryPattern && state === "pre_breakout") applyCap(64, "Score capped at 64: no qualifying base or continuation pattern was detected.");
  if (input.strategy === "positional" && rewardRisk < 1.2) applyCap(68, `Score capped at 68: first-resistance reward/risk is only ${round(rewardRisk, 1)}x.`);
  totalScore = Math.max(0, Math.min(100, totalScore));

  if (input.strategy === "swing" && totalScore < 72) {
    return { symbol, reason: `Tomorrow-momentum exclusion: technical score ${totalScore}/100 is below the 72-point qualification floor.` };
  }

  const setupQuality = input.strategy === "swing"
    ? Math.round((baseRaw * 0.625) + (trendRaw * 0.375))
    : Math.round((baseRaw * 0.4) + (trendRaw * 0.35) + (volumeRaw * 0.15) + (executionRaw * 0.1));
  const triggerScore = input.strategy === "swing"
    ? Math.round((t0Raw * 0.5) + (volumeRaw * 0.35) + (executionRaw * 0.15))
    : state === "pre_breakout" ? null : Math.round(state === "t0_breakout" ? t0Raw : (t0Raw * 0.55) + (t1Raw * 0.45));
  const setup: CandidateResult["setup"] = state === "pre_breakout"
    ? "Pre-breakout watchlist"
    : state === "t0_breakout"
      ? "T0 breakout confirmation"
      : state === "t1_continuation"
        ? "T1 continuation"
        : "Post-breakout hold";
  const stateLabel = input.strategy === "swing" ? "T0 - TOMORROW CANDIDATE"
    : state === "pre_breakout" ? "PRE-BREAKOUT"
      : state === "t0_breakout" ? "T0 - BREAKOUT DAY"
      : state === "t1_continuation" ? "T1 - NEXT TRADING BAR" : `T${barsSinceT0} - POST-BREAKOUT HOLD`;

  const confirmationVolume = round(avgVolume20 ?? last.volume, 0);
  const intradayTrigger = isNumber(intradayEma["20"]) ? intradayEma["20"] : last.close;
  const noChasePrice = last.close + (atr14 * 0.35);
  const entryGate = input.strategy === "swing"
    ? `Tomorrow only: require T0 high Rs ${round(t0!.bar.high)} to hold or be reclaimed on a completed 15-minute bar. Do not enter an uncontrolled gap.`
    : state === "pre_breakout"
    ? `Wait for a completed daily close above Rs ${round(setupPivot + Math.max(atr14 * 0.25, setupPivot * 0.003))} with at least 1.3x 20-day volume.`
    : state === "t0_breakout"
      ? `T0 printed on ${isoDate(t0!.bar.time)}. Enter only if Rs ${round(t0!.pivot)} holds or a 15-minute close reclaims Rs ${round(intradayTrigger)}; avoid an extended open.`
      : `T0 was ${isoDate(t0!.bar.time)}. Require CMP above Rs ${round(input.strategy === "swing" ? t0!.bar.open : t0!.bar.low)} and a 15-minute close above Rs ${round(intradayTrigger)}.`;
  const invalidationReference = t0 ? Math.min(t0.pivot, t0.bar.low) : nearestSupport;
  const invalidationLevel = Math.max(0, invalidationReference - (atr14 * (input.strategy === "positional" ? 0.6 : 0.35)));

  const reasons = input.strategy === "swing"
    ? [
      primaryPattern
        ? `${primaryPattern.name} is the primary base (${primaryPattern.confidence}% rule-based confidence); secondary pattern labels add no duplicate points.`
        : "The breakout passed without a named pattern bonus; base depth, contraction and squeeze still determine structure points.",
      `Pre-breakout EMA 5/10/20/50 spread was ${round(squeeze.spreadAtr, 2)} ATR at the ${round(squeeze.percentile, 0)}th percentile, with ${squeeze.duration} compressed bars.`,
      `T0 ${isoDate(t0!.bar.time)} closed at ${round(positionInRange(t0!.bar), 0)}% of its range with a ${round(t0BodyRatio * 100, 0)}% body and ${round(t0UpperWickRatio * 100, 0)}% upper wick.`,
      `T0 range was ${round(t0!.rangeAtr, 2)} ATR and volume expanded ${round(t0!.volumeRatio, 2)}x versus 20 days and ${round(volumeRatio50d ?? 0, 2)}x versus 50 days.`,
      explainEmaStack(last.close, ema),
      `Price finished ${round(pivotExtensionAtr, 2)} ATR above the Rs ${round(t0!.pivot)} pivot; the no-chase ceiling limits next-session extension.`,
      `Accumulation proxy: ${profile.accumulationDays} constructive high-volume days versus ${profile.distributionDays} distribution-pressure days; up/down volume ratio is ${round(profile.upDownRatio ?? 0, 2)}x.`,
    ]
    : [
      primaryPattern
        ? `${primaryPattern.name} is the primary setup (${primaryPattern.confidence}% rule-based confidence); ${patterns.length - 1} secondary pattern descriptor${patterns.length === 2 ? "" : "s"} did not add duplicate points.`
        : "No qualifying named pattern cleared the confidence threshold; the setup is scored from structure and risk only.",
      `EMA 5/10/20/50 spread is ${round(squeeze.spreadAtr, 2)} ATR at the ${round(squeeze.percentile, 0)}th percentile; a squeeze is direction-neutral until price and volume confirm it.`,
      state === "pre_breakout"
        ? `No valid T0 was found in the latest six completed sessions. The trigger requires a buffered pivot breakout, CLV >= 0.50, range >= 1.05 ATR and volume >= 1.25x.`
        : `T0 is ${isoDate(t0!.bar.time)}: ${round(t0!.strengthPct, 1)}% body strength, ${round(t0!.rangeAtr, 2)} ATR range, CLV ${round(t0!.clv, 2)} and ${round(t0!.volumeRatio, 2)}x volume.`,
      explainEmaStack(last.close, ema),
      `Twenty-session relative strength is ${(relativeStrength20d ?? 0) >= 0 ? "+" : ""}${round(relativeStrength20d ?? 0, 1)} percentage points versus Nifty 50; the benchmark is ${benchmarkConstructive ? "above" : "below"} its EMA20.`,
      `Accumulation proxy: ${profile.accumulationDays} accumulation-pressure days versus ${profile.distributionDays} distribution-pressure days; up/down volume ratio is ${round(profile.upDownRatio ?? 0, 2)}x.`,
      `Price is ${round(pivotDistancePct, 1)}% from the setup pivot with ${round(rewardRisk, 1)}x reward/risk to first mapped resistance.`,
    ];
  const risks: string[] = [...scoreCaps];
  if (!isNumber(volumeRatio20d) || (state !== "pre_breakout" && volumeRatio20d < 0.8)) risks.push("Latest daily participation is below its 20-day average; continuation is not yet volume-confirmed.");
  if (isNumber(cmf20) && cmf20 < 0) risks.push("Twenty-day Chaikin Money Flow is negative, indicating distribution pressure.");
  if (atrPct > 5) risks.push("Daily ATR exceeds 5% of price; gap and stop-out risk are elevated.");
  if (extensionFromEma20 > 1.5) risks.push("Price is extended more than 1.5 ATR above EMA20; chasing risk is elevated.");
  if (input.strategy === "positional" && !benchmarkConstructive) risks.push("Nifty 50 is below its daily EMA20, so broad-market confirmation is weak.");
  if (!risks.length) risks.push("No technical risk flag crossed its threshold; company news, results, gaps and slippage remain outside this screen.");

  const grade: CandidateResult["grade"] = totalScore >= 78 ? "A" : totalScore >= 64 ? "B" : "C";
  const status: CandidateResult["status"] = input.strategy === "swing"
    ? "Tomorrow research candidate"
    : grade === "A" ? "Advance to deeper work"
      : grade === "B" ? "Watchlist / needs trigger" : "Screen flag only";
  const audit = state === "pre_breakout"
    ? ["T0 not assigned: the most recent six completed bars did not meet every breakout rule."]
    : [
      `T0 is the completed NSE trading bar dated ${isoDate(t0!.bar.time)}; T1 is the next bar in the data, not calendar date +1.`,
      ...(t1 ? [
        `CMP ${t1.close >= t0!.bar.open ? "passed" : "failed"} T0 open and ${t1.close >= t0!.bar.low ? "passed" : "failed"} T0 low.`,
        `T0 retracement is ${round(t1RetracementPct ?? 0, 1)}%; hard rejection begins above 80%.`,
      ] : ["T1 is not available yet; no continuation points were awarded."]),
    ];

  return {
    symbol,
    name: input.dailySeries.meta?.longName ?? input.dailySeries.meta?.shortName,
    model: input.strategy === "swing" ? "tomorrow_momentum" : "positional",
    score: totalScore,
    scoreBeforeCaps,
    setupQuality,
    triggerScore,
    grade,
    status,
    setup,
    state,
    stateLabel,
    asOf: new Date(last.time * 1000).toISOString(),
    price: round(last.close),
    changePct: round(percentChange(last.close, previous.close)),
    scoreBreakdown,
    scoreMaximums: maximums,
    scoreCaps,
    patterns,
    trigger: {
      t0Date: t0 ? isoDate(t0.bar.time) : null,
      t1Date: t0 && t0.index + 1 <= lastIndex ? isoDate(daily[t0.index + 1].time) : null,
      pivot: t0 ? round(t0.pivot) : round(setupPivot),
      breakoutBuffer: t0 ? round(t0.buffer) : round(Math.max(atr14 * 0.25, setupPivot * 0.003)),
      t0VolumeRatio: t0 ? round(t0.volumeRatio, 2) : null,
      t0RangeAtr: t0 ? round(t0.rangeAtr, 2) : null,
      t0CloseLocation: t0 ? round(t0.clv, 2) : null,
      t0StrengthPct: t0 ? round(t0.strengthPct, 1) : null,
      t1GapPct: isNumber(t1GapPct) ? round(t1GapPct, 1) : null,
      t1RetracementPct: isNumber(t1RetracementPct) ? round(t1RetracementPct, 1) : null,
      t1VolumeDryUpRatio: isNumber(t1VolumeDryUpRatio) ? round(t1VolumeDryUpRatio, 2) : null,
      t1CloseLocation: isNumber(t1CloseLocation) ? round(t1CloseLocation, 0) : null,
      t1RecoveryPct: isNumber(t1RecoveryPct) ? round(t1RecoveryPct, 1) : null,
      distanceFromT0HighPct: isNumber(distanceFromT0HighPct) ? round(distanceFromT0HighPct, 1) : null,
      audit,
    },
    metrics: {
      ema: Object.fromEntries(Object.entries(ema).map(([key, value]) => [key, isNumber(value) ? round(value) : null])),
      weeklyEma: Object.fromEntries(Object.entries(weeklyEma).map(([key, value]) => [key, isNumber(value) ? round(value) : null])),
      intradayEma: Object.fromEntries(Object.entries(intradayEma).map(([key, value]) => [key, isNumber(value) ? round(value) : null])),
      rsi14: isNumber(rsi14) ? round(rsi14, 1) : null,
      weeklyRsi14: isNumber(weeklyRsi14) ? round(weeklyRsi14, 1) : null,
      intradayRsi14: isNumber(intradayRsi14) ? round(intradayRsi14, 1) : null,
      macdHistogram: isNumber(macd.histogram) ? round(macd.histogram, 2) : null,
      weeklyMacdHistogram: isNumber(weeklyMacd.histogram) ? round(weeklyMacd.histogram, 2) : null,
      intradayMacdHistogram: isNumber(intradayMacd.histogram) ? round(intradayMacd.histogram, 2) : null,
      adx14: isNumber(adx14) ? round(adx14, 1) : null,
      atr14: round(atr14),
      atrPct: round(atrPct, 1),
      volumeRatio20d: isNumber(volumeRatio20d) ? round(volumeRatio20d, 2) : null,
      volumeRatio50d: isNumber(volumeRatio50d) ? round(volumeRatio50d, 2) : null,
      sessionVolumeRatio20d: isNumber(sessionRatio) ? round(sessionRatio, 2) : null,
      cmf20: isNumber(cmf20) ? round(cmf20, 2) : null,
      relativeStrength20d: isNumber(relativeStrength20d) ? round(relativeStrength20d, 1) : null,
      averageTurnoverCrore: round(averageTurnoverCrore, 1),
      emaSqueezeAtr: round(squeeze.spreadAtr, 2),
      emaSqueezePercentile: round(squeeze.percentile, 0),
      emaSqueezeDuration: squeeze.duration,
      baseDepthPct: round(baseDepthPct, 1),
      rangeContractionRatio: round(rangeContractionRatio, 2),
      accumulationDays20: profile.accumulationDays,
      distributionDays20: profile.distributionDays,
      upDownVolumeRatio20d: isNumber(profile.upDownRatio) ? round(profile.upDownRatio, 2) : null,
    },
    levels: {
      supports: levels.supports.map((level) => round(level)),
      resistances: levels.resistances.map((level) => round(level)),
      entryGate,
      noChaseAbove: input.strategy === "swing"
        ? `Do not chase above Rs ${round(noChasePrice)}; wait for a controlled pullback if price opens beyond it.`
        : "No fixed no-chase ceiling in positional mode; use the entry gate and invalidation.",
      invalidation: `Technical setup weakens below Rs ${round(invalidationLevel)} on a completed closing basis.`,
      targets: levels.resistances.slice(0, 2).map((level) => round(level)),
    },
    reasons,
    risks,
    evidence: [
      "Yahoo Finance chart history: five-year daily bars",
      "Yahoo Finance chart history: 60-day / 15-minute bars",
      ...(input.strategy === "positional" ? ["Nifty 50 benchmark: 20-session relative-strength and EMA20 regime comparison"] : ["Tomorrow model uses only the stock's own price, volume and derived indicators"]),
      "Ticker identity, freshness, completed-candle, history-depth and liquidity gates checked before scoring",
      "Accumulation is a price/volume proxy; it does not identify institutions or beneficial owners",
      `Expected breakout-volume baseline: ${confirmationVolume.toLocaleString("en-IN")} shares`,
    ],
  };
}
