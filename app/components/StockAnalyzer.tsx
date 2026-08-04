"use client";

import { useMemo, useRef, useState } from "react";
import Image from "next/image";
import type { CandidateResult, RejectedCandidate, Strategy } from "../lib/analysis";

type ValidationResponse = {
  valid: string[];
  invalid: string[];
  suggestions?: Record<string, string[]>;
  source: string;
  warning?: string | null;
};

type AnalyzeResponse = {
  candidates: CandidateResult[];
  rejected: RejectedCandidate[];
  generatedAt: string;
  source: string;
  error?: string;
};

type UploadedImage = { file: File; url: string };

const STOP_WORDS = new Set([
  "SYMBOL", "CHANGE", "CHG", "PRICE", "VOLUME", "VOL", "WATCHLIST", "ALERT", "CLOSE",
  "OPEN", "HIGH", "LOW", "BUY", "SELL", "MARKET", "INDIA", "NIFTY", "SENSEX", "STOCKS",
  "NAME", "LAST", "CURRENCY", "INR", "TRADINGVIEW", "TECHNICALS", "OVERVIEW", "RATING",
]);

const EMA_PERIODS = [5, 10, 20, 50, 100, 150, 200];

function extractTickerCandidates(text: string) {
  const matches = text.toUpperCase().match(/[A-Z0-9][A-Z0-9&.-]{1,24}/g) ?? [];
  return [...new Set(matches
    .map((token) => token.replace(/^(NSE:|BSE:)/, "").replace(/\.NS$/, ""))
    .filter((token) => !STOP_WORDS.has(token))
    .filter((token) => /[A-Z]/.test(token))
    .filter((token) => !/^\d+[A-Z]?$/.test(token)))];
}

function parseSymbolInput(text: string) {
  return extractTickerCandidates(text.replace(/[,;|]/g, "\n"));
}

async function prepareForOcr(file: File) {
  const bitmap = await createImageBitmap(file);
  const scale = Math.max(2, Math.min(4, Math.floor(2600 / Math.max(bitmap.width, bitmap.height))));
  const canvas = document.createElement("canvas");
  canvas.width = bitmap.width * scale;
  canvas.height = bitmap.height * scale;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) return file;
  context.fillStyle = "white";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.filter = "grayscale(1) contrast(1.75)";
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = "high";
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return await new Promise<Blob>((resolve) => canvas.toBlob((blob) => resolve(blob ?? file), "image/png"));
}

function formatInr(value: number) {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 }).format(value);
}

function formatMetric(value: number | null, suffix = "") {
  return value === null ? "—" : `${value}${suffix}`;
}

function ThemeToggle() {
  function toggleTheme() {
    const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    try { window.localStorage.setItem("signaldesk-theme", next); } catch { /* device storage may be disabled */ }
  }

  return (
    <button className="theme-toggle" type="button" onClick={toggleTheme} aria-label="Toggle light or dark mode">
      <span aria-hidden="true">◐</span>
      <b>Theme</b>
    </button>
  );
}

function ScoreDial({ score }: { score: number }) {
  const degrees = Math.max(0, Math.min(100, score)) * 3.6;
  return (
    <div className="score-dial" style={{ "--score-angle": `${degrees}deg` } as React.CSSProperties}>
      <div><strong>{score}</strong><span>/100</span></div>
    </div>
  );
}

function MetricBar({ label, value, max }: { label: string; value: number; max: number }) {
  return (
    <div className="metric-bar">
      <div><span>{label}</span><b>{value}/{max}</b></div>
      <div className="metric-track"><span style={{ width: `${(value / max) * 100}%` }} /></div>
    </div>
  );
}

function ResultCard({ result, rank }: { result: CandidateResult; rank: number }) {
  const emaRows = [
    ["Daily", result.metrics.ema],
    ["Weekly", result.metrics.weeklyEma],
    ["15 min", result.metrics.intradayEma],
  ] as const;

  return (
    <article className="result-card">
      <div className="result-head">
        <div className="rank">{String(rank).padStart(2, "0")}</div>
        <div className="ticker-title">
          <div className="eyebrow-row">
            <span className={`grade grade-${result.grade.toLowerCase()}`}>Grade {result.grade}</span>
            <span className={`state-badge state-${result.state}`}>{result.stateLabel}</span>
            <span>{result.status}</span>
          </div>
          <h3>{result.symbol}</h3>
          <p>{result.name ?? "NSE listed equity"} · {result.setup}</p>
        </div>
        <div className="price-block"><strong>{formatInr(result.price)}</strong><span className={result.changePct >= 0 ? "positive" : "negative"}>{result.changePct >= 0 ? "+" : ""}{result.changePct}%</span></div>
        <ScoreDial score={result.score} />
      </div>

      <div className="headline-scores">
        <div><span>Setup quality</span><strong>{result.setupQuality}<small>/100</small></strong><p>{result.model === "tomorrow_momentum" ? "Base contraction and EMA trend alignment only." : "Base, trend, relative strength, volume behavior and risk."}</p></div>
        <div><span>{result.model === "tomorrow_momentum" ? "T0 trigger quality" : "Trigger / confirmation"}</span><strong>{result.triggerScore ?? "—"}<small>{result.triggerScore === null ? " awaiting T0" : "/100"}</small></strong><p>{result.triggerScore === null ? "Pre-breakout setups do not receive trigger points." : `T0 ${result.trigger.t0Date ?? "—"}${result.trigger.t1Date ? ` · T1 ${result.trigger.t1Date}` : ""}.`}</p></div>
        <div><span>{result.model === "tomorrow_momentum" ? "Tomorrow momentum score" : "Research-priority score"}</span><strong>{result.score}<small>/100</small></strong><p>Weighted subtotal {result.scoreBeforeCaps}/100{result.scoreCaps.length ? ` · ${result.scoreCaps.length} cap${result.scoreCaps.length === 1 ? "" : "s"} applied` : " · no score cap applied"}.</p></div>
      </div>

      <div className="result-grid">
        <section className="score-panel">
          <h4>State-adjusted scoring</h4>
          <MetricBar label="Base & pattern quality" value={result.scoreBreakdown.baseQuality} max={result.scoreMaximums.baseQuality} />
          <MetricBar label={result.model === "tomorrow_momentum" ? "EMA trend alignment" : "Trend & Nifty RS"} value={result.scoreBreakdown.trendRelativeStrength} max={result.scoreMaximums.trendRelativeStrength} />
          {result.scoreMaximums.t0Impulse > 0 && <MetricBar label="T0 impulse" value={result.scoreBreakdown.t0Impulse} max={result.scoreMaximums.t0Impulse} />}
          {result.scoreMaximums.t1Hold > 0 && <MetricBar label="T1 hold / continuation" value={result.scoreBreakdown.t1Hold} max={result.scoreMaximums.t1Hold} />}
          <MetricBar label="Volume behavior" value={result.scoreBreakdown.volumeBehavior} max={result.scoreMaximums.volumeBehavior} />
          <MetricBar label="Execution, R:R & liquidity" value={result.scoreBreakdown.executionRisk} max={result.scoreMaximums.executionRisk} />
        </section>

        <section className="thesis-panel">
          <h4>Why it ranked here</h4>
          <ul className="reason-list">{result.reasons.map((reason) => <li key={reason}>{reason}</li>)}</ul>
        </section>

        <section className="trade-plan">
          <div><span>Entry gate</span><strong>{result.levels.entryGate}</strong></div>
          <div><span>No-chase rule</span><strong>{result.levels.noChaseAbove}</strong></div>
          <div><span>Invalidation</span><strong>{result.levels.invalidation}</strong></div>
          <div className="level-row">
            <p><span>Support</span><strong>{result.levels.supports.map(formatInr).join(" · ")}</strong></p>
            <p><span>Resistance</span><strong>{result.levels.resistances.map(formatInr).join(" · ")}</strong></p>
          </div>
        </section>
      </div>

      <details className="deep-dive">
        <summary>Open pattern, T0/T1 and indicator audit</summary>
        <div className="audit-grid">
          <section>
            <h4>Pattern hierarchy</h4>
            {result.patterns.length ? result.patterns.map((pattern) => <div className="pattern-row" key={pattern.code}><div><strong>{pattern.name}</strong>{pattern.primary && <span>PRIMARY · SCORED ONCE</span>}</div><b>{pattern.confidence}%</b><p>{pattern.evidence.join(" ")}</p></div>) : <p className="empty-audit">No named pattern cleared the deterministic confidence floor.</p>}
          </section>
          <section>
            <h4>Trigger audit</h4>
            <dl className="trigger-facts">
              <div><dt>T0 / T1</dt><dd>{result.trigger.t0Date ?? "Not assigned"} / {result.trigger.t1Date ?? "—"}</dd></div>
              <div><dt>Pivot + buffer</dt><dd>{formatInr(result.trigger.pivot ?? 0)} + {formatInr(result.trigger.breakoutBuffer ?? 0)}</dd></div>
              <div><dt>T0 volume / range</dt><dd>{formatMetric(result.trigger.t0VolumeRatio, "x")} / {formatMetric(result.trigger.t0RangeAtr, " ATR")}</dd></div>
              <div><dt>T0 CLV / strength</dt><dd>{formatMetric(result.trigger.t0CloseLocation)} / {formatMetric(result.trigger.t0StrengthPct, "%")}</dd></div>
              <div><dt>T1 gap / retracement</dt><dd>{formatMetric(result.trigger.t1GapPct, "%")} / {formatMetric(result.trigger.t1RetracementPct, "%")}</dd></div>
              <div><dt>T1 dry-up / range position</dt><dd>{formatMetric(result.trigger.t1VolumeDryUpRatio, "x")} / {formatMetric(result.trigger.t1CloseLocation, "%")}</dd></div>
            </dl>
            <ul className="audit-list">{result.trigger.audit.map((item) => <li key={item}>{item}</li>)}</ul>
          </section>
        </div>
        <div className="indicator-strip">
          <div><span>RSI · D / W / 15m</span><strong>{formatMetric(result.metrics.rsi14)} / {formatMetric(result.metrics.weeklyRsi14)} / {formatMetric(result.metrics.intradayRsi14)}</strong></div>
          <div><span>MACD hist · D / W / 15m</span><strong>{formatMetric(result.metrics.macdHistogram)} / {formatMetric(result.metrics.weeklyMacdHistogram)} / {formatMetric(result.metrics.intradayMacdHistogram)}</strong></div>
          <div><span>ADX / ATR</span><strong>{formatMetric(result.metrics.adx14)} / {formatMetric(result.metrics.atrPct, "%")}</strong></div>
          <div><span>Daily / session volume</span><strong>{formatMetric(result.metrics.volumeRatio20d, "x")} / {formatMetric(result.metrics.sessionVolumeRatio20d, "x")}</strong></div>
          <div><span>{result.model === "tomorrow_momentum" ? "CMF / 20d / 50d volume" : "CMF / Nifty RS"}</span><strong>{result.model === "tomorrow_momentum" ? `${formatMetric(result.metrics.cmf20)} / ${formatMetric(result.metrics.volumeRatio20d, "x")} / ${formatMetric(result.metrics.volumeRatio50d, "x")}` : `${formatMetric(result.metrics.cmf20)} / ${formatMetric(result.metrics.relativeStrength20d, " pp")}`}</strong></div>
          <div><span>EMA squeeze</span><strong>{formatMetric(result.metrics.emaSqueezeAtr, " ATR")} · P{formatMetric(result.metrics.emaSqueezePercentile)}</strong></div>
          <div><span>Base / contraction</span><strong>{formatMetric(result.metrics.baseDepthPct, "%")} / {formatMetric(result.metrics.rangeContractionRatio, "x")}</strong></div>
          <div><span>Accumulation proxy</span><strong>{result.metrics.accumulationDays20} up / {result.metrics.distributionDays20} down · {formatMetric(result.metrics.upDownVolumeRatio20d, "x")}</strong></div>
          <div><span>Avg turnover</span><strong>Rs {formatMetric(result.metrics.averageTurnoverCrore, " cr")}</strong></div>
        </div>
        <div className="ema-wrap">
          <table>
            <thead><tr><th>Timeframe</th>{EMA_PERIODS.map((period) => <th key={period}>EMA {period}</th>)}</tr></thead>
            <tbody>{emaRows.map(([label, values]) => <tr key={label}><th>{label}</th>{EMA_PERIODS.map((period) => <td key={period}>{values[String(period)] ? formatInr(values[String(period)] as number) : "—"}</td>)}</tr>)}</tbody>
          </table>
        </div>
        <div className="evidence-box"><strong>Data and interpretation limits</strong><ul>{result.evidence.map((item) => <li key={item}>{item}</li>)}</ul></div>
        <div className="risk-box"><strong>Risks to respect</strong><ul>{result.risks.map((risk) => <li key={risk}>{risk}</li>)}</ul></div>
        <p className="as-of">Prices are based on the latest completed bar: {new Date(result.asOf).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium" })}.</p>
      </details>
    </article>
  );
}

export function StockAnalyzer() {
  const inputRef = useRef<HTMLInputElement>(null);
  const [images, setImages] = useState<UploadedImage[]>([]);
  const [symbolsText, setSymbolsText] = useState("");
  const [rawOcr, setRawOcr] = useState("");
  const [validated, setValidated] = useState<ValidationResponse | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [strategy, setStrategy] = useState<Strategy>("swing");
  const [stage, setStage] = useState<"idle" | "ocr" | "validate" | "analyze">("idle");
  const [progress, setProgress] = useState(0);
  const [results, setResults] = useState<CandidateResult[]>([]);
  const [rejected, setRejected] = useState<RejectedCandidate[]>([]);
  const [generatedAt, setGeneratedAt] = useState("");
  const [error, setError] = useState("");
  const parsedSymbols = useMemo(() => parseSymbolInput(symbolsText), [symbolsText]);

  function resetAfterEdit() {
    setValidated(null);
    setConfirmed(false);
    setResults([]);
    setRejected([]);
    setGeneratedAt("");
  }

  function addFiles(files: File[]) {
    const accepted = files.filter((file) => file.type.startsWith("image/")).slice(0, 12);
    if (!accepted.length) return;
    setImages((current) => [...current, ...accepted.map((file) => ({ file, url: URL.createObjectURL(file) }))].slice(0, 12));
    resetAfterEdit();
  }

  async function runOcr() {
    if (!images.length) return;
    setStage("ocr");
    setError("");
    setProgress(0);
    try {
      const { createWorker, PSM } = await import("tesseract.js");
      const worker = await createWorker("eng", 1, {
        logger: (message) => {
          if (message.status === "recognizing text") setProgress(Math.round((message.progress ?? 0) * 100));
        },
      });
      await worker.setParameters({
        tessedit_pageseg_mode: PSM.SPARSE_TEXT,
        tessedit_char_whitelist: "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789&.-:% ",
        preserve_interword_spaces: "1",
      });
      const textParts: string[] = [];
      for (let index = 0; index < images.length; index += 1) {
        const prepared = await prepareForOcr(images[index].file);
        const { data } = await worker.recognize(prepared);
        textParts.push(data.text);
        setProgress(Math.round(((index + 1) / images.length) * 100));
      }
      await worker.terminate();
      const combined = textParts.join("\n");
      const candidates = extractTickerCandidates(combined);
      setRawOcr(combined);
      setSymbolsText(candidates.join("\n"));
      resetAfterEdit();
      if (!candidates.length) setError("No ticker-like text was found. Try a tighter screenshot or paste the symbols manually.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "OCR could not read these screenshots.");
    } finally {
      setStage("idle");
    }
  }

  async function validateSymbols() {
    if (!parsedSymbols.length) return;
    setStage("validate");
    setError("");
    setConfirmed(false);
    setResults([]);
    try {
      const response = await fetch("/api/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ candidates: parsedSymbols }),
      });
      const payload = await response.json() as ValidationResponse & { error?: string };
      if (!response.ok) throw new Error(payload.error ?? "Ticker validation failed.");
      setValidated(payload);
      setSymbolsText(payload.valid.join("\n"));
      if (!payload.valid.length) setError("None of the extracted tokens matched an active NSE equity.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Ticker validation failed.");
    } finally {
      setStage("idle");
    }
  }

  function applySuggestion(original: string, suggestion: string) {
    const current = validated?.valid ?? [];
    const unresolved = validated?.invalid.filter((symbol) => symbol !== original) ?? [];
    setSymbolsText([...new Set([...current, suggestion, ...unresolved])].join("\n"));
    resetAfterEdit();
    setError(`Replaced OCR token ${original} with ${suggestion}. Validate the updated list once more.`);
  }

  async function analyze() {
    const symbols = validated?.valid ?? [];
    if (!confirmed || !symbols.length) return;
    setStage("analyze");
    setError("");
    setResults([]);
    setRejected([]);
    setProgress(0);
    const batches: string[][] = [];
    for (let index = 0; index < symbols.length; index += 20) batches.push(symbols.slice(index, index + 20));
    const allCandidates: CandidateResult[] = [];
    const allRejected: RejectedCandidate[] = [];
    let completed = 0;
    let firstGeneratedAt = "";
    let cursor = 0;

    async function worker() {
      while (cursor < batches.length) {
        const batchIndex = cursor;
        cursor += 1;
        const response = await fetch("/api/analyze", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ symbols: batches[batchIndex], strategy }),
        });
        const payload = await response.json() as AnalyzeResponse;
        if (!response.ok) throw new Error(payload.error ?? `Batch ${batchIndex + 1} failed.`);
        allCandidates.push(...payload.candidates);
        allRejected.push(...payload.rejected);
        firstGeneratedAt ||= payload.generatedAt;
        completed += 1;
        setProgress(Math.round((completed / batches.length) * 100));
      }
    }

    try {
      await Promise.all(Array.from({ length: Math.min(2, batches.length) }, () => worker()));
      setResults(allCandidates.sort((a, b) => b.score - a.score).slice(0, strategy === "swing" ? 3 : 5));
      setRejected(allRejected.sort((a, b) => a.symbol.localeCompare(b.symbol)));
      setGeneratedAt(firstGeneratedAt || new Date().toISOString());
      if (!allCandidates.length) setError(strategy === "swing"
        ? "No stock passed every strict T0 rule tonight. The model will not force a weak tomorrow candidate."
        : "Every stock failed a data-quality or liquidity gate. Review the rejection log below.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Analysis stopped because a market-data batch failed.");
    } finally {
      setStage("idle");
    }
  }

  return (
    <main>
      <nav className="topbar">
        <a className="brand" href="#top" aria-label="SignalDesk home"><span className="brand-mark"><i /><i /><i /></span><span>SignalDesk</span></a>
        <div className="nav-status"><span className="live-dot" /> NSE technical screener</div>
        <a className="nav-link" href="#methodology">Methodology</a>
        <ThemeToggle />
      </nav>

      <header className="hero" id="top">
        <div className="hero-copy">
          <span className="kicker">SCREEN · VERIFY · RANK</span>
          <h1>From watchlist screenshot to a <em>clean shortlist.</em></h1>
          <p>Read 100–200 TradingView tickers, verify every symbol, then isolate up to three strict T0 breakouts using only price, volume and derived technical indicators.</p>
          <div className="hero-points"><span><b>01</b> No silent OCR guesses</span><span><b>02</b> Pure technical T0 model</span><span><b>03</b> Entry + no-chase rules</span></div>
        </div>
        <div className="hero-card" aria-label="Scoring overview">
          <span className="mini-label">RESEARCH PIPELINE</span>
          <div className="pipeline-row"><b>Screenshot</b><span>→</span><b>NSE verify</b><span>→</span><b>Market data</b></div>
          <div className="pipeline-chart"><span style={{ height: "34%" }} /><span style={{ height: "48%" }} /><span style={{ height: "44%" }} /><span style={{ height: "70%" }} /><span style={{ height: "63%" }} /><span style={{ height: "88%" }} /></div>
          <div className="pipeline-score"><div><strong>0–3</strong><span>tomorrow candidates</span></div><p>Latest-bar T0 only<br />No forced shortlist</p></div>
        </div>
      </header>

      <section className="workspace" aria-label="Stock screening workspace">
        <div className="step-rail"><span className="active">1</span><i /><span className={validated ? "active" : ""}>2</span><i /><span className={results.length ? "active" : ""}>3</span></div>
        <div className="workflow-grid">
          <section className="panel upload-panel">
            <div className="panel-title"><span>01</span><div><h2>Add screenshots</h2><p>PNG, JPG or WEBP · up to 12 images</p></div></div>
            <div
              className={`dropzone ${images.length ? "has-files" : ""}`}
              onClick={() => inputRef.current?.click()}
              onDragOver={(event) => event.preventDefault()}
              onDrop={(event) => { event.preventDefault(); addFiles([...event.dataTransfer.files]); }}
            >
              <input ref={inputRef} type="file" accept="image/*" multiple hidden onChange={(event) => addFiles([...(event.target.files ?? [])])} />
              <div className="upload-icon">↑</div>
              <strong>Drop watchlist screenshots</strong>
              <span>or click to browse</span>
            </div>
            {images.length > 0 && <div className="thumbs">{images.map((image, index) => <div key={`${image.file.name}-${index}`}><Image unoptimized fill sizes="62px" src={image.url} alt={`Watchlist upload ${index + 1}`} /><button onClick={() => setImages((current) => current.filter((_, item) => item !== index))} aria-label={`Remove image ${index + 1}`}>×</button></div>)}</div>}
            <button className="button secondary" onClick={runOcr} disabled={!images.length || stage !== "idle"}>{stage === "ocr" ? `Reading screenshots · ${progress}%` : "Read tickers from images"}</button>
            <p className="privacy-note"><span>●</span> Images are processed in your browser and are not uploaded to our server.</p>
          </section>

          <section className="panel confirm-panel">
            <div className="panel-title"><span>02</span><div><h2>Verify the list</h2><p>One symbol per line · NSE equities</p></div></div>
            <textarea
              value={symbolsText}
              onChange={(event) => { setSymbolsText(event.target.value); resetAfterEdit(); }}
              placeholder={"ACMESOLAR\nAEROFLEX\nRELIANCE\nHDFCBANK"}
              aria-label="Ticker symbols"
            />
            <div className="list-meta"><span>{parsedSymbols.length} candidates</span><button type="button" onClick={() => setSymbolsText("")}>Clear</button></div>
            <button className="button outline" onClick={validateSymbols} disabled={!parsedSymbols.length || stage !== "idle"}>{stage === "validate" ? "Checking symbol identities…" : "Validate against NSE"}</button>
            {validated && <div className="validation-box">
              <div><span className="check">✓</span><strong>{validated.valid.length} verified</strong><small>{validated.source}</small></div>
              {validated.invalid.length > 0 && <div className="invalid-list"><b>{validated.invalid.length} unverified OCR tokens</b>{validated.invalid.map((symbol) => <p key={symbol}><span>{symbol}</span>{validated.suggestions?.[symbol]?.length ? <span className="suggestions">Did you mean {validated.suggestions[symbol].map((suggestion) => <button key={suggestion} type="button" onClick={() => applySuggestion(symbol, suggestion)}>{suggestion}</button>)}</span> : <small>No close NSE match</small>}</p>)}</div>}
              {validated.warning && <p className="warning">{validated.warning}</p>}
            </div>}
            {validated?.valid.length ? <label className="confirm-check"><input type="checkbox" checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} /><span>I checked the verified symbols. Analyze exactly this list.</span></label> : null}
          </section>

          <section className="panel run-panel">
            <div className="panel-title"><span>03</span><div><h2>Set the lens</h2><p>Choose the intended holding period</p></div></div>
            <div className="strategy-switch">
              <button className={strategy === "swing" ? "selected" : ""} onClick={() => setStrategy("swing")}><strong>Tomorrow momentum</strong><span>Strict T0 · next 1–2 sessions</span></button>
              <button className={strategy === "positional" ? "selected" : ""} onClick={() => setStrategy("positional")}><strong>Positional</strong><span>2–8 weeks</span></button>
            </div>
            <div className="gates">
              <div><span className={validated?.valid.length ? "gate-ok" : ""}>{validated?.valid.length ? "✓" : "○"}</span> Symbols validated</div>
              <div><span className={confirmed ? "gate-ok" : ""}>{confirmed ? "✓" : "○"}</span> Human confirmation</div>
              <div><span>✓</span> Fail-closed data checks</div>
            </div>
            <button className="button primary" onClick={analyze} disabled={!confirmed || !validated?.valid.length || stage !== "idle"}>{stage === "analyze" ? `Analyzing · ${progress}%` : strategy === "swing" ? `Find 0–3 tomorrow candidates from ${validated?.valid.length ?? 0}` : `Rank top 5 from ${validated?.valid.length ?? 0} stocks`}</button>
            <p className="run-note">Scores are a research-priority screen, not a buy recommendation.</p>
          </section>
        </div>
        {error && <div className="error-banner" role="alert"><strong>Analysis note</strong><span>{error}</span></div>}
        {rawOcr && <details className="ocr-audit"><summary>Inspect raw OCR text</summary><pre>{rawOcr}</pre></details>}
      </section>

      {(results.length > 0 || rejected.length > 0) && <section className="results-section" id="results">
        <div className="section-heading">
          <div><span className="kicker">RANKED RESEARCH QUEUE</span><h2>{strategy === "swing" ? `${results.length} strict candidate${results.length === 1 ? "" : "s"} for tomorrow.` : "Five setups worth a closer look."}</h2></div>
          <p>{generatedAt ? `Generated ${new Date(generatedAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" })} IST` : ""}<br />Only complete, identity-matched datasets that pass hard rejection gates can appear here.</p>
        </div>
        <div className="result-list">{results.map((result, index) => <ResultCard key={result.symbol} result={result} rank={index + 1} />)}</div>
        {rejected.length > 0 && <details className="rejection-log"><summary>{rejected.length} stocks excluded by technical or reliability gates</summary><div>{rejected.map((item) => <p key={item.symbol}><strong>{item.symbol}</strong><span>{item.reason}</span></p>)}</div></details>}
      </section>}

      <section className="methodology" id="methodology">
        <div className="section-heading"><div><span className="kicker">METHODOLOGY · V3</span><h2>Built to show its work.</h2></div><p>Tomorrow mode is price-and-volume only, admits the latest completed T0 bar, and returns nothing when no chart clears the qualification floor.</p></div>
        <div className="method-grid">
          <article><span>25</span><h3>Base & compression</h3><p>EMA squeeze, VCP, mini coils, flags, N patterns, base depth and range contraction. Only the primary pattern adds points.</p></article>
          <article><span>15</span><h3>EMA trend alignment</h3><p>Price and EMA 5, 10, 20, 50, 100, 150 and 200 structure across daily, weekly and 15-minute bars. No sector, Nifty or fundamental scoring.</p></article>
          <article><span>30</span><h3>T0 breakout quality</h3><p>Buffered pivot clearance, closing position, candle body, upper wick, ATR expansion and gap quality on the latest completed daily bar.</p></article>
          <article><span>20</span><h3>Volume confirmation</h3><p>T0 expansion versus 20- and 50-day baselines, CMF, up/down volume and accumulation-versus-distribution pressure proxies.</p></article>
          <article><span>10</span><h3>Tomorrow entry quality</h3><p>Pivot extension, exhaustion risk, range quality, 15-minute price structure and an explicit no-chase ceiling.</p></article>
        </div>
        <div className="reliability-card"><strong>Reliability contract</strong><p>OCR is only a draft. The app validates identity, requires your confirmation, checks freshness and history depth, compares snapshot price to the last completed bar, and rejects questionable data. Tomorrow mode accepts only a qualifying latest-bar T0 and may return zero names. Accumulation is a price/volume proxy, not proof of institutional buying. No technical model can guarantee a next-day move.</p></div>
      </section>

      <footer><div className="brand"><span className="brand-mark"><i /><i /><i /></span><span>SignalDesk</span></div><p>Technical research only. Not investment advice. Confirm corporate actions, news, liquidity and personal risk before trading.</p><a href="#top">Back to top ↑</a></footer>
    </main>
  );
}
