/* node tests/test_serveur.js : the local server gives the app, nothing else of the disk, and survives bad
   requests */
const http = require('http'),
  fs = require('fs'),
  path = require('path'),
  { serve } = require('../serveur.js');
let bad = 0;
const ok = (n, v) => {
  if (!v) bad++;
  console.log(v ? 'ok  ' : 'FAUX', n);
};
const srv = serve({
  files: { '/x': __filename },
  change: { 'app.js': s => '/*essai*/' + s, 'arene.js': s => s },
}).listen(0, '127.0.0.1', async () => {
  const get = (p, method = 'GET') =>
    new Promise((y, n) => {
      const q = http.request({ port: srv.address().port, host: '127.0.0.1', path: p, method }, r => {
        let k = 0,
          t = '';
        r.on('data', d => {
          k += d.length;
          if (t.length < 50) t += d;
        });
        r.on('end', () => y({ code: r.statusCode, h: r.headers, n: k, t }));
      });
      q.on('error', n);
      q.end();
    });
  const a = await get('/'),
    size = fs.statSync(path.join(__dirname, '../site/index.html')).size;
  ok('accueil complet', a.code === 200 && a.n === size && +a.h['content-length'] === size);
  ok(
    'page isolée (plusieurs cœurs)',
    a.h['cross-origin-opener-policy'] === 'same-origin' &&
      a.h['cross-origin-embedder-policy'] === 'require-corp',
  );
  for (const p of [
    '/../package.json',
    '/..%2fpackage.json',
    '/..%5cpackage.json',
    '/../../../../Windows/win.ini',
    '/lib',
    '/absent.js',
    '/C:/Windows/win.ini',
    '/%00',
  ])
    ok('refusé ' + p, [400, 404].includes((await get(p)).code));
  ok('adresse illisible', (await get('/%zz')).code === 400);
  ok('écriture refusée', (await get('/', 'POST')).code === 405);
  const h = await get('/', 'HEAD');
  ok('HEAD sans contenu', h.code === 200 && h.n === 0);
  ok('fichier ajouté par un essai', (await get('/x')).code === 200);
  ok('fichier changé par un essai', (await get('/pages/app.js')).t.startsWith('/*essai*/'));
  const quiet = console.error;
  console.error = () => {};
  ok('essai qui ne change rien : refusé', (await get('/pages/arene.js')).code === 500);
  console.error = quiet;
  ok('nom hérité refusé', (await get('/constructor')).code === 404);
  srv.close();
  process.exit(bad ? 1 : 0);
});
