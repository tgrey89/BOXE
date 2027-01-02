/* node tests/essai_tournage.js [coups | esquives] [adresse] : the filming mode in a browser with a false camera, time four
   times faster; checks the video, the list of moves, and that nothing is sent. Pictures in captures/ */
const { chromium } = require('playwright'),
  fs = require('fs'),
  PART = process.argv[2] || 'coups',
  C = 'captures/t_' + PART;
require('../site/lib/coach/tournage.js');
const WANT = Shoot.PARTS[PART].reduce((a, s) => a + (s.n || (s.k ? 1 : 0)), 0);
fs.mkdirSync('captures', { recursive: true });
const srv = require('../serveur.js')
  .serve()
  .listen(0, '127.0.0.1', async () => {
    const U = process.argv[3] || 'http://localhost:' + srv.address().port + '/',
      b = await chromium.launch({
        args: [
          '--use-fake-ui-for-media-stream',
          '--use-fake-device-for-media-stream',
          '--autoplay-policy=no-user-gesture-required',
        ],
      }),
      p = await (
        await b.newContext({
          viewport: { width: 390, height: 760 },
          permissions: ['camera'],
          acceptDownloads: true,
        })
      ).newPage(),
      E = [],
      sent = [],
      D = [];
    p.on('pageerror', e => E.push(e.message));
    p.on('request', q => {
      if (q.method() !== 'GET') sent.push(q.url());
    });
    p.on('download', d => D.push(d));
    await p.addInitScript(() => {
      const n = performance.now.bind(performance);
      performance.now = () => 4 * n();
      navigator.canShare = undefined;
    });
    await p.goto(U);
    await p.waitForTimeout(3500);
    await p.click('#cb');
    await p.screenshot({ path: C + '0.png', fullPage: true });
    await p.click('#crec');
    await p.waitForSelector('#rgo:visible');
    await p.screenshot({ path: C + '1.png' });
    await p.click(PART === 'coups' ? '#rgo' : '#rgo2');
    const seen = {};
    const T = Date.now();
    while (Date.now() - T < 90000 && !(await p.isVisible('#rsend'))) {
      const t = await p.textContent('#rt');
      if (/^(Direct court du|Bouge en)/.test(t) && !seen.a) {
        seen.a = 1;
        await p.screenshot({ path: C + '2.png' });
      }
      if (/^Rotative à droite/.test(t) && !seen.b) {
        await p.waitForTimeout(250);
        seen.b = 1;
        await p.screenshot({ path: C + '3.png' });
      }
      await p.waitForTimeout(80);
    }
    await p.screenshot({ path: C + '4.png' });
    await p.click('#rsend');
    await p.waitForTimeout(1500);
    let ok = D.length === 2;
    for (const d of D) {
      const f = await d.path(),
        n = d.suggestedFilename();
      console.log(n, fs.statSync(f).size);
      if (/txt$/.test(n)) {
        const j = JSON.parse(fs.readFileSync(f));
        console.log('gestes', j.marks.length, j.w + 'x' + j.h);
        ok = ok && j.marks.length === WANT && j.part === PART;
      } else ok = ok && fs.statSync(f).size > 1e5;
    }
    /* the film can still be kept from the screen of the next one */
    await p.click('#ragain');
    await p.waitForTimeout(300);
    ok = ok && (await p.isVisible('#rsend')) && (await p.isVisible('#rgo2'));
    await p.screenshot({ path: C + '5.png' });
    await p.click('#rend');
    await p.waitForTimeout(300);
    ok = ok && (await p.isVisible('#cgo')) && !E.length && !sent.length;
    console.log(ok ? 'ok' : 'FAUX', 'erreurs', E, 'envois', sent);
    await b.close();
    srv.close();
    process.exit(ok ? 0 : 1);
  });
