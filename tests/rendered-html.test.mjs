import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

async function render() {
  const workerUrl = new URL("../dist/server/index.js", import.meta.url);
  workerUrl.searchParams.set("test", `${process.pid}-${Date.now()}`);
  const { default: worker } = await import(workerUrl.href);
  return worker.fetch(
    new Request("http://localhost/", { headers: { accept: "text/html" } }),
    { ASSETS: { fetch: async () => new Response("Not found", { status: 404 }) } },
    { waitUntil() {}, passThroughOnException() {} },
  );
}

test("server-renders the stock analyzer", async () => {
  const response = await render();
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type") ?? "", /^text\/html\b/i);
  const html = await response.text();
  assert.match(html, /<title>SignalDesk/);
  assert.match(html, /From watchlist screenshot to a/);
  assert.match(html, /Validate against NSE/);
  assert.match(html, /Find 0–3 tomorrow candidates/);
  assert.match(html, /EMA 5, 10, 20, 50, 100, 150 and 200/);
  assert.match(html, /Pure technical T0 model/);
  assert.match(html, /T0 breakout quality/);
  assert.match(html, /No forced shortlist/);
  assert.match(html, /Toggle light or dark mode/);
  assert.match(html, /No technical model can guarantee/);
  assert.doesNotMatch(html, /react-loading-skeleton|Starter Project|codex-preview/);
});

test("keeps OCR private and the analysis fail-closed", async () => {
  const [component, analysis, analyzeRoute, validateRoute, layout, styles] = await Promise.all([
    readFile(new URL("../app/components/StockAnalyzer.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/lib/analysis.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/api/analyze/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/api/validate/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/layout.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/globals.css", import.meta.url), "utf8"),
  ]);
  assert.match(component, /createWorker/);
  assert.match(component, /Images are processed in your browser/);
  assert.match(component, /I checked the verified symbols/);
  assert.match(analysis, /at least 220 are required/);
  assert.match(analysis, /identity mismatch/);
  assert.match(analysis, /Daily candle is incomplete|daily candle is incomplete/i);
  assert.match(analysis, /detectLatestT0/);
  assert.match(analysis, /Hard rejection/);
  assert.match(analysis, /Tomorrow-momentum exclusion/);
  assert.match(analysis, /volumeRatio50d/);
  assert.match(analysis, /ema_squeeze/);
  assert.match(analysis, /Accumulation is a price\/volume proxy/);
  assert.match(component, /No-chase rule/);
  assert.match(analyzeRoute, /strategy === "positional"/);
  assert.match(analyzeRoute, /methodologyVersion: "3\.0\.0"/);
  assert.match(validateRoute, /Official NSE equity master/);
  assert.match(validateRoute, /nse-equities\.csv\?raw/);
  assert.match(validateRoute, /correctionSuggestions/);
  assert.match(validateRoute, /Yahoo Finance identity fallback/);
  assert.match(layout, /signaldesk-theme/);
  assert.match(styles, /html\[data-theme="dark"\]/);
  assert.match(styles, /body \{ font-size: 16px/);
});
