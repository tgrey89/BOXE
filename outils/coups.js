/* node outils/coups.js : site/img/coups.webp et coups.json, le mannequin de l'app qui donne les coups
   expliqués par le coach, de trois quarts, une ligne chacun, fond transparent.
   json : { w, h, n, rows: [nom de chaque ligne : geste + main] }. Garde à gauche ; miroir pour un gaucher.
   Un coup de plus : l'ajouter à LIST */
const { chromium } = require('playwright'),
  fs = require('fs'),
  path = require('path');
require('../site/lib/commun/m3.js');
const { Boxer } = require('./apprentissage/squelette/boxeur.js'),
  OUT = path.join(__dirname, '../site/img/');
const LIST = [
    ['direct', 'L'],
    ['direct', 'R'],
  ],
  W = 340,
  H = 400,
  N = 14,
  D = 3.1,
  F = 620,
  TURN = (52 * Math.PI) / 180; // de trois quarts : de face, un direct ne se voit pas s'allonger
const obs = LIST.map(([move, hand]) => {
  let s = 3;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647,
    b = Boxer({ seq: [{ t: 3, hand, move, pente: 0.05 }], rnd, noise: 0, stance: 1.7, yaw: 30 }),
    at = t =>
      b.pose(t).map(p => {
        const x = p[0] * Math.cos(TURN) + p[2] * Math.sin(TURN),
          z = p[2] * Math.cos(TURN) - p[0] * Math.sin(TURN);
        return [x - 0.12, 0.84 - p[1], D - z];
      }),
    L = [];
  for (let i = -10; i < N * 4 + 10; i++) L.push(at(2.81 + 0.44 * Math.max(0, Math.min(1, i / (4 * N - 4)))));
  return {
    P: L.map(C => C.map(c => [W / 2 + (F * c[0]) / c[2], H / 2 + (F * c[1]) / c[2]])),
    J: L.map(C => C.map(p => M3.sub(p, C[0]))),
    U: L.map(() => Array(33).fill(0.01)),
    partial: false,
  };
});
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
          g = S.getContext('2d'),
          R = [1, 0, 0, 0, 1, 0, 0, 0, 1];
        S.width = W * N;
        S.height = obs.length * H;
        d.body(BODY.male, 1.7);
        obs.forEach((o, r) => {
          const q = Solve.solve(BODY.male, 1.7, o, { f: F, cx: W / 2, cy: H / 2, R }, 30).result(),
            n = o.P.length;
          for (let i = 0; i < N; i++) {
            d.pose(q, { R, f: F, H }, n - 1 - (10 + 4 * i));
            d.draw(2 * W, 2 * H, true);
            g.imageSmoothingQuality = 'high';
            g.drawImage(c, i * W, r * H, W, H);
          }
        });
        return S.toDataURL('image/webp', 0.82);
      },
      { obs, W, H, N, F },
    );
    fs.writeFileSync(OUT + 'coups.webp', Buffer.from(url.split(',')[1], 'base64'));
    fs.writeFileSync(
      OUT + 'coups.json',
      JSON.stringify({ w: W, h: H, n: N, rows: LIST.map(x => x.join('')) }),
    );
    console.log(url.slice(0, 22), fs.statSync(OUT + 'coups.webp').size);
    await b.close();
    srv.close();
  });
