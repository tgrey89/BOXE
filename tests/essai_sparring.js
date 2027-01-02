/* node tests/essai_sparring.js [lecon] : the guided sparring in Chromium, short rounds, camera and readings
   simulated: a boxer who throws straights without listening. lecon: the last lesson of a style, in the same
   ring. Pictures in captures/ */
const { chromium } = require('playwright'),
  fs = require('fs'),
  path = require('path'),
  { serve } = require('../serveur.js');
const learn = process.argv[2] === 'lecon';
let bad = 0;
const ok = (n, x, d = '') => {
  bad += !x;
  console.log(x ? 'ok  ' : 'FAUX', n, d);
};
const BOX = fs.readFileSync(path.join(__dirname, 'boxeur.js'), 'utf8'),
  READ = s =>
    s +
    `\n${BOX}\nReader=()=>{let b=null,t0=null;return async(src,W,H,t)=>{if(src.close)src.close();await new Promise(y=>setTimeout(y,50));b=b||boxeur(W,H,Math.min(W,H)*.36);if(t0===null)t0=t;const u=(t-t0)/1.2,f=b.HIGH.slice(),a=u>6&&u%1<.35?Math.sin(Math.PI*(u%1)/.35):0,k=Math.floor(u)%2;f[k]=M3.lerp(f[k],[0,-.03,-.55],a);return{...b.boxer({fists:f,turn:(k?1:-1)*.6*a}),wait:false,R:[1,0,0,0,1,0,0,0,1]}}};`,
  SHORT = s =>
    s
      .replace('ROUNDS: 3', 'ROUNDS: 2')
      .replace('WORK: 120', 'WORK: 28')
      .replace('REST: 30', 'REST: 6')
      .replace('FREE: 35', 'FREE: 9');
fs.mkdirSync(path.join(__dirname, '../captures'), { recursive: true });
const srv = serve({
  change: {
    'lecteur.js': READ,
    'reglages.js': SHORT,
    'model.js': s => s + ';Model.light=async()=>({run:0,depth:0,ms:1,cores:1});',
  },
}).listen(0, '127.0.0.1', async () => {
  const b = await chromium.launch({
      args: [
        '--use-fake-ui-for-media-stream',
        '--use-fake-device-for-media-stream',
        '--autoplay-policy=no-user-gesture-required',
      ],
    }),
    p = await (await b.newContext({ viewport: { width: 390, height: 760 } })).newPage(),
    E = [],
    big = (re, ms) =>
      p.waitForFunction(r => new RegExp(r).test(document.getElementById('big').textContent), re, {
        timeout: ms,
      }),
    shot = (n, o) =>
      p.screenshot({
        path: path.join(__dirname, `../captures/${learn ? 'ring' : 'sparring'}${n}.png`),
        ...o,
      });
  p.on('pageerror', e => E.push(e.message));
  p.on('console', m => m.type() === 'error' && E.push(m.text().slice(0, 200)));
  try {
    await p.goto(`http://localhost:${srv.address().port}/combat.html${learn ? '?lecon=distance' : ''}`);
    await p.waitForSelector('#spa');
    ok(
      'la page tient en largeur',
      await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    );
    await shot(0, { fullPage: true });
    await p.selectOption('#av', 'R');
    await p.click(learn ? '#lecg' : '#spa');
    await big('avant|arrière|ne-deux', 40000);
    await p.waitForTimeout(600);
    await shot(1);
    ok('la consigne et le round à l’écran', /Round 1 sur 2/.test(await p.textContent('#big')));
    ok('l’horloge du round', /^0:[012]\d$/.test(await p.textContent('#time')), await p.textContent('#time'));
    await big('Échange libre', 60000);
    await p.waitForTimeout(3000);
    await shot(2);
    await big('Repos', 30000);
    await shot(3);
    await big('Round 2 sur 2', 20000);
    ok('le deuxième round commence', true);
    await p.waitForFunction(() => !document.getElementById('end').hidden, null, { timeout: 60000 });
    await p.waitForTimeout(500);
    await shot(4);
    const s = await p.textContent('#es');
    const title = await p.textContent('#et');
    ok(
      'bilan',
      learn
        ? /^Leçon (à refaire|pas jugée|réussie)$/.test(title)
        : title === 'Sparring terminé' && /consignes? réussies? sur/.test(s),
      title + ' : ' + s,
    );
    ok('main avant retenue', await p.evaluate(() => localStorage.getItem('boxe-avant') === 'R'));
    await p.click('#re');
    await big('Round 1 sur 2', 40000);
    ok('Recommencer relance un sparring', true);
    await p.click('#quit');
    await p.waitForSelector('#start:not([hidden])');
    ok('Quitter revient au choix', true);
  } catch (e) {
    ok('jusqu’au bout', false, e.message.slice(0, 200));
    await shot('_rate').catch(() => {});
  }
  ok('aucune erreur', !E.length, E.join(' | '));
  await b.close();
  srv.close();
  process.exit(bad ? 1 : 0);
});
