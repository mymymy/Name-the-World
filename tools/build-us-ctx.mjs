/* Builds the fine land round the states board - Canada, Mexico, the Caribbean,
   Greenland, the tip of Russia - and adds it to us-hi.json as "_ctx", to be
   drawn in place of the board's own coarse US_CTX once it has loaded.

   The board's own context was coarse beside the fine coasts of the states, and
   it had no lakes: the Canadian halves of the Great Lakes were land, so Lake
   Huron stopped at the border and Georgian Bay was missing. This takes the
   countries from Natural Earth's 1:10m outlines and cuts the big lakes out of
   them, from Natural Earth's 1:10m lakes.

   Where Canada and Mexico meet the states, the states' own borders are the
   board's and the fine ones do not quite match, so a strip of the fine United
   States along those borders is added underneath: the states are drawn over it,
   and no sea shows through between them.

   npm i topojson-client@3 polygon-clipping@0.15 world-atlas@2
   node tools/build-us-ctx.mjs node_modules/world-atlas/countries-10m.json ne_10m_lakes.geojson

   ne_10m_lakes.geojson is from github.com/nvkelso/natural-earth-vector
   (geojson/), public domain. Run tools/build-us-hi.mjs first: this adds to the
   file that writes. */
import fs from 'fs';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const topo = require('topojson-client');
const pc = require('polygon-clipping');

/* the board's projection - see build-us-hi.mjs */
const RAD = Math.PI / 180, PS = 351.50449;
const nl = p => { const a = p*p, b = a*a; return 0.8707 - 0.131979*a - 0.013791*b + 0.003971*b*b*a - 0.001529*b*b*b; };
const nfy = p => { const a = p*p, b = a*a; return p*(1.007226 + 0.015085*a - 0.044475*a*a*a + 0.028874*b*b - 0.005916*b*b*a); };
const LAM = -96.25, S = 5.048020180214533, OX = 1107.9919454090925, OY = 1566.281006232398;
/* east of Greenwich is carried round to the west, so Chukotka sits west of Alaska */
const proj = ([lon, lat]) => { if(lon > 0) lon -= 360; return [S*PS*RAD*(lon - LAM)*nl(lat*RAD) + OX, -S*PS*nfy(lat*RAD) + OY]; };
/* as far as the board's plate can reach, with room */
const REACH = [-1900, -950, 2700, 1300];
const box = [[[REACH[0], REACH[1]], [REACH[2], REACH[1]], [REACH[2], REACH[3]], [REACH[0], REACH[3]], [REACH[0], REACH[1]]]];

function dp(r, tol){ const n = r.length; if(n < 5) return r; const keep = new Uint8Array(n); keep[0] = keep[n-1] = 1; const st = [[0, n-1]], t2 = tol*tol;
  while(st.length){ const [a, b] = st.pop(); let best = -1, bd = t2; const [ax, ay] = r[a], [bx, by] = r[b], dx = bx-ax, dy = by-ay, L = dx*dx+dy*dy;
    for(let i = a+1; i < b; i++){ const [px, py] = r[i]; const t = L ? Math.max(0, Math.min(1, ((px-ax)*dx+(py-ay)*dy)/L)) : 0; const d = (px-ax-t*dx)**2+(py-ay-t*dy)**2; if(d > bd){ bd = d; best = i; } }
    if(best >= 0){ keep[best] = 1; st.push([a, best], [best, b]); } }
  return r.filter((p, i) => keep[i]); }
const close = r => { if(r.length && (r[0][0] !== r[r.length-1][0] || r[0][1] !== r[r.length-1][1])) r.push(r[0]); return r; };
/* a ring projected and simplified - finely near the states, more coarsely in
   the far north, where the board is only ever seen from a distance */
const ring = r => { const far = r.every(([, lat]) => lat > 56); return close(dp(r.map(proj), far ? 2 : 0.4)); };
/* and islands too small to see at the board's furthest zoom left out */
const big = r => { let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity; for(const [x, y] of r){ x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } return Math.max(x1 - x0, y1 - y0) >= 2; };
const polysOf = g => g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
const onBoard = poly => { const o = poly[0].map(proj); return o.some(([x, y]) => x > REACH[0] && x < REACH[2] && y > REACH[1] && y < REACH[3]); };
const toBoard = polys => polys.filter(onBoard).map(p => p.map(ring).filter(r => r.length >= 4 && big(r))).filter(p => p.length);

const T = JSON.parse(fs.readFileSync(process.argv[2]));
const feats = topo.feature(T, T.objects.countries).features;
const lakesGeo = JSON.parse(fs.readFileSync(process.argv[3]));

const isUS = f => f.properties.name === 'United States of America';
const others = feats.filter(f => !isUS(f)).flatMap(f => toBoard(polysOf(f.geometry)));
const usa = toBoard(polysOf(feats.find(isUS).geometry))
  /* not Hawaii or Alaska's islands: only the lower 48 and Alaska's mainland border need it */
  .filter(p => p[0].some(([x, y]) => y < 900));
/* the big lakes only - the rest are specks at any zoom the board is seen at */
const lakes = lakesGeo.features.filter(f => f.properties.scalerank <= 2).flatMap(f => toBoard(polysOf(f.geometry)));

let land = pc.intersection(pc.union(...others), box);
/* the strip of the United States within a few units of the land it borders */
const D = 4, near = [];
for(const [dx, dy] of [[D, 0], [-D, 0], [0, D], [0, -D], [D, D], [-D, D], [D, -D], [-D, -D]])
  near.push(land.map(p => p.map(r => r.map(([x, y]) => [x + dx, y + dy]))));
const strip = pc.intersection(pc.union(...usa), pc.union(land, ...near));
land = pc.difference(pc.union(land, strip), pc.union(...lakes));

/* In pieces by where they lie, each its own path: drawn as one path, the whole
   of Canada was worked through for every part of the screen, however little
   of it was there; in pieces, a piece off the screen costs nothing. The land
   is cut into squares and filled without an edge, and the coast drawn over it
   separately in the same squares, as lines - cut and stroked, the squares'
   own edges would have been drawn across the land. */
const CELL = 300, fills = [], lines = new Map();
const num = ([x, y]) => x.toFixed(1) + ',' + y.toFixed(1);
for(let cx = Math.floor(REACH[0] / CELL); cx <= Math.floor(REACH[2] / CELL); cx++)
  for(let cy = Math.floor(REACH[1] / CELL); cy <= Math.floor(REACH[3] / CELL); cy++){
    /* the squares overlap by a hair, or the join shows as a faint line where
       the edges of two fills are smoothed against each other */
    const o = 0.6, sq = [[[cx*CELL-o, cy*CELL-o], [(cx+1)*CELL+o, cy*CELL-o], [(cx+1)*CELL+o, (cy+1)*CELL+o], [cx*CELL-o, (cy+1)*CELL+o], [cx*CELL-o, cy*CELL-o]]];
    const part = pc.intersection(land, sq);
    if(part.length) fills.push(part.map(poly => poly.map(r => 'M' + r.slice(0, -1).map(num).join('L') + 'Z').join('')).join(''));
  }
for(const poly of land) for(const r of poly){
  let key = null, run = '';
  const flush = () => { if(run) lines.set(key, (lines.get(key) || '') + run); run = ''; };
  for(let i = 1; i < r.length; i++){
    const a = r[i-1], b = r[i], k2 = Math.floor((a[0] + b[0]) / 2 / CELL) + ',' + Math.floor((a[1] + b[1]) / 2 / CELL);
    if(k2 !== key){ flush(); key = k2; run = 'M' + num(a); }
    run += 'L' + num(b);
  }
  flush();
}
const d = {fill: fills, line: [...lines.values()]};
const file = new URL('../us-hi.json', import.meta.url);
const out = JSON.parse(fs.readFileSync(file));
out._ctx = d;
/* and a lighter copy for the board seen whole, where a unit is a tenth of a
   pixel: simplified to two and a half units, without the islands smaller than
   eight. The fine one is drawn only once the map is zoomed in. */
const lo = land.map(poly => poly.map(r => close(dp(r, 2.5))).filter(r => r.length >= 4 && big(r) && (() => { let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity; for(const [x, y] of r){ x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } return Math.max(x1 - x0, y1 - y0) >= 8; })())).filter(p => p.length);
out._ctxLo = lo.map(poly => poly.map(r => 'M' + r.slice(0, -1).map(([x, y]) => x.toFixed(1) + ',' + y.toFixed(1)).join('L') + 'Z').join('')).join('');
console.log('light copy bytes', out._ctxLo.length);
fs.writeFileSync(file, JSON.stringify(out));
console.log('ctx polygons', land.length, 'fill pieces', d.fill.length, 'line pieces', d.line.length, 'bytes', JSON.stringify(d).length);
