/* The reach must not take taps the big shapes should keep. */
import { chromium, PAGE, PHONE } from './lib.mjs';
const b = await chromium.launch();
const errs=[]; let pass=0, fail=0;
const ok=(w,got,want)=>{const g=JSON.stringify(got)===JSON.stringify(want); g?pass++:fail++;
  console.log((g?'  ok   ':'  FAIL ')+w.padEnd(48), g?'':`got ${JSON.stringify(got)} want ${JSON.stringify(want)}`);};
const start = async (p, mode)=>{
  await p.goto(PAGE);
  await p.evaluate(()=>localStorage.clear()); await p.reload(); await p.waitForTimeout(300);
  for(let i=0;i<3;i++){ const back=await p.$('.menupanel:not([hidden]) .back');
    if(!back) break; await back.click(); await p.waitForTimeout(200); }
  if(['counties','states','boroughs'].includes(mode)){
    await p.click('button.more:has-text("For the locals")'); await p.waitForTimeout(250); }
  await p.click(`.game[data-mode="${mode}"]`); await p.waitForTimeout(300);
  const g=await p.$('.menupanel:not([hidden]) button.go'); if(g) await g.click();
  await p.waitForTimeout(1300);
};
for(const [mode, names] of [
  ['world', ['Brazil','Algeria','Kazakhstan','Australia','India','Argentina']],
  ['counties', ['North Yorkshire','Devon','Cumbria','Norfolk']],
  ['states', ['Texas','California','Montana','Nevada']],
  ['boroughs', ['Bromley','Hillingdon','Havering','Enfield']]]){
  const p = await b.newPage({viewport: PHONE});
  p.on('pageerror', e=>errs.push(mode+': '+e.stack.split('\n')[0]));
  await start(p, mode);
  const wrong=[];
  for(const n of names){
    /* The tap on the last place opened the box, and the box flies the map to
       that place; fitting does not stop a flight already under way, so it used
       to finish over the top of the fit and leave the map framed on the last
       place rather than the board. Stopped here, so every place is tried on
       the board as fitted. */
    await p.evaluate(()=>{ cancelFly(); S.sel=null; closeAsk(); fitCurrent(); });
    /* And then still, rather than a guess at how long that takes. The fit eases
       into place, and on the globe turns as well; a point picked while either
       is going is a point on a map that is about to move. Still means nothing
       easing, nothing flying, and the map where it was a frame ago, twice. */
    await p.evaluate(()=>new Promise(done=>{
      const look=()=>{ const q=scene.getBoundingClientRect();
        return [k,tx,ty,lam0,q.x,q.y,q.width,q.height].join(); };
      let last=null, same=0;
      const tick=()=>{
        const now=look(); same = now===last ? same+1 : 0; last=now;
        if(same>=2 && !flyRaf && !scene.classList.contains('ease')) done();
        else requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    }));
    const s = await p.evaluate(x=>{
      const e = targets().find(t=>t.name===x); if(!e) return null;
      const els=[...document.querySelectorAll(`[data-code="${e.code}"]`)]
        .filter(q=>q.getBoundingClientRect().width>0);
      if(!els.length) return null;
      /* a point actually inside the shape, not its bounding-box centre */
      const bb=els[0].getBoundingClientRect(), r=wrap.getBoundingClientRect();
      const own=(px,py)=>{ const el=document.elementFromPoint(px,py);
        const c=el&&el.closest&&el.closest('[data-code]');
        return !!c && c.dataset.code===e.code; };
      /* The same points every run. Math.random picked a fresh one each time, so
         a run that happened to land somewhere unlucky failed and the next one
         passed, and there was no telling which. Seeded from the name, so each
         place still gets a spread of its own. */
      let seed=0; for(const ch of x) seed=(seed*31+ch.charCodeAt(0))>>>0;
      const rnd=()=>{ seed=(seed+0x6D2B79F5)>>>0; let t=seed;
        t=Math.imul(t^t>>>15, t|1); t^=t+Math.imul(t^t>>>7, t|61);
        return ((t^t>>>14)>>>0)/4294967296; };
      for(let i=0;i<400;i++){
        /* Whole pixels. A click event reports its coordinates truncated, so a
           point checked at x.7 is clicked at x - and a point that near a border
           is over it. Check the point that will actually be clicked. */
        const px=Math.round(bb.x+bb.width*(0.2+0.6*rnd())),
              py=Math.round(bb.y+bb.height*(0.2+0.6*rnd()));
        if(px<r.x+20||px>r.x+r.width-20||py<r.y+20||py>r.y+r.height-90) continue;
        if(!own(px,py)) continue;
        /* Not within a finger's slip of the edge. A small neighbour is given the
           first SLIP_PX of the ground around its own outline - a tap on the line
           is a tap aimed at the sliver - so a point there is not one the big
           shape should keep, and asking it to was what failed now and then:
           West Yorkshire is under a finger across on the counties, and about one
           point in sixteen inside North Yorkshire is that close to it. A ring a
           pixel further out than the game's, all of it on this shape, and the
           point is ground nothing small has any claim to. */
        const RING=SLIP_PX+1; let clear=true;
        for(let j=0;j<16&&clear;j++){ const a=j*Math.PI/8;
          clear=own(Math.round(px+RING*Math.cos(a)), Math.round(py+RING*Math.sin(a))); }
        if(clear) return [px,py];
      }
      return null;
    }, n);
    if(!s) continue;
    await p.mouse.click(s[0], s[1]); await p.waitForTimeout(150);
    const got = await p.evaluate(()=>S.sel && entryForShape(BY_CODE[S.sel]).name);
    if(got !== n) wrong.push(`${n}->${got||'nothing'}`);
  }
  ok(`${mode}: big shapes keep their own taps`, wrong, []);
  await p.close();
}
console.log('\nerrors:', [...new Set(errs)]);
console.log(`\n${pass} passed, ${fail} failed`);
await b.close();
process.exit(fail||errs.length?1:0);
