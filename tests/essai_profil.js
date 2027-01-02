/* node tests/essai_profil.js : a profile made, kept in a file, lost with the memory of the phone, and read
   again; in Chromium and in WebKit (Safari). Pictures in captures/ */
const { chromium, webkit } = require('playwright'),
  fs = require('fs');
fs.mkdirSync('captures', { recursive: true });
let bad = 0;
const srv = require('../serveur.js')
  .serve()
  .listen(0, '127.0.0.1', async () => {
    const U = 'http://localhost:' + srv.address().port + '/';
    const go = async (name, type) => {
      const ok = (n, v, x = '') => {
          bad += !v;
          console.log(v ? 'ok  ' : 'FAUX', name, n, x);
        },
        b = await type.launch(),
        x = await b.newContext({ viewport: { width: 390, height: 760 }, acceptDownloads: true }),
        p = await x.newPage(),
        E = [],
        pic = n => p.screenshot({ path: `captures/profil_${name}${n}.png`, fullPage: true }),
        kept = () => p.evaluate(() => JSON.parse(localStorage.getItem('boxe-profiles') || '[]')),
        file = (n, s) => ({ name: n, mimeType: 'text/plain', buffer: Buffer.from(s) });
      p.on('pageerror', e => E.push(e.message));
      await p.addInitScript(() => {
        Object.defineProperty(navigator, 'canShare', { value: undefined });
      });
      await p.goto(U);
      await p.click('#me');
      await p.fill('#nm', 'Léa');
      await p.fill('#pc', '175');
      await p.click('#psave');
      let L = await kept();
      ok('prénom et taille suffisent', L.length === 1 && L[0].how === 'moyen' && L[0].shape.reach === 1);
      await p.click('#me');
      await p.click('#pl0 .pf button:nth-child(2)');
      await p.fill('#m1', '18');
      await p.click('#psave');
      ok('envergure absurde refusée', (await p.isVisible('#err')) && (await kept())[0].shape.reach === 1);
      await p.fill('#m1', '181');
      await pic(1);
      const [d] = await Promise.all([p.waitForEvent('download'), p.click('#pkeep')]),
        text = fs.readFileSync(await d.path(), 'utf8');
      L = await kept();
      ok('fichier gardé', d.suggestedFilename() === 'boxe_profil_Lea.txt' && L[0].shape.reach > 1);
      ok('envergure toujours affichée', (await p.inputValue('#m1')) === '181');
      await p.evaluate(() => localStorage.clear());
      await p.reload();
      await p.click('#me');
      await pic(2);
      await p.setInputFiles('#pfile', file('faux.txt', '{"marks":[]}'));
      await p.waitForSelector('#err:visible');
      ok('autre fichier refusé', !(await kept()).length);
      await p.setInputFiles('#pfile', file('a.txt', text));
      await p.waitForFunction(() => document.getElementById('nm').value === 'Léa');
      ok('rien n’est gardé avant « Enregistrer »', !(await kept()).length);
      await pic(3);
      await p.click('#psave');
      const M = await kept();
      ok('profil retrouvé', JSON.stringify(M) === JSON.stringify(L), JSON.stringify(M));
      await p.click('#me');
      await p.setInputFiles('#pfile', file('a.txt', text));
      await p.waitForFunction(() => /remplace/.test(document.getElementById('vi').textContent));
      await p.click('#psave');
      ok('relu deux fois : un seul profil', (await kept()).length === 1);
      await p.click('#me');
      await pic(4);
      await p.click('#pl0 .pf button:nth-child(2)');
      await p.click('#pmore summary');
      await pic(5);
      ok(
        'rien ne dépasse de l’écran',
        await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      );
      ok('aucune erreur', !E.length, E.join());
      await b.close();
    };
    await Promise.all(
      Object.entries({ chrome: chromium, safari: webkit }).map(([n, t]) =>
        go(n, t).catch(e => {
          bad++;
          console.log('FAUX', n, e.message.slice(0, 300));
        }),
      ),
    );
    srv.close();
    process.exit(bad ? 1 : 0);
  });
