/* node tests/essai_combat.js [video.mjpeg] : the page of the fight in Chromium and in the engine of
   Safari, camera and readings simulated. With a video: the real networks read it as if it were the camera
   (Chromium). Pictures in captures/ */
const { chromium, webkit } = require('playwright'),
  fs = require('fs'),
  path = require('path'),
  { serve } = require('../serveur.js'),
  film = process.argv[2];
let bad = 0;
const ok = (n, x, d = '') => {
  bad += !x;
  console.log(x ? 'ok  ' : 'FAUX', n, d);
};
const BOX = fs.readFileSync(path.join(__dirname, 'boxeur.js'), 'utf8'),
  READ = s =>
    s +
    `\n${BOX}\nReader=()=>{let b=null,t0=null;return async(src,W,H,t)=>{if(src.close)src.close();await new Promise(y=>setTimeout(y,60));b=b||boxeur(W,H,Math.min(W,H)*.36);if(t0===null)t0=t;const u=t-t0;if(u<2||(u>14&&u<17))return null;const f=b.HIGH.slice(),a=u>8?Math.max(0,Math.sin(Math.PI*(u%1)/.4))*(u%1<.4):0,k=Math.floor(u)%2;f[k]=M3.lerp(f[k],[0,-.03,-.55],a);return{...b.boxer({fists:f,turn:(k?1:-1)*.6*a}),wait:false,R:[1,0,0,0,1,0,0,0,1]}}};`;
const NET = s => s + ';Model.light=async()=>({run:0,depth:0,ms:1,cores:1});',
  /* this engine has no camera here: a stream without pictures, the simulated reader does not look at them.
     No OffscreenCanvas either: the reader runs inside the page */
  CAM = () => {
    navigator.mediaDevices || Object.defineProperty(navigator, 'mediaDevices', { value: {} });
    const t = { readyState: 'live', stop() {} };
    navigator.mediaDevices.getUserMedia = async () => ({ getTracks: () => [t], getVideoTracks: () => [t] });
    const V = HTMLVideoElement.prototype;
    let src = null;
    Object.defineProperty(HTMLMediaElement.prototype, 'srcObject', {
      get: () => src,
      set: x => {
        src = x;
      },
    });
    V.play = async () => {};
    Object.defineProperty(V, 'videoWidth', { get: () => 720 });
    Object.defineProperty(V, 'videoHeight', { get: () => 1280 });
  };
fs.mkdirSync(path.join(__dirname, '../captures'), { recursive: true });
const shot = (p, n) => p.screenshot({ path: path.join(__dirname, '../captures/' + n + '.png') });
const srv = serve({
  change: film
    ? {}
    : {
        'lecteur.js': READ,
        'model.js': NET,
        /* tires ten times faster, to see it */
        'souffle.js': s => s.replace('(PUNCH +', '(0.3 +'),
      },
}).listen(0, '127.0.0.1', async () => {
  const url = `http://localhost:${srv.address().port}/`;
  const open = async (B, how, args) => {
    const b = await B.launch({ args }),
      x = await b.newContext({ viewport: { width: 390, height: 760 } }),
      p = await x.newPage();
    p.E = [];
    p.on('pageerror', e => p.E.push(e.message));
    p.on(
      'console',
      m =>
        (m.type() === 'error' || /Policy/.test(m.text()) || (B === chromium && /lecteur/.test(m.text()))) &&
        p.E.push(m.text().slice(0, 200)),
    );
    if (how) await p.addInitScript(how);
    return { b, p };
  };
  const chrome = [
    '--use-fake-ui-for-media-stream',
    '--use-fake-device-for-media-stream',
    '--autoplay-policy=no-user-gesture-required',
    ...(film ? ['--use-file-for-fake-video-capture=' + path.resolve(film)] : []),
  ];
  const all = async (name, B, how, args) => {
    const { b, p } = await open(B, how, args);
    try {
      await p.goto(url);
      await p.click('#cbt');
      await p.waitForSelector('#go');
      await shot(p, 'combat_' + name + '0');
      await p.evaluate(() => {
        navigator.canShare = undefined;
      });
      await p.check('#ck');
      await p.click('#go');
      await p.waitForSelector('#ring:not([hidden])', { timeout: 20000 });
      await p.waitForFunction(
        () => /caméra|Recule|En garde|bouge/.test(document.getElementById('big').textContent),
        null,
        { timeout: 15000 },
      );
      await p.waitForFunction(() => /En garde/.test(document.getElementById('big').textContent), null, {
        timeout: 60000,
      });
      await shot(p, 'combat_' + name + '1');
      const words = await p.evaluateHandle(() => {
        const L = [];
        new MutationObserver(() => L.push(document.getElementById('mot').textContent)).observe(
          document.getElementById('mot'),
          { childList: true },
        );
        const T = [];
        new MutationObserver(() => T.push(document.getElementById('big').textContent)).observe(
          document.getElementById('big'),
          { childList: true, subtree: true },
        );
        return { L, T };
      });
      if (!film) {
        await p.waitForSelector('#ring.dizzy', { timeout: 15000 }).then(
          () => ok(name + ' : à bout de souffle, la vue vacille', true),
          () => ok(name + ' : à bout de souffle, la vue vacille', false),
        );
        await p.waitForTimeout(700);
        await shot(p, 'combat_' + name + '4');
      }
      await p.waitForTimeout(film ? 45000 : 5000);
      await shot(p, 'combat_' + name + '2');
      const info = await p.textContent('#info'),
        h = await p.evaluate(() => ['h0', 'h1'].map(i => document.getElementById(i).style.width));
      console.log(name, info, h.join(' '));
      const w = await words.evaluate(x => x);
      if (film) console.log(await p.textContent('#time'), w.T.join(' | '));
      console.log(name, w.L.join(' | '));
      ok(name + ' : mes coups touchent l’autre', parseFloat(h[1]) < 100);
      if (B === chromium) ok(name + ' : lecture à part', !/simple/.test(info), info);
      if (!film) {
        await p.waitForTimeout(6000);
        ok(
          name + ' : perdu de vue, puis reprise',
          (await words.evaluate(x => x.T)).some(t => /vois plus/.test(t)),
          (await words.evaluate(x => x.T)).join(' | '),
        );
      }
      await p.click('#pause');
      ok(
        name + ' : pause',
        await p
          .waitForFunction(() => document.getElementById('big').textContent === 'Pause', null, {
            timeout: 2000,
          })
          .then(
            () => true,
            () => false,
          ),
      );
      await p.click('#pause');
      await p.click('#vis');
      await p.waitForTimeout(500);
      await shot(p, 'combat_' + name + '3');
      const got = [];
      p.on('download', d => got.push(d));
      await p.click('#quit');
      await p.waitForSelector('#send:not([hidden])', { timeout: 8000 });
      await shot(p, 'combat_' + name + '5');
      await p.click('#send');
      await p.waitForFunction(() => /remis/.test(document.getElementById('ek').textContent), null, {
        timeout: 6000,
      });
      await p.waitForTimeout(500);
      const kept = [];
      for (const d of got) {
        const f = path.join(__dirname, '../captures/' + name + path.extname(d.suggestedFilename()));
        await d.saveAs(f);
        kept.push(f);
      }
      ok(
        name + ' : enregistrement gardé',
        kept.length === (B === chromium ? 2 : 1) && kept.every(f => fs.statSync(f).size > 5000),
        kept.map(f => path.basename(f) + ' ' + Math.round(fs.statSync(f).size / 1000) + ' ko').join(', '),
      );
      ok(
        name + ' : caméra rendue',
        await p.evaluate(
          () =>
            document.getElementById('cam').srcObject === null ||
            cam.srcObject.getTracks().every(t => t.readyState !== 'live' || !t.kind),
        ),
      );
      ok(name + ' : aucune erreur', !p.E.length, p.E.join(' | '));
    } catch (e) {
      await shot(p, 'combat_' + name + '_rate').catch(() => {});
      ok(name + ' interrompu', false, e.message.slice(0, 300) + ' ' + p.E.join(' | '));
    }
    await b.close();
  };
  const none = async () => {
    const { b, p } = await open(
      chromium,
      () => {
        navigator.mediaDevices.getUserMedia = () =>
          Promise.reject(Object.assign(Error('x'), { name: 'NotAllowedError' }));
      },
      chrome,
    );
    await p.goto(url + 'combat.html', { waitUntil: 'commit' });
    await p.check('#ck');
    await p.waitForTimeout(3000);
    ok('case cochée pendant le chargement : gardée', await p.isChecked('#ck'));
    await p.click('#go');
    await p.waitForTimeout(500);
    ok('caméra refusée : message', /Safari/.test(await p.textContent('#err')));
    /* a slow network: the button is there before the script that answers it */
    await p.route('**/arene.js', async r => {
      await new Promise(y => setTimeout(y, 1500));
      await r.continue();
    });
    await p.goto(url + 'combat.html', { waitUntil: 'commit' });
    await p.click('#go');
    await p.waitForTimeout(3000);
    ok('Commencer touché pendant le chargement : pris', /Safari/.test(await p.textContent('#err')));
    await b.close();
  };
  await Promise.all(
    film
      ? [
          all(
            'film',
            chromium,
            /* Chromium cuts a tall video to a wide one when a size is asked for, the phone turns the
               camera */ () => {
              const m = navigator.mediaDevices,
                g = m.getUserMedia.bind(m);
              m.getUserMedia = () => g({ video: true });
            },
            chrome,
          ),
        ]
      : [all('chrome', chromium, null, chrome), all('safari', webkit, CAM, []), none()],
  );
  srv.close();
  process.exit(bad ? 1 : 0);
});
