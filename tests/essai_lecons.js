/* node tests/essai_lecons.js : learning a style in Chromium, recorded readings of a real boxer: the list of
   the lessons, one lesson to its report, the next one open, the last one in the ring. Pictures in captures/ */
const { chromium, devices } = require('playwright'),
  fs = require('fs'),
  path = require('path'),
  { serve } = require('../serveur.js');
require('../site/lib/commun/carnet.js');
let bad = 0;
const ok = (n, x, d = '') => {
  bad += !x;
  console.log(x ? 'ok  ' : 'FAUX', n, d);
};
const dir = path.join(__dirname, '../captures');
fs.mkdirSync(dir, { recursive: true });
const srv = serve({
  files: { '/obs': path.join(__dirname, '../donnees/shadow.json') },
  change: {
    'reglages_coach.js': s => s.replace('work: 45,', 'work: 8,').replace('guard: 80', 'guard: 10'),
  },
}).listen(0, '127.0.0.1', async () => {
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
    E = [],
    shot = (n, o) => p.screenshot({ path: path.join(dir, `lecon${n}.png`), ...o }),
    text = k => p.textContent('#' + k);
  p.on('pageerror', e => E.push(e.message));
  p.on('console', m => m.type() === 'error' && E.push(m.text().slice(0, 200)));
  /* a picture standing up, as on a phone */
  await p.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      const c = document.createElement('canvas'),
        g = c.getContext('2d');
      c.width = 720;
      c.height = 1280;
      setInterval(() => {
        g.fillStyle = '#556';
        g.fillRect(0, 0, 720, 1280);
      }, 50);
      return c.captureStream(20);
    };
  });
  const home = `http://localhost:${srv.address().port}/`;
  const replay = () =>
    p.evaluate(async () => {
      const O = (await (await fetch('/obs')).json()).obs;
      let t0 = null;
      Light.Lift = () => 0;
      Light.Tracker = (r, l, W, H) => async () => {
        await new Promise(y => setTimeout(y, 50));
        if (t0 === null) t0 = performance.now();
        const o = O[95 + (Math.floor((performance.now() - t0) / 500) % 6)];
        return { ...o, u: 0.01, P: o.P.map(q => [(q[0] / 1080) * W, (q[1] / 1920) * H]) };
      };
    });
  try {
    await p.goto(home);
    await replay();
    await p.click('#cb');
    await p.click('#cmode button[data-m=style]');
    await p.waitForTimeout(200);
    await shot(0, { fullPage: true });
    const list = () => p.$$eval('#clec button', L => L.map(b => !b.disabled));
    ok('cinq leçons, la première ouverte', (await list()).join() === 'true,false,false,false,false');
    ok('les réglages de la séance sont cachés', !(await p.isVisible('#crd + .choice')));
    ok(
      'la page tient en largeur',
      await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    );
    await p.click('#cmode button[data-m=guide]');
    ok('séance dirigée : tout revient', await p.isVisible('#crd + .choice'));
    ok('et son bouton', (await text('cgo')) === 'Commencer');
    await p.click('#cmode button[data-m=style]');
    await p.check('#ck');
    await p.click('#cgo');
    await p.waitForFunction(() => document.getElementById('sbox').dataset.phase === 'round', null, {
      timeout: 120000,
    });
    await shot(1);
    await p.waitForSelector('#bil:not([hidden])', { timeout: 60000 });
    await shot(2, { fullPage: true });
    ok(
      'bilan de la leçon',
      /réussie/.test(await text('blt')),
      (await text('blt')) + ' ' + (await text('blx')),
    );
    await p.waitForSelector('#bks:not([hidden])', { timeout: 10000 });
    await p.evaluate(() => {
      navigator.canShare = () => true;
      navigator.share = async ({ files }) => {
        window.TAKEN = await Promise.all(
          files.map(async f => [f.name, f.size, /txt$/.test(f.name) && (await f.text())]),
        );
      };
    });
    await p.click('#bks');
    await p.waitForFunction(() => window.TAKEN);
    const T = await p.evaluate(() => TAKEN),
      c = Carnet.open(T[T.length - 1][2]),
      kinds = new Set(c.notes.map(n => n[1])),
      all = c.reads.filter(r => r.q);
    ok(
      'la séance enregistrée : vidéo et carnet',
      T.length === 2 && T[0][1] > 1000,
      T.map(x => x[0] + ' ' + x[1]).join(', '),
    );
    ok(
      'le carnet se relit',
      c.kind === 'seance' && all.length > 50 && all[9].q.J.length === 33,
      all.length + ' lectures',
    );
    ok(
      'il dit ce qui s’est passé',
      ['fight', 'dit', 'bilan', 'image', 'R'].every(k => kinds.has(k)),
      [...kinds].join(' '),
    );
    ok('la vidéo commence pendant les lectures', c.film > 0 && Math.abs(c.film - c.reads[0].t) < 5);
    ok('elle ne compte pas comme une séance', await p.evaluate(() => !localStorage.getItem('boxe-sessions')));
    await p.click('#bln');
    ok('la deuxième s’ouvre', (await list()).join() === 'true,true,false,false,false');
    ok('et est choisie', /leçon 2/.test(await text('cgo')));
    /* the figure that throws the punches */
    await p.evaluate(() => localStorage.setItem('boxe-lecons', '{"distance":{"open":4,"won":[0,1]}}'));
    await p.reload();
    await replay();
    await p.click('#cb');
    await p.uncheck('#ck');
    await p.click('#clec button:nth-child(3)');
    await p.click('#cgo');
    await p.waitForFunction(() => document.getElementById('sbox').dataset.phase === 'ready', null, {
      timeout: 120000,
    });
    for (const [n, ms] of [
      [3, 9000],
      [4, 6500],
    ]) {
      await p.waitForTimeout(ms);
      await shot(n);
    }
    await p.click('#sen');
    await p.waitForSelector('#bil:not([hidden])');
    ok('arrêtée tôt : pas jugée', /pas jugée/.test(await text('blt')), await text('blx'));
    await p.click('#bln');
    await p.click('#clec button:nth-child(5)');
    await p.click('#cgo');
    await p.waitForURL(/combat\.html\?lecon=distance/);
    await p.waitForSelector('#lecg');
    ok('la dernière se fait dans le ring', /Leçon 5/.test(await text('lect')));
    ok(
      'le ring tient en largeur',
      await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    );
    await shot(5);
    await p.click('#lec a');
    await p.waitForSelector('#clec:not([hidden])');
    ok('retour aux leçons', /leçon 5/.test(await text('cgo')));
  } catch (e) {
    ok('jusqu’au bout', false, e.message.slice(0, 300));
    await shot('_rate').catch(() => {});
  }
  ok('aucune erreur', !E.length, E.join(' | '));
  await b.close();
  srv.close();
  process.exit(bad ? 1 : 0);
});
