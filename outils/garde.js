/* node outils/garde.js : site/img/garde.webp, le mannequin de l'app en garde vu de face, fond transparent,
   le buste, trois images de 300 x 315 : garde classique, coudes decolles, mains basses. Puis
   garde_contre.webp et garde_peekaboo.webp, une image chacune : les gardes des styles du coach */
const { chromium } = require('playwright'),
  fs = require('fs'),
  path = require('path');
require('../site/lib/commun/m3.js');
const { Boxer } = require('./apprentissage/squelette/boxeur.js'),
  M = M3,
  OUT = path.join(__dirname, '../site/img/');
const W = 300,
  H = 400,
  D = 3.1,
  F = 620,
  ARM = 0.262;
let s = 3;
const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
/* fist of each arm: [outwards from the middle of the face, height against the chin, in front] in m; turn:
   how far the elbow leaves the body, rad */
const POSES = [
    { fist: [0.115, 0.005, 0.15], turn: 0.05 },
    { fist: [0.16, 0.005, 0.15], turn: 1.15 },
    { fist: [0.12, -0.24, 0.24], turn: 0.15 },
    /* [left arm, right arm] when they differ: the left one is in front, across the belly */
    [
      { fist: [-0.06, -0.33, 0.14], turn: 0.5 },
      { fist: [0.09, 0.03, 0.13], turn: 0.05 },
    ],
    { fist: [0.085, 0.02, 0.15], turn: 0 },
  ],
  FILES = { garde: [0, 1, 2], garde_contre: [3], garde_peekaboo: [4] };
const body = Boxer({ seq: [], rnd, noise: 0, stance: 1.7, yaw: 24 }).pose(1);
function pose(q) {
  const J = body.map(p => p.slice()),
    chin = M.add(J[24], [0, -0.1, -0.02]);
  for (const j of [0, 1]) {
    const { fist, turn } = Array.isArray(q) ? q[j] : q,
      o = j ? -1 : 1,
      S = J[16 + j],
      h = M.add(chin, [o * fist[0], fist[1] - 0.03, fist[2]]),
      v = M.sub(h, S),
      L = Math.min(0.5, M.len(v)),
      ax = M.unit(v),
      c = M.add(S, M.mul(ax, L / 2)),
      r = Math.sqrt(ARM * ARM - (L * L) / 4),
      flat = a => M.unit(M.sub(a, M.mul(ax, M.dot(a, ax)))),
      dn = flat([0, -1, 0]);
    let out = flat([o, 0, 0]);
    out = M.unit(M.sub(out, M.mul(dn, M.dot(out, dn))));
    J[18 + j] = M.add(c, M.mul(M.add(M.mul(dn, Math.cos(turn)), M.mul(out, Math.sin(turn))), r));
    J[20 + j] = M.add(S, M.mul(ax, L));
    J[22 + j] = M.add(J[20 + j], M.mul(M.unit(M.sub(J[20 + j], J[18 + j])), 0.087));
  }
  return J.map(p => [p[0], 0.84 - p[1], D - p[2]]);
}
const obs = POSES.map(q => {
  const C = pose(q),
    P = C.map(c => [W / 2 + (F * c[0]) / c[2], H / 2 + (F * c[1]) / c[2]]),
    J = C.map(p => M.sub(p, C[0]));
  return {
    P: Array(20).fill(P),
    J: Array(20).fill(J),
    U: Array(20).fill(Array(33).fill(0.01)),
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
    for (const name in FILES) {
      const url = await p.evaluate(
        ({ obs, W, H, F }) => {
          const c = document.createElement('canvas'),
            d = Double(c),
            S = document.createElement('canvas'),
            g = S.getContext('2d');
          S.width = 300 * obs.length;
          S.height = 315;
          d.body(BODY.male, 1.7);
          obs.forEach((o, r) => {
            const q = Solve.solve(
              BODY.male,
              1.7,
              o,
              { f: F, cx: W / 2, cy: H / 2, R: [1, 0, 0, 0, 1, 0, 0, 0, 1] },
              30,
            ).result();
            d.pose(q, { R: [1, 0, 0, 0, 1, 0, 0, 0, 1], f: F, H }, 10);
            d.draw(2 * W, 2 * H, true);
            g.imageSmoothingQuality = 'high';
            g.drawImage(c, 80, 0, 400, 420, r * 300, 0, 300, 315);
          });
          return S.toDataURL('image/webp', 0.85);
        },
        { obs: FILES[name].map(i => obs[i]), W, H, F },
      );
      fs.writeFileSync(OUT + name + '.webp', Buffer.from(url.split(',')[1], 'base64'));
      console.log(name, fs.statSync(OUT + name + '.webp').size, 'octets');
    }
    await b.close();
    srv.close();
  });
