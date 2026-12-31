/* node outils/apprentissage/gestes/vrais.js releve.json dossier : les vrais coups du relevé (releve.js)
   deviennent des exemples pour apprendre.py -> dossier/x_<nom>.f32, y_<nom>.f32, comme ceux de simuler.js.
   Une ligne par lecture et par bras : le coup qui part (0 rien, 1 direct, 2 crochet, 3 uppercut) et son
   poids. Chaque film est lu deux fois : toutes les lectures, puis une sur deux (téléphone lent) */
const fs = require('fs'),
  BRIQUE = require('../../briques.js');
for (const f of ['m3', 'reglages', 'gestes', 'joueur']) require(BRIQUE(f));
const Releve = require('./releve.js'),
  [, , FILE, OUT] = process.argv,
  KINDS = 'dcu',
  /* s autour de l'instant relevé : où chercher le bout du coup, où la ligne est « un coup », et où elle
     n'est ni l'un ni l'autre (laissée de côté) */
  SEEK = [0.45, 0.3],
  HIT = [0.13, 0.09],
  NEAR = [0.7, 0.55];
fs.mkdirSync(OUT, { recursive: true });
for (const film of Releve(FILE)) {
  const c = film.carnet,
    X = [],
    Y = [];
  let hits = 0;
  for (const step of [1, 2]) {
    const j = Joueur(null, { axis: film.axe }),
      look = Joueur.Look(),
      mem = Gestes.Memory(),
      Q = [];
    for (const q of c.reads.filter((_, i) => i % step === 0)) {
      if (!q.q || q.q.wait || q.t < film.debut - 3) continue;
      const s = look(q.t, q.q, q.R, j.axis() / (180 / Math.PI)),
        f = mem.push(q.t, s.arms, s.body),
        o = j.push(q.t, q.q, q.R);
      j.punches();
      Q.push({ T: q.t - c.film, f, v: o.arm.map(a => a.v) });
    }
    for (const h of [0, 1]) {
      /* the punch ends where the fist is the farthest from its usual place */
      const P = film.coups
        .filter(v => v.h === h)
        .map(v => {
          const G = Q.filter(q => Math.abs(q.T - v.t) < 2),
            rest = [0, 1, 2].map(i => M3.median(G.map(q => q.v[h][i])));
          let best = null,
            far = -1;
          for (const q of Q.filter(q => q.T > v.t - SEEK[0] && q.T < v.t + SEEK[1])) {
            const d = M3.len(M3.sub(q.v[h], rest));
            if (d > far) {
              far = d;
              best = q;
            }
          }
          return { ...v, p: best ? best.T : v.t };
        });
      for (const q of Q) {
        if (!q.f[h] || !film.plages.some(s => q.T > s[0] && q.T < s[1])) continue;
        const hit = P.find(v => v.p - q.T < HIT[0] && q.T < v.p + HIT[1]);
        if (hit ? hit.q : P.some(v => q.T > v.t - NEAR[0] && q.T < v.t + NEAR[1])) continue;
        X.push(...q.f[h]);
        Y.push(hit ? KINDS.indexOf(hit.k) + 1 : 0, 1);
        if (hit) hits++;
      }
    }
  }
  for (const [n, A] of [
    ['x_', X],
    ['y_', Y],
  ])
    fs.writeFileSync(`${OUT}/${n}${film.nom}.f32`, Buffer.from(Float32Array.from(A).buffer));
  console.log(film.nom, film.coups.length, 'coups,', Y.length / 2, 'lignes dont', hits, 'de coup');
}
