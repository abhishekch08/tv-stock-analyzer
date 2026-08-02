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

export type CandidateResult = {
  symbol: string;
  name?: string;
  score: number;
  grade: "A" | "B" | "C";
  status: "Advance to deeper work" | "Watchlist / needs trigger" | "Screen flag only";
  setup: "Breakout confirmation" | "Pullback confirmation" | "Wait for proof";
  asOf: string;
  price: number;
  changePct: number;
  scoreBreakdown: {
    trend: number;
    momentum: number;
    volume: number;
    location: number;
    liquidity: number;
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
    sessionVolumeRatio20d: number | null;
    cmf20: number | null;
    relativeStrength20d: number | null;
    averageTurnoverCrore: number | null;
  };
  levels: {
    supports: number[];
    resistances: number[];
    entryGate: string;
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

const isNumber = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value);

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
  const sourceIndexes: number[] = [];
  values.forEach((_, index) => {
    if (isNumber(fast[index]) && isNumber(slow[index])) {
      macdValues.push((fast[index] as number) - (slow[index] as number));
      sourceIndexes.push(index);
    }
  });
  const signals = computeEma(macdValues, 9);
  const last = macdValues.length - 1;
  const signal = signals[last];
  return {
    line: macdValues[last] ?? null,
    signal,
    histogram: isNumber(signal) ? macdValues[last] - signal : null,
    sourceIndex: sourceIndexes[last],
  };
}

function computeAtr(bars: Bar[], period = 14) {
  if (bars.length <= period) return null;
  const trueRanges = bars.map((bar, index) => {
    if (index === 0) return bar.high - bar.low;
    return Math.max(
      bar.high - bar.low,
      Math.abs(bar.high - bars[index - 1].close),
      Math.abs(bar.low - bars[index - 1].close),
    );
  });
  let value = trueRanges.slice(1, period + 1).reduce((sum, item) => sum + item, 0) / period;
  for (let index = period + 1; index < trueRanges.length; index += 1) {
    value = ((value * (period - 1)) + trueRanges[index]) / period;
  }
  return value;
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
  const moneyFlowVolume = sample.reduce((sum, bar) => {
    const range = bar.high - bar.low;
    const multiplier = range ? (((bar.close - bar.low) - (bar.high - bar.close)) / range) : 0;
    return sum + (multiplier * bar.volume);
  }, 0);
  return moneyFlowVolume / totalVolume;
}

function weeklyBars(daily: Bar[]) {
  const result: Bar[] = [];
  for (const bar of daily) {
    const date = new Date(bar.time * 1000);
    const day = (date.getUTCDay() + 6) % 7;
    date.setUTCDate(date.getUTCDate() - day);
    const key = date.toISOString().slice(0, 10);
    const previous = result[result.length - 1] as (Bar & { key?: string }) | undefined;
    if (!previous || previous.key !== key) {
      result.push({ ...bar, key } as Bar & { key: string });
    } else {
      previous.high = Math.max(previous.high, bar.high);
      previous.low = Math.min(previous.low, bar.low);
      previous.close = bar.close;
      previous.volume += bar.volume;
      previous.time = bar.time;
    }
  }
  return result;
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
  const current = values.at(-1) as number;
  const baseline = average(values.slice(-21, -1));
  return baseline ? current / baseline : null;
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
    return groups.map((items) => ({
      value: average(items) as number,
      touches: items.length,
    }));
  };
  const supportCandidates = cluster(lows)
    .filter((level) => level.value < current * 1.008)
    .sort((a, b) => (b.value - a.value) || (b.touches - a.touches));
  const resistanceCandidates = cluster(highs)
    .filter((level) => level.value > current * 0.992)
    .sort((a, b) => (a.value - b.value) || (b.touches - a.touches));
  return {
    supports: supportCandidates.slice(0, 3).map((level) => level.value),
    resistances: resistanceCandidates.slice(0, 3).map((level) => level.value),
  };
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

  const last = daily.at(-1) as Bar;
  const previous = daily.at(-2) as Bar;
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
  const rsi14 = computeRsi(closes);
  const weeklyRsi14 = computeRsi(weeklyCloses);
  const intradayRsi14 = computeRsi(intradayCloses);
  const macd = computeMacd(closes);
  const weeklyMacd = computeMacd(weeklyCloses);
  const intradayMacd = computeMacd(intradayCloses);
  const atr14 = computeAtr(daily) as number;
  const adx14 = computeAdx(daily);
  const cmf20 = computeCmf(daily);
  const avgVolume20 = average(daily.slice(-20).map((bar) => bar.volume));
  const volumeRatio20d = avgVolume20 ? last.volume / avgVolume20 : null;
  const sessionRatio = sessionVolumeRatio(intraday);
  const avgTurnover = average(daily.slice(-20).map((bar) => bar.close * bar.volume));
  const averageTurnoverCrore = avgTurnover ? avgTurnover / 10_000_000 : null;
  if (!averageTurnoverCrore || averageTurnoverCrore < 2) {
    return { symbol, reason: `Average 20-day turnover is only Rs ${round(averageTurnoverCrore ?? 0, 1)} crore.` };
  }

  const stock20 = closes.length > 20 ? percentChange(closes.at(-1) as number, closes.at(-21) as number) : 0;
  const benchmark20 = benchmarkCloses.length > 20
    ? percentChange(benchmarkCloses.at(-1) as number, benchmarkCloses.at(-21) as number)
    : 0;
  const relativeStrength20d = stock20 - benchmark20;
  const levels = pivotLevels(daily, last.close, atr14);
  if (!levels.supports.length) levels.supports.push(Math.min(...daily.slice(-20).map((bar) => bar.low)));
  if (!levels.resistances.length) levels.resistances.push(Math.max(...daily.slice(-20).map((bar) => bar.high)));
  const nearestSupport = levels.supports[0];
  const nearestResistance = levels.resistances[0];
  const downside = Math.max(last.close - nearestSupport, atr14 * 0.45);
  const upside = Math.max(nearestResistance - last.close, 0);
  const rewardRisk = downside ? upside / downside : 0;

  let trend = 0;
  if (isNumber(ema["20"]) && last.close > ema["20"]) trend += 5;
  if (isNumber(ema["50"]) && last.close > ema["50"]) trend += 5;
  if (isNumber(ema["100"]) && last.close > ema["100"]) trend += 4;
  if (isNumber(ema["200"]) && last.close > ema["200"]) trend += 4;
  if (isNumber(ema["5"]) && isNumber(ema["10"]) && ema["5"] > ema["10"]) trend += 3;
  if (isNumber(ema["10"]) && isNumber(ema["20"]) && ema["10"] > ema["20"]) trend += 3;
  if (isNumber(ema["20"]) && isNumber(ema["50"]) && ema["20"] > ema["50"]) trend += 3;
  if (isNumber(weeklyEma["20"]) && weekly.at(-1)!.close > weeklyEma["20"]) trend += 2;
  if (isNumber(weeklyEma["20"]) && isNumber(weeklyEma["50"]) && weeklyEma["20"] > weeklyEma["50"]) trend += 1;
  trend = Math.min(30, trend);

  let momentum = 0;
  if (isNumber(rsi14) && rsi14 >= 50 && rsi14 <= 68) momentum += 7;
  else if (isNumber(rsi14) && rsi14 >= 44 && rsi14 <= 72) momentum += 4;
  if (isNumber(macd.histogram) && macd.histogram > 0) momentum += 7;
  if (relativeStrength20d > 5) momentum += 6;
  else if (relativeStrength20d > 0) momentum += 4;
  if (isNumber(intradayRsi14) && intradayRsi14 >= 50 && intradayRsi14 <= 68) momentum += 3;
  if (isNumber(intradayMacd.histogram) && intradayMacd.histogram > 0) momentum += 2;
  momentum = Math.min(25, momentum);

  let volume = 0;
  if (isNumber(volumeRatio20d) && volumeRatio20d >= 1.2 && volumeRatio20d <= 3) volume += 8;
  else if (isNumber(volumeRatio20d) && volumeRatio20d >= 0.8) volume += 4;
  if (isNumber(cmf20) && cmf20 > 0.05) volume += 6;
  else if (isNumber(cmf20) && cmf20 > 0) volume += 3;
  if (isNumber(sessionRatio) && sessionRatio >= 1.1) volume += 6;
  else if (isNumber(sessionRatio) && sessionRatio >= 0.8) volume += 3;
  volume = Math.min(20, volume);

  let location = 0;
  if (rewardRisk >= 2.2) location += 8;
  else if (rewardRisk >= 1.5) location += 6;
  else if (rewardRisk >= 1) location += 3;
  const extensionFromEma20 = isNumber(ema["20"]) ? (last.close - ema["20"]) / atr14 : 9;
  if (extensionFromEma20 >= -0.5 && extensionFromEma20 <= 1) location += 5;
  else if (extensionFromEma20 <= 1.75) location += 2;
  const supportDistancePct = Math.abs(percentChange(last.close, nearestSupport));
  const resistanceDistancePct = Math.abs(percentChange(nearestResistance, last.close));
  if (supportDistancePct <= 3) location += 5;
  else if (resistanceDistancePct <= 2.2 && isNumber(macd.histogram) && macd.histogram > 0) location += 5;
  if (isNumber(adx14) && adx14 >= 20) location += 2;
  location = Math.min(20, location);

  let liquidity = 1;
  if (averageTurnoverCrore >= 20) liquidity = 5;
  else if (averageTurnoverCrore >= 10) liquidity = 4;
  else if (averageTurnoverCrore >= 5) liquidity = 3;
  else if (averageTurnoverCrore >= 2) liquidity = 2;

  const totalScore = Math.min(100, Math.max(0, trend + momentum + volume + location + liquidity));
  const setup: CandidateResult["setup"] = resistanceDistancePct <= 2.2 && isNumber(macd.histogram) && macd.histogram > 0
    ? "Breakout confirmation"
    : supportDistancePct <= 3.2 && isNumber(ema["50"]) && last.close > ema["50"]
      ? "Pullback confirmation"
      : "Wait for proof";
  const confirmationVolume = round(avgVolume20 ?? last.volume, 0);
  const intradayTrigger = isNumber(intradayEma["20"]) ? intradayEma["20"] : last.close;
  const entryGate = setup === "Breakout confirmation"
    ? `Daily close above Rs ${round(nearestResistance)} with volume near or above ${confirmationVolume.toLocaleString("en-IN")}.`
    : setup === "Pullback confirmation"
      ? `Rs ${round(nearestSupport)} support holds, followed by a 15-minute close above Rs ${round(intradayTrigger)}.`
      : `Wait for a controlled retest of Rs ${round(nearestSupport)} or a volume-backed close above Rs ${round(nearestResistance)}.`;
  const invalidationLevel = Math.max(0, nearestSupport - (atr14 * (input.strategy === "positional" ? 0.6 : 0.35)));

  const reasons = [
    explainEmaStack(last.close, ema),
    `20-session relative strength is ${relativeStrength20d >= 0 ? "+" : ""}${round(relativeStrength20d, 1)} percentage points versus Nifty 50.`,
    `Daily RSI is ${round(rsi14 ?? 0, 1)} and MACD histogram is ${isNumber(macd.histogram) && macd.histogram > 0 ? "positive" : "not yet positive"}.`,
    `Price is ${round(supportDistancePct, 1)}% from nearest support with ${round(rewardRisk, 1)}x reward/risk to first resistance.`,
  ];
  const risks: string[] = [];
  if (!isNumber(volumeRatio20d) || volumeRatio20d < 0.8) risks.push("Latest daily volume is below its 20-day average; participation is not confirmed.");
  if (isNumber(cmf20) && cmf20 < 0) risks.push("20-day Chaikin Money Flow is negative, indicating distribution pressure.");
  if ((atr14 / last.close) * 100 > 5) risks.push("Daily ATR exceeds 5% of price; overnight and stop-out risk is elevated.");
  if (extensionFromEma20 > 1.5) risks.push("Price is extended more than 1.5 ATR above the EMA20; chasing risk is high.");
  if (!risks.length) risks.push("No major technical risk flag cleared the threshold; news and gap risk still remain.");

  const grade: CandidateResult["grade"] = totalScore >= 72 ? "A" : totalScore >= 58 ? "B" : "C";
  const status: CandidateResult["status"] = grade === "A"
    ? "Advance to deeper work"
    : grade === "B"
      ? "Watchlist / needs trigger"
      : "Screen flag only";

  return {
    symbol,
    name: input.dailySeries.meta?.longName ?? input.dailySeries.meta?.shortName,
    score: totalScore,
    grade,
    status,
    setup,
    asOf: new Date(last.time * 1000).toISOString(),
    price: round(last.close),
    changePct: round(percentChange(last.close, previous.close)),
    scoreBreakdown: { trend, momentum, volume, location, liquidity },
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
      atrPct: round((atr14 / last.close) * 100, 1),
      volumeRatio20d: isNumber(volumeRatio20d) ? round(volumeRatio20d, 2) : null,
      sessionVolumeRatio20d: isNumber(sessionRatio) ? round(sessionRatio, 2) : null,
      cmf20: isNumber(cmf20) ? round(cmf20, 2) : null,
      relativeStrength20d: round(relativeStrength20d, 1),
      averageTurnoverCrore: round(averageTurnoverCrore, 1),
    },
    levels: {
      supports: levels.supports.map((level) => round(level)),
      resistances: levels.resistances.map((level) => round(level)),
      entryGate,
      invalidation: `Technical setup weakens below Rs ${round(invalidationLevel)} on a closing basis.`,
      targets: levels.resistances.slice(0, 2).map((level) => round(level)),
    },
    reasons,
    risks,
    evidence: [
      "Yahoo Finance chart history: 5-year daily bars",
      "Yahoo Finance chart history: 60-day / 15-minute bars",
      "Nifty 50 benchmark: 20-session relative-strength comparison",
      "Ticker identity and freshness checks completed before scoring",
    ],
  };
}
