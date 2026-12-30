/* node tests/essai_leger.js camera.mjpeg [secondes] : a whole free session with the real light network, a
   video standing in for the camera. Prints the speed and what was counted; fails when nothing is seen */
const { chromium } = require('playwright'),
  { serve } = require('../serveur.js');
const f = process.argv[2],
  T = +(process.argv[3] || 40);
if (!f) {
  console.log('usage : node tests/essai_leger.js camera.mjpeg');
  process.exit(2);
}
const srv = serve({
  change: { 'app.js': s => s.replace("let cmode = 'guide'", "window.voice=voice;let cmode = 'guide'") },
}).listen(0, '127.0.0.1', async () => {
  const b = await chromium.launch({
      args: [
        '--use-fake-ui-for-media-stream',
        '--use-fake-device-for-media-stream',
        '--use-file-for-fake-video-capture=' + f,
        '--autoplay-policy=no-user-gesture-required',
      ],
    }),
    x = await b.newContext({
      viewport: { width: 390, height: 760 },
      deviceScaleFactor: 1,
      permissions: ['camera'],
    }),
    p = await x.newPage(),
    E = [];
  p.on('pageerror', e => E.push(e.message));
  p.on('console', m => ['error', 'warning'].includes(m.type()) && E.push(m.text().slice(0, 160)));
  await p.goto('http://localhost:' + srv.address().port + '/');
  await p.waitForTimeout(1200);
  await p.evaluate(() => {
    window.LOG = [];
    const s = voice.say,
      t = performance.now();
    voice.say = (x, o) => {
      LOG.push(((performance.now() - t) / 1000).toFixed(1) + ' ' + x);
      return s(x, o);
    };
    const push = window.Eye;
    window.Eye = Object.assign(o => {
      const e = push(o),
        q = e.push;
      window.HITS = [];
      e.push = (...a) => {
        const r = q(...a);
        HITS.push(...r.map(h => h.hand + h.t.toFixed(1) + h.kind[0]));
        return r;
      };
      return e;
    }, push);
  });
  await p.click('#cb');
  const t0 = Date.now();
  await p.click('#cgo');
  await p.waitForFunction(() => !document.getElementById('ses').hidden, null, { timeout: 60000 });
  console.log('prêt en', ((Date.now() - t0) / 1000).toFixed(1), 's');
  await p.waitForTimeout(T * 1000);
  await p.screenshot({ path: 'captures/leger.png' });
  if (await p.evaluate(() => document.getElementById('ses').hidden)) {
    console.log('séance arrêtée :', await p.textContent('#err'), E, await p.evaluate(() => LOG));
    await b.close();
    srv.close();
    process.exit(1);
  }
  await p.click('#sen');
  await p.waitForTimeout(400);
  const r = await p.evaluate(() => ({
    log: LOG,
    hits: HITS,
    bilan: document.getElementById('bil').textContent,
    iso: crossOriginIsolated,
  }));
  console.log(r.log.join('\n'));
  console.log('coups', r.hits.length, r.hits.join(' '));
  console.log(r.bilan);
  console.log('erreurs', E, 'isolée', r.iso);
  await b.close();
  srv.close();
  process.exit(E.length || !r.hits.length ? 1 : 0);
});
