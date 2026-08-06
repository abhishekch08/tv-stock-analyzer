# SignalDesk V4.1 triple-Bible model — traceability and fidelity contract

This document is the auditable bridge from the three user-supplied knowledge bases to the production rule engine. The application does not import any earlier SignalDesk scoring assumptions.

## Authoritative sources and verified integrity

| Source | Size / lines | SHA-256 | Audit result |
|---|---:|---|---|
| `MASTER_TRADING_INVESTING_KNOWLEDGE_BASE.md` | 953,828 bytes / 28,647 lines | `7486A0462FF7383DFA68F153BDFF6B203CF3F675A30742D849DA4347CB982AC4` | Canonical layer read completely; 36 embedded lecture blocks independently re-hashed and all matched their declared source hashes and line counts. |
| `TRADING_STRATEGIES_PDF_KNOWLEDGE_BASE.md` | 375,125 bytes / 8,951 lines | `308A851125D8D5AEB8CF237349A5E6EC8CD3BF1A3491A1A1B1EBE356D4DA8084` | Canonical and page-atlas layers read completely; all 113 pages and all 226 pypdf/pdfplumber payloads independently re-hashed and matched. |
| `OUTPERFORMX_BUYER_URGENCY_KNOWLEDGE_BASE.md` | 127,676 bytes / 3,280 lines | `E688F404D364C0F3803608A7A226A724C411DA5C3CC841AC76D86B3F12B4B558` | Canonical layer, exact Source A archive, exact Source B archive and binary-source audit read completely. Embedded A (36,742 chars; `bbbb05f4…`) and B (32,224 chars; `eff902a8…`) payload hashes and declared lengths independently matched. |

The canonical layers govern model behavior. Archive examples and screenshots supply context and provenance, but never become live ticker signals.

## Precedence and conflict policy

1. An explicit formula or threshold tied to a named setup family outranks narrative guidance.
2. Explicit narrative outranks an annotated historical chart; a chart outranks a historical dashboard state; inference ranks last.
3. A threshold is never generalized across setup families. For example, 21-day U/D volume is ≥1.25 for the canonical breakout preference, ≥2 for a 10-EMA pullback, ≥1.2 for a 20-EMA pullback, and >3 for strong momentum.
4. The demonstrated swing-high funnel's U/D >1 is preserved in the displayed threshold text, while the canonical ≥1.25 preference is the implemented qualification threshold.
5. DCR is implemented as `(close − low) / (high − low) × 100`. Its 45%, 60–65%, 70%, 79%, and 90% references remain setup/context dependent; no single universal DCR gate exists.
6. DEMA means **Daily EMA** in these sources, not Double Exponential Moving Average.
7. A reproducible standard GMMA or TTM calculation is labeled a proxy. Exact Pro-Setups colors, trend bars, IV labels and Fundamental Score are never reconstructed from guesswork.
8. RS line excess return and a full-universe proprietary RS Rating are separate fields. The former is computed versus Nifty 500; the latter is `unknown` without licensed/universe data.
9. Institutional Volume is treated as an abnormal price-volume participation proxy. It never asserts the identity of a buyer.
10. Position allocation and position risk remain separate. Position risk is `allocation × stop distance`; the setup timeframe owns the stop and exit.
11. The third Bible's nine technical tests run before setup-family ranking. General candidates need at least 7/9; 8–9 is stronger. Newly rising EMA50 transitions may enter only the separate Emerging Leader bucket.
12. Third-Bible extension does not erase leadership evidence. Extended names are kept in an `extended_leader` bucket and ranked below actionable candidates until a fresh base/reset appears.
13. OutperformX's exact Alpha formula is explicitly protected and modified from textbook Alpha. Production therefore uses a separately named 21/50-session benchmark-excess-return proxy; exact dots, colors and `H` markers remain `unknown`.
14. Multiple gaps/circuits and abnormal volume are demand evidence, not automatic entries. OHLCV cannot prove institutional buyer identity or exact circuit-limit metadata.

## Shared decision order

Implemented from Master Bible §§2.3, 4–7, 10–14, 18.7 and PDF Bible §§1–4, 13–15:

1. Verify NSE security identity.
2. Remove an incomplete live daily candle.
3. Require at least 220 completed daily bars and 80 15-minute bars.
4. Require non-stale, non-zero price/volume data.
5. Calculate the Nifty 500 regime gate: EMA10 above rising EMA20 and EMA50 rising.
6. Derive transparent daily/weekly trend and stage proxies; never claim proprietary trend-bar identity.
7. Apply the nine-test technical funnel and classify the stock as Actionable, Extended Leader, Emerging Leader, or Reject/Cooldown. The 50-day turnover test is exactly `50-day average volume × current price ÷ 10,000,000`; production uses the conservative ₹20 crore hard floor.
8. Evaluate only the setup families applicable to the selected holding lens, including Buyer Urgency / MTAR.
9. Apply each family's structural prerequisites, exact family thresholds, confirmations and trigger independently.
10. Mark each check `pass`, `fail`, `unknown`, or `not_applicable` with its evidence level and source section.
11. Define the completed trigger, structural invalidation, stock-speed management EMA and risk formula.
12. Rank actionable candidates first by status (`qualified` > `watch` > `missing evidence`) and then by weighted match inside the same family. Never blend points between families.

## Family implementation map

| Production family | Primary Bible anchors | Reproducible rules |
|---|---|---|
| Swing-high / pivot breakout | PDF §§5.1–5.2; Master §§3.6, 7–9 | Stage 2, rising EMA50, ≤10% above EMA50, U/D ≥1.25, tight range, buffered 20-day pivot close, ≥1.25x volume proxy, strong DCR, 15-minute support. |
| 10-EMA pullback | PDF §§7.1–7.5 | Market gate, Stage 2, EMA10 > rising EMA20, rising EMA50, U/D ≥2, 0–1% above EMA10, ≥3.13% above EMA50, contracting volume, completed reversal. |
| 20-EMA pullback | PDF §§7.1–7.5 | Same trend prerequisites, U/D ≥1.2, 0.21–2% above EMA20, ≥3% above EMA50, contracting volume, completed reversal. |
| 50-EMA pullback | PDF §§7.1–7.5; Master §8.1 | Market/Stage 2 and rising EMA50, 0.15–3% above EMA50, daily green/yellow within weekly constructive trend, volume contraction, completed reversal. |
| Strong momentum resting for a pause | PDF §§8.1–8.3 | Basic momentum, ≥10% above rising EMA50, 1-month gain >20% or 3-week range >30%, U/D >3, within 3% of EMA10 or 3-day range <3%, pause breakout. |
| Three Weeks Tight Close | PDF §6.1 and page 001 atlas | Existing winner, three closes within 1.5%, narrow range, contracting weekly volume, range-break add-on, tight-range-low stop. |
| High Tight Flag / Powerplay | PDF §6.2 | ≥100% pole in 4–8 weeks, 10–25% flag over 3–6 weeks, lower flag volume, EMA10/20 hold, flag-high trigger. The ≥80% scan remains a funnel, not final qualification. |
| TTM Squeeze release | PDF §6.4 | Standard Bollinger-inside-Keltner squeeze, Bollinger gap ≤13%, Stage 2/rising EMA50, price release and volume support. Squeeze alone never qualifies direction. |
| IV Pause | Master §8.5 and L32–L33; PDF §4.4 | Transparent ≥1.5x 50-day abnormal-volume proxy, strong price/DCR context, 2–15-session pause, IV support hold, lower pause volume, pause-high trigger. |
| N-pattern continuation | Master §8.3 | First impulse, controlled higher-low retracement, supply contraction, second-leg break above the first-leg high. |
| Weekly momentum flag | Master §8.4 and L35 | Weekly momentum leg, shallow controlled 2–5-week pause, weekly volume contraction, DCR context and flag-high trigger. |
| Fake breakdown / undercut reclaim | PDF §9 | New five-day-low undercut in an uptrend; within seven days close above breakdown-day high; high DCR/range/volume support. |
| 50-DEMA positional reversal | Master §8.1 | Recent EMA50-zone test, rising/new-rising EMA50, completed reclaim, DCR and volume support; no extended-candle chase. |
| Support-zone bounce | PDF §3 and §7; Master §§3.6, 8.1 | Rising EMA50, transparent -1% to +3% support zone, completed bullish/high-DCR bounce and participation support. The zone width is explicitly labeled an implementation inference. |
| End Pattern + EMA squeeze + IV | Master §8.2 | Tight right-hand side, EMA5/10/20/50 compression, non-Stage-4 context, fresh abnormal-volume proxy and completed end-pattern break. |
| Power Earnings Gap pause | PDF §6.3 and §10; Master §§8.7, 14 | Gap/volume/DCR proxy, gap hold and post-gap pause. Verified earnings attribution is a required `unknown` without an event calendar, so this family cannot become qualified from OHLCV alone. |
| Buyer Urgency / MTAR | OutperformX/Buyer Urgency KB §§2–8 | Nine-test acceptance, established/emerging trend, prior impulse, 4–5-day or 2–3+-week base, higher-low/decreasing-drawdown proxy, volume dry-up/expansion, IV proxy, EMA10/20/50 support, transparent 21/50-day outperformance and completed pivot/DCR/volume trigger. Exact modified Alpha and sector confirmation remain unknown. |

## Metrics kept distinct

- Daily, weekly and 15-minute EMA 5/10/20/50/100/150/200.
- Rising/new-rising EMA20 and EMA50 states.
- Standard GMMA short cloud (3/5/8/10/12/15) and long cloud (30/35/40/45/50/60), explicitly labeled proxy.
- RSI14 and MACD histogram on daily, weekly and 15-minute bars; ADX14 and ATR14 on daily bars.
- DCR, 21-day U/D volume ratio, 20- and 50-day relative-volume ratios, session volume ratio and 20-day rupee turnover.
- EMA10/20/50 distance percentages.
- Nifty 500 RS-line excess returns over 20 and 63 sessions; never labeled RS Rating.
- EMA5/10/20/50 spread in ATR, its 126-session percentile and compression duration.
- Standard TTM squeeze state and Bollinger-band width percentage.
- Last abnormal-volume proxy date, days since, volume ratio and DCR.
- 50-day rupee turnover; percent below the 52-week high; Bollinger %B; recent inside-bar count; price-volume damage flag.
- Transparent 21- and 50-session excess return versus Nifty 500 plus early-emerging, linear-leader, healthy-reset/reclaim, short-term-reset, choppy and underperforming proxy states.
- Nine-test acceptance count, funnel bucket and EMA10/20/50 management speed.

## Deliberately unavailable inputs

These are displayed as `unknown`, receive no fabricated value, and are not silently converted to zero:

- exact proprietary trend-bar, GMMA-color, IV, IE, L4 Pro Setup and Fundamental Score calculations;
- full-universe RS Ratings and licensed cross-sectional ranks;
- sector/industry mapping, leadership clusters and breadth without a validated sector feed;
- quarterly filings, diluted EPS normalization, sales/earnings/margin acceleration, Code33, ROE/ROCE/incremental returns and valuation without a filing-quality source;
- verified earnings calendar, corporate actions, news catalysts and result-impact classification;
- insider open-market transactions and beneficial-owner identity;
- manipulation, circuits and order-book facts that cannot be proven from adjusted OHLCV alone.
- exact protected OutperformX modified Alpha calculation, risk-free-rate treatment, purple/yellow/dot/`H` marker semantics and preferred SmallMidcap 400 benchmark feed.

These omissions are fidelity controls, not missing implementation work to be replaced with guesses.

## Ranking semantics

`readinessScore` is the passed weight divided by known weight **inside the strongest applicable family**. `completeness` is known weight divided by total family weight. Status is determined before ranking:

- `qualified`: no hard prerequisite failed and every defined trigger check passed;
- `watch`: structure remains viable but one or more trigger checks have not passed;
- `missing_evidence`: a required check is unavailable;
- `rejected`: a hard structural prerequisite failed.

The score is not a probability, expected return, price target or promise of next-day movement.

The final top-10 queue sorts by funnel/action tier, number of technical-acceptance tests passed, strongest-family match, 21-day outperformance proxy and 50-day turnover. This preserves hard structure and trigger priority while using outperformance/liquidity only as transparent tie-breakers.

## Regression protections

The automated tests lock:

- the U/D threshold matrix;
- the exact 20- and 50-EMA pullback distance bands;
- DCR arithmetic;
- family count and absence of the retired blended score;
- required `unknown` behavior for proprietary RS, sector leadership and earnings attribution;
- identity, history-depth, Nifty 500 and completed-candle reliability gates;
- the public explanation that a family match is not a return forecast.
- the 9-test funnel, 7/9 acceptance rule, Buyer Urgency family and protected-Alpha `unknown` state;
- top-10 output and both bulk-ticker and paired Daily/Weekly chart-image intake modes.
