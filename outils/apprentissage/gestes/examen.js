/* The exam of the reading of punches, on simulated boxers the network never saw. Used by labo.html and by
   node outils/apprentissage/gestes/examen.js [boxers] [weights.json]
   Examen({ Simuler, NAME }, depth weights, weights of coups.json) -> { one(g, want) -> { rows, extra, sec },
   sum(rows) -> table }. A row is one punch: what was thrown, what was read when it lands */
(function (g) {
  if (typeof require === 'function')
    ['m3', 'reglages', 'gestes', 'joueur'].forEach(f => require(require('../../briques.js')(f)));
  const DEG = 180 / Math.PI,
    /* the boxers of the exam; those of the lessons (simuler.js) start at 10000 */
    FIRST = 900,
    /* m from the shoulders in guard: lower is the body, higher the head, between nothing is judged */
    LOW = -0.18,
    HIGH = -0.05;
  function Examen({ Simuler, NAME }, depth, net) {
    const { TOUCH, WAIT } = g.REGLAGES.deplacement;
    function one(n, want) {
      const m = Simuler(FIRST + n, depth, 22, want),
        j = g.Joueur(net, { axis: m.axis * DEG }),
        H = [],
        used = new Set(),
        rows = [];
      for (const o of m.obs) {
        j.push(o.t, { ...o, size: [720, 1280] }, o.R);
        H.push(...j.punches());
        for (const p of H)
          if (o.t - p.t <= TOUCH + WAIT[p.kind] || !p.end) p.end = { kind: p.kind, low: !!p.low, to: p.to };
      }
      const P0 = m.pose(1.2),
        guard = (P0[16][1] + P0[17][1]) / 2;
      for (const q of m.seq) {
        const k = NAME[q.move];
        if (!k || q.t > 21) continue;
        const h = 'LR'.indexOf(q.hand),
          p = H.find(p => !p.no && !used.has(p) && p.h === h && p.t > q.t0 - 0.02 && p.t < q.t + 0.3),
          J = m.pose(q.t),
          y = J[20 + h][1] - guard;
        if (p) used.add(p);
        rows.push({
          n,
          want,
          t: q.t,
          h,
          k,
          move: q.move,
          y,
          x: (h ? -1 : 1) * (J[20 + h][0] - (J[16][0] + J[17][0]) / 2),
          place: y < LOW ? 'corps' : y > HIGH ? 'tete' : '',
          view: Math.abs(m.axis * DEG),
          fps: m.fps,
          seen: !!p,
          read: p ? p.end : null,
        });
      }
      return { rows, extra: H.filter(p => !p.no && !used.has(p) && p.t > 2).length, sec: 19 };
    }
    return { one };
  }
  const right = {
    seen: r => r.seen,
    kind: r => r.seen && r.read.kind === r.k,
    place: r => r.seen && r.place && r.read.low === (r.place === 'corps'),
  };
  /* parts of the punches that are seen, well named, at the right place; of the last two, of those seen */
  Examen.sum = rows => {
    const seen = rows.filter(right.seen),
      sure = seen.filter(r => r.place),
      /* a few punches say nothing */
      part = (L, f) => (L.length < 8 ? null : L.filter(f).length / L.length);
    return {
      n: rows.length,
      seen: part(rows, right.seen),
      kind: part(seen, right.kind),
      place: part(sure, right.place),
    };
  };
  Examen.FIRST = FIRST;
  Examen.good = r => right.kind(r) && (!r.place || right.place(r));
  g.Examen = Examen;
  if (typeof module === 'undefined' || !module.exports || typeof window !== 'undefined') return;
  module.exports = Examen;
  if (require.main !== module) return;
  const fs = require('fs'),
    L = __dirname + '/../../../site/',
    z = fs.readFileSync(L + 'model/z0.wasm'),
    sim = require('./simuler.js'),
    E = Examen(
      sim,
      g.Light.unpack(z.buffer.slice(z.byteOffset, z.byteOffset + z.length)),
      JSON.parse(fs.readFileSync(process.argv[3] || L + 'combat/coups.json')),
    ),
    all = [];
  let extra = 0,
    sec = 0;
  for (let n = 0; n < +(process.argv[2] || 100); n++) {
    const r = E.one(n);
    all.push(...r.rows);
    extra += r.extra;
    sec += r.sec;
  }
  const pc = v => (v === null ? '   -' : (100 * v).toFixed(0).padStart(3) + '%'),
    line = (name, L) => {
      const s = Examen.sum(L);
      console.log(
        name.padEnd(22),
        String(s.n).padStart(5),
        ' vus',
        pc(s.seen),
        ' type',
        pc(s.kind),
        ' tête/corps',
        pc(s.place),
      );
    };
  line('tout', all);
  for (const k of 'dcu')
    for (const p of ['tete', 'corps'])
      line(
        { d: 'direct', c: 'crochet', u: 'uppercut' }[k] + ' ' + p,
        all.filter(r => r.k === k && r.place === p),
      );
  for (const m of [...new Set(all.map(r => r.move))].sort())
    line(
      '  ' + m,
      all.filter(r => r.move === m),
    );
  console.log('coups inventés :', ((60 * extra) / sec).toFixed(1), 'par minute');
})(typeof window !== 'undefined' ? window : globalThis);
