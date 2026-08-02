# SignalDesk / TV Stock Analyzer

SignalDesk turns TradingView watchlist screenshots into a verified NSE ticker list, then ranks the five strongest technical research candidates for the next session.

It is deliberately fail-closed: OCR is treated as a draft, the user must verify the normalized symbols, and stocks with incomplete, stale, mismatched, or illiquid data are excluded rather than scored.

## What it analyzes

- 15-minute, daily, and weekly price structure
- EMA 5, 10, 20, 50, 100, 150, and 200 on every timeframe
- RSI, MACD histogram, ADX, ATR, and Chaikin Money Flow
- daily and current-session volume ratios
- 20-session relative strength versus Nifty 50
- pivot-cluster support and resistance
- reward/risk, entry confirmation, invalidation, liquidity, reasons, and risks

The 100-point research-priority score is: trend 30, momentum 25, volume and flow 20, price location 20, and liquidity 5.

## Reliability flow

1. OCR runs locally in the browser with Tesseract.js. Screenshots are not uploaded.
2. Extracted tokens are checked against the official NSE equity master. Yahoo Finance identity checks are used as a disclosed fallback.
3. The user confirms the exact verified list before analysis.
4. The API checks symbol identity, data age, daily/intraday history depth, price consistency, market-session state, and average rupee turnover.
5. Only candidates that clear every gate can enter the ranking. Rejections include exact reasons.

No tool can promise zero mistakes. This design makes uncertainty visible and requires a human checkpoint before market data is requested.

## Run locally

Requires Node.js 22.13 or newer.

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

```bash
npm test
npm run lint
```

## Architecture

- Vinext / React frontend and Cloudflare-compatible API routes
- Tesseract.js for in-browser OCR
- official NSE equity master for symbol validation
- Yahoo Finance chart history for OHLCV data and Nifty 50 benchmark
- deterministic TypeScript indicator engine with unit tests

Python was considered, but the production implementation uses TypeScript so OCR can remain private in the browser and the full-stack app can deploy as one Cloudflare Worker without a separate Python server.

The repository includes a small Python maintenance utility for the official master snapshot:

```bash
python scripts/refresh_nse_master.py
```

## Important

This is a technical research screener, not investment advice or an automated trading system. It does not place orders. Users should independently confirm corporate actions, news, liquidity, costs, and personal risk before trading.
