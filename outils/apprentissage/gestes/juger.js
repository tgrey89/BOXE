/* node outils/apprentissage/gestes/juger.js releve.json [poids.json] [détail] : sur de vrais combats
   relevés à l'oeil (releve.js), ce que voient le réseau des gestes (lib/lecture/joueur.js) et les règles
   du coach (lib/lecture/eye.js) sur les mêmes lectures : coups vus, bien nommés, en trop ; puis qui a
   raison quand ils ne sont pas d'accord. Un film appris par le réseau le flatte : juger un réseau sur un
   film qu'il n'a pas vu (apprendre.py, « sauf ») */
const fs = require('fs'),
  path = require('path'),
  BRIQUE = require('../../briques.js');
for (const f of ['m3', 'reglages', 'swing', 'scene', 'solve', 'track', 'boxing', 'eye', 'gestes', 'joueur'])
  require(BRIQUE(f));
Eye.NOSE = Solve.KP[0];
const Releve = require('./releve.js'),
  [, , FILE, WEIGHTS, DETAIL] = process.argv,
  W = JSON.parse(fs.readFileSync(WEIGHTS || path.join(__dirname, '../../../site/combat/coups.json'))),
  KIND = { direct: 'd', crochet: 'c', uppercut: 'u' },
  /* s autour de l'instant relevé où un coup lu est le même coup : [avant, après] */
  SAME = { coach: [0.6, 0.6], réseau: [0.55, 0.35], ensemble: [0.6, 0.6] },
  /* taille de l'image quand le carnet ne la dit pas, px */
  PICTURE = [720, 1280],
  sum = {},
  add = (k, n = 1) => (sum[k] = (sum[k] || 0) + n);
for (const film of Releve(FILE)) {
  const c = film.carnet,
    eye = Eye({ height: 1.76 }),
    eyes = Eye({ height: 1.76 }),
    j = Joueur(W, { axis: film.axe }),
    seen = { coach: [], réseau: [], ensemble: [] },
    told = [];
  for (const q of c.reads) {
    if (!q.q || q.q.wait || q.t < film.debut - 3) continue;
    const size = q.q.size || PICTURE;
    /* the eye may change what it is given: it gets its own copy */
    for (const p of eye.push(q.t, JSON.parse(JSON.stringify(q.q)), q.R, size[0], size[1]))
      seen.coach.push({ T: p.t - c.film, h: 'LR'.indexOf(p.hand), k: KIND[p.kind] });
    j.push(q.t, q.q, q.R);
    /* a punch is corrected after it was told: read at the end */
    const now = j.punches();
    told.push(...now);
    for (const p of eyes.push(q.t, JSON.parse(JSON.stringify(q.q)), q.R, size[0], size[1], now))
      seen.ensemble.push({ T: p.t - c.film, h: 'LR'.indexOf(p.hand), k: KIND[p.kind] });
  }
  seen.réseau = told.filter(p => !p.no).map(p => ({ T: p.t - c.film, h: p.h, k: p.kind }));
  const line = [film.nom.padEnd(10)],
    both = film.coups.map(v => ({ v })),
    apart = [];
  for (const who of ['coach', 'réseau', 'ensemble']) {
    const used = new Set(),
      [a, b] = SAME[who];
    let see = 0,
      right = 0,
      sure = 0;
    both.forEach(m => {
      const v = m.v,
        p = seen[who]
          .filter(p => !used.has(p) && p.h === v.h && p.T > v.t - a && p.T < v.t + b)
          .sort((x, y) => Math.abs(x.T - v.t) - Math.abs(y.T - v.t))[0];
      m[who] = p;
      if (!p) return;
      used.add(p);
      see++;
      if (v.q) return;
      sure++;
      if (p.k === v.k) right++;
    });
    const extra = seen[who].filter(p => !used.has(p) && film.plages.some(s => p.T > s[0] && p.T < s[1]));
    line.push(`${who} : vus ${see}/${film.coups.length}, type ${right}/${sure}, en trop ${extra.length}`);
    for (const [k, n] of [
      ['vus', see],
      ['type', right],
      ['sur', sure],
      ['en trop', extra.length],
    ])
      add(who + ' ' + k, n);
  }
  add('coups', film.coups.length);
  for (const { v, coach: a, réseau: b } of both) {
    if (v.q) continue;
    const k =
      !a && !b ? 'aucun' : !a ? 'réseau seul' : !b ? 'coach seul' : a.k === b.k ? 'accord' : 'désaccord';
    add(k);
    const good = (a && b && a.k !== b.k ? [a, b] : [a || b]).filter(p => p && p.k === v.k);
    if (k === 'désaccord') {
      add(
        good[0] === a
          ? 'désaccord, coach juste'
          : good[0] === b
            ? 'désaccord, réseau juste'
            : 'désaccord, aucun',
      );
      apart.push(`${v.t}${'LR'[v.h]}${v.k}${v.b ? 'b' : ''} coach ${a.k} réseau ${b.k}`);
    } else if (k !== 'aucun' && good.length) add(k + ', juste');
  }
  console.log(line.join(' | '));
  if (DETAIL && apart.length) console.log('   ', apart.join(' ; '));
}
console.log(sum);
