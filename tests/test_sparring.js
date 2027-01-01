/* the guided sparring without a browser: the lesson alone, then in the ring with the real engine and a
   simulated pupil. node tests/test_sparring.js */
const BRIQUE = require('../outils/briques.js');
const fs = require('fs'),
  S = __dirname + '/../site/';
for (const f of ['m3', 'souffle', 'adversaire', 'combat', 'gestes', 'joueur', 'meneur', 'sparring'])
  require(BRIQUE(f));
(0, eval)(fs.readFileSync(S + 'lib/commun/body.js', 'utf8').replace('var BODY', 'globalThis.BODY'));
let bad = 0;
const ok = (n, x, d = '') => {
  bad += !x;
  console.log(x ? 'ok  ' : 'FAUX', n, d);
};
const M = M3,
  said = JSON.parse(fs.readFileSync(S + 'voice/coach.json')),
  { WORK, REST, ROUNDS, BLOWS } = REGLAGES.sparring,
  WHOLE = ROUNDS * WORK + (ROUNDS - 1) * REST,
  seed = s => () => (s = (s * 16807) % 2147483647) / 2147483647,
  under = d => (d.kind === 'c' ? 'dessous' : d.side);

/* the lesson alone. how: { deaf: does nothing, dodge(foe): the side he really goes to } */
function lesson({ level = 1, lead = 'L', g = 7, deaf = false, dodge = under } = {}) {
  const P = Sparring({ level, lead, rnd: seed(g * 7919921) }),
    L = [],
    foe = [];
  let quiet = 0,
    struck = 0,
    due = null,
    t = 0;
  for (; t < WHOLE + 60; t += 0.05) {
    const r = P.tick(t, { busy: t < quiet, dazed: false });
    if (r.say) {
      L.push(r.say);
      quiet = t + (said[r.say] ? said[r.say][2] : 1.5);
    }
    if (r.foe) {
      foe.push(r.foe);
      due = { t: t + 0.9, foe: r.foe };
    }
    const w = P.wanted;
    if (w && !w.dodge && !deaf && t > quiet && t - struck > 0.4) {
      struck = t;
      P.saw(t, { by: 0, type: 'hit', h: w.hand === 'R' ? 1 : 0, k: w.kind });
    }
    if (due && t > due.t) {
      const e = deaf ? { type: 'hit' } : { type: 'miss', dodged: true, side: dodge(due.foe) };
      due = null;
      P.saw(t, { by: 1, ...e });
    }
    if (r.phase === 'end') break;
  }
  return { L, foe, t, r: P.result() };
}
{
  const a = lesson();
  ok(
    'trois rounds puis la fin',
    a.L.filter(x => /round numéro/.test(x)).length === ROUNDS && a.t < WHOLE + 5,
  );
  ok('tout fait : tout est réussi', a.r.done === a.r.asked && a.r.asked > 40, `${a.r.done} sur ${a.r.asked}`);
  ok('un coup de l’autre par esquive demandée', a.foe.length > 5 && a.foe.length === a.r.dodges);
  const other = lesson({ dodge: f => (f.side === 'gauche' ? 'droite' : 'gauche') }).L;
  ok('esquive de l’autre côté : dit', other.includes(Sparring.SAY.side));
  const back = lesson({ dodge: () => 'recul' }).L;
  ok('esquivé autrement : pas « je n’ai pas vu »', !back.includes(Sparring.SAY.nododge));
  const none = lesson({ deaf: true });
  ok(
    'rien vu : « je n’ai pas vu », ni félicitation ni reproche',
    none.L.some(x => /pas vu/.test(x)) && !none.L.some(x => /Oui|Bien !|Parfait|Pas tout/.test(x)),
  );
  let run = 0,
    top = 0,
    was = '';
  for (const x of none.L.filter(x => !/vu|round/.test(x))) {
    run = x === was ? run + 1 : 1;
    was = x;
    top = Math.max(top, run);
  }
  ok('une consigne ratée est redemandée une seule fois', top <= 2, top);
  const all = [1, 2, 3].flatMap(level =>
    ['L', 'R'].flatMap(lead => [1, 2, 3].flatMap(g => lesson({ level, lead, g }).L)),
  );
  const lost = [...new Set([...all, ...Sparring.phrases()])].filter(x => !said[x]);
  ok('toutes les phrases sont enregistrées, droitier et gaucher', !lost.length, lost.join(' | '));
}

/* in the ring, as arene.js does: his punches are given to the engine, his dodges are read on his body */
const b = fs.readFileSync(S + 'combat/clips.bin'),
  meta = JSON.parse(fs.readFileSync(S + 'combat/clips.json')),
  X = Combat.unpack(b.buffer.slice(b.byteOffset, b.byteOffset + b.length), BODY.male.bones.length),
  { boxer } = require('./boxeur.js')(720, 1280, 260),
  R = [1, 0, 0, 0, 1, 0, 0, 0, 1];
{
  const orders = [],
    rnd = Math.random;
  Math.random = seed(5 * 104729);
  const lead = Meneur.Sparring({ level: 1, front: 'L' }),
    j = Joueur(),
    real = j.punches,
    C = Combat(BODY.male, meta, X, seed(3 * 7919921), { human: j, calm: true, level: 1, ...lead.blows });
  let shotAt = 0,
    shot = null,
    away = null,
    quiet = 0,
    n = 0,
    low = 100,
    rest = 0,
    end = null;
  j.punches = () => {
    real();
    const q = shot;
    shot = null;
    return q ? [q] : [];
  };
  const came = [];
  let todo = [];
  for (let t = 0; t < WHOLE + 5 && !end; t += 1 / 60) {
    const r = lead.tick(t, { busy: t < quiet, me: C.F[0].wind, him: C.F[1].wind, low: false });
    if (r.say) {
      quiet = t + said[r.say][2];
      if (r.text && r.text !== 'Repos') {
        orders.push(r.say);
        const code = [...Session.BOOK[2], ...Session.DODGE[2]].find(
            c => Session.spell(c, 'L', true).said === r.say,
          ),
          w = code && Session.spell(code, 'L', true);
        todo = w ? w.kinds.map((k, i) => ({ k: k[0], h: w.hands[i].slice(-1) === 'R' ? 1 : 0 })) : [];
        shotAt = quiet + 0.2;
      }
    }
    if (r.fresh) for (const f of C.F) f.hp = 100;
    if (r.foe) {
      C.strikeNow(1, 'tete', r.foe);
      away = { t, ...r.foe };
      todo.shift();
    }
    C.calm(lead.calm);
    if (lead.resting) rest += 1 / 60;
    /* his next punch, unless a dodge comes first or is under way */
    const next = todo[0];
    if (next && !/[sr]/.test(next.k) && t > shotAt && (!away || t > away.t + 1.3)) {
      todo.shift();
      shotAt = t + 0.6;
      shot = { t, h: next.h, kind: next.k, wide: 1.3, rot: 40, speed: 4, d2: [0, 0, 1], low: false };
    }
    if (n++ % 6 === 0) {
      const u = away ? t - away.t - 0.25 : 9,
        k = u < 0 || u > 1 ? 0 : Math.min(1, u / 0.2, (1 - u) / 0.2),
        a = { gauche: 0.2, droite: -0.2 };
      j.push(t, boxer(k && away.kind === 'c' ? { down: 0.22 * k } : k ? { dx: a[away.side] * k } : {}), R);
    }
    for (const e of C.step(1 / 60)) {
      lead.saw(t, e, C.F[0].wind);
      if (e.by === 1 && lead.calm && away && !away.in && /hit|block|miss/.test(e.type)) {
        away.in = true;
        came.push({ dt: t - away.t, right: e.k === away.kind && e.h === away.hand });
      }
    }
    low = Math.min(low, C.F[0].hp, C.F[1].hp);
    if (r.done) end = lead.end({ left: false });
  }
  Math.random = rnd;
  const [, done, asked] = end ? end.text.match(/^(\d+) consignes? réussies? sur (\d+)/) : [0, 0, 1];
  ok('dans le ring : la séance va au bout', end && end.title === 'Sparring terminé', end && end.text);
  ok('dans le ring : ce qui est fait est vu', done > 0.85 * asked, `${done} sur ${asked}`);
  ok(
    'le coup à esquiver est le bon, neuf fois sur dix',
    came.length > 10 && came.filter(c => c.right).length >= 0.9 * came.length,
    `${came.filter(c => c.right).length} sur ${came.length}`,
  );
  ok(
    'il laisse le temps de l’esquiver, sans traîner',
    came.every(c => c.dt > 0.55 && c.dt < 1.2),
    came.length && [Math.min, Math.max].map(f => f(...came.map(c => c.dt)).toFixed(2)).join(' à ') + ' s',
  );
  ok('personne ne tombe', low >= BLOWS.floor && C.F.every(f => !f.fall), low.toFixed(0) + ' au plus bas');
  ok('repos entre les rounds', Math.abs(rest - REST * (ROUNDS - 1)) < 1, rest.toFixed(0) + ' s');
}
/* the words: at the quick levels every punch has its kind and its hand (sparring filmed on 31/12/2026:
   « Crochet, droite » was done as a right hook) */
{
  require(S + 'lib/coach/session.js');
  const { BOOK, DODGE, spell } = Session,
    odd = [];
  for (const lv of [2, 3])
    for (const code of [...BOOK[lv], ...DODGE[lv]])
      for (const lead of ['L', 'R'])
        for (const p of spell(code, lead, true).parts)
          if (
            !/^une-deux$|^double direct (avant|arrière)$|^(esquive|rotative) (gauche|droite)$/.test(p.text)
          ) {
            const end = / (avant|arrière)( au corps)?$/;
            if (!/^(direct|crochet|uppercut) /.test(p.text) || !end.test(p.text) || !end.test(p.say))
              odd.push(p.say || p.text);
          }
  ok('consignes rapides : chaque coup a son nom et sa main', !odd.length, [...new Set(odd)].join(' | '));
  ok(
    'consignes rapides : les mots attendus',
    spell('Ab', 'L', true).said === 'Crochet avant, direct arrière' &&
      spell('aba', 'L', true).said === 'Une-deux, direct avant' &&
      spell('ab', 'L', false).said === 'Direct avant, direct arrière',
  );
}
/* a hook read as an uppercut is not blamed, a straight instead of a hook is */
{
  const run = seen => {
    const P = Sparring({ level: 2, lead: 'L', rnd: seed(5) }),
      L = [];
    for (let t = 0; t < 110; t += 0.05) {
      const r = P.tick(t, { busy: false, dazed: false });
      if (r.say) L.push(r.say);
      if (r.foe) P.saw(t + 0.01, { by: 1, type: 'miss', dodged: true, side: under(r.foe) });
      const w = P.wanted;
      if (w && !w.dodge) P.saw(t, { by: 0, type: 'hit', h: w.hand === 'R' ? 1 : 0, k: seen(w.kind) });
    }
    return L.filter(x => x === Sparring.SAY.kind).length;
  };
  const swap = run(k => (k === 'c' ? 'u' : k === 'u' ? 'c' : k)),
    flat = run(() => 'd');
  ok(
    'crochet lu uppercut : pas de reproche ; direct à la place : dit',
    !swap && flat > 2,
    `${swap} et ${flat}`,
  );
}
process.exit(bad ? 1 : 0);
