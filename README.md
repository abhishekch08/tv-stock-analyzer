# SignalDesk NSE Watchlist Analyzer

SignalDesk turns TradingView watchlist screenshots or pasted NSE symbols into a family-classified research queue. Version 4 is derived exclusively from the two user-supplied Bible knowledge bases; the retired generic tomorrow/positional scoring model is not used.

## What it does

- performs browser-local OCR and requires human confirmation before analysis;
- validates symbols against an embedded official NSE equity master, with explicit correction suggestions;
- loads five-year daily and 60-day 15-minute OHLCV histories;
- uses Nifty 500 (`^CRSLDX`) for the stated long-regime gate and RS-line comparisons;
- calculates EMA 5/10/20/50/100/150/200 on daily, weekly and 15-minute bars;
- evaluates sixteen independent setup families, including breakouts, 10/20/50-EMA pullbacks, momentum rests, 3WTC, HTF, TTM squeeze, IV pause, N-pattern, weekly flag, fake breakdown and reversals;
- returns each rule as `pass`, `fail`, `unknown`, or `not applicable` with source and evidence level;
- ranks up to five research candidates without forcing a result;
- displays structural entry and invalidation conditions, support/resistance and position-risk logic;
- provides a persistent light/dark theme and larger readable type.

## Ranking semantics

The displayed family match is the passed weight divided by known weight inside the strongest applicable setup family. It is not a probability, expected return, price target or next-day prediction. Families do not lend points to each other.

## Fidelity controls

Exact proprietary trend bars, GMMA colors, Fundamental Score, RS Rating and participant identity are never guessed. Standard GMMA, TTM and abnormal-volume calculations are labeled transparent proxies. Sector leadership, filings, fundamentals, earnings attribution, event risk and insider data remain explicit unknowns until a validated source is connected.

See [the Bible-model traceability contract](docs/BIBLE_MODEL_TRACEABILITY.md) for the source hashes, precedence rules, conflict register and requirement-to-code map.

## Local development

```bash
npm install
npm run dev
```

Quality checks:

```bash
npm test
npm run lint
```

## Data and risk

OHLCV and benchmark history come from Yahoo Finance chart endpoints; symbol validation is anchored to the local NSE equity master. The site is a public-equity research funnel, not investment advice. No technical process can guarantee an extraordinary move tomorrow.
