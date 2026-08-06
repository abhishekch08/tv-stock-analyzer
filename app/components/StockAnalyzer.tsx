"use client";

import { useMemo, useRef, useState } from "react";
import Image from "next/image";
import type { CandidateResult, FamilyEvaluation, RejectedCandidate, RuleCheck, RuleStatus, Strategy } from "../lib/analysis";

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
type InputMode = "tickers" | "charts";
type ChartPair = { id: number; symbol: string; daily: UploadedImage | null; weekly: UploadedImage | null };
const EMA_PERIODS = [5, 10, 20, 50, 100, 150, 200];
const STOP_WORDS = new Set([
  "SYMBOL", "CHANGE", "CHG", "PRICE", "VOLUME", "VOL", "WATCHLIST", "ALERT", "CLOSE",
  "OPEN", "HIGH", "LOW", "BUY", "SELL", "MARKET", "INDIA", "NIFTY", "SENSEX", "STOCKS",
  "NAME", "LAST", "CURRENCY", "INR", "TRADINGVIEW", "TECHNICALS", "OVERVIEW", "RATING",
]);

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

function metric(value: number | null, suffix = "") {
  return value === null ? "—" : `${value}${suffix}`;
}

function ThemeToggle() {
  function toggleTheme() {
    const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    try { window.localStorage.setItem("signaldesk-theme", next); } catch { /* storage may be disabled */ }
  }
  return <button className="theme-toggle" type="button" onClick={toggleTheme} aria-label="Toggle light or dark mode"><span aria-hidden="true">◐</span><b>Theme</b></button>;
}

const STATUS_LABEL: Record<RuleStatus, string> = { pass: "PASS", fail: "FAIL", unknown: "UNKNOWN", not_applicable: "N/A" };

function RuleRow({ rule }: { rule: RuleCheck }) {
  return (
    <div className={`rule-row rule-${rule.status}`}>
      <span className="rule-state">{STATUS_LABEL[rule.status]}</span>
      <div><strong>{rule.label}</strong><p>{rule.observed}</p></div>
      <div><span>{rule.kind === "hard" ? "Required" : rule.kind === "trigger" ? "Trigger" : "Support"}</span><p>{rule.threshold}</p></div>
      <small>{rule.source} · E{rule.evidenceLevel}</small>
    </div>
  );
}

function FamilyRow({ family, primary }: { family: FamilyEvaluation; primary?: boolean }) {
  return (
    <div className={`family-row family-${family.status} ${primary ? "primary-family" : ""}`}>
      <div><strong>{family.name}</strong><span>{family.horizon}</span></div>
      <span className="family-status">{family.status.replace("_", " ")}</span>
      <div className="family-score"><strong>{family.score}</strong><span>% rule match</span></div>
      <div className="family-completeness"><strong>{family.completeness}%</strong><span>data complete</span></div>
    </div>
  );
}

function ResultCard({ result, rank }: { result: CandidateResult; rank: number }) {
  const checksByPhase = (["structure", "confirmation", "execution", "context"] as const)
    .map((phase) => ({ phase, checks: result.topFamily.checks.filter((item) => item.phase === phase) }))
    .filter((group) => group.checks.length);
  const emaRows = [["Daily", result.metrics.ema], ["Weekly", result.metrics.weeklyEma], ["15 min", result.metrics.intradayEma]] as const;

  return (
    <article className="result-card bible-card">
      <div className="result-head bible-head">
        <div className="rank">{String(rank).padStart(2, "0")}</div>
        <div className="ticker-title">
          <div className="eyebrow-row"><span className={`state-badge family-${result.topFamily.status}`}>{result.topFamily.status.replace("_", " ")}</span><span>{result.classification}</span></div>
          <h3>{result.symbol}</h3>
          <p>{result.name ?? "NSE listed equity"} · {result.topFamily.name}</p>
        </div>
        <div className="price-block"><strong>{formatInr(result.price)}</strong><span className={result.changePct >= 0 ? "positive" : "negative"}>{result.changePct >= 0 ? "+" : ""}{result.changePct}%</span></div>
        <div className="match-score"><strong>{result.readinessScore}</strong><span>% family match</span><small>not a return forecast</small></div>
      </div>

      <div className="bible-summary">
        <div><span>Best valid family</span><strong>{result.topFamily.name}</strong><p>{result.topFamily.summary}</p></div>
        <div><span>Technical acceptance</span><strong>{result.funnel.technicalPasses}/{result.funnel.technicalTotal}</strong><p>{result.funnel.bucket.replaceAll("_", " ")} · manage against {result.funnel.managementMa}</p></div>
        <div><span>Current action state</span><strong>{result.topFamily.status === "qualified" ? "Trigger qualified" : result.topFamily.status === "watch" ? "Wait for trigger" : "Verify missing data"}</strong><p>{result.funnel.reason}</p></div>
      </div>

      <div className="result-grid bible-result-grid">
        <section className="thesis-panel">
          <h4>Why it ranked here</h4>
          <ul className="reason-list">{result.reasons.map((reason) => <li key={reason}>{reason}</li>)}</ul>
        </section>
        <section className="trade-plan">
          <div><span>Entry gate</span><strong>{result.levels.entryGate}</strong></div>
          <div><span>Structural invalidation</span><strong>{result.levels.invalidation}</strong></div>
          <div><span>Position-risk rule</span><strong>{result.levels.positionRiskFormula}</strong></div>
          <div className="level-row"><p><span>Support map</span><strong>{result.levels.supports.map(formatInr).join(" · ")}</strong></p><p><span>Resistance map</span><strong>{result.levels.resistances.map(formatInr).join(" · ")}</strong></p></div>
        </section>
      </div>

      <details className="deep-dive bible-audit">
        <summary>Open the complete Bible-rule audit</summary>
        <div className="audit-intro"><strong>Strongest setup family</strong><p>Rules are family-specific. A 10-EMA pullback does not use a breakout U/D threshold; a reversal does not require an already mature Stage 2 in the same way as continuation.</p></div>
        {checksByPhase.map((group) => <section className="rule-section" key={group.phase}><h4>{group.phase}</h4>{group.checks.map((rule) => <RuleRow key={rule.id} rule={rule} />)}</section>)}

        <section className="family-ladder"><h4>All applicable family evaluations</h4><FamilyRow family={result.topFamily} primary />{result.families.slice(1).map((family) => <FamilyRow family={family} key={family.id} />)}</section>

        <section className="shared-audit"><h4>Shared process checks</h4>{result.sharedChecks.map((rule) => <RuleRow key={rule.id} rule={rule} />)}</section>

        <div className="indicator-strip bible-indicators">
          <div><span>Trend proxy D / W</span><strong>{result.metrics.dailyTrendProxy} / {result.metrics.weeklyTrendProxy}</strong></div>
          <div><span>Stage / GMMA proxy</span><strong>{result.metrics.stageProxy} · {result.metrics.gmmaState}</strong></div>
          <div><span>DCR / ADX / ATR</span><strong>{metric(result.metrics.dcr, "%")} / {metric(result.metrics.adx14)} / {metric(result.metrics.atrPct, "%")}</strong></div>
          <div><span>U/D 21d / Volume 20d / 50d</span><strong>{metric(result.metrics.upDownVolumeRatio21d, "x")} / {metric(result.metrics.volumeRatio20d, "x")} / {metric(result.metrics.volumeRatio50d, "x")}</strong></div>
          <div><span>RS line excess 20d / 63d</span><strong>{metric(result.metrics.relativeStrength20d, "pp")} / {metric(result.metrics.relativeStrength63d, "pp")}</strong></div>
          <div><span>Outperformance proxy 21d / 50d</span><strong>{metric(result.metrics.outperformance21d, "pp")} / {metric(result.metrics.outperformance50d, "pp")} · {result.metrics.outperformanceProxyState}</strong></div>
          <div><span>50d turnover / below 52w high</span><strong>₹{metric(result.metrics.averageTurnoverCrore50d, " cr")} / {metric(result.metrics.percentBelow52WeekHigh, "%")}</strong></div>
          <div><span>%B / inside bars D-W / damage</span><strong>{metric(result.metrics.bollingerPctB)} / {result.metrics.insideBarCount}-{result.metrics.weeklyInsideBarCount} / {result.metrics.damageEvent ? "yes" : "no"}</strong></div>
          <div><span>Demand gaps (63d)</span><strong>{result.metrics.demandGapCount63d} · evidence only, never chase</strong></div>
          <div><span>Distance EMA10 / 20 / 50</span><strong>{metric(result.metrics.distance10EmaPct, "%")} / {metric(result.metrics.distance20EmaPct, "%")} / {metric(result.metrics.distance50EmaPct, "%")}</strong></div>
          <div><span>EMA squeeze / duration</span><strong>{metric(result.metrics.emaSqueezeAtr, " ATR")} · P{metric(result.metrics.emaSqueezePercentile)} · {result.metrics.emaSqueezeDuration} bars</strong></div>
          <div><span>TTM / Bollinger gap</span><strong>{result.metrics.ttmSqueeze === null ? "unknown" : result.metrics.ttmSqueeze ? "active" : "inactive"} / {metric(result.metrics.bollingerGapPct, "%")}</strong></div>
          <div><span>IV proxy</span><strong>{result.metrics.lastIvProxyDate ?? "none"} · {metric(result.metrics.ivProxyVolumeRatio, "x")} · DCR {metric(result.metrics.ivProxyDcr, "%")}</strong></div>
          <div><span>RSI D / W / 15m</span><strong>{metric(result.metrics.rsi14)} / {metric(result.metrics.weeklyRsi14)} / {metric(result.metrics.intradayRsi14)}</strong></div>
          <div><span>MACD hist D / W / 15m</span><strong>{metric(result.metrics.macdHistogram)} / {metric(result.metrics.weeklyMacdHistogram)} / {metric(result.metrics.intradayMacdHistogram)}</strong></div>
          <div><span>Turnover / session volume</span><strong>₹{metric(result.metrics.averageTurnoverCrore20d, " cr")} / {metric(result.metrics.sessionVolumeRatio20d, "x")}</strong></div>
        </div>

        <div className="ema-wrap"><table><thead><tr><th>Timeframe</th>{EMA_PERIODS.map((period) => <th key={period}>EMA {period}</th>)}</tr></thead><tbody>{emaRows.map(([label, values]) => <tr key={label}><th>{label}</th>{EMA_PERIODS.map((period) => <td key={period}>{values[String(period)] ? formatInr(values[String(period)] as number) : "—"}</td>)}</tr>)}</tbody></table></div>
        <div className="evidence-columns">
          <div className="evidence-box"><strong>Reproducible evidence</strong><ul>{result.evidence.map((item) => <li key={item}>{item}</li>)}</ul></div>
          <div className="unknown-box"><strong>Explicitly unavailable — never guessed</strong><ul>{result.unavailable.map((item) => <li key={item}>{item}</li>)}</ul></div>
        </div>
        <div className="risk-box"><strong>Risks and unresolved checks</strong><ul>{result.risks.map((risk) => <li key={risk}>{risk}</li>)}</ul></div>
        <p className="as-of">Latest completed candle: {new Date(result.asOf).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium" })} · Methodology {result.methodologyVersion}.</p>
      </details>
    </article>
  );
}

export function StockAnalyzer() {
  const inputRef = useRef<HTMLInputElement>(null);
  const nextPairId = useRef(2);
  const [inputMode, setInputMode] = useState<InputMode>("tickers");
  const [images, setImages] = useState<UploadedImage[]>([]);
  const [chartPairs, setChartPairs] = useState<ChartPair[]>([{ id: 1, symbol: "", daily: null, weekly: null }]);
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
  const completeChartPairs = chartPairs.filter((pair) => pair.symbol.trim() && pair.daily && pair.weekly).length;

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

  function setChartImage(id: number, timeframe: "daily" | "weekly", file?: File) {
    if (!file || !file.type.startsWith("image/")) return;
    setChartPairs((current) => current.map((pair) => pair.id === id
      ? { ...pair, [timeframe]: { file, url: URL.createObjectURL(file) } }
      : pair));
  }

  function addChartPair() {
    setChartPairs((current) => [...current, { id: nextPairId.current++, symbol: "", daily: null, weekly: null }]);
  }

  function removeChartPair(id: number) {
    setChartPairs((current) => current.length === 1
      ? [{ id: current[0].id, symbol: "", daily: null, weekly: null }]
      : current.filter((pair) => pair.id !== id));
  }

  async function runOcr() {
    if (!images.length) return;
    setStage("ocr"); setError(""); setProgress(0);
    try {
      const { createWorker, PSM } = await import("tesseract.js");
      const worker = await createWorker("eng", 1, { logger: (message) => { if (message.status === "recognizing text") setProgress(Math.round((message.progress ?? 0) * 100)); } });
      await worker.setParameters({ tessedit_pageseg_mode: PSM.SPARSE_TEXT, tessedit_char_whitelist: "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789&.-:% ", preserve_interword_spaces: "1" });
      const textParts: string[] = [];
      for (let index = 0; index < images.length; index += 1) {
        const { data } = await worker.recognize(await prepareForOcr(images[index].file));
        textParts.push(data.text); setProgress(Math.round(((index + 1) / images.length) * 100));
      }
      await worker.terminate();
      const combined = textParts.join("\n");
      const candidates = extractTickerCandidates(combined);
      setRawOcr(combined); setSymbolsText(candidates.join("\n")); resetAfterEdit();
      if (!candidates.length) setError("No ticker-like text was found. Try a tighter screenshot or paste the symbols manually.");
    } catch (reason) { setError(reason instanceof Error ? reason.message : "OCR could not read these screenshots."); }
    finally { setStage("idle"); }
  }

  async function validateSymbols() {
    if (!parsedSymbols.length) return;
    setStage("validate"); setError(""); setConfirmed(false); setResults([]);
    try {
      const response = await fetch("/api/validate", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ candidates: parsedSymbols }) });
      const payload = await response.json() as ValidationResponse & { error?: string };
      if (!response.ok) throw new Error(payload.error ?? "Ticker validation failed.");
      setValidated(payload); setSymbolsText(payload.valid.join("\n"));
      if (!payload.valid.length) setError("None of the extracted tokens matched an active NSE equity.");
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Ticker validation failed."); }
    finally { setStage("idle"); }
  }

  function applySuggestion(original: string, suggestion: string) {
    const current = validated?.valid ?? [];
    const unresolved = validated?.invalid.filter((symbol) => symbol !== original) ?? [];
    setSymbolsText([...new Set([...current, suggestion, ...unresolved])].join("\n")); resetAfterEdit();
    setError(`Replaced OCR token ${original} with ${suggestion}. Validate the list again.`);
  }

  async function analyze() {
    const symbols = validated?.valid ?? [];
    if (!confirmed || !symbols.length) return;
    setStage("analyze"); setError(""); setResults([]); setRejected([]); setProgress(0);
    const batches: string[][] = [];
    for (let index = 0; index < symbols.length; index += 20) batches.push(symbols.slice(index, index + 20));
    const allCandidates: CandidateResult[] = [];
    const allRejected: RejectedCandidate[] = [];
    let completed = 0; let firstGeneratedAt = ""; let cursor = 0;
    async function worker() {
      while (cursor < batches.length) {
        const batchIndex = cursor; cursor += 1;
        const response = await fetch("/api/analyze", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ symbols: batches[batchIndex], strategy }) });
        const payload = await response.json() as AnalyzeResponse;
        if (!response.ok) throw new Error(payload.error ?? `Batch ${batchIndex + 1} failed.`);
        allCandidates.push(...payload.candidates); allRejected.push(...payload.rejected); firstGeneratedAt ||= payload.generatedAt;
        completed += 1; setProgress(Math.round((completed / batches.length) * 100));
      }
    }
    try {
      await Promise.all(Array.from({ length: Math.min(2, batches.length) }, () => worker()));
      setResults(allCandidates.sort((a, b) => (b.rankTier - a.rankTier)
        || (b.funnel.technicalPasses - a.funnel.technicalPasses)
        || (b.readinessScore - a.readinessScore)
        || ((b.metrics.outperformance21d ?? -999) - (a.metrics.outperformance21d ?? -999))
        || ((b.metrics.averageTurnoverCrore50d ?? 0) - (a.metrics.averageTurnoverCrore50d ?? 0))).slice(0, 10));
      setRejected(allRejected.sort((a, b) => a.symbol.localeCompare(b.symbol)));
      setGeneratedAt(firstGeneratedAt || new Date().toISOString());
      if (!allCandidates.length) setError("No stock retained a structurally viable Bible-defined setup family. The model did not force a shortlist.");
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Analysis stopped because a market-data batch failed."); }
    finally { setStage("idle"); }
  }

  return (
    <main>
      <nav className="topbar"><a className="brand" href="#top" aria-label="SignalDesk home"><span className="brand-mark"><i /><i /><i /></span><span>SignalDesk</span></a><div className="nav-status"><span className="live-dot" /> Bible-rule NSE screener</div><a className="nav-link" href="#methodology">Methodology</a><ThemeToggle /></nav>
      <header className="hero" id="top">
        <div className="hero-copy"><span className="kicker">SCREEN · VERIFY · CLASSIFY</span><h1>One watchlist. <em>Seventeen setup engines.</em></h1><p>Read 100–200 TradingView tickers, apply the three-Bible technical funnel, and surface up to 10 reproducible research candidates with reasons—without mixing incompatible rules.</p><div className="hero-points"><span><b>01</b> No silent OCR guesses</span><span><b>02</b> Nine-test acceptance</span><span><b>03</b> Pass · fail · unknown</span></div></div>
        <div className="hero-card" aria-label="Analysis pipeline"><span className="mini-label">TRIPLE-BIBLE MODEL · V4.1</span><div className="pipeline-row"><b>Technical funnel</b><span>→</span><b>Setup family</b><span>→</span><b>Trigger</b></div><div className="pipeline-chart"><span style={{ height: "42%" }} /><span style={{ height: "55%" }} /><span style={{ height: "49%" }} /><span style={{ height: "74%" }} /><span style={{ height: "67%" }} /><span style={{ height: "91%" }} /></div><div className="pipeline-score"><div><strong>0–10</strong><span>research candidates</span></div><p>Buyer Urgency included<br />No generic blended score<br />No forced shortlist</p></div></div>
      </header>

      <section className="workspace" aria-label="Stock screening workspace">
        <div className="input-mode" role="tablist" aria-label="Choose stock input format"><button type="button" role="tab" aria-selected={inputMode === "tickers"} className={inputMode === "tickers" ? "selected" : ""} onClick={() => setInputMode("tickers")}><strong>Bulk ticker list</strong><span>Paste symbols or extract a TradingView watchlist</span></button><button type="button" role="tab" aria-selected={inputMode === "charts"} className={inputMode === "charts" ? "selected" : ""} onClick={() => setInputMode("charts")}><strong>Daily + weekly chart images</strong><span>Pair both timeframes for each stock</span></button></div>
        {inputMode === "tickers" ? <>
          <div className="step-rail"><span className="active">1</span><i /><span className={validated ? "active" : ""}>2</span><i /><span className={results.length ? "active" : ""}>3</span></div>
          <div className="workflow-grid">
          <section className="panel upload-panel"><div className="panel-title"><span>01</span><div><h2>Add screenshots</h2><p>PNG, JPG or WEBP · up to 12 images</p></div></div><div className={`dropzone ${images.length ? "has-files" : ""}`} onClick={() => inputRef.current?.click()} onDragOver={(event) => event.preventDefault()} onDrop={(event) => { event.preventDefault(); addFiles([...event.dataTransfer.files]); }}><input ref={inputRef} type="file" accept="image/*" multiple hidden onChange={(event) => addFiles([...(event.target.files ?? [])])} /><div className="upload-icon">↑</div><strong>Drop watchlist screenshots</strong><span>or click to browse</span></div>{images.length > 0 && <div className="thumbs">{images.map((image, index) => <div key={`${image.file.name}-${index}`}><Image unoptimized fill sizes="62px" src={image.url} alt={`Watchlist upload ${index + 1}`} /><button onClick={() => setImages((current) => current.filter((_, item) => item !== index))} aria-label={`Remove image ${index + 1}`}>×</button></div>)}</div>}<button className="button secondary" onClick={runOcr} disabled={!images.length || stage !== "idle"}>{stage === "ocr" ? `Reading screenshots · ${progress}%` : "Read tickers from images"}</button><p className="privacy-note"><span>●</span> Images are processed in your browser and are not uploaded to our server.</p></section>
          <section className="panel confirm-panel"><div className="panel-title"><span>02</span><div><h2>Verify the list</h2><p>One symbol per line · NSE equities</p></div></div><textarea value={symbolsText} onChange={(event) => { setSymbolsText(event.target.value); resetAfterEdit(); }} placeholder={"ACMESOLAR\nAEROFLEX\nRELIANCE\nHDFCBANK"} aria-label="Ticker symbols" /><div className="list-meta"><span>{parsedSymbols.length} candidates</span><button type="button" onClick={() => setSymbolsText("")}>Clear</button></div><button className="button outline" onClick={validateSymbols} disabled={!parsedSymbols.length || stage !== "idle"}>{stage === "validate" ? "Checking symbol identities…" : "Validate against NSE"}</button>{validated && <div className="validation-box"><div><span className="check">✓</span><strong>{validated.valid.length} verified</strong><small>{validated.source}</small></div>{validated.invalid.length > 0 && <div className="invalid-list"><b>{validated.invalid.length} unverified OCR tokens</b>{validated.invalid.map((symbol) => <p key={symbol}><span>{symbol}</span>{validated.suggestions?.[symbol]?.length ? <span className="suggestions">Did you mean {validated.suggestions[symbol].map((suggestion) => <button key={suggestion} type="button" onClick={() => applySuggestion(symbol, suggestion)}>{suggestion}</button>)}</span> : <small>No close NSE match</small>}</p>)}</div>}{validated.warning && <p className="warning">{validated.warning}</p>}</div>}{validated?.valid.length ? <label className="confirm-check"><input type="checkbox" checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} /><span>I checked the verified symbols. Analyze exactly this list.</span></label> : null}</section>
          <section className="panel run-panel"><div className="panel-title"><span>03</span><div><h2>Set the holding lens</h2><p>Only applicable setup families are evaluated</p></div></div><div className="strategy-switch"><button className={strategy === "swing" ? "selected" : ""} onClick={() => setStrategy("swing")}><strong>Swing</strong><span>1–10 sessions · trigger focused</span></button><button className={strategy === "positional" ? "selected" : ""} onClick={() => setStrategy("positional")}><strong>Positional</strong><span>2–8 weeks · structure focused</span></button></div><div className="gates"><div><span className={validated?.valid.length ? "gate-ok" : ""}>{validated?.valid.length ? "✓" : "○"}</span> Symbols validated</div><div><span className={confirmed ? "gate-ok" : ""}>{confirmed ? "✓" : "○"}</span> Human confirmation</div><div><span>✓</span> Nifty 500 + completed-candle gates</div></div><button className="button primary" onClick={analyze} disabled={!confirmed || !validated?.valid.length || stage !== "idle"}>{stage === "analyze" ? `Analyzing · ${progress}%` : `Classify and rank up to 10 from ${validated?.valid.length ?? 0}`}</button><p className="run-note">This is a research-candidate funnel, not a return prediction or buy recommendation.</p></section>
          </div>
        </> : <section className="chart-intake" aria-label="Daily and weekly chart-image intake">
          <div className="chart-intake-head"><div><span className="kicker">PAIRED CHART INTAKE</span><h2>One stock, two timeframes.</h2><p>Add the ticker plus its Daily and Weekly TradingView charts. The intake is ready now; automated chart interpretation stays off until your chart-reading rules are encoded.</p></div><div><strong>{completeChartPairs}</strong><span>complete pairs</span></div></div>
          <div className="chart-pairs">{chartPairs.map((pair, index) => <article className="chart-pair" key={pair.id}><div className="chart-pair-title"><span>{String(index + 1).padStart(2, "0")}</span><label><small>NSE ticker</small><input value={pair.symbol} onChange={(event) => setChartPairs((current) => current.map((item) => item.id === pair.id ? { ...item, symbol: event.target.value.toUpperCase() } : item))} placeholder="RELIANCE" aria-label={`Ticker for chart pair ${index + 1}`} /></label><button type="button" onClick={() => removeChartPair(pair.id)} aria-label={`Remove chart pair ${index + 1}`}>×</button></div><div className="chart-upload-grid">{(["daily", "weekly"] as const).map((timeframe) => { const chart = pair[timeframe]; return <label className={`chart-drop ${chart ? "has-chart" : ""}`} key={timeframe}><input type="file" accept="image/*" hidden onChange={(event) => setChartImage(pair.id, timeframe, event.target.files?.[0])} />{chart ? <><Image unoptimized fill sizes="(max-width: 700px) 90vw, 420px" src={chart.url} alt={`${pair.symbol || "Stock"} ${timeframe} chart`} /><span>Replace {timeframe} chart</span></> : <><b>↑</b><strong>{timeframe === "daily" ? "Daily" : "Weekly"} chart</strong><span>Click to add PNG, JPG or WEBP</span></>}</label>; })}</div></article>)}</div>
          <div className="chart-actions"><button type="button" className="button outline" onClick={addChartPair}>+ Add another stock</button><button type="button" className="button primary" disabled>{completeChartPairs} chart pair{completeChartPairs === 1 ? "" : "s"} ready · analysis activates after training</button></div>
          <p className="privacy-note chart-note"><span>●</span> Chart images stay browser-local. They are not OCR-scored or uploaded, so the model cannot silently invent indicators before tomorrow’s chart-reading lesson.</p>
        </section>}
        {error && <div className="error-banner" role="alert"><strong>Analysis note</strong><span>{error}</span></div>}
        {inputMode === "tickers" && rawOcr && <details className="ocr-audit"><summary>Inspect raw OCR text</summary><pre>{rawOcr}</pre></details>}
      </section>

      {(results.length > 0 || rejected.length > 0) && <section className="results-section" id="results"><div className="section-heading"><div><span className="kicker">FAMILY-CLASSIFIED RESEARCH QUEUE</span><h2>{results.length ? `${results.length} strongest reproducible setup${results.length === 1 ? "" : "s"}.` : "No setup survived the gates."}</h2></div><p>{generatedAt ? `Generated ${new Date(generatedAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" })} IST` : ""}<br />Qualified, watch, and missing-evidence states are deliberately separated.</p></div><div className="result-list">{results.map((result, index) => <ResultCard key={result.symbol} result={result} rank={index + 1} />)}</div>{rejected.length > 0 && <details className="rejection-log"><summary>{rejected.length} stocks excluded by reliability or all-family structural gates</summary><div>{rejected.map((item) => <p key={item.symbol}><strong>{item.symbol}</strong><span>{item.reason}</span></p>)}</div></details>}</section>}

      <section className="methodology" id="methodology"><div className="section-heading"><div><span className="kicker">METHODOLOGY · V4.1 TRIPLE-BIBLE MODEL</span><h2>Acceptance, then classification.</h2></div><p>Every score is the weighted rule match inside one setup family. It is never a probability of tomorrow’s return.</p></div><div className="method-grid"><article><span>01</span><h3>Integrity first</h3><p>Verified NSE identity, completed bars, EMA200 depth, 15-minute depth, Nifty 500 benchmark and non-zero volume must pass before setup analysis.</p></article><article><span>02</span><h3>Nine-test funnel</h3><p>50-day turnover, EMA50/200 trend, EMA50 slope, 52-week leadership distance, extension, damage, recognizable structure and logical stop produce the 7/9 acceptance gate.</p></article><article><span>03</span><h3>Seventeen families</h3><p>The sixteen original setup families remain separate. Buyer Urgency / MTAR adds impulse, base, higher lows, volume dry-up/expansion, IV proxy, MA hold and trigger logic.</p></article><article><span>04</span><h3>Outperformance proxy</h3><p>Transparent 21/50-day excess return versus Nifty 500 is labeled as a proxy. The protected modified Alpha formula, dots and colors are never reverse-engineered or fabricated.</p></article><article><span>05</span><h3>Trigger and risk</h3><p>Actionable, Extended Leader, Emerging Leader and Reject/Cooldown buckets remain distinct. Entry follows a completed trigger; the setup-speed EMA owns management.</p></article></div><div className="reliability-card"><strong>Reliability contract</strong><p>Unknown proprietary indicators, participant identity, sector leadership, fundamentals, filings and event calendars are never invented or silently scored as failures. Historical examples teach rules; they never become live signals. Chart-image analysis is deliberately disabled until its reading rules are supplied. The app may return zero qualified names. No technical process can guarantee an extraordinary move tomorrow.</p></div></section>
      <footer><div className="brand"><span className="brand-mark"><i /><i /><i /></span><span>SignalDesk</span></div><p>Public-equity research only. Not investment advice. Verify filings, events, liquidity, slippage and personal risk before trading.</p><a href="#top">Back to top ↑</a></footer>
    </main>
  );
}
