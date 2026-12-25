/* Builds us-hi.json, finer outlines for the lower 48 on the states board.

   The board's own outlines are coarse - Long Island a few straight strokes.
   Natural Earth's 1:10m outline of the United States has the coast in detail,
   but no states. So each state keeps its own borders and takes its coast from
   the finer outline: the state cut to the fine land (losing coarse land that
   is really water - Chesapeake Bay, Long Island Sound), plus the slivers of
   fine land outside every coarse state (Cape Cod's hook, barrier islands),
   each given to the state whose border is nearest. Not the Great Lakes, where
   the fine outline runs across the water to the Canadian border.

   The board is Natural Earth's projection centred on 96.25 W, scaled 5.048
   and moved - fitted to the board's own straight-edged states, to within a
   tenth of a unit.

   npm i topojson-client@3 polygon-clipping@0.15 world-atlas@2
   node tools/build-us-hi.mjs node_modules/world-atlas/countries-10m.json us-ents.json

   node tools/build-us-hi.mjs ... us-ents.json us-ctx.txt
   us-ctx.txt is US_CTX, the board's land round the country.
   us-ents.json is the board's states - code, name, d - dumped from the page
   (US_ENTRY). Alaska and Hawaii, inset on the board, are left as they are. */
import fs from 'fs';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const topo = require('topojson-client');
const pc = require('polygon-clipping');

const RAD = Math.PI / 180, PS = 351.50449;
const nl = p => { const a = p*p, b = a*a; return 0.8707 - 0.131979*a - 0.013791*b + 0.003971*b*b*a - 0.001529*b*b*b; };
const nfy = p => { const a = p*p, b = a*a; return p*(1.007226 + 0.015085*a - 0.044475*a*a*a + 0.028874*b*b - 0.005916*b*b*a); };
const LAM = -96.25, S = 5.048020180214533, OX = 1107.9919454090925, OY = 1566.281006232398;
const proj = ([lon, lat]) => [S*PS*RAD*(lon - LAM)*nl(lat*RAD) + OX, -S*PS*nfy(lat*RAD) + OY];

const T = JSON.parse(fs.readFileSync(process.argv[2]));
const usa = topo.feature(T, T.objects.countries).features.find(f => f.properties.name === 'United States of America');
const ents = JSON.parse(fs.readFileSync(process.argv[3]));
/* the board's land round the country - Canada, Mexico - so the states keep
   their own line where they meet it: the fine outline's land border does not
   quite match the board's, and cut to it Maine pulled away from Canada and
   showed a strip of sea between */
const ctxPts = process.argv[4] ? (fs.readFileSync(process.argv[4], 'utf8').match(/-?\d+(?:\.\d+)?/g) || []).map(Number) : [];
const CG = new Map(); for(let i = 0; i + 1 < ctxPts.length; i += 2){ const kk = Math.floor(ctxPts[i] / 4) + ',' + Math.floor(ctxPts[i+1] / 4); if(!CG.has(kk)) CG.set(kk, []); CG.get(kk).push(ctxPts[i], ctxPts[i+1]); }
const nearCtx = (x, y, lim) => { for(let a = -1; a <= 1; a++) for(let b = -1; b <= 1; b++){ const bk = CG.get((Math.floor(x/4)+a) + ',' + (Math.floor(y/4)+b)); if(bk) for(let i = 0; i < bk.length; i += 2) if(Math.hypot(bk[i]-x, bk[i+1]-y) < lim) return true; } return false; };

function dp(r, tol){ const n = r.length; if(n < 5) return r; const keep = new Uint8Array(n); keep[0] = keep[n-1] = 1; const st = [[0, n-1]], t2 = tol*tol;
  while(st.length){ const [a, b] = st.pop(); let best = -1, bd = t2; const [ax, ay] = r[a], [bx, by] = r[b], dx = bx-ax, dy = by-ay, L = dx*dx+dy*dy;
    for(let i = a+1; i < b; i++){ const [px, py] = r[i]; const t = L ? Math.max(0, Math.min(1, ((px-ax)*dx+(py-ay)*dy)/L)) : 0; const d = (px-ax-t*dx)**2+(py-ay-t*dy)**2; if(d > bd){ bd = d; best = i; } }
    if(best >= 0){ keep[best] = 1; st.push([a, best], [best, b]); } }
  return r.filter((p, i) => keep[i]); }

/* the fine land, lower 48 only, on the board, simplified to a fifth of a unit */
const fine = [];
for(const poly of usa.geometry.coordinates){
  const outer = poly[0];
  if(!outer.some(([lon, lat]) => lon > -126 && lon < -65 && lat > 23 && lat < 50)) continue;
  if(outer.every(([lon]) => lon < -126)) continue;
  const rs = poly.map(r => { const q = dp(r.map(proj), 0.2); if(q.length && (q[0][0] !== q[q.length-1][0] || q[0][1] !== q[q.length-1][1])) q.push(q[0]); return q; });
  if(rs[0].length < 4) continue;
  fine.push([rs[0], ...rs.slice(1).filter(r => r.length >= 4)]);
}
const LOWER = ents.filter(e => !['US-AK', 'US-HI'].includes(e.code));
const ringsOf = d => d.split('M').filter(Boolean).map(sub => { const n = sub.match(/-?\d+(?:\.\d+)?/g).map(Number), r = []; for(let i = 0; i + 1 < n.length; i += 2) r.push([n[i], n[i+1]]); if(r.length) r.push(r[0]); return r; }).filter(r => r.length >= 4);
const coarse = new Map(LOWER.map(e => [e.code, ringsOf(e.d).map(r => [r])]));
const unionAll = polys => polys.reduce((acc, p) => pc.union(acc, p), []);
const coarseState = new Map([...coarse].map(([c, ps]) => [c, unionAll(ps)]));
const allCoarse = unionAll([...coarseState.values()]);
/* the Great Lakes, on the board, where the fine outline is no use */
const lakes = [proj([-93, 49.5]), proj([-75.5, 40.8])];
const inLakes = ([x, y]) => x > lakes[0][0] && x < lakes[1][0] && y > lakes[0][1] && y < lakes[1][1];
const area = r => { let a = 0; for(let i = 0, j = r.length-1; i < r.length; j = i++) a += (r[j][0]-r[i][0])*(r[j][1]+r[i][1]); return Math.abs(a)/2; };
const centre = r => [r.reduce((t, p) => t + p[0], 0)/r.length, r.reduce((t, p) => t + p[1], 0)/r.length];

const extra = pc.difference(fine, allCoarse);
const given = new Map(LOWER.map(e => [e.code, []]));
const segDist = (p, r) => { let d = Infinity; for(let i = 1; i < r.length; i++){ const [ax, ay] = r[i-1], [bx, by] = r[i], dx = bx-ax, dy = by-ay, L = dx*dx+dy*dy; const t = L ? Math.max(0, Math.min(1, ((p[0]-ax)*dx+(p[1]-ay)*dy)/L)) : 0; d = Math.min(d, Math.hypot(p[0]-ax-t*dx, p[1]-ay-t*dy)); } return d; };
let kept = 0, dropped = 0;
for(const piece of extra){
  const outer = piece[0], c = centre(outer);
  if(inLakes(c) || area(outer) > 600){ dropped++; continue; }
  let best = null;
  for(const [code, mp] of coarseState){ let d = Infinity; for(const poly of mp) for(const r of poly) for(const p of outer) d = Math.min(d, segDist(p, r)); if(!best || d < best[0]) best = [d, code]; }
  if(best && best[0] < 6){ given.get(best[1]).push(piece); kept++; } else dropped++;
}
const out = {};
for(const e of LOWER){
  let mp = pc.intersection(coarseState.get(e.code), fine);
  /* keep what the fine outline loses by the lakes - their shores stay coarse */
  const lost = pc.difference(coarseState.get(e.code), fine).filter(p => inLakes(centre(p[0])) || p[0].some(([x, y]) => nearCtx(x, y, 2)));
  for(const p of lost) mp = pc.union(mp, [p]);
  for(const p of given.get(e.code)) mp = pc.union(mp, [p]);
  out[e.code] = mp.map(poly => poly.map(r => 'M' + r.slice(0, -1).map(([x, y]) => x.toFixed(1) + ',' + y.toFixed(1)).join('L') + 'Z').join('')).join('');
}
fs.writeFileSync(new URL('../us-hi.json', import.meta.url), JSON.stringify(out));
console.log('states', Object.keys(out).length, 'slivers kept', kept, 'dropped', dropped, 'bytes', JSON.stringify(out).length);
