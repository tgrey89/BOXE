/* the ball never goes through the body, and a ball that is slipped is not a punch.
   node tests/test_ecart.js */
const BRIQUE = require('../outils/briques.js');
for (const f of ['m3', 'swing', 'scene', 'boxing', 'ecart']) require(BRIQUE(f));
let bad = 0;
const ok = (n, x, d = '') => {
  bad += !x;
  console.log(x ? 'ok  ' : 'FAUX', n, d);
};
/* somebody standing 3 m from the camera, seen from the side; world: y down */
const T = 60,
  R = 0.092,
  L = 1.25,
  body = () => {
    const k = Array.from({ length: 24 }, () => [0, 0, 3]);
    Object.assign(k, {
      3: [-0.05, -0.62, 2.95],
      4: [-0.05, -0.62, 3.05],
      5: [0, -0.4, 2.83],
      6: [0, -0.4, 3.17],
      7: [0.12, -0.2, 2.8],
      8: [0.12, -0.2, 3.2],
      9: [0.2, -0.45, 2.9],
      10: [0.2, -0.45, 3.1],
      11: [0, 0.1, 2.9],
      12: [0, 0.1, 3.1],
    });
    return k;
  },
  kp = Array.from({ length: T }, body),
  foot = [0.35, 0.64, 3];
/* the ball comes back to the head and leaves again */
const u = kp.map((_, t) => M3.unit([-0.36 * Math.sin((Math.PI * t) / (T - 1)) ** 2, -1, 0])),
  at = u.map(v => M3.add(foot, M3.mul(v, L))),
  far = b => Math.min(...b.at.map((p, t) => Ecart.gap(kp[t], p, R))),
  px = p => [p[0] / p[2], p[1] / p[2]];
for (const seen of [true, false]) {
  const b0 = { hook: foot, at, u, s0: L, s1: L, r: R, seen: at.map(() => seen) },
    b = Ecart.ball(kp, b0, [], 30),
    m = T >> 1,
    n = seen ? 'boule vue' : 'boule cachée';
  ok(n + ' : traversait la tête', far(b0) < -0.05, far(b0).toFixed(3) + ' m');
  ok(n + ' : ne traverse plus rien', far(b) >= 0, far(b).toFixed(3) + ' m');
  ok(n + (seen ? ' : passe devant' : ' : passe derrière'), seen ? b.at[m][2] < 2.9 : b.at[m][2] > 3.1);
  ok(
    n + ' : reste à sa place dans l’image',
    Math.max(...b.at.map((p, t) => Math.abs(px(p)[0] - px(at[t])[0]))) < 0.03,
  );
  let jolt = 0;
  for (let t = 1; t < T - 1; t++)
    jolt = Math.max(jolt, M3.len(M3.sub(M3.add(b.at[t - 1], b.at[t + 1]), M3.mul(b.at[t], 2))));
  ok(n + ' : sans à-coup', jolt < 0.05, (100 * jolt).toFixed(1) + ' cm');
}
{
  const b0 = {
    hook: [1.5, 0.64, 3],
    at: at.map(p => [p[0] + 1.15, p[1], p[2]]),
    u,
    s0: L,
    s1: L,
    r: R,
    seen: at.map(() => true),
  };
  ok('loin du corps : rien ne change', Ecart.ball(kp, b0, [], 30) === b0);
}
/* same guard, same noise: struck, the ball leaves; slipped, it keeps coming */
for (const struck of [true, false]) {
  const N = 40,
    H = 20,
    p = Array.from({ length: N }, (_, t) => (struck && t > H ? 0.04 * (t - H) : 0.03 * (H - t))),
    kick = [p.map((_, t) => (t === H ? 0.07 : 0)), p.map(() => 0)],
    obs = {
      P: p.map(() =>
        Array.from({ length: 33 }, (_, i) => (i === 20 ? [95, 100] : [i === 18 ? 80 : -900, 100])),
      ),
      J: p.map(() =>
        Array.from({ length: 33 }, (_, i) => (i === 18 ? [0.28, 0, 0] : i === 20 ? [0.52, 0, 0] : [0, 0, 0])),
      ),
      U: p.map(() => Array(33).fill(1)),
    },
    got = Boxing.ballHits(
      p.map(body),
      30,
      { px: p.map(() => [105, 100]), size: p.map(() => 20), p, q: p.map(() => 0), kick, dir: [1, 0] },
      obs,
      [H / 30],
    );
  ok(struck ? 'boule frappée : un coup' : 'boule esquivée : pas de coup', got.length === +struck);
}
process.exit(bad ? 1 : 0);
