/* When the keyboard comes up in a map game, the header and the place being asked
   about stay on the screen, with the box between the place and the keyboard.

   Written because it broke on a phone. Chrome on an iPhone, when the keyboard
   comes up, shrinks the page by its toolbar's height and scrolls it up by the
   same amount, however the page is built. The flags game was fitted to the part
   of the screen that can be seen and coped; the map games were not, and tapping
   the box on Texas carried the header and the top of the map off the screen and
   left an empty band under the box (v296).

   Headless Chrome has no keyboard, so the visual viewport is faked here, with
   the numbers seen on the phone: the page 74px shorter and scrolled by 74, the
   visible part ending where the keyboard starts.

   And then: the box was left sitting well up the map, with the zoom keys and
   Next over what little map there was. While typing, those go, and the box
   sits just over the keys with the place right above it (v297). */
import { chromium, PAGE, PHONE } from './lib.mjs';
const b = await chromium.launch();
const errs = []; let pass = 0, fail = 0;
const ok = (w, g)=>{ g ? pass++ : fail++; console.log((g ? '  ok   ' : '  FAIL ') + w); };
const ctx = await b.newContext({viewport: PHONE, hasTouch: true,
  userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0 Mobile/15E148 Safari/604.1'});
await ctx.addInitScript(()=>{
  const vv = new EventTarget(); const s = {top: 0, h: 0};
  const def = (n, f)=>Object.defineProperty(vv, n, {get: f});
  def('height', ()=>s.h || innerHeight); def('width', ()=>innerWidth);
  def('offsetTop', ()=>s.top); def('offsetLeft', ()=>0); def('scale', ()=>1);
  def('pageTop', ()=>s.top); def('pageLeft', ()=>0);
  Object.defineProperty(window, 'visualViewport', {get: ()=>vv, configurable: true});
  window.fakeKeyboard = (top, h)=>{ s.top = top; s.h = h;
    vv.dispatchEvent(new Event('resize')); vv.dispatchEvent(new Event('scroll')); };
});
const p = await ctx.newPage();
p.on('pageerror', e=>errs.push(e.stack.split('\n')[0]));
p.on('console', m=>{ if(m.type()==='error' && !/TUNNEL_CONNECTION_FAILED|ERR_FILE_NOT_FOUND|Failed to load resource/.test(m.text())) errs.push('console ' + m.text()); });

const TOOLBAR = 74, KB = 300;
const cases = [['states', 'US-TX'], ['world', 'BRA']];
for(const [mode, code] of cases){
  await p.goto(PAGE + '?allnamed=' + mode); await p.waitForTimeout(1500);
  await p.evaluate(c=>{ for(const a in S.ans) delete S.ans[a]; calm = true; paintMap(); select(c); }, code);
  await p.waitForTimeout(600);
  await p.evaluate(()=>find.focus({preventScroll: true}));
  /* the keyboard arriving, as Chrome on the phone does it */
  const H = PHONE.height - TOOLBAR;
  await p.setViewportSize({width: PHONE.width, height: H});
  await p.evaluate(([t, h])=>fakeKeyboard(t, h), [TOOLBAR, H - KB]);
  await p.waitForTimeout(900);
  const g = await p.evaluate(c=>{
    const vv = visualViewport, top = vv.offsetTop, bot = vv.offsetTop + vv.height;
    const bar = document.querySelector('header, #bar').getBoundingClientRect();
    const a = ask.getBoundingClientRect();
    let pl = null;
    for(const e of svg.querySelectorAll('[data-code="' + c + '"]')){
      const r = e.getBoundingClientRect(); if(!r.width) continue;
      pl = pl ? {top: Math.min(pl.top, r.top), bottom: Math.max(pl.bottom, r.bottom)} : {top: r.top, bottom: r.bottom};
    }
    const shown = sel => getComputedStyle(document.querySelector(sel)).display !== 'none';
    return {zoom: shown('#zoom'), tools: shown('#tools'), top, bot, barTop: bar.top, barBot: bar.bottom, askTop: a.top, askBot: a.bottom, pl};
  }, code);
  const r = n => Math.round(n);
  ok(`${mode}: header on the screen with the keyboard up (header ${r(g.barTop)}, seen from ${r(g.top)})`,
     g.barTop >= g.top - 1 && g.barBot <= g.bot);
  ok(`${mode}: box just above the keyboard (box ends ${r(g.askBot)}, keyboard at ${r(g.bot)})`, g.askBot <= g.bot - 20 && g.askBot > g.bot - 70);
  ok(`${mode}: zoom keys and Next put away while typing`, !g.zoom && !g.tools);
  /* and with suggestions showing the box is taller, and must still clear the
     strip Chrome lays over the foot of the page (v299) */
  await p.keyboard.type(mode === 'states' ? 'New' : 'Un'); await p.waitForTimeout(400);
  const t = await p.evaluate(()=>({b: ask.getBoundingClientRect().bottom, kb: visualViewport.offsetTop + visualViewport.height,
    n: document.querySelectorAll('#sug button, #sug [role=option]').length}));
  ok(`${mode}: with ${t.n} suggestions the box still clears the strip (ends ${Math.round(t.b)}, keyboard at ${Math.round(t.kb)})`, t.n > 0 && t.b <= t.kb - 20);
  await p.evaluate(()=>{ find.value = ''; find.dispatchEvent(new Event('input')); });
  const mid = g.pl && (g.pl.top + g.pl.bottom) / 2;
  ok(`${mode}: the place between the header and the box (middle ${mid ? r(mid) : '-'}, between ${r(g.barBot)} and ${r(g.askTop)})`,
     mid && mid > g.barBot && mid < g.askTop);
  /* and going again */
  await p.setViewportSize(PHONE);
  await p.evaluate(()=>fakeKeyboard(0, 0));
  await p.waitForTimeout(400);
  const back = await p.evaluate(()=>document.querySelector('header, #bar').getBoundingClientRect().top);
  ok(`${mode}: header back at the top once it has gone (${r(back)})`, Math.abs(back) < 1);
  ok(`${mode}: and the zoom keys back`, await p.evaluate(()=>getComputedStyle(document.querySelector('#zoom')).display !== 'none'));
}

for(const e of errs) { fail++; console.log('  FAIL error: ' + e); }
console.log(`${pass} passed, ${fail} failed`);
await b.close();
process.exit(fail ? 1 : 0);
