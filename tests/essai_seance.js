/* node tests/essai_seance.js fake|libre|blind|blocked : a whole session in a browser, with recorded readings
   of a real boxer (fake; libre: the free session, where each punch seen gives a small sound and its name),
   voice only (blind), camera refused (blocked). Pictures in captures/ */
const { chromium, devices } = require('playwright'),
  fs = require('fs'),
  path = require('path');
const free = process.argv[2] === 'libre',
  mode = free ? 'fake' : process.argv[2],
  PORT = 8400 + Math.floor(Math.random() * 90);
fs.mkdirSync('captures', { recursive: true });
const srv = require('../serveur.js')
  .serve({
    files: { '/obs': path.join(__dirname, '../donnees/shadow.json') },
    change: {
      'app.js': s =>
        s.replace("let cmode = 'guide'", "window.voice=voice;window.snd=snd;let cmode = 'guide'"),
    },
  })
  .listen(PORT, '127.0.0.1', async () => {
    const b = await chromium.launch({
        args: [
          '--use-fake-ui-for-media-stream',
          '--use-fake-device-for-media-stream',
          '--autoplay-policy=no-user-gesture-required',
        ],
      }),
      x = await b.newContext({
        ...devices['iPhone 13'],
        defaultBrowserType: undefined,
        deviceScaleFactor: 1,
        viewport: { width: 390, height: 760 },
        permissions: ['camera'],
        bypassCSP: true,
      }),
      p = await x.newPage(),
      E = [];
    p.on('pageerror', e => E.push(e.message));
    p.on('console', m => m.type() === 'error' && E.push(m.text().slice(0, 160)));
    if (mode === 'blocked')
      await p.addInitScript(() => {
        navigator.mediaDevices.getUserMedia = () =>
          Promise.reject(Object.assign(Error('x'), { name: 'NotAllowedError' }));
      });
    await p.goto('http://localhost:' + PORT + '/');
    await p.screenshot({ path: 'captures/c0.png', fullPage: true });
    await p.evaluate(async m => {
      window.LOG = [];
      const sy = voice.say;
      voice.say = (x, q) => {
        LOG.push(
          ((performance.now() - T0) / 1000).toFixed(1) +
            ' ' +
            (voice.pieces(x) ? '[enregistré] ' : '[SYNTHÈSE] ') +
            x,
        );
        return sy(x, q);
      };
      const T0 = performance.now(),
        pl = snd.play;
      snd.play = (k, ...a) => {
        LOG.push('   son ' + k);
        return pl(k, ...a);
      };
      const st = snd.start;
      window.PLAYED = 0;
      snd.start = (b, a) => {
        PLAYED += b.duration;
        return st(b, a);
      };
      const T = performance.now();
      window.SFX = [];

      speechSynthesis.speak = u => {
        if (u.text.trim()) LOG.push(((performance.now() - T) / 1000).toFixed(1) + ' ' + u.text);
        setTimeout(() => u.onend && u.onend(), 250 + 62 * u.text.length);
      };
      if (m === 'fake') {
        const O = (await (await fetch('/obs')).json()).obs;
        let t0 = null;
        Light.Lift = () => 0;
        Light.Tracker = (r, l, W, H) => async () => {
          await new Promise(y => setTimeout(y, 60));
          if (t0 === null) t0 = performance.now();
          const s = (performance.now() - t0) / 1000;
          const o = s < 9 ? O[95 + (Math.floor(s * 2) % 6)] : O[Math.floor((s - 9) * 30) % O.length];
          return { ...o, u: 0.01, P: o.P.map(q => [(q[0] / 1080) * W, (q[1] / 1920) * H]) };
        };
      }
    }, mode);
    await p.click('#cb');
    if (free) await p.click('#cmode button[data-m=libre]');
    if (mode === 'fake')
      await p.evaluate(() => {
        document.getElementById('crd').value = '2';
        const f = document.getElementById('cfoc');
        f.value = 'guard';
        f.onchange();
      });
    await p.waitForTimeout(200);
    await p.screenshot({ path: 'captures/c1.png', fullPage: true });
    await p.click(mode === 'blind' ? '#cblind' : '#cgo');
    if (mode === 'blocked') {
      await p.waitForTimeout(500);
      console.log(await p.textContent('#cno'));
      await b.close();
      return srv.close();
    }
    await p.waitForFunction(() => !document.getElementById('ses').hidden, null, { timeout: 120000 });
    await p.evaluate(() => {
      window.LOG.push('--- écran');
    });
    let n = 2;
    for (let i = 0; i < (mode === 'fake' ? 70 : mode === 'blind' ? 25 : 30); i++) {
      await p.waitForTimeout(1000);
      for (const c of ['ok', 'ko'])
        if (
          !global[c] &&
          (await p.evaluate(
            c => document.getElementById('sver').className === c && !document.getElementById('sver').hidden,
            c,
          ))
        ) {
          global[c] = 1;
          await p.screenshot({ path: `captures/v_${c}.png` });
        }
      if (free && !global.vu && (await p.textContent('#svu'))) {
        global.vu = await p.textContent('#svu');
        await p.screenshot({ path: 'captures/c_vu.png' });
      }
      if ([3, 14, 24, 33].includes(i)) await p.screenshot({ path: `captures/c${n++}.png` });
      if (mode === 'fake' && i === 36) {
        await p.click('#spa');
        await p.waitForTimeout(1500);
        await p.screenshot({ path: 'captures/cp.png' });
        const a = await p.textContent('#stm');
        await p.waitForTimeout(1500);
        console.log('pause', a, await p.textContent('#stm'));
        await p.click('#spa');
      }
    }
    await p.screenshot({ path: 'captures/c6.png' });
    await p.click('#sen');
    await p.waitForTimeout(400);
    await p.screenshot({ path: 'captures/c7.png', fullPage: true });
    console.log((await p.evaluate(() => LOG)).join('\n'));
    console.log(await p.textContent('#bil'));
    await p.click('#bag1');
    await p.waitForTimeout(200);
    await p.screenshot({ path: 'captures/c8.png', fullPage: true });
    console.log('joué', await p.evaluate(() => PLAYED), 's');
    console.log('erreurs', E, 'caméra libérée');
    if (free) {
      const ticks = (await p.evaluate(() => LOG)).filter(l => /son tick/.test(l)).length;
      console.log(
        ticks && global.vu ? 'ok  ' : 'FAUX',
        'coup vu : son',
        ticks,
        'fois, écran «',
        global.vu,
        '»',
      );
      if (!ticks || !global.vu) E.push('coup vu sans son ou sans nom');
    }
    process.exitCode = E.length ? 1 : 0;
    await b.close();
    srv.close();
  });
