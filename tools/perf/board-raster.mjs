/* How much drawing a board costs while it is dragged and pinched: Chrome's own
   trace, summed over 60 frames - RasterTask is the drawing of the outlines.

   node tools/perf/board-raster.mjs              the states
   MODE=counties node tools/perf/board-raster.mjs
   ROOT=/path/to/old/checkout ...                the same for an older build

   Headless Chrome draws in software, so the numbers are far above a phone's;
   compare builds with each other, not with a frame's 16ms. */
import { chromium } from '../../test/lib.mjs';
import { serve } from './serve.mjs';
const s = serve(+(process.env.PORT || 8792));
const b = await chromium.launch(); const ctx = await b.newContext({viewport: {width: 390, height: 844}, deviceScaleFactor: 3}); const p = await ctx.newPage();
await p.goto(s.url + '?allnamed=' + (process.env.MODE || 'states')); await p.waitForTimeout(6000);
for(const z of [1, 4]){
  await p.evaluate(z => { calm = true; fitCurrent(); k = k * z; clampView(); applyView(); placeFloaters(); }, z);
  await p.waitForTimeout(500);
  const cdp = await ctx.newCDPSession(p), events = [];
  cdp.on('Tracing.dataCollected', d => events.push(...d.value));
  const done = new Promise(r => cdp.once('Tracing.tracingComplete', r));
  await cdp.send('Tracing.start', {categories: 'devtools.timeline,disabled-by-default-devtools.timeline', transferMode: 'ReportEvents'});
  await p.evaluate(async () => { await new Promise(done => { let n = 0; const step = () => { tx += (n % 40 < 20 ? 6 : -6); k *= (n % 30 < 15 ? 1.01 : 0.99); clampView(); applyView(); placeFloaters(); if(++n < 60) requestAnimationFrame(step); else done(); }; requestAnimationFrame(step); }); });
  await cdp.send('Tracing.end'); await done;
  const sum = {}; for(const e of events) if(e.ph === 'X' && e.dur) sum[e.name] = (sum[e.name] || 0) + e.dur / 1000;
  console.log(`opening zoom ×${z}:`, ['RasterTask', 'Paint', 'Layout', 'UpdateLayoutTree', 'FunctionCall'].map(n => `${n} ${(sum[n] || 0).toFixed(0)}ms`).join(', '));
}
await b.close(); s.close();
