/* the common bricks: sums of m3.js, rotations, places of the camera, leaders of the ring.
   node tests/test_briques.js */
const BRIQUE = require('../outils/briques.js');
for (const f of ['m3', 'quat', 'cadre', 'souffle', 'meneur']) require(BRIQUE(f));
let bad = 0;
const ok = (n, x, d = '') => {
  bad += !x;
  console.log(x ? 'ok  ' : 'FAUX', n, d);
};
const near = (a, b, e = 1e-9) => [].concat(a).every((x, i) => Math.abs(x - [].concat(b)[i]) < e);
{
  const { clamp, ease, wrap, middle, median } = M3;
  ok('bornes', clamp(5, 0, 1) === 1 && clamp(-5, 0, 1) === 0 && clamp(0.3, 0, 1) === 0.3);
  ok('départ et arrivée en douceur', ease(-1) === 0 && ease(0.5) === 0.5 && ease(2) === 1);
  ok('angles ramenés entre -pi et pi', near(wrap(2 * Math.PI + 0.1), 0.1) && near(wrap(-6), 2 * Math.PI - 6));
  ok('milieu et médiane', middle([4, 1, 3, 2]) === 3 && median([4, 1, 3, 2]) === 2.5);
}
{
  const { mul, inv, turn, about, aboutY, between, slerp } = Quat,
    q = about([0, 0, 1], Math.PI / 2);
  ok('rotation d’un quart de tour', near(turn(q, [1, 0, 0]), [0, 1, 0]));
  ok('aller et retour', near(mul(q, inv(q)), [0, 0, 0, 1]));
  ok('d’une direction à l’autre', near(turn(between([1, 0, 0], [0, 0, 1]), [1, 0, 0]), [0, 0, 1]));
  ok('à mi-chemin', near(slerp(aboutY(0), aboutY(1), 0.5), aboutY(0.5)));
}
{
  /* the person stays on the left of the picture, whatever the place of both in the ring */
  const left = (me, him, view) => {
    const { from, to } = Cadre().at({ me, him, view, turn: 0, tall: true, dt: 0.02 }),
      f = M3.sub(to, from),
      right = M3.cross(f, [0, 1, 0]);
    return M3.dot(right, M3.sub(him, me)) > 0;
  };
  ok(
    'la caméra laisse le boxeur à gauche, de trois quarts et de côté',
    [0, 1, 2, 3, 4].every(a =>
      [0, 2].every(v => left([Math.sin(a), 0, Math.cos(a)], [-Math.sin(a), 0, -Math.cos(a)], v)),
    ),
  );
}
{
  const me = Souffle(),
    m = Meneur.Match(),
    end = (hp, left = false) => m.end({ left, hp, level: 'Facile', style: 'complet' });
  const hit = m.saw(1, { by: 1, type: 'hit', k: 'd', h: 0 }, me),
    out = m.saw(2, { by: 1, type: 'miss', dodged: true, side: 'dessous', k: 'c', h: 0 }, me);
  ok('le combat dit ce qui arrive', hit.text === 'Touché' && hit.tone === 'bad' && out.tone === 'good');
  ok(
    'le combat dit qui gagne',
    end([50, 0]).title === 'Victoire par K.-O. !' &&
      end([0, 50]).title === 'Il gagne par K.-O.' &&
      end([50, 49]).title === 'Match nul' &&
      end([80, 20]).points &&
      !end([80, 20], true).points,
  );
  ok('le bilan compte les coups', /esquivé 1, reçu 1/.test(end([50, 40]).text), end([50, 40]).text);
}
{
  /* the calibration, with a person who does each punch as asked */
  const c = Meneur.Calibrage(),
    asked = [];
  let done = null;
  for (let t = 0; t < 400 && !done; t += 0.05) {
    const r = c.tick(t, { dt: 0.05 });
    if (r.cue) {
      const { k, h } = r.note[1];
      asked.push(k);
      c.punches([{ kind: k, h, aim: 12, open: 1 }]);
    }
    if (r.done) done = c.end({ left: false });
  }
  ok('l’étalonnage va au bout', done && done.title === 'Étalonnage fini', asked.length + ' coups demandés');
  ok('l’étalonnage retient l’axe des directs', done && done.axis === 12);
  ok('arrêté avant la fin, il ne change rien', Meneur.Calibrage().end({ left: true }).axis === null);
}
{
  /* what arene.js asks of any leader */
  const all = ['real', 'calm', 'again', 'saw', 'tick', 'end'];
  ok(
    'les meneurs répondent tous à la page',
    Object.values(Meneur).every(L => all.every(k => k in L())),
  );
}
process.exit(bad ? 1 : 0);
