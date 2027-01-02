/* the coach against a simulated boxer who has a given fault: does it speak of that fault, of nothing else,
   and never over itself? node tests/test_session.js */
require('../site/lib/coach/session.js');
let bad = 0,
  seed;
const KNOWN = new Set(Session.phrases()),
  missing = new Set();
/* every sentence must exist in the recordings, whole or in pieces */
const recorded = t => {
  if (KNOWN.has(t)) return true;
  const W = t.split(/(?<=[.!?]) /);
  for (let i = 0; i < W.length;) {
    let k = W.length;
    for (; k > i; k--) if (KNOWN.has(W.slice(i, k).join(' '))) break;
    if (k === i) return false;
    i = k;
  }
  return true;
};
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
function play(name, plan, boxer, check) {
  seed = 11;
  const log = [],
    S = { until: 0, cut: 0 };
  let t = 0;
  const voice = {
      busy: () => t < S.until,
      say(x, o = {}) {
        if (t < S.until && !o.urgent) S.cut++;
        log.push([t, x]);
        if (!recorded(x)) missing.add(x);
        S.until = t + 0.25 + 0.062 * x.length;
      },
    },
    snd = {},
    s = Session(
      { rnd, rounds: 2, work: 60, rest: 15, eyes: true, mode: 'guide', level: 2, side: null, ...plan },
      voice,
      k => {
        snd[k] = (snd[k] || 0) + 1;
      },
    );
  let todo = [],
    lastOrder = '',
    busy = [0, 0],
    marks = {},
    threats = new Set(),
    moves = [];
  const faint = [],
    dodges = [];
  for (; t < 400 && s.phase !== 'end'; t += 0.07) {
    const now = todo.filter(p => p.t + 0.2 <= t);
    todo = todo.filter(p => p.t + 0.2 > t);
    for (const m of moves.filter(m => m.t + 0.2 <= t && !dodges.includes(m))) dodges.push(m);
    for (const p of now) busy['LR'.indexOf(p.hand)] = p.t + 0.45;
    const st = {
        seen: true,
        feet: true,
        low: [-2, -1],
        width: 1.5,
        knee: [28, 30],
        lead: 'L',
        head: [0, 0],
        out: [4, 4],
        lean: [22, 24],
        faint,
        dodges,
        ...(boxer.state ? boxer.state(t, s.phase) : {}),
        busy: busy.map(b => t < b),
      },
      v = s.tick(t, now, boxer.gone && boxer.gone(t, s.phase) ? null : st);
    if (v.guide && v.guide.hot) threats.add(v.guide.key);
    if (v.mark) marks[v.mark.id] = v.mark.ok;
    if (v.order && v.order !== lastOrder) {
      const F = ['direct avant', 'direct arrière'],
        w = v.order
          .toLowerCase()
          .split(', ')
          .flatMap(x => (x.startsWith('double ') ? [x.slice(7), x.slice(7)] : x === 'une-deux' ? F : [x])),
        start = t + 0.25 + 0.062 * v.order.length + 0.25;
      (boxer.hits ? boxer.hits(w) : w).forEach((h, i) => {
        if (/^(esquive|rotative) /.test(h)) {
          const d = {
              t: start + 0.3 * i,
              side: /gauche/.test(h) ? 'L' : 'R',
              out: 18,
              dip: /rotative/.test(h) ? 18 : 4,
            },
            q = boxer.dodge ? boxer.dodge(d) : d;
          if (q) moves.push(q);
          return;
        }
        const kind = (h.match(/crochet|uppercut/) || ['direct'])[0];
        todo.push({
          t: start + 0.3 * i,
          hand: /avant/.test(h) === (v.lead === 'L') ? 'L' : 'R',
          kind,
          body: boxer.high ? false : /corps/.test(h),
          el: kind === 'direct' ? 158 : 95,
          rise: kind === 'uppercut' ? 70 : 15,
          lift: 0,
          go: v.lead === 'L' ? [-2, 15] : [-15, 2],
          drop: 0,
          back: 0.25,
          turn: 30,
          ...(boxer.punch || {}),
        });
      });
    }
    lastOrder = v.order;
  }
  const r = s.report();
  r.green = Object.values(marks).filter(Boolean).length;
  r.red = Object.values(marks).length - r.green;
  r.threats = threats.size;
  const said = x => log.filter(l => x.test(l[1])).length,
    ok = check(r, said, snd, log) && S.cut === 0 && s.phase === 'end';
  bad += !ok;
  console.log(
    ok ? 'ok  ' : 'FAUX',
    name.padEnd(30),
    `ordres ${r.done}/${r.asked}, verts ${r.green}, rouges ${r.red}, coups ${r.punches}, garde ${r.guard} %, défauts ${r.faults.map(f => f.k + ' ' + f.count).join(', ') || 'aucun'}, phrases ${log.length}, coupées ${S.cut}`,
  );
  return log;
}
const PROB = {},
  none = r => r.faults.length === 0;
const L = play(
  'boxeur parfait',
  {},
  {},
  (r, said, snd) =>
    none(r) &&
    r.done === r.asked &&
    r.asked > 25 &&
    r.green >= r.asked - 1 &&
    r.red === 0 &&
    snd.ok === r.green &&
    r.guard === 100 &&
    snd.bell === 2,
);
play(
  'main droite basse',
  {},
  { state: () => ({ low: [-2, 18] }) },
  r => r.faults[0].k === 'guard_R' && r.faults.length === 1 && r.guard < 60,
);
play(
  'se corrige quand on le dit',
  {},
  { state: t => ({ low: [t % 20 < 3 ? 20 : -2, 0] }) },
  (r, said) => r.faults.every(f => f.k === 'guard_L') && said(/Voilà|mieux|garde ça/) > 0,
);
play(
  'pieds serrés',
  {},
  { state: (t, p) => ({ width: p === 'round' ? 0.8 : 1.4 }) },
  r => r.faults.length === 1 && r.faults[0].k === 'narrow',
);
play(
  'jambes tendues',
  {},
  { state: () => ({ knee: [5, 7] }) },
  r => r.faults.length === 1 && r.faults[0].k === 'knees',
);
play(
  'autre main qui tombe',
  {},
  { punch: { drop: 22 } },
  r => r.faults.every(f => /^drop/.test(f.k)) && r.faults.length > 0,
);
play('retour lent', {}, { punch: { back: 0.8 } }, r => r.faults.length === 1 && r.faults[0].k === 'slow');
play(
  'oublie la dernière frappe',
  { level: 2 },
  { hits: w => w.slice(0, -1) },
  (r, said, snd) =>
    none(r) && r.done === 0 && r.green === 0 && r.red > 15 && snd.ko === r.red && said(/On la refait/) > 5,
);
play(
  'bras pas tendu',
  { level: 1 },
  { punch: { el: 105 } },
  (r, said) =>
    r.faults.length === 1 &&
    r.faults[0].k === 'short' &&
    r.red === 0 &&
    said(/Allonge bien|bout de ton coup|à travers la cible/) > 3,
);
play(
  'crochets bras tendu',
  { level: 3 },
  { punch: { el: 162 } },
  r => r.faults[0].k === 'hook' && r.faults.every(f => /hook|upper/.test(f.k)),
);
play(
  'coude écarté',
  {},
  { state: () => ({ out: [5, 18], lean: [24, 58] }) },
  r => r.faults.length === 1 && r.faults[0].k === 'elbow_R' && r.elbows < 60,
);
play(
  'débutant : coups expliqués',
  { level: 1 },
  {},
  (r, said) => none(r) && said(/^Le direct avant/) === 1 && said(/^Prends ton temps/) === 1 && r.red === 0,
);
play(
  'débutant qui connaît',
  { level: 1, known: true },
  {},
  (r, said) => none(r) && said(/^Le direct avant/) === 0,
);
play(
  'rappel des épaules',
  { focus: 'guard', work: 120 },
  {},
  (r, said) => none(r) && said(/épaules|Épaules|relâché/) >= 4 && said(/épaules|Épaules|relâché/) <= 10,
);
play('coude un peu écarté, souple', { strict: 1 }, { state: () => ({ out: [5, 13], lean: [24, 41] }) }, none);
play(
  'coude un peu écarté, strict',
  { strict: 3 },
  { state: () => ({ out: [5, 13], lean: [24, 41] }) },
  r => r.faults.length === 1 && r.faults[0].k === 'elbow_R',
);
play(
  'main un peu basse, strict',
  { strict: 3 },
  { state: () => ({ low: [-2, 11] }) },
  r => r.faults.length === 1 && r.faults[0].k === 'guard_R',
);
play(
  'garde classique seule',
  { focus: 'guard' },
  { state: () => ({ low: [18, 0], width: 0.8, knee: [4, 5] }) },
  (r, said) => r.faults.length === 1 && r.faults[0].k === 'guard_L' && said(/Garde classique/) === 1,
);
play(
  'appuis seuls',
  { focus: 'feet' },
  { state: (t, p) => ({ low: [18, 0], width: p === 'round' ? 0.8 : 1.4 }) },
  r => r.faults.length === 1 && r.faults[0].k === 'narrow' && r.guard < 60,
);
play(
  'programme : l’objectif suit le défaut',
  { focus: 'pro', rounds: 3 },
  { state: (t, p) => ({ width: p === 'round' ? 0.8 : 1.4 }) },
  (r, said) =>
    r.rounds[0].aim === null &&
    r.rounds[1].aim === 'feet' &&
    r.rounds[2].aim === 'feet' &&
    said(/Objectif du round : les appuis/) === 2 &&
    said(/même objectif/) === 1,
);
play(
  'programme : reprend la dernière fois',
  { focus: 'pro', first: 'guard', rounds: 2 },
  {},
  (r, said) =>
    none(r) && r.rounds[0].aim === 'guard' && r.rounds[1].aim === null && said(/dernière fois/) === 1,
);
play(
  'programme : le défaut disparaît',
  { focus: 'pro', rounds: 3 },
  { state: (t, p) => ({ width: p === 'round' && (t < 90 || (t < 175 && t % 30 < 5)) ? 0.8 : 1.4 }) },
  (r, said) => r.faults.length === 1 && said(/mieux qu’au round/) <= 1,
);
play('ne frappe pas', {}, { hits: () => [] }, (r, said) => r.done === 0 && said(/ne vois pas tes coups/) > 0);
play(
  'sort de l’image',
  {},
  { gone: (t, p) => p === 'round' && t % 40 > 32 },
  (r, said) => said(/Reviens dans l’image/) > 0,
);
play(
  'mains invisibles',
  {},
  { state: () => ({ low: [null, null], width: null, knee: [null, null] }) },
  r => none(r) && r.guard === null,
);
play('gaucher', {}, { state: () => ({ lead: 'R' }) }, r => r.lead === 'R' && r.R > r.L && none(r));
play(
  'sans transfert de poids',
  { level: 2 },
  { punch: { go: [0, 1] } },
  (r, said) => r.faults.length === 1 && r.faults[0].k === 'weight' && said(/poids/) > 0,
);
play(
  'gaucher sans transfert',
  { level: 2 },
  { state: () => ({ lead: 'R' }), punch: { go: [-1, 0] } },
  r => r.faults.length === 1 && r.faults[0].k === 'weight',
);
play(
  'poids derrière',
  {},
  { state: () => ({ load: 0.03 }) },
  r => r.faults.length === 1 && r.faults[0].k === 'load',
);
play(
  'coude bas sur le crochet',
  { level: 3 },
  { punch: { lift: -25 } },
  r => r.faults.length === 1 && r.faults[0].k === 'flat',
);
play(
  'uppercut à plat',
  { level: 3 },
  { punch: { rise: 0 } },
  r => r.faults.length === 1 && r.faults[0].k === 'upper',
);
play('expert parfait', { level: 3 }, {}, r => none(r) && r.done > 0.9 * r.asked && r.red === 0);
const D = { dodge: true, rounds: 2, work: 120 },
  sided = d => ({ ...d, side: d.side === 'L' ? 'R' : 'L' });
for (const level of [1, 2, 3])
  play(
    'esquives justes, niveau ' + level,
    { ...D, level },
    {},
    (r, said) =>
      none(r) &&
      r.attacks > 5 &&
      r.evaded === r.attacks &&
      r.red === 0 &&
      r.threats >= r.attacks - 1 &&
      said(/comme le mannequin/) === 1 &&
      said(/passe sous le rouge/) === (level < 3 ? 1 : 0),
  );
play(
  'esquives, gaucher',
  D,
  { state: () => ({ lead: 'R' }) },
  r => none(r) && r.attacks > 5 && r.evaded === r.attacks && r.red === 0,
);
play(
  'n’esquive pas',
  D,
  { dodge: () => null },
  (r, said) =>
    none(r) &&
    r.evaded === 0 &&
    r.red > 5 &&
    said(/pas vu l’esquive/) > 2 &&
    said(/vois pas tes coups|manque la/) === 0,
);
play(
  'esquive du mauvais côté',
  { ...D, level: 1 },
  { dodge: sided },
  (r, said) => none(r) && r.evaded === 0 && said(/autre côté/) > 2,
);
play(
  'esquive trop petite',
  { ...D, level: 1 },
  { dodge: d => ({ ...d, out: 10 }) },
  (r, said) =>
    r.faults.length === 1 &&
    r.faults[0].k === 'slip' &&
    r.evaded === 0 &&
    said(/franchement|Plus grande/) > 2,
);
play(
  'rotative sans descendre',
  { ...D, level: 1 },
  { dodge: d => ({ ...d, dip: 3 }) },
  (r, said) =>
    r.faults.length === 1 &&
    r.faults[0].k === 'under' &&
    said(/passe dessous/) > 0 &&
    r.evaded > 0 &&
    r.evaded < r.attacks,
);
play(
  'téléphone lent, esquives',
  D,
  { dodge: () => null, state: () => ({ slow: true }) },
  (r, said) => none(r) && r.red === 0 && said(/pas vu l’esquive/) === 0,
);
play(
  'esquives sans caméra',
  { ...D, eyes: false },
  {},
  (r, said) => none(r) && said(/pas vu/) === 0 && r.threats > 2,
);
play(
  'téléphone lent',
  {},
  { hits: () => [], state: () => ({ slow: true }) },
  (r, said) =>
    none(r) &&
    r.red === 0 &&
    said(/suit lentement/) === 1 &&
    said(/pas vu|ne vois pas|on frappe|rythme/) === 0,
);
play(
  'téléphone lent, bilan honnête',
  {},
  { hits: () => [], state: () => ({ slow: true }) },
  r => r.skip > 5 && r.skip + r.done === r.asked && !r.about,
);
play(
  'coups probables comptés',
  { mode: 'libre' },
  {
    state: (t, p) => ({
      rough: true,
      faint:
        p === 'round'
          ? [(PROB[Math.floor(t)] = PROB[Math.floor(t)] || { t: Math.floor(t) - 1, hand: 'L' })]
          : [],
    }),
  },
  r => r.about && r.L > 80 && r.L <= 122 && r.R === 0,
);
play(
  'sans caméra',
  { eyes: false },
  {},
  (r, said) => none(r) && said(/vu|garde haute/i) === 0 && r.asked > 20,
);
play(
  'libre',
  { mode: 'libre' },
  {},
  (r, said) => none(r) && r.asked === 0 && said(/Allez|rythme|travaille/) > 3,
);
play(
  'pieds coupés, place au-dessus',
  {},
  { state: t => ({ feet: t > 12, tilt: t <= 12 }) },
  (r, said) => none(r) && said(/^Incline le téléphone/) > 0 && said(/Recule/) === 0,
);
play(
  'trop sombre : le dit, puis commence',
  {},
  { state: () => ({ dark: true }) },
  (r, said) => none(r) && said(/trop sombre/) > 0 && said(/trop sombre/) < 4 && r.asked > 20,
);
/* the styles of the coach */
for (const style of Object.keys(Session.STYLES))
  for (const level of [1, 2, 3])
    play(
      `style ${style}, niveau ${level}`,
      { style, level, dodge: true, work: 120 },
      {},
      (r, said) =>
        none(r) &&
        r.red === 0 &&
        r.done === r.asked &&
        said(/^(Style|C’est le round numéro 1.*Style)/) === (style === 'classique' ? 0 : 1),
    );
/* each guard has its own limits, measured on a real boxer: front hand 29 to 38 cm under the chin */
const shell = (front, rear = -8) => ({ low: [front, rear], lean: [88, 4] });
for (const level of [1, 3])
  play(
    `contre, avant-bras au ventre, niveau ${level}`,
    { style: 'contre', level, dodge: true, work: 120 },
    { state: () => shell(35), punch: { drop: 35, back: 1 } },
    (r, said) =>
      r.faults.every(f => /^(drop_R|slow)$/.test(f.k)) &&
      said(/gauche (haute|reste)|main avant plus vite|Ramène la main avant/) === 0 &&
      r.guard === 100,
  );
play(
  'contre, pieds trompeurs : main avant lue aux mains',
  { style: 'contre' },
  { state: () => ({ ...shell(35), lead: 'R' }) },
  (r, said) => none(r) && said(/Main avant : la gauche/) === 1,
);
play(
  'contre, main avant qui pend',
  { style: 'contre' },
  { state: () => shell(70) },
  r => r.faults.length === 1 && r.faults[0].k === 'shell',
);
play(
  'contre, main arrière basse',
  { style: 'contre', side: 'L' },
  { state: () => shell(35, 20) },
  r => r.faults.length === 1 && r.faults[0].k === 'guard_R',
);
play(
  'classique, avant-bras au ventre',
  {},
  { state: () => shell(35) },
  r => r.faults.length === 1 && r.faults[0].k === 'guard_L',
);
play(
  'peek-a-boo, poings un peu bas',
  { style: 'peekaboo' },
  { state: () => ({ low: [11, -5] }) },
  r => r.faults.length === 1 && r.faults[0].k === 'guard_L',
);
play(
  'au corps, mais vise la tête',
  { style: 'pression', work: 120 },
  { high: true },
  (r, said) =>
    r.faults.length === 1 && r.faults[0].k === 'body' && r.red === 0 && said(/Plus bas, au corps/) > 0,
);
{
  const S = Session.STYLES,
    books = [Session.DODGE, ...Object.values(S).map(s => s.DODGE || {})],
    alone = books.flatMap(b => Object.values(b).flat()).filter(c => /[efrt]$/.test(c)),
    words = Session.spell('abCd', 'L').said === Session.spell('abCd', 'R').said,
    ok = !alone.length && words;
  bad += !ok;
  console.log(
    ok ? 'ok  ' : 'FAUX',
    'une esquive finit par un coup ; mêmes mots pour un gaucher',
    alone.join(' '),
  );
}
if (process.argv[2]) console.log(L.map(l => l[0].toFixed(1) + '  ' + l[1]).join('\n'));
{
  const V = JSON.parse(require('fs').readFileSync(__dirname + '/../site/voice/coach.json', 'utf8')),
    no = [...KNOWN].filter(p => !V[p]);
  if (no.length) {
    bad++;
    console.log('FAUX  jamais enregistrées :', no);
  } else console.log('ok   chaque phrase a son enregistrement');
}
if (missing.size) {
  bad++;
  console.log('FAUX  phrases sans enregistrement :', [...missing]);
} else console.log('ok   toutes les phrases dites sont dans la liste à enregistrer (' + KNOWN.size + ')');
process.exit(bad);
