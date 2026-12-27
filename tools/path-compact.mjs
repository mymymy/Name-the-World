/* SVG path data, written small: each ring's first point absolute and the rest
   as steps from the one before, in tenths of a unit, with no zero before a
   point and no separator where a minus sign will do - "M1234.5,567.8l1.2-.3
   .4.5z" rather than "M1234.5,567.8L1235.7,567.5L1236.1,568.0Z". About half the
   size, and still a path the browser draws as it is. The page's pathPoints()
   reads it back for the sea mask. The points are rounded to tenths before the
   steps are taken, so the steps add up exactly. */
const fmt = t => { const s = (Math.abs(t) / 10).toString().replace(/^0\./, '.'); return (t < 0 ? '-' : '') + s; };
function join(nums){
  let out = '', prev = null;
  for(const n of nums){
    /* a number may follow another with nothing between when it starts with a
       minus, or with a point and the one before already has one of its own */
    if(prev !== null && !n.startsWith('-') && !(n.startsWith('.') && prev.includes('.'))) out += ' ';
    out += n; prev = n;
  }
  return out;
}
/* rings: arrays of [x, y], closed or not (a repeated last point is dropped) */
export function ringsToPath(rings, closed = true){
  let d = '';
  for(const r of rings){
    const pts = r.length > 1 && r[0][0] === r[r.length-1][0] && r[0][1] === r[r.length-1][1] ? r.slice(0, -1) : r;
    if(!pts.length) continue;
    let px = Math.round(pts[0][0] * 10), py = Math.round(pts[0][1] * 10);
    const steps = [];
    for(let i = 1; i < pts.length; i++){
      const X = Math.round(pts[i][0] * 10), Y = Math.round(pts[i][1] * 10);
      if(X === px && Y === py) continue;
      steps.push(fmt(X - px), fmt(Y - py)); px = X; py = Y;
    }
    d += 'M' + join([fmt(Math.round(pts[0][0] * 10)), fmt(Math.round(pts[0][1] * 10))]) + (steps.length ? 'l' + join(steps) : '') + (closed ? 'z' : '');
  }
  return d;
}
