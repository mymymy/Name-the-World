/* The page over http rather than file://, so the fine outlines (geo-hi.json,
   us-hi.json) load as they do for players - over file:// they are skipped,
   and anything measured then is measuring the coarse map. */
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
import { fileURLToPath } from 'node:url';
export const ROOT = process.env.ROOT || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export function serve(port = 8790){
  const srv = http.createServer((q, r) => { const u = decodeURIComponent(q.url.split('?')[0]); fs.readFile(path.join(ROOT, u === '/' ? 'index.html' : u), (e, d) => { if(e){ r.writeHead(404); r.end(); return; } r.writeHead(200); r.end(d); }); }).listen(port);
  return {url: `http://localhost:${port}/index.html`, close: () => srv.close()};
}
