/* the legs of the person in the fight: a dodge bends the trunk over feet that stay, a step moves the feet
   one at a time, a punch starts from the foot and the hip; between two readings no jolt. node tests/test_appuis.js */
const BRIQUE = require('../outils/briques.js'),
  fs = require('fs'),
  S = __dirname + '/../site/';
for (const f of ['m3', 'souffle', 'adversaire', 'combat', 'gestes', 'joueur']) require(BRIQUE(f));
(0, eval)(fs.readFileSync(S + 'lib/commun/body.js', 'utf8').replace('var BODY', 'globalThis.BODY'));
let bad = 0;
const ok = (n, x, d = '') => {
  bad += !x;
  console.log(x ? 'ok  ' : 'FAUX', n, d);
};
const { boxer } = require('./boxeur.js')(720, 1280, 260),
  R = [1, 0, 0, 0, 1, 0, 0, 0, 1],
  b = fs.readFileSync(S + 'combat/clips.bin'),
  meta = JSON.parse(fs.readFileSync(S + 'combat/clips.json')),
  X = Combat.unpack(b.buffer.slice(b.byteOffset, b.byteOffset + b.length), BODY.male.bones.length),
  sk = Squelette(BODY.male, meta.height),
  cm = x => (100 * x).toFixed(0) + ' cm';
function play(sec, act, punch = []) {
  let s = 7;
  const j = Joueur(),
    C = Combat(BODY.male, meta, X, () => (s = (s * 16807) % 2147483647) / 2147483647, {
      human: j,
      calm: true,
    }),
    L = [],
    left = punch.slice();
  j.punches = () => (left.length && left[0].t <= now ? [left.shift()] : []);
  let now = 0;
  for (let n = 0; n < sec * 60; n++) {
    const t = (now = n / 60);
    if (n % 6 === 0) j.push(t, boxer(act(t)), R);
    C.step(1 / 60);
    const f = C.F[0],
      o = C.F[1],
      a = Math.atan2(o.pos[0] - f.pos[0], o.pos[2] - f.pos[2]),
      side = p => (p[0] - f.pos[0]) * Math.cos(a) - (p[2] - f.pos[2]) * Math.sin(a),
      ahead = p => (p[0] - f.pos[0]) * Math.sin(a) + (p[2] - f.pos[2]) * Math.cos(a),
      at = k => sk.joint(f.q, f.G, k);
    if (!f.soles) continue;
    L.push({
      t,
      pos: f.pos.slice(),
      head: side(C.headOf(f)),
      turn: ahead(at(18)) - ahead(at(11)),
      hips: (side(at(11)) + side(at(18))) / 2,
      ank: [at(13), at(20)],
      feet: f.soles.feet.map(z => ({ p: z.p.slice(), down: z.a >= 1 })),
      fine: f.q.flat().every(Number.isFinite),
    });
  }
  return L;
}
/* from one side to the other, 20 cm, feet still */
{
  const L = play(14, t => ({ dx: t < 5 ? 0 : 0.2 * Math.sin(2 * (t - 5)) })).filter(q => q.t > 5),
    way = n => Math.max(...L.map(q => q[n])) - Math.min(...L.map(q => q[n]));
  ok(
    'esquive : tous les nombres sont valides',
    L.every(q => q.fine),
  );
  ok('esquive : la tête va où elle est vue', way('head') > 0.32 && way('head') < 0.5, cm(way('head')));
  ok('esquive : le bassin bouge bien moins', way('hips') < 0.45 * way('head'), cm(way('hips')));
}
/* planted feet do not slide, and a real step to the side moves them, one at a time */
{
  const L = play(14, t => ({ x: t < 6 ? 0 : 0.5 })),
    gone = [0, 1].map(j => {
      let most = 0;
      for (let i = 1; i < L.length; i++)
        if (L[i].feet[j].down && L[i - 1].feet[j].down)
          most = Math.max(most, M3.len(M3.sub(L[i].feet[j].p, L[i - 1].feet[j].p)));
      return most;
    });
  ok('pied posé : il ne glisse pas', Math.max(...gone) < 1e-6);
  ok(
    'un pas à la fois',
    L.every(q => q.feet.some(f => f.down) || q.feet.every(f => !f.down)) &&
      L.filter(q => q.feet.every(f => !f.down)).length < 0.1 * L.length,
  );
  const last = L[L.length - 1],
    mid = [0, 2].map(i => (last.feet[0].p[i] + last.feet[1].p[i]) / 2 - last.pos[i]);
  ok('les pieds suivent le corps', Math.hypot(...mid) < 0.14, cm(Math.hypot(...mid)));
  ok(
    'les chevilles atteignent le sol',
    L.every(q => q.ank.every(a => a[1] < 0.27 && a[1] > 0.06)),
  );
}
/* a punch: the hip of that side goes forward, comes back, and the planted feet stay where they are */
{
  const one = (t, h, kind) => ({
      t,
      h,
      kind,
      k: kind,
      d2: [0, 0, 1],
      wide: 1.3,
      rot: 40,
      speed: 4,
      low: false,
    }),
    L = play(12, () => ({}), [one(6, 1, 'd'), one(9, 0, 'c')]),
    at = (a, b) => L.filter(q => q.t > a && q.t < b).map(q => q.turn),
    calm = at(5.5, 6)[0];
  ok(
    'direct : la hanche droite avance',
    Math.max(...at(6, 6.3)) > calm + 0.03,
    cm(Math.max(...at(6, 6.3)) - calm),
  );
  ok(
    'crochet gauche : la hanche gauche avance',
    Math.min(...at(9, 9.3)) < calm - 0.03,
    cm(Math.min(...at(9, 9.3)) - calm),
  );
  ok('puis le bassin revient', Math.abs(at(7.5, 8)[0] - calm) < 0.01);
}
/* ten readings a second of a smooth movement: much steadier and not later than each value running after the last */
{
  const way = t => 0.2 * Math.sin(4 * t),
    run = go => {
      let late = 0,
        jolt = 0,
        r = [0],
        h = [];
      for (let n = 0; n < 600; n++) {
        const t = n / 60;
        if (n % 6 === 0) r = [way(t), t];
        h.push(go(r[0], r[1]));
        late += Math.abs(h[n] - way(t));
        if (n > 1) jolt += Math.abs(h[n] - 2 * h[n - 1] + h[n - 2]);
      }
      return [late / 600, jolt];
    },
    s = Suivi(...REGLAGES.suivi.BODY);
  let c = 0;
  const now = run((x, t) => s([x], t, 1 / 60)[0]),
    old = run(x => (c += (x - c) * (1 - Math.exp(-1 / 3))));
  ok(
    'suivi : pas plus en retard',
    now[0] < 1.05 * old[0],
    (100 * now[0]).toFixed(1) + ' / ' + (100 * old[0]).toFixed(1) + ' cm',
  );
  ok('suivi : moins d’à-coups', now[1] < 0.8 * old[1], (now[1] / old[1]).toFixed(2));
  for (let n = 0; n < 60; n++) s([0.1], 99, 1 / 60);
  ok('suivi : sans nouvelle, il revient à ce qui est lu', Math.abs(s([0.1], 99, 1 / 60)[0] - 0.1) < 1e-3);
}
process.exit(bad ? 1 : 0);
