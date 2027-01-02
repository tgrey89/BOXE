/* node outils/combat/niveaux.js [combats] [style] : chaque niveau d'adversaire contre des boxeurs simulés,
   2 minutes, lus par le même chemin que la caméra. Ils frappent, gardent et esquivent sans regarder
   l'autre : une vraie personne qui réagit fait mieux */
const BRIQUE = require('../briques.js');
const fs = require('fs'),
  S = __dirname + '/../../site/',
  { Simuler } = require('../apprentissage/gestes/simuler.js');
for (const f of ['souffle', 'adversaire', 'combat', 'gestes', 'joueur']) require(BRIQUE(f));
(0, eval)(fs.readFileSync(S + 'lib/commun/body.js', 'utf8').replace('var BODY', 'globalThis.BODY'));
const cut = f => {
    const b = fs.readFileSync(f);
    return b.buffer.slice(b.byteOffset, b.byteOffset + b.length);
  },
  W = Light.unpack(cut(S + 'model/z0.wasm')),
  meta = JSON.parse(fs.readFileSync(S + 'combat/clips.json')),
  X = Combat.unpack(cut(S + 'combat/clips.bin'), 21),
  N = JSON.parse(fs.readFileSync(S + 'combat/coups.json')),
  n = +(process.argv[2] || 8),
  style = process.argv[3],
  P = Array.from({ length: n }, (_, g) => Simuler(3000 + g, W, 124)),
  med = M3.median;
Combat.LEVELS.forEach((_, level) => {
  const R = P.map((m, g) => {
      let s = g * 31 + 7;
      const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647,
        j = Joueur(N),
        C = Combat(BODY.male, meta, X, rnd, { human: j, level, style }),
        k = {
          far: 0,
          near: 0,
          body: 0,
          open: 0,
          back: 0,
          mine: 0,
          hit: 0,
          got: 0,
          seen: 0,
          stop: 0,
          tired: 0,
        };
      let i = 0,
        t = 1;
      for (; t < 121 && C.F[0].hp > 0 && C.F[1].hp > 0; t += 1 / 60) {
        while (i < m.obs.length && m.obs[i].t + 0.12 < t) {
          j.push(m.obs[i].t, m.obs[i], m.obs[i].R);
          i++;
        }
        if (t < 3) {
          j.punches();
          continue;
        }
        for (const e of C.step(1 / 60)) {
          if (e.by === 0 && e.type !== 'tired' && e.type !== 'back') {
            k.mine++;
            k.last = t;
            if (e.open) k.open++;
            if (e.type === 'hit') k.hit++;
          }
          if (e.by === 1 && /hit|block|miss/.test(e.type)) {
            k.seen++;
            if (e.body) k.body++;
            if (t - k.last < 0.9) k.back++;
            if (e.type === 'hit') k.got++;
          }
        }
        k.far += C.dist();
        k.near++;
        if (C.F[1].wind.dazed) k.tired += 1 / 60;
      }
      return { ...k, t, a: C.F[0].hp, b: C.F[1].hp };
    }),
    q = f => med(R.map(f));
  console.log(
    `${style || 'complet'} niveau ${level} : gagnés ${R.filter(r => r.a > r.b).length}/${n}, K.-O. ${R.filter(r => r.b <= 0).length}, perdus par K.-O. ${R.filter(r => r.a <= 0).length} | durée ${q(r => r.t - 3).toFixed(0)} s, vie ${q(r => r.a).toFixed(0)} contre ${q(r => r.b).toFixed(0)} | tes coups ${q(r => r.mine)}, touchent ${(100 * q(r => r.hit / Math.max(1, r.mine))).toFixed(0)} % | les siens ${q(r => r.seen)}, touchent ${(100 * q(r => r.got / Math.max(1, r.seen))).toFixed(0)} % | il est à bout ${q(r => r.tired).toFixed(0)} s | distance ${q(r => r.far / r.near).toFixed(2)} m, au corps ${(100 * q(r => r.body / Math.max(1, r.seen))).toFixed(0)} %, juste après toi ${(100 * q(r => r.back / Math.max(1, r.seen))).toFixed(0)} %, coups dans l'ouverture ${q(r => r.open)}`,
  );
});
