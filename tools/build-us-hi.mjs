/* Builds us-hi.json, finer outlines for the states board.

   The board's own outlines are coarse - Long Island a few straight strokes, the
   49th parallel a few long ones, the Rio Grande smoothed out. Natural Earth's
   1:10m outline of the United States has the coast and the land borders in
   detail, and it shares its border with Canada and Mexico exactly: the two
   come from one set of lines. So the states are cut from it. Each keeps its
   borders with the other states from the board, and everything at its edge -
   coast, lake shore, Canada, Mexico - comes from the fine outline.

   How: each state is first the fine land within its own coarse outline. The
   fine land left over - the slivers between the board's border and the true
   one, Cape Cod's hook, barrier islands - is then shared out by letting every
   state grow into it a unit at a time, all together, so a sliver along the
   49th parallel is divided where the states' own borders would carry on
   across it rather than going whole to one of them. What is still left after
   that, a far island, goes to the nearest state.

   The Great Lakes are taken out of the fine land (Natural Earth's outline runs
   across them to the Canadian border), from Natural Earth's 1:10m lakes.
   Alaska is done the same way; Hawaii, a group of islands with no border, is
   left as the board has it.

   The board is Natural Earth's projection centred on 96.25 W, scaled 5.048
   and moved - fitted to the board's own straight-edged states, to within a
   tenth of a unit.

   npm i topojson-client@3 polygon-clipping@0.15 world-atlas@2
   node tools/build-us-hi.mjs node_modules/world-atlas/countries-10m.json us-ents.json ne_10m_lakes.geojson
   node tools/build-us-ctx.mjs node_modules/world-atlas/countries-10m.json ne_10m_lakes.geojson

   us-ents.json is the board's states - code, name, d - dumped from the page
   (US_ENTRY). ne_10m_lakes.geojson is from github.com/nvkelso/natural-earth-
   vector (geojson/), public domain. build-us-ctx.mjs adds the land round the
   states to the same file, so it runs second. */
import fs from 'fs';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const topo = require('topojson-client');
const pc = require('polygon-clipping');

const RAD = Math.PI / 180, PS = 351.50449;
const nl = p => { const a = p*p, b = a*a; return 0.8707 - 0.131979*a - 0.013791*b + 0.003971*b*b*a - 0.001529*b*b*b; };
const nfy = p => { const a = p*p, b = a*a; return p*(1.007226 + 0.015085*a - 0.044475*a*a*a + 0.028874*b*b - 0.005916*b*b*a); };
const LAM = -96.25, S = 5.048020180214533, OX = 1107.9919454090925, OY = 1566.281006232398;
/* east of Greenwich carried round to the west, so the far Aleutians sit with the rest */
const proj = ([lon, lat]) => { if(lon > 0) lon -= 360; return [S*PS*RAD*(lon - LAM)*nl(lat*RAD) + OX, -S*PS*nfy(lat*RAD) + OY]; };

const T = JSON.parse(fs.readFileSync(process.argv[2]));
const usa = topo.feature(T, T.objects.countries).features.find(f => f.properties.name === 'United States of America');
const ents = JSON.parse(fs.readFileSync(process.argv[3]));
const lakesGeo = JSON.parse(fs.readFileSync(process.argv[4]));

function dp(r, tol){ const n = r.length; if(n < 5) return r; const keep = new Uint8Array(n); keep[0] = keep[n-1] = 1; const st = [[0, n-1]], t2 = tol*tol;
  while(st.length){ const [a, b] = st.pop(); let best = -1, bd = t2; const [ax, ay] = r[a], [bx, by] = r[b], dx = bx-ax, dy = by-ay, L = dx*dx+dy*dy;
    for(let i = a+1; i < b; i++){ const [px, py] = r[i]; const t = L ? Math.max(0, Math.min(1, ((px-ax)*dx+(py-ay)*dy)/L)) : 0; const d = (px-ax-t*dx)**2+(py-ay-t*dy)**2; if(d > bd){ bd = d; best = i; } }
    if(best >= 0){ keep[best] = 1; st.push([a, best], [best, b]); } }
  return r.filter((p, i) => keep[i]); }
const snap = r => r.map(([x, y]) => [Math.round(x * 100) / 100, Math.round(y * 100) / 100]);
const close = q => { if(q.length && (q[0][0] !== q[q.length-1][0] || q[0][1] !== q[q.length-1][1])) q.push(q[0]); return q; };
const ext = r => { let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity; for(const [x, y] of r){ x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } return [x0, y0, x1, y1]; };
const polysOf = g => g.type === 'Polygon' ? [g.coordinates] : g.coordinates;

/* the fine land: the lower 48 at a fifth of a unit, Alaska - thousands of
   islands - at a little more, and its smallest islands left out */
const fine = [];
for(const poly of polysOf(usa.geometry)){
  const ll = poly[0];
  const hawaii = ll.every(([lon, lat]) => lat < 30 && (lon < -150 || lon > 0));
  if(hawaii) continue;
  const alaska = ll.every(([lon, lat]) => lat > 50 || lon > 0);
  const rs = poly.map(r => close(snap(dp(r.map(proj), alaska ? 0.35 : 0.2)))).filter(r => r.length >= 4);
  if(!rs.length) continue;
  if(alaska){ const e = ext(rs[0]); if(Math.max(e[2] - e[0], e[3] - e[1]) < 1.2) continue; }
  fine.push(rs);
}
const lakes = lakesGeo.features.filter(f => /^Lake (Superior|Michigan|Huron|Erie|Ontario|of the Woods|St\.? Clair|Saint Clair)$/.test(f.properties.name || ''))
  .flatMap(f => polysOf(f.geometry)).map(p => p.map(r => close(snap(dp(r.map(proj), 0.2)))).filter(r => r.length >= 4)).filter(p => p.length);
const land = pc.difference(pc.union(...fine), pc.union(...lakes));
console.log('fine land polygons', land.length, 'lakes', lakes.length);

const STATES = ents.filter(e => e.code !== 'US-HI');
const ringsOf = d => d.split('M').filter(Boolean).map(sub => { const n = sub.match(/-?\d+(?:\.\d+)?/g).map(Number), r = []; for(let i = 0; i + 1 < n.length; i += 2) r.push([n[i], n[i+1]]); return close(r); }).filter(r => r.length >= 4);
const cur = new Map(), coarse = [];
for(const e of STATES){
  const c = pc.union(...ringsOf(e.d).map(r => [[r]]));
  coarse.push(c);
  cur.set(e.code, pc.intersection(c, land));
}
/* taken from the coarse states as a whole, which are on a tenth-of-a-unit
   grid, rather than from the cut pieces - the clipping is steadier for it */
let rest = pc.difference(land, pc.union(...coarse));
console.log('left over after cutting', rest.length);

/* Growing into what is left. Each leftover piece on its own: the states near
   it grow into it a unit a round, each from where it stood at the start of the
   round, so a sliver along the 49th parallel is divided where the states' own
   borders would carry on across it, rather than going whole to one of them.
   Piece by piece rather than all at once, because polygon-clipping trips now
   and then on near-coincident edges, and on a small piece a second try on a
   hundredth-of-a-unit grid gets through. */
const boxOf = mp => { let b = [Infinity, Infinity, -Infinity, -Infinity]; for(const p of mp) { const e = ext(p[0]); b = [Math.min(b[0], e[0]), Math.min(b[1], e[1]), Math.max(b[2], e[2]), Math.max(b[3], e[3])]; } return b; };
const meets = (a, b, m) => a[0] - m <= b[2] && b[0] - m <= a[2] && a[1] - m <= b[3] && b[1] - m <= a[3];
const rect = (b, m) => [[[b[0]-m, b[1]-m], [b[2]+m, b[1]-m], [b[2]+m, b[3]+m], [b[0]-m, b[3]+m], [b[0]-m, b[1]-m]]];
const snapMP = mp => mp.map(p => p.map(r => close(snap(r))));
const safe = (op, ...args) => { try { return pc[op](...args); } catch(e){ try { return pc[op](...args.map(snapMP)); } catch(e2){ return null; } } };
const STEP = 1, DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [0.7, 0.7], [-0.7, 0.7], [0.7, -0.7], [-0.7, -0.7]];
const gains = new Map(STATES.map(e => [e.code, []]));
const boxes = new Map([...cur].map(([c, mp]) => [c, mp.length ? boxOf(mp) : null]));
const segDist = (p, r) => { let d = Infinity; for(let i = 1; i < r.length; i++){ const [ax, ay] = r[i-1], [bx, by] = r[i], dx = bx-ax, dy = by-ay, L = dx*dx+dy*dy; const t = L ? Math.max(0, Math.min(1, ((p[0]-ax)*dx+(p[1]-ay)*dy)/L)) : 0; d = Math.min(d, Math.hypot(p[0]-ax-t*dx, p[1]-ay-t*dy)); } return d; };
const distTo = (code, ring) => { let d = Infinity; for(const poly of cur.get(code)) for(const r of poly) for(const p of ring) d = Math.min(d, segDist(p, r)); return d; };
let split = 0, whole = 0, dropped = 0;
for(const piece of rest){
  const pe = ext(piece[0]);
  const cands = STATES.map(e => e.code).filter(c => boxes.get(c) && meets(boxes.get(c), pe, 3));
  /* nobody beside it: a far island, to the nearest state near enough */
  if(cands.length <= 1){
    const near = cands.length ? [cands[0]] : STATES.map(e => e.code).filter(c => boxes.get(c) && meets(boxes.get(c), pe, 30));
    let best = null; for(const c of near){ const d = distTo(c, piece[0]); if(!best || d < best[0]) best = [d, c]; }
    if(best && best[0] < 30){ gains.get(best[1]).push([piece]); whole++; } else dropped++;
    continue;
  }
  let left = [piece];
  const edge = new Map(cands.map(c => [c, safe('intersection', cur.get(c), [rect(pe, STEP * 2)]) || []]));
  for(let round = 0; round < 10 && left.length; round++){
    const start = new Map(edge);
    for(const c of cands){
      const mine = start.get(c); if(!mine.length || !left.length) continue;
      const grown = safe('union', mine, ...DIRS.map(([dx, dy]) => mine.map(p => p.map(r => r.map(([x, y]) => [x + dx * STEP, y + dy * STEP])))));
      if(!grown) continue;
      const claim = safe('intersection', left, grown);
      if(!claim || !claim.length) continue;
      const rem = safe('difference', left, claim);
      if(!rem) continue;
      gains.get(c).push(claim); left = rem;
      edge.set(c, safe('union', edge.get(c), claim) || edge.get(c));
    }
  }
  /* what no state reached in ten units goes to the nearest */
  for(const p of left){ let best = null; for(const c of cands){ const d = distTo(c, p[0]); if(!best || d < best[0]) best = [d, c]; } if(best) gains.get(best[1]).push([p]); }
  split++;
}
console.log('pieces split', split, 'given whole', whole, 'dropped', dropped);
let failed = 0;
for(const e of STATES){
  const g = gains.get(e.code); if(!g.length) continue;
  const u = safe('union', cur.get(e.code), ...g);
  if(u) cur.set(e.code, u);
  else { failed++; let acc = cur.get(e.code); for(const p of g){ const v = safe('union', acc, p); if(v) acc = v; } cur.set(e.code, acc); }
}
console.log('unions retried piece by piece', failed);
const out = {};
for(const [code, mp] of cur)
  out[code] = mp.map(poly => poly.map(r => 'M' + r.slice(0, -1).map(([x, y]) => x.toFixed(1) + ',' + y.toFixed(1)).join('L') + 'Z').join('')).join('');
fs.writeFileSync(new URL('../us-hi.json', import.meta.url), JSON.stringify(out));
console.log('states', Object.keys(out).length, 'bytes', JSON.stringify(out).length);
