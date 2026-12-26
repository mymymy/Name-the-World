/* Builds geo-hi.json, the finer coasts and borders drawn when the map is zoomed
   in: Natural Earth 1:10m country outlines (public domain, via the world-atlas
   package), simplified to about 0.008 degrees and matched to the game's own
   countries. A match is used only if it contains the country's own centre and
   no other country's - Natural Earth's Morocco takes in Western Sahara.

   npm i topojson-client@3 i18n-iso-countries@7 world-atlas@2 polygon-clipping@0.15
   node tools/build-geo-hi.mjs node_modules/world-atlas/countries-10m.json ents.json

   ents.json is the game's country list - code, name, cll, box - dumped from the
   page (worldPaths). */
import fs from 'fs';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const topo = require('topojson-client');
const iso = require('i18n-iso-countries');
const T = JSON.parse(fs.readFileSync(process.argv[2]));
const feats = topo.feature(T, T.objects.countries).features;
const ents = JSON.parse(fs.readFileSync(process.argv[3]));
const polysOf = f => { const g = f.geometry; if(!g) return []; return g.type === 'Polygon' ? [g.coordinates] : g.coordinates; };
const ringsOf = f => polysOf(f).flat();
const inPoly = (f, x, y) => polysOf(f).some(p => inRing(p[0], x, y) && !p.slice(1).some(h => inRing(h, x, y)));
const area = r => { let s = 0; for(let j=0,m=r.length-1;j<r.length;m=j++) s += (r[m][0]-r[j][0])*Math.cos(r[j][1]*Math.PI/180)*(r[m][1]+r[j][1]); return Math.abs(s)/2; };
const inRing0 = (r, x, y) => { let c = false; for(let i=0,j=r.length-1;i<r.length;j=i++){ const [xi,yi]=r[i],[xj,yj]=r[j]; if((yi>y)!==(yj>y) && x < (xj-xi)*(y-yi)/(yj-yi)+xi) c=!c; } return c; };
const wrap = d => ((d+180)%360+360)%360-180;
/* unrolled, for a ring across the date line (Russia's runs from -180 to 180) */
const inRing = (r, x, y) => { const u = [[r[0][0], r[0][1]]]; for(let i=1;i<r.length;i++) u.push([u[i-1][0] + wrap(r[i][0]-r[i-1][0]), r[i][1]]); return inRing0(u, x, y) || inRing0(u, x+360, y) || inRing0(u, x-360, y); };
const byA3 = new Map(); const byName = new Map();
for(const f of feats){ const a3 = f.id && iso.numericToAlpha3(f.id); if(a3) byA3.set(a3, f); byName.set(f.properties.name, f); }
// Douglas-Peucker
function dp(r, tol){ const n = r.length; if(n < 5) return r; const keep = new Uint8Array(n); keep[0]=keep[n-1]=1; const st=[[0,n-1]]; const t2=tol*tol;
  while(st.length){ const [a,b2]=st.pop(); let best=-1, bd=t2; const [ax,ay]=r[a],[bx,by]=r[b2]; const dx=bx-ax, dy=by-ay, L=dx*dx+dy*dy;
    for(let i=a+1;i<b2;i++){ const [px,py]=r[i]; let d; if(!L) d=(px-ax)**2+(py-ay)**2; else { const t=Math.max(0,Math.min(1,((px-ax)*dx+(py-ay)*dy)/L)); d=(px-ax-t*dx)**2+(py-ay-t*dy)**2; } if(d>bd){bd=d;best=i;} }
    if(best>=0){ keep[best]=1; st.push([a,best],[best,b2]); } }
  return r.filter((p,i)=>keep[i]); }
const TOL = 0.008, DIV = 1000;
/* Places Natural Earth keeps apart that the game counts in with a country,
   as its own coarser map does: the leased cosmodrome, the de facto parts of
   Somalia and Cyprus, and the glacier India holds. Left out, each was a gap
   in the map once zoomed in. And Hong Kong, Macao and Åland, which drawn on
   their own read as places apart from China and Finland. */
/* The Ilemi Triangle: Kenya has run it for decades, and the game's own coarser
   map has it as Kenya's, but Natural Earth's fine outline gives it to South
   Sudan - so it changed hands at the zoom where the fine coasts take over.
   Cut along the coarse map's own line for its north-western edge: everything
   of South Sudan beyond that line is the triangle. */
const ILEMI = [[34.2, 4.436], [35.269, 5.489], [35.4, 5.618], [36.5, 5.618], [36.5, 4], [34.2, 4], [34.2, 4.436]];
const FOLD = {KAZ: ['Baikonur'], SOM: ['Somaliland'], CYP: ['N. Cyprus', 'Cyprus U.N. Buffer Zone', 'Dhekelia', 'Akrotiri'], IND: ['Siachen Glacier'], CHN: ['Hong Kong', 'Macao'], FIN: ['Åland']};
const out = {}, report = [];
for(const e of ents){
  if(e.code === 'ATA') { report.push(e.code+' skip'); continue; }
  let f = byName.get(e.name) || byA3.get(e.code), how = 'id';
  if(!f){ how = 'geo'; f = feats.find(ff => ringsOf(ff).some(r => inRing(r, e.cll[0], e.cll[1]))); }
  if(!f){ report.push(e.code+' '+e.name+' NOMATCH'); continue; }
  /* Kazakhstan had a hole where Baikonur is, and drawn as a hole it looked
     like a lake. Folded back in, with the rest above. */
  if(FOLD[e.code]){
    const pc = require('polygon-clipping');
    const parts = FOLD[e.code].map(n => feats.find(ff => ff.properties.name === n)).filter(Boolean);
    f = {properties: f.properties, geometry: {type: 'MultiPolygon', coordinates: pc.union(polysOf(f), ...parts.map(polysOf))}};
  }
  if(e.code === 'KEN' || f.properties.name === 'S. Sudan'){
    const pc = require('polygon-clipping'), ssd = feats.find(ff => ff.properties.name === 'S. Sudan');
    const coords = e.code === 'KEN' ? pc.union(polysOf(f), pc.intersection(polysOf(ssd), [[ILEMI]])) : pc.difference(polysOf(f), [[ILEMI]]);
    f = {properties: f.properties, geometry: {type: 'MultiPolygon', coordinates: coords}};
  }
  /* Crimea: Natural Earth draws it as Russia's, as Russia holds it, but almost
     every country recognises it as Ukraine's, and so does this map. It is an
     island of Russia's outline, there being no land between them. */
  if(e.code === 'UKR' || e.code === 'RUS'){
    const pc = require('polygon-clipping'), rus = feats.find(ff => ff.properties.name === 'Russia');
    const inCrimea = poly => poly[0].every(([x, y]) => x > 32.3 && x < 36.75 && y > 44.3 && y < 46.3);
    const cri = polysOf(rus).filter(inCrimea);
    const coords = e.code === 'UKR' ? pc.union(polysOf(f), ...cri.map(p => [p])) : polysOf(f).filter(p => !inCrimea(p));
    f = {properties: f.properties, geometry: {type: 'MultiPolygon', coordinates: coords}};
  }
  let rings = ringsOf(f);
  /* Natural Earth's Morocco takes in Western Sahara, which is a place of its
     own here: cut at the 27°40' parallel, the border Western Sahara's own
     outline has, so the two meet without a seam */
  /* and Western Sahara is the rest of it: Natural Earth's "W. Sahara" is only
     a sliver east of the berm, the coast belonging to its Morocco - so it is
     made here from Morocco south of the parallel, with the sliver added */
  if(e.code === 'ESH'){
    const pc = require('polygon-clipping');
    const mar = feats.find(ff => ff.properties.name === 'Morocco'), polys = g => g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
    const south = [[[[-30, -10], [10, -10], [10, 27.667], [-30, 27.667], [-30, -10]]]];
    const mp = pc.union(pc.intersection(polys(mar.geometry), south), polys(f.geometry));
    out[e.code] = mp.map(poly => poly[0]).map(r => { const s2 = dp(r.map(p=>[p[0]*Math.cos(p[1]*Math.PI/180), p[1]]), TOL);
      const keepSet = new Set(s2.map(q=>q.join(','))); const rr = r.filter(p=>keepSet.has([p[0]*Math.cos(p[1]*Math.PI/180),p[1]].join(',')));
      let px=0, py=0; return rr.map(p=>{ const x=Math.round(p[0]*DIV), y=Math.round(p[1]*DIV); const t=(x-px)+','+(y-py); px=x; py=y; return t; }).join(';'); }).filter(x => x.split(';').length >= 4);
    continue;
  }
  if(e.code === 'MAR'){
    const cut = 27.667, clip = r => { const out = [];
      for(let i = 0; i < r.length; i++){ const p = r[i], q = r[(i + 1) % r.length], pin = p[1] >= cut, qin = q[1] >= cut;
        if(pin) out.push(p);
        if(pin !== qin){ const t = (cut - p[1]) / (q[1] - p[1]); out.push([p[0] + t * (q[0] - p[0]), cut]); } }
      return out; };
    rings = rings.map(clip).filter(r => r.length >= 4);
    out[e.code] = rings.map(r => { const s2 = dp(r.map(p=>[p[0]*Math.cos(p[1]*Math.PI/180), p[1]]), TOL);
      const keepSet = new Set(s2.map(q=>q.join(','))); const rr = r.filter(p=>keepSet.has([p[0]*Math.cos(p[1]*Math.PI/180),p[1]].join(',')));
      let px=0, py=0; return rr.map(p=>{ const x=Math.round(p[0]*DIV), y=Math.round(p[1]*DIV); const t=(x-px)+','+(y-py); px=x; py=y; return t; }).join(';'); });
    continue;
  }
  let lo=180,hi=-180,la=90,lb=-90; for(const r of rings) for(const [x,y] of r){ if(x<lo)lo=x; if(x>hi)hi=x; if(y<la)la=y; if(y>lb)lb=y; }
  const [elo,ehi,ela,elb] = e.box; const ix = Math.max(0, Math.min(hi,ehi)-Math.max(lo,elo)), iy = Math.max(0, Math.min(lb,elb)-Math.max(la,ela));
  const ua = (hi-lo)*(lb-la) + (ehi-elo)*(elb-ela) - ix*iy, ratio = ua > 0 ? ix*iy/ua : 0;
  const hasOwn = inPoly(f, e.cll[0], e.cll[1]);
  /* and no other country's centre inside it - Natural Earth's Morocco takes in
     Western Sahara, which is a place of its own here */
  const bA = b => (b[1]-b[0])*(b[3]-b[2]);
  const swallows = ents.find(o => o.code !== e.code && o.cll && bA(o.box) > bA(e.box) * 0.002 && inPoly(f, o.cll[0], o.cll[1]));
  if(swallows || !(ratio > 0.75 || hasOwn)){ report.push(`${e.code} ${e.name} ratio ${ratio.toFixed(2)} own ${hasOwn} swallows ${swallows && swallows.code} SKIP`); continue; }
  if(false){ report.push(`${e.code} ${e.name} ratio ${ratio.toFixed(2)} via ${how} (${f.properties.name}) SKIP`); continue; }
  out[e.code] = rings.map(r => { const s = dp(r.map(p=>[p[0]*Math.cos(p[1]*Math.PI/180), p[1]]), TOL); /* simplify in a local equal-ish frame */
      const keepSet = new Set(s.map(q=>q.join(','))); const rr = r.filter(p=>keepSet.has([p[0]*Math.cos(p[1]*Math.PI/180),p[1]].join(',')));
      let px=0, py=0; return rr.map(p=>{ const x=Math.round(p[0]*DIV), y=Math.round(p[1]*DIV); const t=(x-px)+','+(y-py); px=x; py=y; return t; }).join(';'); })
    .filter(sr => sr.split(';').length >= 4);
}
const json = JSON.stringify({div: DIV, rings: out});
fs.writeFileSync(new URL('../geo-hi.json', import.meta.url), json);
console.log('countries', Object.keys(out).length, 'bytes', json.length);
console.log(report.join('\n'));
