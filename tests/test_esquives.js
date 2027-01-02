/* the dodges of the opponent come from real captures: each one takes the head out of the way in time, on the
   side asked, and comes back. node tests/test_esquives.js */
const BRIQUE = require('../outils/briques.js'),
  fs = require('fs'),
  S = __dirname + '/../site/';
for (const f of ['m3', 'souffle', 'adversaire', 'combat']) require(BRIQUE(f));
(0, eval)(fs.readFileSync(S + 'lib/commun/body.js', 'utf8').replace('var BODY', 'globalThis.BODY'));
let bad = 0;
const ok = (n, x, d = '') => {
  bad += !x;
  console.log(x ? 'ok  ' : 'FAUX', n, d);
};
const b = fs.readFileSync(S + 'combat/clips.bin'),
  meta = JSON.parse(fs.readFileSync(S + 'combat/clips.json')),
  X = Combat.unpack(b.buffer.slice(b.byteOffset, b.byteOffset + b.length), BODY.male.bones.length),
  { LIST } = REGLAGES.esquives,
  all = LIST.slice(),
  T = 0.33;
/* the head of a boxer, still, seen from his own facing, with and without the dodge */
function play(ex) {
  let s = 5;
  const C = Combat(BODY.male, meta, X, () => (s = (s * 16807) % 2147483647) / 2147483647, { calm: true }),
    [o, f] = C.F,
    H = [];
  for (let i = 0; i < 150; i++) {
    o.plan = f.plan = null;
    f.mv.to = [0, 0, 0];
    f.mv.t = 9;
    if (i === 60 && ex) f.ex = { ...ex, a: 0, at: T };
    C.step(1 / 60);
    const a = Math.atan2(o.pos[0] - f.pos[0], o.pos[2] - f.pos[2]),
      h = M3.sub(C.headOf(f), f.pos),
      c = Math.cos(a),
      n = Math.sin(a);
    H.push([h[0] * c - h[2] * n, h[1], h[0] * n + h[2] * c]);
  }
  return { H, over: !f.ex };
}
const still = play(null).H;
for (const one of all) {
  const [kind, take, from] = one,
    name = `${kind} ${meta.takes[take].n}:${from}`;
  LIST.splice(0, LIST.length, one);
  for (const side of [1, -1]) {
    const { H, over } = play({ kind, side }),
      d = i => M3.sub(H[i], still[i]),
      /* when the glove passes */
      at = d(60 + Math.round(T * 60)),
      far = kind === 'slip' ? at[0] * side : kind === 'roll' ? -at[1] : -at[2];
    ok(
      `${name} ${side > 0 ? 'gauche' : 'droite'} : la tête sort à temps`,
      far > 0.12 && far < 0.45,
      (100 * far).toFixed(0) + ' cm',
    );
    ok(
      `${name} : puis elle revient`,
      over && M3.len(d(149)) < 0.05 && H.flat().every(Number.isFinite),
      (100 * M3.len(d(149))).toFixed(0) + ' cm',
    );
  }
}
LIST.splice(0, LIST.length, ...all);
ok(
  'assez de variété',
  ['slip', 'roll', 'pull'].every(k => all.filter(l => l[0] === k).length > 2),
);
process.exit(bad ? 1 : 0);
