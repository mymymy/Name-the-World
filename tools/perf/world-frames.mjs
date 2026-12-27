/* How long a frame of dragging and of pinching the globe takes, in script.

   node tools/perf/world-frames.mjs            every country named
   Q='?x' node tools/perf/world-frames.mjs     nothing named
   ROOT=/path/to/old/checkout ...              the same for an older build

   Each frame is what the app does for one: applyView(true) then turn(). It
   reports the median and the 90th percentile over 40 frames at three zooms.
   Script only - see board-raster.mjs for the drawing. See docs/LESSONS.md
   for the numbers to expect. */
import { chromium } from '../../test/lib.mjs';
import { serve } from './serve.mjs';
const s = serve(+(process.env.PORT || 8791));
const b = await chromium.launch(); const p = await (await b.newContext({viewport: {width: 390, height: 844}})).newPage();
await p.goto(s.url + (process.env.Q || '?allnamed')); await p.waitForTimeout(4000);
for(const z of [1.2, 2.5, 5]){
  console.log('zoom ' + z + '× fill', await p.evaluate(async z => {
    k = worldFill() * z; lam0 = 10; applyView(true); turn(); await new Promise(r => setTimeout(r, 300));
    const pan = [], zoom = [];
    await new Promise(done => { let n = 0; const step = () => { const t = performance.now(); lam0 += 0.4; applyView(true); turn(); pan.push(performance.now() - t); if(++n < 40) requestAnimationFrame(step); else done(); }; requestAnimationFrame(step); });
    await new Promise(done => { let n = 0; const step = () => { const t = performance.now(); zoomTo(k * 1.015, innerWidth / 2, innerHeight / 2); zoom.push(performance.now() - t); if(++n < 40) requestAnimationFrame(step); else done(); }; requestAnimationFrame(step); });
    const q = (a, f) => a.slice().sort((x, y) => x - y)[Math.floor(a.length * f)].toFixed(1);
    return `drag ${q(pan, .5)}ms (p90 ${q(pan, .9)}) | pinch ${q(zoom, .5)}ms (p90 ${q(zoom, .9)})`;
  }, z));
}
await b.close(); s.close();
