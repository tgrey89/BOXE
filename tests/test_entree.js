/* the entrance before a fight, without a browser: the walk of the other one, the shots, and that it never
   holds the fight back. node tests/test_entree.js */
const BRIQUE = require('../outils/briques.js'),
  fs = require('fs'),
  S = __dirname + '/../site/';
for (const f of ['m3', 'souffle', 'adversaire', 'combat', 'entree']) require(BRIQUE(f));
(0, eval)(fs.readFileSync(S + 'lib/commun/body.js', 'utf8').replace('var BODY', 'globalThis.BODY'));
let bad = 0;
const ok = (n, x, d = '') => {
  bad += !x;
  console.log(x ? 'ok  ' : 'FAUX', n, d);
};
const asset = BODY.male,
  nb = asset.bones.length,
  read = n => {
    const b = fs.readFileSync(S + `combat/${n}.bin`);
    return [
      JSON.parse(fs.readFileSync(S + `combat/${n}.json`)),
      Combat.unpack(b.buffer.slice(b.byteOffset, b.byteOffset + b.length), nb),
    ];
  },
  [meta, X] = read('marche'),
  C = Combat(asset, ...read('clips'), Math.random, { calm: true, human: null }),
  sk = Squelette(asset, meta.height),
  SET = REGLAGES.entree,
  home = { from: [3, 1.6, 2], to: [0, 1, 0] },
  make = short => Entree({ asset, meta, X, lib: C.lib, short }),
  DT = 1 / 30,
  range = L => Math.max(...L) - Math.min(...L),
  len = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]),
  long = SET.FRONT.long + SET.BEHIND.long;

/* the walk */
{
  const w = Entree.Marche(asset, meta, X, C.lib),
    L = [];
  for (let u = 0; u < long; u += DT) L.push(w.at(u));
  const flat = L.flatMap(s => s.bones.flatMap(b => [...b.q, ...b.p]));
  ok('marche : tous les nombres sont valides', flat.every(Number.isFinite));
  ok('marche : va vers le ring', L[L.length - 1].pos[2] < SET.START - 4, L[L.length - 1].pos[2].toFixed(2));
  ok('marche : s’arrête avant le ring', L[L.length - 1].pos[2] > 2.6);
  ok(
    'marche : tout droit',
    range(L.map(s => s.pos[0])) < 0.12,
    range(L.map(s => s.pos[0])).toFixed(3) + ' m',
  );
  /* a sober walk: a first one rolled the shoulders by 40 deg and was refused */
  const quiet = L.filter((_, i) => !SET.BLOWS.some(b => i * DT > b.at && i * DT < b.at + b.long)),
    roll = quiet.map(s => {
      const at = k =>
          sk.joint(
            s.bones.map(b => b.q),
            s.bones.map(b => b.p),
            k,
          ),
        l = at(8),
        r = at(15);
      return (Math.atan2(l[1] - r[1], Math.hypot(l[0] - r[0], l[2] - r[2])) * 180) / Math.PI;
    });
  ok('marche : épaules stables', range(roll) < 14, range(roll).toFixed(1) + '°');
  /* refused too: feet crossing the middle line, an arm through the back, a forearm thrown outwards */
  const gap = [],
    wide = [];
  let inside = 0,
    wing = -9;
  L.forEach((s, n) => {
    const q = s.bones.map(b => b.q),
      G = s.bones.map(b => b.p),
      at = k => sk.joint(q, G, k),
      chest = at(3),
      [x, y, z, w] = q[3];
    gap.push(at(20)[0] - at(13)[0]);
    for (const h of [0, 1]) {
      const fist = sk.fistOf(q, G, h),
        arm = Array.from({ length: 11 }, (_, k) =>
          Quat.turn([-x, -y, -z, w], M3.sub(M3.lerp(at(h ? 16 : 9), fist, k / 10), chest)),
        );
      inside += arm.some(p => Math.abs(p[0]) < 0.15 && p[1] > -0.16 && p[2] > -0.35);
      wide.push((h ? 1 : -1) * (fist[0] - chest[0]));
      /* while the arms go up or down */
      const t = SET.BLOWS.map(b => [n * DT - b.at, b.at + b.long - n * DT]);
      if (t.some(([a, b]) => (a > 0 && a < 0.45) || (b > 0 && b < 0.6)))
        wing = Math.max(wing, at(h ? 16 : 9)[1] - at(h ? 15 : 8)[1]);
    }
  });
  ok('marche : coudes bas en montant la garde', wing < -0.08, (100 * wing).toFixed(0) + ' cm');
  ok('marche : pieds écartés', Math.min(...gap) > 0.1, (100 * Math.min(...gap)).toFixed(0) + ' cm au moins');
  ok('marche : aucun bras dans le corps', inside === 0, inside);
  ok('marche : gants près du corps', Math.max(...wide) < 0.47, Math.max(...wide).toFixed(2) + ' m');
  const jump = Math.max(...L.slice(1).map((s, i) => len(s.bones[0].p, L[i].bones[0].p)));
  ok('marche : sans saut', jump < 0.09, (100 * jump).toFixed(1) + ' cm par image');
}
/* the shots */
{
  const E = make(false);
  let cuts = 0,
    walked = 0,
    t = 0;
  for (; t < 20; t += DT) {
    const q = E.at({ dt: DT, ready: false, tall: true, home });
    cuts += q.cut;
    walked += !!q.walker;
  }
  ok('trois plans', cuts === 3, cuts);
  ok('marche de la durée réglée', Math.abs(walked * DT - long) < 0.1, (walked * DT).toFixed(1) + ' s');
  ok('attend la personne au-dessus du ring', !E.done);
}
/* ready at any time: the view of the fight is reached before the bell */
for (const [name, at, short] of [
  ['tout de suite', 0, false],
  ['pendant la marche', 2, false],
  ['après la marche', 9, false],
  ['à la revanche', 1, true],
]) {
  const E = make(short);
  let t = 0,
    end = null,
    q;
  for (; t < 20 && end === null; t += DT) {
    q = E.at({ dt: DT, ready: t >= at, tall: true, home });
    if (E.done) end = t - at;
  }
  ok(`prêt ${name} : vue du combat avant la cloche`, end !== null && end < REGLAGES.depart.COUNT, end);
  ok(`prêt ${name} : la vue finit à sa place`, len(q.from, home.from) < 1e-6 && len(q.to, home.to) < 1e-6);
}
{
  const E = make(false);
  E.at({ dt: DT, ready: false, tall: true, home });
  E.skip();
  ok('une touche passe la marche', !E.walking && !E.at({ dt: DT, ready: false, tall: true, home }).walker);
}
process.exit(bad ? 1 : 0);
