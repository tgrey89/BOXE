/* node outils/esquive.js : site/img/esquive.webp et esquive.json, le mannequin de l'app qui fait les
   quatre esquives, une ligne chacune, fond transparent.
   json : { w, h, n, k (pixels par metre), feet: [x, y], rows: { slipL: [[x, y] de la tete, par image] ...
   } }. Garde a gauche ; un gaucher voit la ligne de l'autre cote, en miroir */
const { chromium } = require('playwright'),
  fs = require('fs'),
  path = require('path');
require('../site/lib/commun/m3.js');
const { Boxer } = require('./apprentissage/squelette/boxeur.js'),
  OUT = path.join(__dirname, '../site/img/');
const W = 300,
  H = 400,
  N = 12,
  D = 3.1,
  F = 620,
  rows = {},
  obs = {};
let s = 3;
const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
for (const kind of ['slip', 'roll'])
  for (const side of ['L', 'R']) {
    s = 3;
    const roll = kind === 'roll',
      T0 = roll ? -0.55 : -0.25,
      T1 = 0.05,
      b = Boxer({
        seq: [],
        rnd,
        noise: 0,
        stance: 1.7,
        yaw: 30,
        dodges: [{ t: 3, side, kind, amp: 0.3, dip: roll ? 0.34 : 0.07 }],
      }),
      at = t => b.pose(t).map(p => [p[0], 0.84 - p[1], D - p[2]]),
      P = C => C.map(c => [W / 2 + (F * c[0]) / c[2], H / 2 + (F * c[1]) / c[2]]);
    /* the solver smooths over time: slow pictures, with rest before and after */
    const L = [];
    for (let i = -10; i < N * 4 + 10; i++)
      L.push(at(3 + T0 + (T1 - T0) * Math.max(0, Math.min(1, i / (4 * N - 4)))));
    obs[kind + side] = {
      P: L.map(P),
      J: L.map(C => C.map(p => M3.sub(p, C[0]))),
      U: L.map(() => Array(33).fill(0.01)),
      partial: false,
    };
    rows[kind + side] = Array.from({ length: N }, (_, i) => P(L[10 + 4 * i])[24].map(v => +v.toFixed(1)));
    rows.f = P(L[0]);
  }
const f = rows.f;
delete rows.f;
const meta = {
  w: W,
  h: H,
  n: N,
  k: F / D,
  feet: [(f[7][0] + f[8][0]) / 2, (f[7][1] + f[8][1]) / 2].map(v => +v.toFixed(1)),
  rows,
};
const srv = require('../serveur.js')
  .serve()
  .listen(0, '127.0.0.1', async () => {
    const b = await chromium.launch({
        args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
      }),
      p = await b.newPage();
    p.on('pageerror', e => console.log(e.message));
    await p.goto('http://127.0.0.1:' + srv.address().port + '/');
    await p.waitForTimeout(3500);
    const url = await p.evaluate(
      ({ obs, W, H, N, F }) => {
        const c = document.createElement('canvas'),
          d = Double(c),
          S = document.createElement('canvas'),
          g = S.getContext('2d');
        S.width = W * N;
        S.height = 4 * H;
        d.body(BODY.male, 1.7);
        Object.values(obs).forEach((o, r) => {
          const q = Solve.solve(
              BODY.male,
              1.7,
              o,
              { f: F, cx: W / 2, cy: H / 2, R: [1, 0, 0, 0, 1, 0, 0, 0, 1] },
              30,
            ).result(),
            n = o.P.length;
          for (let i = 0; i < N; i++) {
            d.pose(q, { R: [1, 0, 0, 0, 1, 0, 0, 0, 1], f: F, H }, n - 1 - (10 + 4 * i));
            d.draw(2 * W, 2 * H, true);
            g.imageSmoothingQuality = 'high';
            g.drawImage(c, i * W, r * H, W, H);
          }
        });
        return S.toDataURL('image/webp', 0.82);
      },
      { obs, W, H, N, F },
    );
    fs.mkdirSync(OUT, { recursive: true });
    fs.writeFileSync(OUT + 'esquive.webp', Buffer.from(url.split(',')[1], 'base64'));
    fs.writeFileSync(OUT + 'esquive.json', JSON.stringify(meta));
    console.log(url.slice(0, 22), fs.statSync(OUT + 'esquive.webp').size, JSON.stringify(meta).slice(0, 200));
    await b.close();
    srv.close();
  });
