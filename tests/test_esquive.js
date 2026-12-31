/* slips and rolls of a simulated boxer who answers with a punch, read on the picture only: right side,
   roll told from slip, and punches alone taken for a dodge. node tests/test_esquive.js */
const BRIQUE = require('../outils/briques.js');
for (const f of ['m3', 'boxing', 'eye']) require(BRIQUE(f));
Eye.NOSE = 24;
const { Boxer } = require('../outils/apprentissage/squelette/boxeur.js');
let bad = 0,
  s = 5;
const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647,
  N = () => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(6.283 * rnd()),
  W = 720,
  H = 1280,
  F = 1018;
/* error of the points on the picture: 2.5 cm that drifts, 1 cm that shakes */
function run(o, view, fps, T) {
  const pose = Boxer({ rnd, seq: [], ...o }).pose,
    e = Eye({ height: 1.7 }),
    D = [],
    n = Array.from({ length: 33 }, () => [N(), N()]),
    k = Math.exp(-1 / fps / 0.3),
    c = Math.cos(view),
    q = Math.sin(view);
  for (let t = 0; t < T; t += 1 / fps) {
    const C = pose(t).map((p, i) => {
      for (const a of [0, 1]) n[i][a] = k * n[i][a] + Math.sqrt(1 - k * k) * N();
      return [
        c * p[0] - q * p[2] + 0.025 * n[i][0] + 0.01 * N(),
        1 - p[1] + 0.025 * n[i][1] + 0.01 * N(),
        3 - (q * p[0] + c * p[2]),
      ];
    });
    e.push(
      t,
      {
        P: C.map(p => [W / 2 + (F * p[0]) / p[2], H / 2 + (F * p[1]) / p[2]]),
        J: C.map(p => M3.sub(p, C[0])),
        U: Array(33).fill(0.01),
      },
      [1, 0, 0, 0, 1, 0, 0, 0, 1],
      W,
      H,
    );
    const st = e.state();
    if (st) for (const d of st.dodges) if (!D.includes(d)) D.push(d);
  }
  return D;
}
const ok = (name, v, x) => {
  bad += !v;
  console.log(v ? 'ok  ' : 'FAUX', name, x);
};
for (const fps of [15, 10]) {
  for (const kind of ['slip', 'roll']) {
    let n = 0,
      seen = 0,
      same = 0;
    for (let r = 0; r < 8; r++) {
      const dodges = [],
        seq = [];
      for (let t = 2.5; t < 28; t += 1.8 + rnd()) {
        const side = rnd() < 0.5 ? 'L' : 'R';
        dodges.push({ t, side, kind, amp: 0.2, dip: kind === 'roll' ? 0.2 : 0.04 });
        seq.push({ t: t + 0.42 + 0.2 * rnd(), hand: side, move: 'direct', shift: 6 });
      }
      const D = run({ dodges, seq }, (rnd() - 0.5) * 1.2, fps, 30);
      for (const d of dodges) {
        n++;
        const q = D.find(q => q.side === d.side && q.out >= 12 && Math.abs(q.t - d.t) < 0.4);
        if (q) {
          seen++;
          if (q.dip >= 10 === (kind === 'roll')) same++;
        }
      }
    }
    ok(
      fps + ' i/s ' + (kind === 'slip' ? 'latérale' : 'rotative'),
      seen > 0.93 * n && same > 0.97 * seen,
      `vues ${seen}/${n}, bien nommées ${same}`,
    );
  }
  let x = 0,
    low = 0;
  for (let r = 0; r < 8; r++) {
    const seq = [],
      K = ['direct', 'direct', 'crochet', 'uppercut'];
    for (let t = 1.2, i = 0; t < 29; t += 0.35 + 0.8 * rnd(), i++)
      seq.push({ t, hand: i % 2 ? 'R' : 'L', move: K[Math.floor(4 * rnd())], shift: 5 + 8 * rnd() });
    for (const d of run({ seq }, (rnd() - 0.5) * 1.2, fps, 30))
      if (d.out >= 12) {
        x++;
        low += d.dip >= 10;
      }
  }
  ok(
    fps + ' i/s coups sans esquive',
    x / 4 < 2 && !low,
    `prises pour une esquive : ${(x / 4).toFixed(1)} par minute`,
  );
}
/* a roll as many boxers do it: lean to one side, pass under, come up in the middle. The side is the one of
   the passage */
{
  let n = 0,
    seen = 0,
    wrong = 0;
  for (const fps of [15, 10])
    for (const s of [1, -1])
      for (let r = 0; r < 6; r++) {
        const pose = Boxer({ rnd, seq: [] }).pose,
          e = Eye({ height: 1.7 }),
          D = [],
          at = [3, 6, 9, 12],
          hump = (u, a, b, c, d) =>
            u < a || u > d ? 0 : u < b ? (u - a) / (b - a) : u < c ? 1 : (d - u) / (d - c);
        for (let t = 0; t < 15; t += 1 / fps) {
          let x = 0,
            y = 0;
          for (const a of at) {
            x += 0.28 * s * hump(t - a, 0, 0.4, 0.55, 0.95);
            y += 0.2 * hump(t - a, 0.3, 0.6, 0.7, 1);
          }
          const C = pose(t).map((p, i) => {
            const up = Math.max(0, p[1] - 0.9) / 0.65;
            return [p[0] + x * up + 0.01 * N(), 1 - p[1] + y * up + 0.01 * N(), 3 - p[2]];
          });
          e.push(
            t,
            {
              P: C.map(p => [W / 2 + (F * p[0]) / p[2], H / 2 + (F * p[1]) / p[2]]),
              J: C.map(p => M3.sub(p, C[0])),
              U: Array(33).fill(0.01),
            },
            [1, 0, 0, 0, 1, 0, 0, 0, 1],
            W,
            H,
          );
          const st = e.state();
          if (st) for (const d of st.dodges) if (!D.includes(d)) D.push(d);
        }
        for (const a of at) {
          n++;
          const q = D.filter(d => d.under && d.t > a && d.t < a + 1.2 && d.out >= 12 && d.dip >= 10);
          seen += q.some(d => d.side === (s > 0 ? 'R' : 'L'));
          wrong += q.some(d => d.side === (s > 0 ? 'L' : 'R'));
        }
      }
  ok('rotative partie de côté', seen > 0.9 * n && !wrong, `vues ${seen}/${n}, du mauvais côté ${wrong}`);
}
process.exit(bad ? 1 : 0);
