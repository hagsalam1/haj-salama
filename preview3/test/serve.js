const http = require('http'), fs = require('fs'), path = require('path');
const root = path.resolve(__dirname, '..');
const port = Number(process.env.PORT || 8124);
const types = { '.js': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.html': 'text/html; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.webmanifest': 'application/manifest+json' };
http.createServer((q, s) => {
  let f = decodeURIComponent(q.url.split('?')[0]);
  if (f.endsWith('/')) f += 'index.html';
  let fp = path.join(root, f);
  try { if (fs.statSync(fp).isDirectory()) fp = path.join(fp, 'index.html'); } catch (e) { /* keep path */ }
  if (!fp.startsWith(root)) { s.writeHead(403); return s.end('no'); }
  fs.readFile(fp, (e, d) => {
    if (e) { s.writeHead(404); return s.end('nf'); }
    s.writeHead(200, { 'Content-Type': types[path.extname(fp)] || 'application/octet-stream' });
    s.end(d);
  });
}).listen(port, () => console.log('serving ' + root + ' on ' + port));
