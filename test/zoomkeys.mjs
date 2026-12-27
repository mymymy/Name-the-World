/* The + and - keys zoom, and a keyboard going away does not move a board.

   Written because both broke without anything saying so. The keys called a
   function that had been deleted with the code around it in September, and
   did nothing for three months - every test pinched or set the zoom itself,
   so nothing pressed them. And on the states, naming Alaska threw the map
   back to the lower 48: the box closing took the keyboard with it, the page
   grew taller, and a resize refitted the board to its opening view while the
   confetti went off where Alaska had been. */
import { chromium, PAGE, PHONE } from './lib.mjs';
const b = await chromium.launch();
const errs = []; let pass = 0, fail = 0;
const ok = (w, g)=>{ g ? pass++ : fail++; console.log((g ? '  ok   ' : '  FAIL ') + w); };
const ctx = await b.newContext({viewport: PHONE});
const p = await ctx.newPage();
p.on('pageerror', e=>errs.push(e.stack.split('\n')[0]));
p.on('console', m=>{ if(m.type()==='error' && !/TUNNEL_CONNECTION_FAILED|ERR_FILE_NOT_FOUND|Failed to load resource/.test(m.text())) errs.push('console ' + m.text()); });
const k = () => p.evaluate(()=>k);

for(const mode of ['world', 'states']){
  await p.goto(PAGE + '?allnamed' + (mode === 'world' ? '' : '=' + mode)); await p.waitForTimeout(1500);
  await p.evaluate(()=>{ calm = true; closeAsk(true); hideTip(); fitCurrent(); }); await p.waitForTimeout(400);
  const k0 = await k();
  await p.click('#zin'); await p.waitForTimeout(500);
  const k1 = await k();
  ok(`${mode}: + zooms in (${k0.toFixed(2)} -> ${k1.toFixed(2)})`, k1 > k0 * 1.3);
  await p.click('#zout'); await p.waitForTimeout(500);
  const k2 = await k();
  ok(`${mode}: - zooms back out (${k1.toFixed(2)} -> ${k2.toFixed(2)})`, k2 < k1 / 1.3);
}

/* the states, asking about Alaska, the keyboard up and then down again */
await p.evaluate(()=>{ for(const c in S.ans) delete S.ans[c]; calm = true; paintMap(); select('US-AK'); });
await p.waitForTimeout(600);
const before = await p.evaluate(()=>({k, tx}));
await p.setViewportSize({width: PHONE.width, height: 500}); await p.waitForTimeout(400);
await p.evaluate(()=>answer('Alaska')); await p.waitForTimeout(200);
await p.setViewportSize(PHONE); await p.waitForTimeout(600);
const after = await p.evaluate(()=>({k, tx}));
ok(`states: the keyboard going leaves the map on Alaska (k ${before.k.toFixed(2)} -> ${after.k.toFixed(2)}, tx ${before.tx.toFixed(0)} -> ${after.tx.toFixed(0)})`,
   Math.abs(after.k - before.k) < before.k * 0.01 && Math.abs(after.tx - before.tx) < 2);

for(const e of errs) { fail++; console.log('  FAIL error: ' + e); }
console.log(`${pass} passed, ${fail} failed`);
await b.close();
process.exit(fail ? 1 : 0);
