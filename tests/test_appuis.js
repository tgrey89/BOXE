/* the legs of the person in the fight: a dodge bends the trunk over feet that stay, a step moves the feet
   one at a time. node tests/test_appuis.js */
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
function play(sec, act) {
  let s = 7;
  const j = Joueur(),
    C = Combat(BODY.male, meta, X, () => (s = (s * 16807) % 2147483647) / 2147483647, {
      human: j,
      calm: true,
    }),
    L = [];
  for (let n = 0; n < sec * 60; n++) {
    const t = n / 60;
    if (n % 6 === 0) j.push(t, boxer(act(t)), R);
    C.step(1 / 60);
    const f = C.F[0],
      o = C.F[1],
      a = Math.atan2(o.pos[0] - f.pos[0], o.pos[2] - f.pos[2]),
      side = p => (p[0] - f.pos[0]) * Math.cos(a) - (p[2] - f.pos[2]) * Math.sin(a),
      at = k => sk.joint(f.q, f.G, k);
    if (!f.soles) continue;
    L.push({
      t,
      pos: f.pos.slice(),
      head: side(C.headOf(f)),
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
process.exit(bad ? 1 : 0);
