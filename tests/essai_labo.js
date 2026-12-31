// node tests/essai_labo.js : la page outils/apprentissage/gestes/labo.html dans un navigateur, écran de téléphone et de PC
const { chromium } = require('playwright'),
  fs = require('fs');
let bad = 0;
const ok = (n, c, x = '') => {
  if (!c) bad++;
  console.log(c ? 'ok  ' : 'FAUX', n, x);
};
fs.mkdirSync('captures', { recursive: true });
const srv = require('../serveur.js')
  .serve()
  .listen(8151, '127.0.0.1', async () => {
    const b = await chromium.launch({
      args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
    });
    await Promise.all(
      [
        ['pc', 1100, 900],
        ['tel', 390, 797],
      ].map(async ([name, width, height]) => {
        const p = await b.newPage({ viewport: { width, height } }),
          E = [];
        p.on('pageerror', e => E.push(e.message));
        p.on('console', m => m.type() === 'error' && E.push(m.text()));
        await p.goto('http://localhost:8151/outils/apprentissage/gestes/labo.html');
        await p.waitForSelector('#play:not([disabled])', { timeout: 60000 });
        await p.waitForFunction(
          () => /Lu : .*[✓✗]|manqué/.test(document.querySelector('#res').textContent),
          null,
          {
            timeout: 90000,
          },
        );
        ok(name + ' : coup lu', true, await p.textContent('#res'));
        await p.screenshot({ path: `captures/labo_${name}.png` });
        await p.selectOption('#move', 'crochet_corps');
        await p.waitForTimeout(300);
        ok(name + ' : coup choisi', /Crochet droit/.test(await p.textContent('#res')));
        await p.selectOption('#many', '30');
        await p.click('#exam');
        await p.waitForSelector('#out:not([hidden])', { timeout: 120000 });
        ok(name + ' : examen', (await p.locator('#tab tr').count()) > 20, await p.textContent('#worst'));
        const wide = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
        ok(name + ' : rien ne déborde', wide <= 0, wide);
        await p.locator('#out').screenshot({ path: `captures/labo_${name}_examen.png` });
        await p.locator('#miss button').first().click();
        await p.waitForTimeout(500);
        ok(name + ' : coup raté revu', /Donné/.test(await p.textContent('#res')));
        ok(name + ' : aucune erreur', !E.length, E.join(' | '));
      }),
    );
    await b.close();
    srv.close();
    process.exit(bad ? 1 : 0);
  });
