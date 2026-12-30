/* node tests/essai_etalon.js : the calibration in Chromium, camera and readings simulated: a boxer who
   throws a straight every 1.2 s, one hand then the other. Pictures in captures/ */
const { chromium } = require('playwright'),
  fs = require('fs'),
  path = require('path'),
  { serve } = require('../serveur.js');
let bad = 0;
const ok = (n, x, d = '') => {
  bad += !x;
  console.log(x ? 'ok  ' : 'FAUX', n, d);
};
const BOX = fs.readFileSync(path.join(__dirname, 'boxeur.js'), 'utf8'),
  READ = s =>
    s +
    `\n${BOX}\nReader=()=>{let b=null,t0=null;return async(src,W,H,t)=>{if(src.close)src.close();await new Promise(y=>setTimeout(y,50));b=b||boxeur(W,H,Math.min(W,H)*.36);if(t0===null)t0=t;const u=(t-t0)/1.2,f=b.HIGH.slice(),a=u>6&&u%1<.35?Math.sin(Math.PI*(u%1)/.35):0,k=Math.floor(u)%2;f[k]=M3.lerp(f[k],[0,-.03,-.55],a);return{...b.boxer({fists:f,turn:(k?1:-1)*.6*a}),wait:false,R:[1,0,0,0,1,0,0,0,1]}}};`;
fs.mkdirSync(path.join(__dirname, '../captures'), { recursive: true });
const srv = serve({
  change: {
    'lecteur.js': READ,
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
    shot = n => p.screenshot({ path: path.join(__dirname, '../captures/etalon' + n + '.png') });
  p.on('pageerror', e => E.push(e.message));
  p.on('console', m => m.type() === 'error' && E.push(m.text().slice(0, 200)));
  try {
    await p.goto(`http://localhost:${srv.address().port}/combat.html`);
    await p.waitForSelector('#cal');
    ok(
      'la page tient en largeur',
      await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    );
    await p.screenshot({ path: path.join(__dirname, '../captures/etalon0.png'), fullPage: true });
    await p.check('#ck');
    await p.click('#cal');
    await p.waitForFunction(() => /Direct gauche/.test(document.getElementById('big').textContent), null, {
      timeout: 40000,
    });
    await p.waitForTimeout(3500);
    await shot(1);
    await p.waitForFunction(() => !document.getElementById('end').hidden, null, { timeout: 130000 });
    const s = await p.textContent('#es');
    ok('finit et dit ce qui est reconnu', /Directs : [4-6] sur 6/.test(s) && /Crochets : 0 sur 6/.test(s), s);
    await p.waitForTimeout(1500);
    await shot(2);
    ok(
      'axe gardé',
      await p.evaluate(() => localStorage.getItem('boxe-axe') !== null),
      await p.evaluate(() => localStorage.getItem('boxe-axe')),
    );
    ok('enregistrement proposé', await p.isVisible('#send'));
    await p.click('#re');
    await p.waitForFunction(() => /Boxe/.test(document.getElementById('big').textContent), null, {
      timeout: 40000,
    });
    ok('puis le combat commence', true);
  } catch (e) {
    ok('jusqu’au bout', false, e.message.slice(0, 200));
    await shot('_rate').catch(() => {});
  }
  ok('aucune erreur', !E.length, E.join(' | '));
  await b.close();
  srv.close();
  process.exit(bad ? 1 : 0);
});
