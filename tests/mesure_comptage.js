/* node tests/mesure_comptage.js : total of punches said at the end of a round, on the real video (34
   thrown), when the phone is slow */
const BRIQUE = require('../outils/briques.js');
const fs = require('fs');
for (const f of ['m3', 'swing', 'scene', 'solve', 'track', 'boxing', 'eye', 'session']) require(BRIQUE(f));
Eye.NOSE = Solve.KP[0];
const i = JSON.parse(fs.readFileSync(__dirname + '/../donnees/shadow.json')),
  R = Scene.camera(i.tilt, i.roll),
  D = i.obs.length / 30,
  mean = a => a.reduce((x, y) => x + y, 0) / a.length;
let bad = 0;
for (const fps of [30, 15, 10, 8, 6, 5]) {
  const N = [],
    O = [];
  for (let rep = 0; rep < 6; rep++) {
    const e = Eye({ height: 1.76 }),
      s = Session(
        { mode: 'libre', level: 1, rounds: 1, work: 60, rest: 10, eyes: true, rnd: () => 0.5 },
        { say() {}, busy: () => false },
        () => {},
      ),
      ready = {
        seen: true,
        feet: true,
        low: [-2, -2],
        width: 1.5,
        knee: [28, 30],
        out: [10, 10],
        lead: 'L',
        busy: [false, false],
        faint: [],
      };
    let t = 0,
      v;
    while ((v = s.tick(t, [], ready)).phase !== 'round') t += 0.05;
    const t0 = t + 0.1;
    let sure = 0;
    for (let q = rep / fps / 6; q < D - 0.01; q += 1 / fps) {
      const h = e.push(t0 + q, i.obs[Math.min(i.obs.length - 1, Math.round(q * 30))], R, i.W, i.H),
        st = e.state();
      st.slow = fps < 9;
      st.rough = fps < 12;
      sure += h.length;
      v = s.tick(t0 + q, h, st);
    }
    for (let k = 1; k < 12; k++)
      v = s.tick(t0 + D + k * 0.1, [], { ...e.state(), slow: fps < 9, rough: fps < 12 });
    N.push(v.punches);
    O.push(sure);
  }
  const n = mean(N);
  if (fps >= 6 && (n < 25 || n > 38)) bad++;
  console.log(
    fps +
      ' i/s : ' +
      n.toFixed(1) +
      ' coups comptés pour 34 donnés (sans les coups probables : ' +
      mean(O).toFixed(1) +
      ')',
  );
}
process.exit(bad ? 1 : 0);
