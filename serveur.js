/* node serveur.js [port] : the app on http://localhost:8080. No package needed. The camera only works on localhost or https. */
const http = require('http'), fs = require('fs'), path = require('path'), PORT = +process.argv[2] || 8080, ROOT = path.join(__dirname, 'site');
const TYPE = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json', '.wasm': 'application/wasm', '.mp3': 'audio/mpeg' };
http.createServer((q, r) => { let p; try { p = decodeURIComponent(q.url.split('?')[0]); } catch (e) { r.writeHead(400); return r.end(); } const f = path.join(ROOT, p === '/' ? 'index.html' : p);
  if (!f.startsWith(ROOT + path.sep) || !fs.existsSync(f) || !fs.statSync(f).isFile()) { r.writeHead(404); return r.end('introuvable'); }
  r.writeHead(200, { 'content-type': TYPE[path.extname(f)] || 'application/octet-stream', 'content-length': fs.statSync(f).size, 'cache-control': 'no-cache' }); fs.createReadStream(f).pipe(r); })
  .on('error', e => { console.error(e.code === 'EADDRINUSE' ? `Port ${PORT} déjà pris : node serveur.js 8081` : e.message); process.exit(1); }).listen(PORT, '127.0.0.1', () => console.log(`Boxe 3D : http://localhost:${PORT}`));
