// node mesure_impacts.js in.json [in2.json ...]  (in.json: input of Pipeline.run, with a bag or a ball)
// at each hit: distance knuckles-surface (cm), angle between the hand and the inward normal, point hit
// relative to the line of the forearm
const fs = require('fs');
(0, eval)(fs.readFileSync((process.env.L || __dirname + '/../site/lib/') + 'body.js', 'utf8'));
for (const f of ['m3', 'swing', 'scene', 'solve', 'boxing', 'ecart', 'pipeline', 'track', 'target'])
  require((process.env.L || __dirname + '/../site/lib/') + f + '.js');
const M = globalThis.M3 || global.M3,
  { add, sub, mul, dot, len, unit } = M,
  D2 = 180 / Math.PI;
for (const [n, f] of process.argv.slice(2).map(f => [f.split('/').pop(), f])) {
  const q = JSON.parse(fs.readFileSync(f)),
    o = Pipeline.run(q),
    D = o.D,
    out = [];
  let A = [],
    P = 0;
  const geo = (t, j) => {
    const w = D.J[t][9 + j],
      e = D.J[t][7 + j],
      d = (D.hd && D.hd[t][j]) || unit(sub(w, e)),
      tip = add(w, mul(d, 0.163)),
      a = D.bt[t],
      b = D.bb[t],
      ax = unit(sub(b, a));
    let s = D.ball ? 0 : Math.max(0, Math.min(len(sub(b, a)), dot(sub(tip, a), ax)));
    const c = add(a, mul(ax, s)),
      v = sub(tip, c);
    return {
      gap: len(v) - D.br,
      ang: Math.acos(Math.max(-1, Math.min(1, dot(d, unit(mul(v, -1)))))) * D2,
      w,
      d,
      c,
      fa: Math.acos(Math.max(-1, Math.min(1, dot(unit(sub(w, e)), unit(sub(c, w)))))) * D2,
    };
  };
  for (const h of o.hits) {
    const j = 'LR'.indexOf(h.hand);
    if (D.hit && !D.hit[o.hits.indexOf(h)]) {
      out.push(h.t.toFixed(2) + h.hand + ' laissé');
      continue;
    }
    let b = null;
    for (let t = Math.max(0, h.frame - 2); t <= Math.min(D.n - 1, h.frame + 2); t++) {
      const g = geo(t, j);
      if (h.at !== undefined ? t === h.at : !b || Math.abs(g.gap) < Math.abs(b.gap)) b = { ...g, t };
    }
    A.push(b.ang);
    out.push(
      `${h.t.toFixed(2)}${h.hand}${h.kind[0]} ${(b.gap * 100).toFixed(0)}cm ${b.ang.toFixed(0)}°(av-bras ${b.fa.toFixed(0)}°)`,
    );
  }
  for (let t = 0; t < D.n; t++)
    for (const j of [0, 1]) {
      const w = D.J[t][9 + j],
        d = (D.hd && D.hd[t][j]) || unit(sub(w, D.J[t][7 + j]));
      for (const [y, r] of [
        [0.045, 0.05],
        [0.1, 0.053],
        [0.163, 0],
      ]) {
        const p = add(w, mul(d, y)),
          a = D.bt[t],
          b = D.bb[t],
          ax = unit(sub(b, a)),
          s = dot(sub(p, a), ax),
          L = len(sub(b, a));
        if (D.ball ? false : s < 0 || s > L) continue;
        P = Math.max(P, D.br + r - len(sub(p, add(a, mul(ax, D.ball ? 0 : s)))));
      }
    }
  A.sort((a, b) => a - b);
  let jm = 0;
  const J = D.J;
  for (let t = 1; t < D.n - 1; t++)
    for (const i of [7, 8, 9, 10])
      jm = Math.max(jm, len(sub(add(J[t - 1][i], J[t + 1][i]), mul(J[t][i], 2))));
  console.log(
    n,
    'k',
    o.bagScale.toFixed(2),
    'angle médian',
    A[A.length >> 1].toFixed(0),
    'max',
    A[A.length - 1].toFixed(0),
    '| pénétration max',
    (P * 100).toFixed(1),
    'cm | à-coup max',
    (jm * 100).toFixed(0),
    'cm | écart image',
    o.reproj.toFixed(1),
    'px\n  ',
    out.join('  '),
  );
}
