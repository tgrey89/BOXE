// node ecran.js in.json [largeur] [prefixe] : captures de chaque onglet dans captures/, boutons qui debordent
// (attendu : aucun)
const { chromium, devices } = require('playwright'),
  fs = require('fs'),
  path = require('path');
const W = +(process.argv[3] || 390),
  inp = process.argv[2];
fs.mkdirSync('captures', { recursive: true });
const srv = require('../serveur.js')
  .serve({ files: { '/in.json': path.resolve(inp) } })
  .listen(8140, '127.0.0.1', async () => {
    const b = await chromium.launch({
        args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
      }),
      x = await b.newContext({
        ...devices['iPhone 13'],
        defaultBrowserType: undefined,
        deviceScaleFactor: 1,
        viewport: { width: W, height: 720 },
        bypassCSP: true,
      }),
      p = await x.newPage(),
      E = [];
    p.on('pageerror', e => E.push(e.message));
    const src = fs.readFileSync(__dirname + '/../site/app.js', 'utf8');
    await p.route('**/app.js', r =>
      r.fulfill({
        contentType: 'text/javascript',
        body:
          src.trimEnd().slice(0, -1) +
          ';window.__go=async()=>{input=await(await fetch("/in.json")).json();input.info=input.info||{ms:64000,ep:"webgpu",net:42,lost:0,level:true,on:6};url="";track={x:new Float32Array(48000),sr:48000};finish()}}',
      }),
    );
    await p.goto('http://localhost:8140/');
    await p.evaluate(() => __go());
    await p.waitForTimeout(600);
    const o = process.argv[4] || 'u',
      n = [];
    const sh = async (k, full) => {
      await p.waitForTimeout(400);
      await p.screenshot({ path: `captures/${o}${k}.png`, fullPage: !!full });
    };
    await sh(0);
    for (const [k, t] of [
      [1, 'co'],
      [2, 'hi'],
      [3, 'me'],
    ]) {
      await p.click(`[data-t=${t}]`);
      await sh(k, 1);
    }
    await p.click('#gr');
    await p.click('#nx');
    await p.waitForTimeout(200);
    console.log('suivant →', await p.textContent('#tx'));
    await p.click('#nx');
    console.log(await p.textContent('#tx'));
    await sh(4);
    await p.click('#gr');
    await p.click('[data-t=co]');
    if (await p.locator('.ob').count()) {
      await p.locator('.ob').first().click();
      await p.waitForTimeout(3500);
      await sh(5);
      await p.click('#cx');
    }
    await p.click('[data-t=hi]');
    await p.click('#fix');
    await sh(6, 1);
    await p.click('#hs');
    await p.waitForTimeout(500);
    console.log(
      'après recalcul, onglet',
      await p.evaluate(() => viewerTab),
      'bouton présent',
      await p.locator('#fixslot #fix').count(),
    );
    await p.click('#p1');
    await p.waitForTimeout(300);
    console.log('lecture', await p.getAttribute('#pl', 'aria-label'));
    console.log(
      'boutons sur 2 lignes :',
      await p.evaluate(() =>
        [...document.querySelectorAll('button')]
          .filter(
            b =>
              b.offsetParent &&
              !b.matches('.ob,.ht') &&
              (b.scrollWidth > b.clientWidth + 1 || b.getBoundingClientRect().right > innerWidth - 10),
          )
          .map(b => b.textContent),
      ),
      'largeur',
      await p.evaluate(() => document.documentElement.scrollWidth),
      'hauteurs',
      await p.evaluate(() =>
        ['co', 'hi', 'me'].map(t => {
          document.querySelector(`[data-t=${t}]`).click();
          return document.documentElement.scrollHeight;
        }),
      ),
      E,
    );
    await b.close();
    srv.close();
  });
