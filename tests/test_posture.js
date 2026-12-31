/* low, leaning or farther away: three ways of being smaller on the picture, told apart by the ankles.
   node tests/test_posture.js */
const BRIQUE = require('../outils/briques.js');
const S = __dirname + '/../site/lib/';
for (const f of ['m3', 'reglages', 'posture', 'gestes', 'joueur']) require(BRIQUE(f));
let bad = 0;
const ok = (n, x, d = '') => {
  bad += !x;
  console.log(x ? 'ok  ' : 'FAUX', n, d);
};
const W = 720,
  H = 1280,
  F = (30 / 43.27) * Math.hypot(W, H),
  R = [1, 0, 0, 0, 1, 0, 0, 0, 1],
  D = 3,
  CAM = 1.1;
/* a boxer seen by a camera 1.1 m high: down: m his hips go down, lean: rad of the trunk towards the
   camera, back: m away; -> points of the picture, 27 as the reading gives */
function seen({ down = 0, lean = 0, back = 0 }) {
  const hip = 0.95 - down,
    trunk = 0.5,
    at = (x, y, z) => [W / 2 + (F * x) / (D + back - z), H / 2 + (F * (CAM - y)) / (D + back - z)],
    P = Array.from({ length: 27 }, () => [0, 0]),
    sh = [hip + trunk * Math.cos(lean), trunk * Math.sin(lean)],
    head = [hip + (trunk + 0.25) * Math.cos(lean), (trunk + 0.25) * Math.sin(lean)];
  for (const j of [0, 1]) {
    const g = j ? -1 : 1;
    P[1 + j] = at(g * 0.1, hip, 0);
    P[7 + j] = at(g * 0.25, 0.08, 0);
    P[16 + j] = at(g * 0.18, ...sh);
  }
  for (const i of [24, 25, 26]) P[i] = at(0, ...head);
  return { P, long: trunk, R, size: [W, H] };
}
const run = (pose, size = true) => {
  const p = Posture();
  let o;
  for (let t = 0; t < 8; t += 0.1) {
    const q = seen(t < 6 ? {} : pose);
    o = p(t, size ? q : { ...q, size: undefined });
  }
  return o;
};
const show = o =>
  `baissé ${o.hy.toFixed(2)} m, avancé ${o.near.toFixed(2)} m, penché ${Math.round(o.lean * 57.3)}°`;
{
  const o = run({});
  ok(
    'debout : ni baissé, ni penché, ni déplacé',
    Math.abs(o.hy) < 0.03 && Math.abs(o.near) < 0.05 && o.lean < 0.05,
    show(o),
  );
}
{
  const o = run({ down: 0.2, lean: 0.6 });
  ok(
    'penché en pliant les jambes : baissé et penché, pas reculé',
    o.hy > 0.2 && o.hy < 0.42 && Math.abs(o.near) < 0.1 && o.lean > 0.35 && o.lean < 0.85,
    show(o),
  );
  const old = run({ down: 0.2, lean: 0.6 }, false);
  ok('sans la taille de l’image : le buste donne l’échelle, comme avant', old.near < -0.2, show(old));
}
{
  const o = run({ down: 0.25 });
  ok(
    'genoux pliés, dos droit : baissé, pas penché',
    o.hy > 0.18 && o.lean < 0.15 && Math.abs(o.near) < 0.1,
    show(o),
  );
}
{
  const o = run({ back: 0.5 });
  ok(
    'un pas en arrière : reculé, pas baissé',
    o.near < -0.3 && Math.abs(o.hy) < 0.05 && o.lean < 0.05,
    show(o),
  );
  const f = run({ back: -0.4 });
  ok('un pas en avant : avancé, pas baissé', f.near > 0.25 && Math.abs(f.hy) < 0.05, show(f));
}
if (bad) process.exit(1);
