/* A stale idea of where the map sits on the screen mends itself.

   Written because it broke on a phone. The map's box and its drawing's place
   on the screen are kept from frame to frame, and dropped only when something
   says they moved. On a first load in Chrome on an iPhone something moved
   without saying so: the map was taken to end two-thirds of the way down the
   screen, so what was below that was left out as off the screen - Spain and
   all of Africa missing, every coast running past the line drawn as a spike
   to wherever it came back. A refresh put it right; nothing else did (v298).

   No browser here reproduces the missing event, so this plants the stale box
   by hand, checks the map is drawn wrong from it - the bug - and then that it
   is drawn right again within a couple of seconds, on its own. */
import { chromium, PAGE, PHONE } from './lib.mjs';
const b = await chromium.launch();
const errs = []; let pass = 0, fail = 0;
const ok = (w, g)=>{ g ? pass++ : fail++; console.log((g ? '  ok   ' : '  FAIL ') + w); };
const p = await (await b.newContext({viewport: PHONE})).newPage();
p.on('pageerror', e=>errs.push(e.stack.split('\n')[0]));
p.on('console', m=>{ if(m.type()==='error' && !/TUNNEL_CONNECTION_FAILED|ERR_FILE_NOT_FOUND|Failed to load resource/.test(m.text())) errs.push('console ' + m.text()); });

await p.goto(PAGE + '?allnamed'); await p.waitForTimeout(1500);
/* Europe close enough for the off-screen trimming to be in use, Spain in the
   bottom half of the screen */
await p.evaluate(()=>{ calm = true; closeAsk(true); hideTip();
  frameWorld(BY_CODE.FRA.fr, {pad: 0.35}); });
await p.waitForTimeout(800);
const spain = () => p.evaluate(()=>{
  const e = document.querySelector('#world [data-code="ESP"]');
  const d = e && e.getAttribute('d');
  return d ? d.length : 0; });
const before = await spain();
ok(`Spain drawn to begin with (${before} characters of path)`, before > 100);

/* the stale box: the map ending two-thirds of the way down */
await p.evaluate(()=>{ const r = wrap.getBoundingClientRect();
  wrapRectCache = new DOMRect(r.x, r.y, r.width, r.height * 0.6);
  turn(); });
const stale = await spain();
ok(`a stale box cuts it short - the bug (${stale} of ${before})`, stale < before * 0.8);

await p.waitForTimeout(2200);
const after = await spain();
ok(`and it comes back whole, on its own (${after})`, after === before);

for(const e of errs) { fail++; console.log('  FAIL error: ' + e); }
console.log(`${pass} passed, ${fail} failed`);
await b.close();
process.exit(fail ? 1 : 0);
