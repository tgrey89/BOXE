/* node outils/combat/relire.js boxe_combat_….txt : un combat enregistré, relu : vitesse de lecture, trous,
   coups vus, effets, endurance. Rejoue aussi les lectures avec les réglages actuels de lib/lecture/joueur.js. Les
   instants « film » sont ceux de la vidéo */
const BRIQUE = require('../briques.js');
const fs = require('fs'),
  L = __dirname + '/../../site/lib/';
for (const f of ['m3', 'gestes', 'joueur', 'carnet']) require(BRIQUE(f));
const c = Carnet.open(fs.readFileSync(process.argv[2], 'utf8')),
  T = c.film || 0,
  at = t => (t - T).toFixed(2),
  NAME = { d: 'direct', c: 'crochet', u: 'uppercut' },
  hand = h => (h ? 'droit' : 'gauche'),
  med = M3.median,
  WHAT = { hit: 'touche', block: 'bloqué', miss: 'raté', far: 'trop loin' },
  force = ({ force: f, speed }) => {
    if (!f) return '';
    const feet = f.seen ? Math.round(100 * f.feet) + ' %' : 'non vus';
    return `, force ${f.pow.toFixed(2)} (vitesse ${speed}, rotation ${Math.round(100 * f.turn)} %, pieds ${feet})`;
  };
const r = c.reads,
  gap = r.slice(1).map((q, i) => q.t - r[i].t),
  S = c.notes.filter(n => n[1] === 'fight')[0],
  F = r.filter(q => S && q.t >= S[0]);
console.log(
  `version ${c.app}, niveau ${c.level}, ${r.length} lectures, ${(1 / med(gap)).toFixed(1)}/s, retard ${(1000 * med(r.map(q => q.late))).toFixed(0)} ms, personne non vue ${r.filter(q => !q.q).length}, pieds hors image ${r.filter(q => q.q && q.q.cut).length}`,
);
const holes = gap.map((g, i) => [r[i].t, g]).filter(g => g[1] > 0.35);
if (holes.length)
  console.log('trous de lecture :', holes.map(h => `${at(h[0])} (${h[1].toFixed(2)} s)`).join(', '));
console.log('\nfilm s | fait');
for (const [t, k, d] of c.notes) {
  if (k === 'R' || k === 'image' || k === 'speed') continue;
  const who = d && d.by === 0 ? 'TOI ' : 'lui ';
  console.log(
    at(t).padStart(6),
    k === 'coup'
      ? `${who} ${NAME[d.k] || ''} ${hand(d.h)}${d.body ? ' au corps' : ''} : ${d.dodged ? 'esquivé' : WHAT[d.type]}${force(d)} | vie ${d.hp.join('/')} souffle ${d.wind.join('/')}`
      : `--- ${k} ${d ? JSON.stringify(d) : ''}`,
  );
}
const sp = c.notes.filter(n => n[1] === 'speed').map(n => n[2]);
if (sp.length)
  console.log(
    `\nimages/s : ${med(sp.map(s => s.draw)).toFixed(0)}, lectures/s : ${med(sp.map(s => s.read)).toFixed(0)}, image allégée au plus ${Math.max(...sp.map(s => s.lev)) - 1}`,
  );
/* calibration: what was asked is known */
const cr = c.notes.find(n => n[1] === 'étalonnage');
if (cr)
  console.log(
    'étalonnage : axe',
    cr[2].axis,
    cr[2].rows.map(r => `${NAME[r.k]} ${hand(r.h)} ${r.right}/${r.of} (vus ${r.seen})`).join(', '),
  );
/* the same readings, today's rules */
const j = Joueur(JSON.parse(fs.readFileSync(L + '../combat/coups.json')), {
    axis: (c.notes.find(n => n[1] === 'axe') || [0, 0, 0])[2],
  }),
  H = [];
for (const q of F)
  if (q.q && !q.q.wait) {
    j.push(q.t, q.q, q.R);
    H.push(...j.punches());
  }
console.log(`\nrelu avec les réglages actuels : ${H.length} coups`);
for (const p of H)
  console.log(
    at(p.t).padStart(6),
    NAME[p.kind],
    hand(p.h),
    p.low ? 'bas' : '',
    'force',
    Joueur.force(p).pow.toFixed(2),
  );
