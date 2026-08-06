import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

async function render() {
  const workerUrl = new URL("../dist/server/index.js", import.meta.url);
  workerUrl.searchParams.set("test", `${process.pid}-${Date.now()}`);
  const { default: worker } = await import(workerUrl.href);
  return worker.fetch(new Request("http://localhost/", { headers: { accept: "text/html" } }), { ASSETS: { fetch: async () => new Response("Not found", { status: 404 }) } }, { waitUntil() {}, passThroughOnException() {} });
}

test("server-renders the Bible-family stock analyzer", async () => {
  const response = await render();
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type") ?? "", /^text\/html\b/i);
  const html = await response.text();
  assert.match(html, /<title>SignalDesk/);
  assert.match(html, /One watchlist/);
  assert.match(html, /Seventeen setup engines/);
  assert.match(html, /0–10/);
  assert.match(html, /Daily \+ weekly chart images/);
  assert.match(html, /Nine-test funnel/);
  assert.match(html, /Validate against NSE/);
  assert.match(html, /Acceptance, then classification/);
  assert.match(html, /No generic blended score/);
  assert.match(html, /Toggle light or dark mode/);
  assert.match(html, /No technical process can guarantee/);
  assert.doesNotMatch(html, /Tomorrow momentum score|State-adjusted scoring|Starter Project/);
});

test("keeps OCR private, analysis fail-closed, and unknowns explicit", async () => {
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
  assert.match(component, /Pass · fail · unknown/);
  assert.match(component, /not a return forecast/);
  assert.match(analysis, /at least 220 are required/);
  assert.match(analysis, /Security identity mismatch/);
  assert.match(analysis, /sessionCompletedBars/);
  assert.match(analysis, /Full-universe proprietary RS Rating/);
  assert.match(analysis, /Actual institutional participant identity/);
  assert.match(analysis, /DCR = \(close − low\) \/ \(high − low\) × 100/);
  assert.match(analysis, /Position risk = allocation × stop distance/);
  assert.match(analyzeRoute, /\^CRSLDX/);
  assert.match(component, /slice\(0, 10\)/);
  assert.match(component, /analysis activates after training/);
  assert.match(analysis, /OutperformX\/Buyer Urgency KB/);
  assert.match(analysis, /At least 7\/9 tests are required/);
  assert.match(analyzeRoute, /methodologyVersion: "4\.1\.0-triple-bible"/);
  assert.match(validateRoute, /Official NSE equity master/);
  assert.match(layout, /signaldesk-theme/);
  assert.match(styles, /html\[data-theme="dark"\]/);
  assert.match(styles, /body \{ font-size: 16px/);
});
