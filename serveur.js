/* node serveur.js [port] [--ouvrir] : the app on http://localhost:8080, for this computer only. No package
   needed. The camera only works on localhost or https.
   The tests use the same server: serve({ files: { '/x': path }, change: { 'app.js': text => text } }) */
const http = require('http'),
  fs = require('fs'),
  path = require('path'),
  ROOT = path.join(__dirname, 'site'),
  LAB = path.join(__dirname, 'outils');
const TYPE = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json',
  '.wasm': 'application/wasm',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.mp3': 'audio/mpeg',
};
/* the last three: an isolated page may calculate on several cores (site/sw.js does the same online) */
const HEAD = {
  'cache-control': 'no-cache',
  'x-content-type-options': 'nosniff',
  'cross-origin-opener-policy': 'same-origin',
  'cross-origin-embedder-policy': 'require-corp',
  'cross-origin-resource-policy': 'same-origin',
};
function serve({ files = {}, change = {} } = {}) {
  return http.createServer((q, r) => {
    const no = (code, text) => {
      if (!r.headersSent) r.writeHead(code, { 'content-type': 'text/plain; charset=utf-8' });
      r.end(text);
    };
    if (q.method !== 'GET' && q.method !== 'HEAD') return no(405, 'refusé');
    let p, f, size;
    try {
      p = decodeURIComponent(q.url.split('?')[0]);
    } catch (e) {
      return no(400, 'adresse illisible');
    }
    /* as online: the app is also under /site/, the pages of the tools under /outils/ */
    const lab = p.startsWith('/outils/'),
      base = lab ? LAB : ROOT;
    p = p.replace(/^\/(site|outils)\//, '/');
    f = Object.hasOwn(files, p) ? files[p] : path.join(base, p === '/' ? 'index.html' : p);
    if (!Object.hasOwn(files, p) && !f.startsWith(base + path.sep)) return no(404, 'introuvable');
    try {
      const s = fs.statSync(f);
      if (!s.isFile()) return no(404, 'introuvable');
      size = s.size;
    } catch (e) {
      return no(404, 'introuvable');
    }
    const head = { ...HEAD, 'content-type': TYPE[path.extname(f)] || 'application/octet-stream' },
      edit = change[path.basename(f)];
    if (edit) {
      const text = fs.readFileSync(f, 'utf8'),
        changed = edit(text);
      /* a test that patches a line which is no longer there would pass without testing anything */
      if (changed === text) {
        console.error('modification sans effet : ' + f);
        return no(500, 'modification sans effet');
      }
      r.writeHead(200, head);
      return r.end(changed);
    }
    if (q.method === 'HEAD') {
      r.writeHead(200, { ...head, 'content-length': size });
      return r.end();
    }
    const s = fs.createReadStream(f);
    s.on('open', () => {
      r.writeHead(200, { ...head, 'content-length': size });
      s.pipe(r);
    });
    s.on('error', () => {
      r.headersSent ? r.destroy() : no(500, 'lecture impossible');
    });
    r.on('close', () => s.destroy());
  });
}
module.exports = { serve };
if (require.main === module) {
  const PORT = +process.argv.slice(2).find(a => /^\d+$/.test(a)) || 8080,
    url = `http://localhost:${PORT}`;
  serve()
    .on('error', e => {
      console.error(
        e.code === 'EADDRINUSE' ? `Port ${PORT} déjà pris : node serveur.js ${PORT + 1}` : e.message,
      );
      process.exit(1);
    })
    .listen(PORT, '127.0.0.1', () => {
      console.log(`Boxe 3D : ${url}`);
      if (process.argv.includes('--ouvrir') && process.platform === 'win32')
        require('child_process')
          .spawn('cmd', ['/c', 'start', '', url], { stdio: 'ignore', windowsHide: true })
          .unref();
    });
}
