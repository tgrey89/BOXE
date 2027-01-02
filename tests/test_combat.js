/* the fight without a camera nor a screen: a simulated boxer (points computed here) leads the first
   figure. node tests/test_combat.js */
const BRIQUE = require('../outils/briques.js');
const fs = require('fs'),
  S = __dirname + '/../site/';
for (const f of [
  'm3',
  'souffle',
  'adversaire',
  'combat',
  'gestes',
  'joueur',
  'arbitre',
  'etalon',
  'carnet',
  'commentaire',
  'conseil',
  'reglages_coach',
  'ralenti',
  'tenue',
])
  require(BRIQUE(f));
(0, eval)(fs.readFileSync(S + 'lib/commun/body.js', 'utf8').replace('var BODY', 'globalThis.BODY'));
let bad = 0;
const ok = (n, x, d = '') => {
    bad += !x;
    console.log(x ? 'ok  ' : 'FAUX', n, d);
  },
  M = M3,
  R = [1, 0, 0, 0, 1, 0, 0, 0, 1],
  K = 260,
  W = 720,
  H = 1280,
  b = fs.readFileSync(S + 'combat/clips.bin'),
  meta = JSON.parse(fs.readFileSync(S + 'combat/clips.json')),
  X = Combat.unpack(b.buffer.slice(b.byteOffset, b.byteOffset + b.length), BODY.male.bones.length);
const { boxer, LOW, HIGH } = require('./boxeur.js')(W, H, K);
const seed = s => () => (s = (s * 16807) % 2147483647) / 2147483647;
/* plays s seconds, 10 readings a second; act(t) -> pose; hit: the other one is told to strike every 2.2 s */
function play(sec, act, hit, g = 7) {
  const j = Joueur(),
    C = Combat(BODY.male, meta, X, seed(g), { human: j, calm: true }),
    ev = [],
    D = [];
  let n = 0,
    went = -9;
  for (let t = 0; t < sec; t += 1 / 60) {
    if (n++ % 6 === 0) j.push(t, boxer(act(t, went)), R);
    if (hit && t > 2 && n % 132 === 0) {
      C.strikeNow(1, hit);
      went = t;
    }
    for (const e of C.step(1 / 60)) ev.push({ ...e, t });
    D.push([t, C.dist(), C.headOf(C.F[0])[1], C.F[0].pos.slice()]);
  }
  return { ev, D, bad: C.F.some(f => f.q.flat().some(v => !isFinite(v))) };
}
const his = r => r.ev.filter(e => e.by === 1),
  mine = r => r.ev.filter(e => e.by === 0),
  n = (L, k) => L.filter(e => e.type === k).length;
{
  const C = Combat(BODY.male, meta, X, seed(3));
  let e = 0;
  const t0 = Date.now();
  for (let i = 0; i < 1200; i++) e += C.step(1 / 60).length;
  ok(
    'deux mannequins se battent seuls',
    e > 8 && C.F.every(f => f.G.flat().every(isFinite)),
    e + ' coups en 20 s, calcul ' + ((Date.now() - t0) / 1200).toFixed(1) + ' ms par image',
  );
}
{
  /* a precise punch asked by the page: the guided sparring will need it */
  let good = 0;
  const all = [];
  for (const kind of ['d', 'c', 'u'])
    for (const hand of [0, 1]) {
      const C = Combat(BODY.male, meta, X, seed(5), { human: Joueur(), calm: true });
      for (let i = 0; i < 60; i++) C.step(1 / 60);
      C.strikeNow(1, 'tete', { kind, hand });
      const p = C.F[1].plan;
      if (p.kind === 'attack' && p.L.length === 1 && p.L[0].k_ === kind && p.L[0].h === hand) good++;
      else all.push(kind + hand);
    }
  ok('le coup demandé est celui qui part', good === 6, good + ' sur 6 ' + all.join(' '));
}
{
  const r = play(12, () => ({}));
  ok('garde immobile : aucun coup inventé', !mine(r).length && !r.bad, mine(r).length);
}
{
  const arm = (k, p) => t => {
    const u = t % 2;
    if (t < 2 || u > 0.4) return {};
    const f = HIGH.slice(),
      a = Math.sin((Math.PI * u) / 0.4);
    f[k] = M.lerp(HIGH[k], p, a);
    return { fists: f, turn: (k ? 1 : -1) * 0.6 * a };
  };
  for (const [name, k] of [
    ['gauche', 0],
    ['droit', 1],
  ]) {
    const r = play(14, arm(k, [0, -0.03, -0.55])),
      L = mine(r);
    ok(
      'direct ' + name + ' : vu et de la bonne main',
      L.length === 6 && L.every(e => e.h === k),
      L.map(e => (e.k || e.type) + e.h).join(' '),
    );
    /* several draws: he dodges at random, and more and more a punch that never changes */
    const A = [L, ...[8, 9, 10].map(g => mine(play(14, arm(k, [0, -0.03, -0.55]), null, g)))].flat();
    ok(
      'direct ' + name + ' : arrive sur l’autre',
      n(A, 'miss') + n(A, 'far') <= 0.5 * A.length,
      `${A.length - n(A, 'miss') - n(A, 'far')} sur ${A.length}`,
    );
  }
}
{
  const p = { t: 0, kind: 'd', speed: 3, rot: 40, wide: 1.3 },
    F = q => Joueur.force({ ...p, ...q }).pow;
  ok(
    'force : rotation, appuis et vitesse comptent',
    F({ rot: 5 }) < 0.8 * F() && F({ wide: 0.6 }) < 0.8 * F() && F({ speed: 1 }) < 0.8 * F(),
  );
  ok('force : pieds non vus, non jugés', F({ wide: null }) === F());
}
{
  const hi = [7, 8, 9].flatMap(g => his(play(40, () => ({}), 'tete', g))),
    lo = his(play(40, () => ({ fists: LOW }), 'tete'));
  ok(
    'garde haute : bloque à la tête',
    n(hi, 'block') > n(hi, 'hit'),
    `${n(hi, 'block')} bloqués, ${n(hi, 'hit')} reçus`,
  );
  ok(
    'mains basses : la tête prend',
    n(lo, 'hit') > 0.7 * lo.length,
    `${n(lo, 'hit')} reçus sur ${lo.length}`,
  );
  const way = (x, y) => (t, w) => {
    const u = t - w - 0.3,
      k = u < 0 || u > 1 ? 0 : Math.min(1, u / 0.2, (1 - u) / 0.2);
    return { fists: LOW, dx: x * k, down: y * k };
  };
  for (const [name, x, y] of [
    ['à gauche', 0.2, 0],
    ['à droite', -0.2, 0],
    ['en dessous', 0, 0.22],
  ]) {
    const e = his(play(40, way(x, y), 'tete'));
    ok(
      'esquive ' + name,
      e.filter(q => q.dodged).length >= 0.7 * e.length &&
        e.filter(q => q.dodged && name.includes(q.side)).length > 0.8 * e.filter(q => q.dodged).length,
      `${e.filter(q => q.dodged).length} sur ${e.length}`,
    );
  }
}
{
  const r = play(7, t => ({ x: t > 4 ? 0.4 : 0 })),
    at = t => r.D.find(d => d[0] >= t),
    turn = Math.hypot(...[0, 2].map(i => at(6.5)[3][i] - at(3.9)[3][i])),
    still = play(7, () => ({})).D,
    s0 = Math.hypot(
      ...[0, 2].map(i => still.find(d => d[0] >= 6.5)[3][i] - still.find(d => d[0] >= 3.9)[3][i]),
    );
  ok(
    'un vrai pas de côté déplace le boxeur',
    turn > s0 + 0.15,
    `${turn.toFixed(2)} m contre ${s0.toFixed(2)}`,
  );
  const k = play(7, t => ({ down: t > 4 ? 0.16 : 0 })),
    h = (a, b) => M.median(k.D.filter(d => d[0] > a && d[0] < b).map(d => d[2]));
  ok(
    'plier les genoux baisse la tête',
    h(2.5, 3.9) - h(4.6, 6) > 0.07,
    (h(2.5, 3.9) - h(4.6, 6)).toFixed(2) + ' m',
  );
}
/* bent forward to hit the body: the figure leans too, it does not sit down with a straight back */
{
  const ahead = down => {
    const j = Joueur(),
      C = Combat(BODY.male, meta, X, seed(7), { human: j, calm: true }),
      L = [];
    for (let t = 0, n = 0; t < 9; t += 1 / 60) {
      if (n++ % 6 === 0) j.push(t, { ...boxer({ down: t > 6 ? down : 0 }), size: [W, H] }, R);
      C.step(1 / 60);
      const f = C.F[0],
        o = C.F[1],
        d = [o.pos[0] - f.pos[0], o.pos[2] - f.pos[2]],
        h = C.headOf(f);
      if (t > 7.5)
        L.push([((h[0] - f.root[0]) * d[0] + (h[2] - f.root[2]) * d[1]) / Math.hypot(...d), h[1], f.root[1]]);
    }
    return [0, 1, 2].map(i => M.median(L.map(q => q[i])));
  };
  const up = ahead(0),
    low = ahead(0.3);
  ok(
    'se pencher penche le mannequin vers l’autre',
    low[0] - up[0] > 0.12 && up[1] - low[1] > 0.15 && low[2] > 0.6,
    `tête ${(100 * (low[0] - up[0])).toFixed(0)} cm plus en avant, ${(100 * (up[1] - low[1])).toFixed(0)} cm plus bas, hanches à ${low[2].toFixed(2)} m`,
  );
}
/* the referee */
{
  const A = Arbitre({ round: 20 }),
    all = { feet: true, head: true },
    go = (a, b, s, hp) => {
      const L = [];
      for (let t = a; t < b; t += 0.05) L.push(A.tick(t, s, hp));
      return L;
    };
  let L = go(0, 2, null);
  ok(
    'personne : attend',
    L.every(v => v.phase === 'place'),
  );
  L = go(2, 4, { feet: false, head: true });
  ok(
    'pieds coupés : le dit et attend',
    L.every(v => v.phase === 'place' && /pieds/.test(v.text)),
  );
  L = go(4, 9, all);
  ok(
    'corps entier : décompte puis combat',
    L.some(v => v.count === 3) &&
      L.some(v => v.count === 1) &&
      L[L.length - 1].phase === 'fight' &&
      L.filter(v => v.fresh).length === 1,
  );
  const left = L[L.length - 1].left;
  L = go(9, 12, null);
  ok('perdu : le combat attend', L[L.length - 1].phase === 'lost' && left - L[L.length - 1].left < 1.2);
  L = go(12, 50, all);
  ok('reprend, puis finit à l’heure', L.some(v => v.phase === 'fight') && L[L.length - 1].phase === 'end');
  const B = Arbitre();
  for (let t = 0; t < 6; t += 0.05) B.tick(t, all);
  ok('plus d’énergie : fin', B.tick(6, all, [50, 0]).phase === 'end');
  const P = boxer().P;
  ok(
    'corps entier dans l’image',
    Arbitre.whole(P, W, H).feet &&
      !Arbitre.whole(
        P.map(p => [p[0], p[1] + 580]),
        W,
        H,
      ).feet,
  );
  const low = Arbitre.whole(
    P.map(p => [p[0], p[1] + H - P[7][1] + 40]),
    W,
    H,
  );
  ok('pieds juste sous le bord : accepté, non jugés', low.feet && !low.seen);
  {
    /* five fights out of nine, in fact: feet cut, a third of the picture empty above the head */
    const at = (top, foot) => {
        const Q = P.map(p => [W / 2, 0.6 * H]);
        for (const i of [24, 25, 26]) Q[i] = [W / 2, top * H];
        for (const i of [4, 5]) Q[i] = [W / 2, 0.85 * H];
        for (const i of [7, 8]) Q[i] = [W / 2, foot * H];
        return Q;
      },
      see = (top, foot, light) => ({
        ...Arbitre.whole(at(top, foot), W, H, light),
        front: true,
        hands: true,
      });
    ok('pieds coupés, place au-dessus : incliner', see(0.35, 1.06).tilt && !see(0.35, 0.93).tilt);
    ok('pieds coupés, pas de place : ne dit pas d’incliner', !see(0.1, 1.06).tilt);
    ok('sombre', see(0.3, 0.9, 26).dark && !see(0.3, 0.9, 62).dark && !see(0.3, 0.9).dark);
    const starts = s => {
      const A = Arbitre(),
        said = new Set();
      for (let t = 0; t < 60; t += 0.05) {
        const v = A.tick(t, s(t));
        said.add(v.text);
        if (v.phase === 'count') return [t, [...said].join(', ')];
      }
      return [99, ''];
    };
    const never = starts(() => see(0.35, 1.06)),
      soon = starts(t => (t < 5 ? see(0.35, 1.06) : see(0.25, 0.94))),
      night = starts(() => see(0.3, 0.9, 20));
    ok('téléphone jamais incliné : commence quand même', never[0] > 14 && never[0] < 18, never[1]);
    ok('téléphone incliné : commence aussitôt', soon[0] < 6.5, soon[0].toFixed(1) + ' s');
    ok('dans le noir : le dit, commence quand même', /sombre/.test(night[1]) && night[0] < 18, night[1]);
  }
  const j = Joueur();
  let k = null;
  for (let t = 0; t < 3; t += 0.1) {
    const u = t > 2 ? Math.min(1, (t - 2) / 0.2) : 0;
    j.push(t, { ...boxer({ fists: [M.lerp(HIGH[0], [0, -0.03, -0.55], u), HIGH[1]] }), cut: true }, R);
    k = j.punches()[0] || k;
  }
  ok('coup vu, pieds coupés : écart non lu', k && k.wide === null);
}
/* what is said to him while he takes his place */
{
  const A = Arbitre({ round: 20 }),
    N = Annonce(),
    S = Annonce.SAY,
    all = { feet: true, head: true, seen: true },
    said = [];
  for (let t = 0; t < 26; t += 0.05) {
    const see = t < 2 ? null : t < 12 ? { feet: false, head: true } : t > 19 && t < 21 ? null : all,
      x = N(t, A.tick(t, see), false);
    if (x) said.push(x);
  }
  ok(
    'voix : place, pieds, face au téléphone, une fois chacun',
    said.join('|') === [S.place, S.feet, S.aim, S.back].join('|'),
    said.length + ' phrases',
  );
  const at = JSON.parse(fs.readFileSync(__dirname + '/../site/voice/coach.json'));
  ok(
    'voix : ces phrases sont enregistrées',
    Object.values(S).every(t => at[t]),
  );
}
/* no fight without the guard, facing the phone */
{
  const go = (A, a, b, s) => {
      const L = [];
      for (let t = a; t < b; t += 0.05) L.push(A.tick(t, s));
      return L;
    },
    see = (fists, turn) => {
      const o = boxer({ fists, turn });
      return { ...Arbitre.whole(o.P, W, H), ...Arbitre.guard(o.J, R) };
    },
    hang = see(LOW, 0),
    side = see(HIGH, 1.5),
    up = see(HIGH, 0.5);
  ok(
    'garde reconnue, même de biais ; bras ballants et profil refusés',
    up.front && up.hands && !hang.hands && !side.front,
  );
  let A = Arbitre(),
    L = go(A, 0, 8, { ...hang, feet: true, head: true });
  ok(
    'bras ballants : pas de départ, il le dit',
    L.every(v => v.phase === 'place') && L.some(v => v.text === 'Mets-toi en garde'),
  );
  L = go(A, 8, 14, { ...side, feet: true, head: true });
  ok(
    'de profil : pas de départ, il le dit',
    L.every(v => v.phase === 'place') && L.some(v => /Tourne/.test(v.text)),
  );
  go(A, 14, 16, { ...up, feet: true, head: true });
  L = go(A, 16, 18, { ...hang, feet: true, head: true });
  ok('garde lâchée pendant le décompte : il s’arrête', A.phase === 'place');
  L = go(A, 18, 23, { ...up, feet: true, head: true });
  ok('en garde : le combat part', A.phase === 'fight');
}
/* knocked out: flat on the floor, on his back, inside the ropes, and nobody strikes any more */
{
  let n = 0,
    high = 0,
    out = 0,
    late = 0;
  for (const g of [1, 2, 3, 4])
    for (const lose of [0, 1]) {
      let t = 0,
        k = false,
        i = 0;
      const fake = {
          out: null,
          axis: () => 0,
          push() {},
          punches: () =>
            k
              ? ((k = false),
                [
                  {
                    t,
                    h: g % 2,
                    kind: 'dcu'[g % 3],
                    wide: 1.3,
                    rot: 40,
                    speed: 4,
                    d2: [0, 0, 1],
                    low: false,
                  },
                ])
              : [],
        },
        C = Combat(BODY.male, meta, X, seed(g * 7919921), { human: fake, level: 1, style: 'pression' }),
        f = C.F[lose];
      f.hp = 1;
      for (; t < 60 && !f.fall; t += 1 / 60) {
        k = lose && ++i % 50 === 0;
        C.step(1 / 60);
      }
      if (!f.fall) continue;
      n++;
      for (let q = 0; q < 110; q++) late += C.step(1 / 60).filter(e => /hit|block/.test(e.type)).length;
      high = Math.max(high, C.headOf(f)[1], C.joint(f, 1)[1], C.fist(f, 0)[1], C.fist(f, 1)[1]);
      out = Math.max(out, ...[0, 2].map(j => Math.abs(C.headOf(f)[j])));
    }
  ok(
    'K.-O. : au sol, dans les cordes, plus aucun coup',
    n === 8 && high < 0.28 && out < 2.75 && !late,
    `${n} chutes, point le plus haut ${high.toFixed(2)} m, bord ${out.toFixed(2)} m, coups ${late}`,
  );
}
/* the coach during the fight */
{
  const wind = (v, dazed = false) => ({ v, dazed }),
    s = (o = {}) => ({
      busy: false,
      hp: [100, 100],
      me: wind(1),
      him: wind(1),
      left: 90,
      round: 120,
      low: false,
      ...o,
    }),
    run = (events, state = () => s(), sec = 30) => {
      const C = Commentaire({ rnd: () => 0 }),
        L = [];
      let quiet = 0;
      for (let t = 0; t < sec; t += 0.05) {
        for (const [u, e, p] of events) if (Math.abs(u - t) < 0.025) C.saw(t, e, p);
        const r = C.tick(t, { ...state(t), busy: t < quiet });
        if (r) {
          L.push({ t, ...r });
          quiet = t + 1.2;
        }
      }
      return L;
    },
    hit = (k, o) => ({ by: 0, type: 'hit', k, ...o }),
    F = { turn: 1, feet: 1, narrow: false };
  let L = run([[5, hit('c', { force: F }), 1]]);
  ok('coach : beau crochet, tout de suite', L[0] && L[0].k === 'hook' && L[0].t < 5.3, L[0] && L[0].say);
  L = run([[5, hit('c', { force: F }), 0.3]]);
  ok('coach : un coup mou n’est pas félicité', !L.some(r => r.kind === 'praise'));
  L = run([
    [5, { by: 1, type: 'miss', dodged: true, side: 'gauche' }],
    [6.3, hit('d', { open: true, force: F }), 1],
  ]);
  ok('coach : belle esquive', L[0].k === 'dodge');
  L = run([[5, hit('u', { force: F, open: true }), 1]]);
  ok('coach : contre plutôt qu’uppercut', L[0].k === 'counter');
  L = run([], t => s({ low: t > 3 }));
  ok(
    'coach : garde basse qui dure, dit une fois',
    L.filter(r => r.k === 'guard').length === 1 && L.find(r => r.k === 'guard').t > 4,
  );
  L = run([], () => s({ me: wind(0, true) }));
  ok('coach : à bout, souffle d’abord', L[0].k === 'breath');
  const all = Array.from({ length: 60 }, (_, i) => [
    2 + i,
    i % 3
      ? hit('dcu'[i % 3], { force: { turn: 0.2, feet: 0.2, narrow: true } })
      : { by: 1, type: 'hit', body: i % 2 === 0 },
    1,
  ]);
  L = run(all, t => s({ left: 120 - t }), 112);
  const adv = L.filter(r => r.kind === 'advice');
  ok(
    'coach : ne parle pas sans arrêt, une correction à la fois',
    L.length > 8 &&
      L.length < 40 &&
      adv.every((r, i) => !i || (r.t - adv[i - 1].t >= 4 && r.k !== adv[i - 1].k)),
    `${L.length} phrases, ${adv.length} conseils en 112 s`,
  );
  ok(
    'coach : dix secondes',
    L.some(r => r.k === 'ten'),
  );
  const at = JSON.parse(fs.readFileSync(__dirname + '/../site/voice/coach.json'));
  ok(
    'coach : toutes les phrases sont enregistrées',
    Object.values(Commentaire.SAY)
      .flat()
      .every(t => at[t]),
  );
}
/* the opponent that suits him: from what was seen only */
{
  const lesson = (faults, o) => ({ time: 180, guard: 92, faults, ...o }),
    fight = o => ({ in: 60, hit: 15, block: 25, out: 20, body: 5, own: 60, far: 2, read: 4, back: 5, ...o }),
    says = (L, F, c) => (Conseil(L, F, c) || { theme: 'rien' }).theme;
  ok('conseil : rien de vu, rien de dit', Conseil([], []) === null);
  ok('conseil : séance trop courte, rien', Conseil([lesson([['guard_L', 9]], { time: 20 })], []) === null);
  ok('conseil : trop peu de coups, rien', Conseil([], [fight({ in: 4, hit: 4, block: 0, own: 3 })]) === null);
  for (const [n, L, F, want] of [
    ['garde basse en séance', [lesson([['guard_L', 6]], { guard: 55 })], [], 'garde'],
    ['garde percée en combat', [], [fight({ hit: 32, block: 8 })], 'garde'],
    ['esquives trop petites', [lesson([['slip', 7]])], [], 'esquive'],
    ['aucune esquive en combat', [], [fight({ hit: 20, block: 40, out: 0 })], 'esquive'],
    [
      'main qui ne revient pas',
      [
        lesson([
          ['drop_L', 4],
          ['slow', 2],
        ]),
      ],
      [],
      'retour',
    ],
    ['touché juste après ses coups', [], [fight({ back: 20 })], 'retour'],
    ['appuis', [lesson([['narrow', 6]])], [], 'distance'],
    ['coups lus par l’autre', [], [fight({ read: 20 })], 'variete'],
    ['tout va bien', [lesson([])], [fight({})], null],
  ])
    ok('conseil : ' + n, says(L, F) === want, String(says(L, F)));
  ok(
    'conseil : le défaut corrigé s’efface',
    says([lesson([['narrow', 6]]), ...Array(4).fill(lesson([]))], []) === null,
  );
  ok(
    'conseil : sans point faible, l’adversaire suit le coach',
    Conseil([lesson([])], [], 'distance').style === 'pression' &&
      Conseil([lesson([])], [], 'pression').style === 'mobile',
  );
  const Q = REGLAGES.conseil,
    at = JSON.parse(fs.readFileSync(__dirname + '/../site/voice/coach.json'));
  ok(
    'conseil : chaque style existe et a sa consigne enregistrée',
    [...Object.values(Q.THEMES).map(t => t.style), ...Object.values(Q.COACH)].every(
      s => Adversaire.STYLES[s] && at[Q.ORDERS[s]],
    ) && Object.keys(REGLAGES_COACH.styles).every(c => Q.COACH[c]),
  );
  const K = Compteur();
  K.saw(1, { by: 0, type: 'block' });
  K.saw(1.5, { by: 1, type: 'hit' });
  K.saw(1.8, { by: 1, type: 'hit' });
  K.saw(3, { by: 1, type: 'miss', dodged: true });
  K.saw(4, { by: 1, type: 'miss' });
  const k = K.sum();
  ok(
    'conseil : une réponse comptée une fois, raté n’est pas esquivé',
    k.back === 1 && k.out === 1 && k.in === 3,
  );
  ok(
    'conseil : bilan du thème',
    /33 %, contre 50 % avant/.test(Conseil.after('esquive', fight({ out: 20 }), [fight({ out: 30 })])),
  );
}
/* the knock-out again: every view shows the punch, slowly, from another place */
{
  const Q = Ralenti(),
    bones = [0, 1].map(() => Array.from({ length: 3 }, () => ({ q: [0, 0, 0, 1], p: [0, 0, 0] })));
  for (let i = 0; i < 500; i++) {
    const t = i / 60;
    Q.keep(t, {
      bones,
      pos: [
        [0, 0, 0],
        [0, 0, 1],
      ],
      heart: [
        [0, 1, 0],
        [0, 1, 1],
      ],
    });
    if (i === 380) Q.hit(t, { by: 0, p: [0, 1.5, 0.9], way: [0, 0, 1] });
  }
  const V = Q.plan(),
    cams = V.map(v => {
      let on = 0,
        c = null;
      for (let u = 0; u < v.long; u += 1 / 60) {
        const a = Q.at(v, u);
        if (a.on) {
          on++;
          c = a.cam;
        }
      }
      return { on: on / 60, c };
    });
  ok(
    'ralenti : trois vues, le coup dure au moins une demi-seconde',
    V.length === 3 && cams.every((c, i) => c.on > (i < 2 ? 0.5 : 0.2)),
    cams.map(c => c.on.toFixed(1)).join(' ') +
      ' s, en tout ' +
      V.reduce((a, v) => a + v.long, 0).toFixed(0) +
      ' s',
  );
  ok('ralenti : vues différentes', M.len(M.sub(cams[0].c, cams[1].c)) > 1.5);
}
/* the colours of the person: a painted boxer in a room lit by a yellow lamp */
{
  const lum = x => {
      const c = [1, 3, 5].map(i => parseInt(x.slice(i, i + 2), 16));
      return 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2];
    },
    hue = x => {
      const [r, g, b] = [1, 3, 5].map(i => parseInt(x.slice(i, i + 2), 16)),
        a = Math.max(r, g, b);
      return a === r ? 'rouge' : a === g ? 'vert' : 'bleu';
    },
    wearing = (top, low, leg, skin, lamp = [1, 0.85, 0.62]) => {
      const P = boxer({ fists: HIGH }).P,
        y = v => v[1],
        sh = y(P[16]),
        hip = y(P[1]),
        knee = y(P[4]),
        T = Tenue(),
        get = (x, q) => {
          if (x < 0 || q < 0 || x >= W || q >= H) return null;
          const inside = Math.abs(x - W / 2) < 75,
            c = !inside
              ? ((x * 7 + q * 3) >> 6) % 3
                ? [190, 188, 185]
                : [120, 110, 100]
              : q < sh - 15
                ? skin
                : q < hip
                  ? top
                  : q < knee
                    ? low
                    : leg;
          return c.map((v, i) => v * lamp[i]);
        };
      for (let i = 0; i < 8; i++) T.add(Tenue.look(get, P, W, H));
      return T.colors();
    },
    skin = [205, 160, 132],
    a = wearing([190, 40, 40], [40, 40, 45], [205, 160, 132], skin),
    b = wearing([60, 60, 62], [150, 150, 150], [150, 150, 150], skin),
    c = wearing([60, 60, 62], [150, 150, 150], [150, 150, 150], [92, 62, 46]);
  ok(
    'tenue : t-shirt rouge, short, jambes nues',
    hue(a.me.top) === 'rouge' && !a.me.leg && hue(a.him.top) !== 'rouge',
    a.me.top + ' contre ' + a.him.top,
  );
  ok(
    'tenue : pantalon long, reste gris sous une lampe jaune',
    b.me.leg &&
      (([r, , l]) => Math.abs(r - l) < 30)([1, 3, 5].map(i => parseInt(b.me.top.slice(i, i + 2), 16))),
    b.me.top + ' ' + b.me.leg,
  );
  ok(
    'tenue : peau claire ou foncée suivie, l’autre à l’opposé',
    lum(b.me.skin) > lum(b.him.skin) + 50 && lum(c.me.skin) < lum(c.him.skin) - 50,
    b.me.skin + ' ' + c.me.skin,
  );
  const nu = wearing([182, 138, 112], [40, 40, 45], skin, skin),
    beige = wearing([205, 190, 165], [40, 40, 45], skin, skin),
    orange = wearing([225, 120, 50], [40, 40, 45], skin, skin);
  ok('tenue : torse nu vu torse nu', nu.me.bare && nu.him.bare);
  ok(
    'tenue : un tee-shirt reste un tee-shirt, même beige ou orange',
    ![a, b, c, beige, orange].some(x => x.me.bare),
  );
  ok('tenue : trop peu vu, rien', Tenue().colors() === null);
}
/* endurance */
{
  const last = every => {
    const w = Souffle();
    let t = 0,
      n = 0;
    for (; t < 120 && !w.dazed; t += 0.05) {
      if (t >= n * every) {
        w.threw('hit', 1);
        n++;
      }
      w.rest(0.05);
    }
    return t;
  };
  const a = last(2),
    b = last(1),
    c = last(0.5);
  ok('endurance : un coup toutes les 2 s se tient', a >= 120);
  ok(
    'endurance : un par seconde fatigue, deux épuisent vite',
    b > 30 && b < 60 && c > 4 && c < 12,
    `${b.toFixed(0)} s, ${c.toFixed(0)} s`,
  );
  const w = Souffle();
  while (!w.dazed) w.threw('miss');
  ok(
    'à bout : frappe moins fort, encaisse moins bien',
    w.power() < 0.25 && w.hurt() > 1.5 && Souffle().power() === 1 && Souffle().hurt() === 1,
  );
  for (let i = 0; i < 8; i++) {
    w.threw('hit');
    w.rest(0.4);
  }
  ok('à bout et insiste : ne voit plus rien, coups sans effet', w.dark > 0.9 && w.power() < 0.08);
  let t = 0;
  for (; w.dazed; t += 0.05) w.rest(0.05);
  ok('souffler rend la vue', t > 2 && t < 8, t.toFixed(1) + ' s');
  ok('la vue redevient claire', w.dark === 0);
  {
    const cost = gap => {
      const s = Souffle();
      for (let i = 0; i < 6; i++) {
        s.threw('hit');
        if (i < 5) s.rest(gap);
      }
      return 1 - s.v;
    };
    ok(
      'six coups en rafale coûtent plus que six coups espacés',
      cost(0.3) > 1.6 * cost(1),
      `${cost(0.3).toFixed(2)} contre ${cost(1).toFixed(2)}`,
    );
  }
  const x = Souffle(),
    y = Souffle();
  x.took('hit', 1, true);
  y.took('hit', 1, false);
  ok('un coup au corps coupe plus le souffle', x.v < y.v);
}
{
  const lose = v => {
      const C = Combat(BODY.male, meta, X, seed(7), { human: Joueur(), calm: true });
      C.F[0].human.push(0, boxer({ fists: LOW }), R);
      for (let i = 0; i < 1500; i++) {
        if (v !== null) C.F[0].wind.v = v;
        if (i > 100 && i % 132 === 0) C.strikeNow(1, 'tete');
        C.step(1 / 60);
      }
      return 100 - C.F[0].hp;
    },
    a = lose(1),
    b = lose(0.05);
  ok('fatigué : les coups reçus coûtent plus de vie', b > 1.3 * a, `${a.toFixed(0)} contre ${b.toFixed(0)}`);
}
/* the small network of lib/reseau/gestes.js, on simulated boxers it never saw, with the errors of the reading */
{
  const { Simuler, NAME } = require('../outils/apprentissage/gestes/simuler.js'),
    z = fs.readFileSync(S + 'model/z0.wasm'),
    D = Light.unpack(z.buffer.slice(z.byteOffset, z.byteOffset + z.length)),
    N = JSON.parse(fs.readFileSync(S + 'combat/coups.json')),
    T = { d: [0, 0, 0], c: [0, 0, 0], u: [0, 0, 0] };
  let more = 0,
    sec = 0;
  for (let g = 0; g < 30; g++) {
    const m = Simuler(7000 + g, D),
      j = Joueur(N),
      H = [],
      used = new Set();
    for (const o of m.obs) {
      j.push(o.t, o, o.R);
      H.push(...j.punches());
    }
    sec += 19;
    for (const q of m.seq) {
      const k = NAME[q.move],
        p = k && H.find(p => !used.has(p) && 'LR'[p.h] === q.hand && p.t > q.t0 - 0.02 && p.t < q.t + 0.3);
      if (!k) continue;
      T[k][0]++;
      if (p) {
        used.add(p);
        T[k][1]++;
        T[k][2] += p.kind === k;
      }
    }
    /* p.no: taken back before it lands, the fight never counts it. On 360 boxers: 1.7 a minute */
    more += H.filter(p => !p.no && !used.has(p) && p.t > 2).length;
  }
  for (const k in T)
    ok(
      'réseau : ' + { d: 'directs', c: 'crochets', u: 'uppercuts' }[k],
      /* harder boxers since 2.1 (turned away, hidden hands): on 80 of them the 2.0 names 74 % of the hooks
         and invents 12.8 punches a minute, the 2.1 85 % and 2.0 */ T[k][1] > 0.8 * T[k][0] &&
        T[k][2] > 0.8 * T[k][1],
      `${T[k][1]} vus sur ${T[k][0]}, ${T[k][2]} du bon type`,
    );
  ok('réseau : peu de coups inventés', (60 * more) / sec < 3, ((60 * more) / sec).toFixed(1) + ' par minute');
  const j = Joueur(N);
  for (let t = 0; t < 12; t += 0.09)
    j.push(t, boxer({ dx: 0.15 * Math.sin(t * 2), down: 0.08 * (1 + Math.sin(t * 1.3)) }), R);
  ok('réseau : bouger en garde n’est pas frapper', !j.punches().length);
}
/* to the head or to the body, as the fight decides it, on simulated boxers never seen. On 1000 of them 94 %
   of the straight punches to the body are seen; these 100 are among the hardest */
{
  const z = fs.readFileSync(S + 'model/z0.wasm'),
    E = require('../outils/apprentissage/gestes/examen.js')(
      require('../outils/apprentissage/gestes/simuler.js'),
      Light.unpack(z.buffer.slice(z.byteOffset, z.byteOffset + z.length)),
      JSON.parse(fs.readFileSync(S + 'combat/coups.json')),
    ),
    rows = Array.from({ length: 100 }, (_, n) => E.one(400 + n).rows).flat();
  for (const [k, name] of [
    ['d', 'directs'],
    ['c', 'crochets'],
    ['u', 'uppercuts'],
  ])
    for (const p of ['tete', 'corps']) {
      const s = Examen.sum(rows.filter(r => r.k === k && r.place === p));
      ok(
        `endroit lu : ${name}, ${p}`,
        s.seen > 0.82 && s.kind > 0.72 && s.place > 0.88,
        [s.seen, s.kind, s.place].map(v => Math.round(100 * v) + ' %').join(' ') + ` sur ${s.n}`,
      );
    }
}
/* the punch lands where the fist arrives */
{
  const c = Cible(),
    of = (kind, h, y, x, low) => c.of({ kind, h, low, to: { y, x } });
  ok(
    'cible : du menton à l’œil',
    of('d', 1, 0, 0.14).name === 'menton' &&
      of('d', 1, 0.12, 0.14).name === 'nez' &&
      of('d', 1, 0.25, 0.25).zone === 0 &&
      of('d', 0, 0.25, 0.25).zone === 1,
  );
  ok(
    'cible : crochet du gauche au corps, le foie',
    of('c', 0, -0.3, 0.1, true).name === 'foie' && of('c', 1, -0.3, 0.1, true).left < 0,
  );
  for (let i = 0; i < 8; i++) c.saw({ kind: 'd', h: 1, to: { y: 0.12, x: 0.26 } });
  ok('cible : son côté habituel est appris', of('d', 1, 0.12, 0.26).name === 'nez');
}
/* a fist that jumps while the network doubts is not believed; a sure one is */
{
  const o = boxer({ fists: HIGH }),
    at = (dx, u) => {
      const P = o.P.map(p => p.slice()),
        U = P.map(() => 0.012);
      P[21][0] += dx;
      P[21][1] += dx;
      U[21] = u;
      return [P, U];
    },
    S1 = Light.Steady();
  for (let t = 0; t < 1.5; t += 0.06) S1(t, ...at(0, 0.012));
  const off = (dx, u, t) => {
    const [P, U] = at(dx, u);
    return Math.abs(S1(t, P, U)[21][0] - o.P[21][0]);
  };
  ok('poing caché qui saute : reste où il était', off(200, 0.036, 1.56) < 1);
  ok('poing bien vu qui part : suivi', off(200, 0.013, 1.62) > 199);
  for (let t = 1.7; t < 2.5; t += 0.06) S1(t, ...at(0, 0.012));
  let last = 0;
  for (let t = 2.5; t < 3.3; t += 0.06) last = off(200, 0.036, t);
  ok('doute qui dure : la lecture est reprise', last > 199);
}
/* his punch that lands: its way is where the blood flies (ring.js), its aim an angle to the phone (here
   from the shoulder to the middle of the body, short arm: some 34 deg) */
{
  const C = Combat(BODY.male, meta, X, seed(3), { human: Joueur(), calm: true }),
    j = C.F[0].human,
    E = [];
  for (let t = 0, n = 0; t < 14; t += 1 / 60) {
    if (t >= n * 0.1) {
      n++;
      const u = t % 2,
        k = t > 2 && u < 0.4 ? Math.sin((Math.PI * u) / 0.4) : 0;
      j.push(t, boxer({ fists: [M.lerp(HIGH[0], [0, -0.03, -0.55], k), HIGH[1]], turn: -0.6 * k }), R);
    }
    E.push(...C.step(1 / 60).filter(e => e.by === 0 && /hit|block/.test(e.type)));
  }
  ok(
    'coup porté : direction d’impact et visée',
    E.length > 0 && E.every(e => e.way.length === 3 && e.aim < 0 && e.aim > -45),
    E.map(e => Math.round(e.aim)).join(' '),
  );
}
/* he strikes towards the boxer of the screen: the axis is found, and what goes out faces the other boxer
   again */
{
  const { Simuler } = require('../outils/apprentissage/gestes/simuler.js'),
    z = fs.readFileSync(S + 'model/z0.wasm'),
    D = Light.unpack(z.buffer.slice(z.byteOffset, z.byteOffset + z.length)),
    N = JSON.parse(fs.readFileSync(S + 'combat/coups.json'));
  const off = [];
  let start = 0;
  for (let g = 0; off.length < 8; g++) {
    const m = Simuler(8000 + g, D, 60),
      want = m.axis * 57.3;
    if (Math.abs(want) < 25 || Math.abs(want) > 70) continue;
    const j = Joueur(N);
    for (const o of m.obs) j.push(o.t, o, o.R);
    off.push(Math.abs(j.axis() - want));
    start += Math.abs(want);
  }
  const e = M.median(off);
  ok(
    'de biais : l’axe des coups est trouvé',
    e < 15,
    `écart ${e.toFixed(0)}° au lieu de ${(start / 8).toFixed(0)}°`,
  );
  const j = Joueur(null, { axis: 30 });
  ok('axe gardé d’un combat à l’autre', Math.abs(j.axis() - 30) < 0.01);
}
/* the calibration: 18 punches, one of them never seen, one misread */
{
  const E = Etalon(),
    said = [],
    asks = [];
  let t = 0,
    v,
    due = null,
    n = 0;
  for (; t < 200; t += 0.05) {
    const L = due && t >= due.at ? [due.p] : [];
    if (L.length) due = null;
    v = E.tick(t, L);
    if (v.say) said.push(v.say);
    if (v.cue) {
      n++;
      asks.push(v.ask.k + v.ask.h);
      if (n !== 2 && !(n > 7 && n < 11))
        due = { at: t + 0.6, p: { h: v.ask.h, kind: n === 5 ? 'c' : v.ask.k, aim: -40 + n, open: 0.95 } };
    }
    if (v.done) break;
  }
  const r = E.result(),
    all = JSON.parse(fs.readFileSync(S + 'voice/coach.json'));
  ok(
    'étalonnage : 18 coups, dans l’ordre, en une minute environ',
    v.done && v.n === 18 && t < 90 && asks[0] === 'd0' && asks[asks.length - 1] === 'u1',
    t.toFixed(0) + ' s',
  );
  ok(
    'étalonnage : non vu redemandé, compté juste',
    said.filter(s => /pas vu/.test(s)).length === 3 &&
      r.rows[0].seen === 3 &&
      r.rows[1].right === 2 &&
      r.rows[2].seen === 2,
    JSON.stringify(r.rows.map(q => q.right)),
  );
  ok('étalonnage : axe trouvé', Math.abs(r.axis + 36) < 3, r.axis);
  ok(
    'étalonnage : phrases enregistrées',
    said.every(s => all[s]),
  );
  ok(
    'étalonnage : bilan',
    /Directs : 5 sur 6/.test(Etalon.sum(r).line) &&
      Etalon.sum({ rows: r.rows, axis: 70 }).tip.includes('téléphone'),
  );
}
/* to the body: the height of the fist decides, not the head */
{
  const punch = (to, down) => {
      const j = Joueur(),
        P = [];
      for (let t = 0; t < 14; t += 0.07) {
        const u = t % 2,
          k = t > 2 && u < 0.4 ? Math.sin((Math.PI * u) / 0.4) : 0;
        j.push(t, boxer({ fists: [M.lerp(HIGH[0], to, k), HIGH[1]], turn: -0.6 * k, down }), R);
        P.push(...j.punches());
      }
      return P.filter(p => !p.no);
    },
    hi = punch([0, -0.03, -0.55], 0),
    lo = punch([0, 0.28, -0.5], 0);
  ok(
    'frappe basse : au corps',
    lo.length > 3 && lo.every(p => p.low),
    lo.map(p => p.deep.toFixed(2)).join(' '),
  );
  ok(
    'frappe haute : à la tête',
    hi.length > 3 && hi.every(p => !p.low),
    hi.map(p => p.deep.toFixed(2)).join(' '),
  );
}
/* a hand that drifts is not a punch */
{
  const p = Joueur(null);
  let P = [];
  for (let t = 0; t < 12; t += 0.06) {
    const u = t % 3,
      k = t > 2 ? Math.min(1, u / 1.3) * (u < 1.5 ? 1 : 0) : 0;
    p.push(t, boxer({ fists: [M.lerp(HIGH[0], [0, -0.03, -0.5], k), HIGH[1]] }), R);
    P.push(...p.punches());
  }
  ok(
    'main qui avance lentement : pas un coup',
    P.every(q => q.no),
  );
}
/* his figure steps in, it does not leap: an uppercut has a short reach */
{
  const C = Combat(BODY.male, meta, X, seed(5), { human: Joueur(), calm: true }),
    me = C.F[0],
    real = me.human.punches;
  let next = 3,
    top = 0,
    n = 0,
    L = [];
  me.human.punches = () => {
    real();
    if (T < next) return [];
    next += 2;
    return [{ t: T, h: n++ % 2, kind: 'u', wide: 1.3, rot: 20, speed: 4, d2: [0, 1, 0.2], low: false }];
  };
  let T = 0;
  for (; T < 24; T += 1 / 60) {
    if (Math.round(T * 60) % 6 === 0) me.human.push(T, boxer({}), R);
    L.push(...C.step(1 / 60).filter(e => e.by === 0 && e.k));
    (me.W_ = me.W_ || []).push(me.pos.slice());
    const w = me.W_,
      a = w[w.length - 7],
      b = w[w.length - 1];
    if (a) top = Math.max(top, Math.hypot(b[0] - a[0], b[2] - a[2]) * 10);
  }
  ok('uppercut : un pas, pas un saut', L.length >= 9 && top < 2.8, `${top.toFixed(1)} m/s au plus`);
  ok(
    'uppercut : arrive sur l’autre',
    L.filter(e => e.type !== 'miss' && e.type !== 'far').length >= 0.6 * L.length,
    L.map(e => e.type).join(' '),
  );
}
/* a real step forward or back: the figure does the same at once, and a step back in time leaves the punch
   short */
{
  const away = z => require('./boxeur.js')(W, H, (K * 2.6) / (2.6 - z)).boxer,
    go = (sec, z, hit, g) => {
      const C = Combat(BODY.male, meta, X, seed(g), { human: Joueur(), calm: true }),
        E = [],
        D = [];
      let n = 0,
        w = -9;
      for (let t = 0; t < sec; t += 1 / 60) {
        if (n++ % 6 === 0) C.F[0].human.push(t, away(z(t, w))({ fists: LOW }), R);
        if (hit && t > 2 && n % 180 === 0) {
          C.strikeNow(1, hit);
          w = t;
        }
        for (const e of C.step(1 / 60)) if (e.by === 1 && /hit|block|miss/.test(e.type)) E.push(e);
        D.push([t, C.dist()]);
      }
      const d = (a, b) => M.median(D.filter(q => q[0] > a && q[0] < b).map(q => q[1]));
      return { E, gain: d(6.6, 7.2) - d(5, 6) };
    },
    step = z =>
      M.median(
        [1, 2, 3, 4, 5].map(
          g => go(7.3, t => (t < 6 ? 0 : z * Math.min(1, (t - 6) / 0.4)), null, g * 7919921).gain,
        ),
      ),
    b = step(-0.4),
    a = step(0.4),
    still = step(0);
  ok(
    'reculer et avancer : la distance change aussitôt',
    b > still + 0.12 && a < still - 0.08,
    `${b.toFixed(2)} m et ${a.toFixed(2)} m, sans bouger ${still.toFixed(2)}`,
  );
  for (const [name, hit] of [
    ['à la tête', 'tete'],
    ['au corps', 'corps'],
  ]) {
    const E = go(
      40,
      (t, w) => {
        const u = t - w - 0.15;
        return u < 0 || u > 1.6 ? 0 : -0.5 * Math.min(1, u / 0.3, (1.6 - u) / 0.5);
      },
      hit,
      7,
    ).E;
    ok(
      'coup ' + name + ' : reculer à temps esquive',
      E.filter(e => e.dodged && e.side === 'recul').length >= 0.6 * E.length,
      `${E.filter(e => e.side === 'recul' && e.dodged).length} sur ${E.length}`,
    );
  }
}
/* a punch to the body: a step aside, or the elbows, stops it */
{
  const way = x => (t, w) => {
      const u = t - w - 0.15,
        k = u < 0 || u > 1.1 ? 0 : Math.min(1, u / 0.2, (1.1 - u) / 0.2);
      return { fists: LOW, x: x * k, dx: 0.1 * k };
    },
    e = his(play(40, way(0.45), 'corps')),
    s = his(play(40, () => ({ fists: HIGH }), 'corps'));
  ok(
    'au corps : se décaler esquive',
    e.filter(q => q.dodged).length > n(s, 'miss'),
    `${e.filter(q => q.dodged).length} sur ${e.length}`,
  );
}
/* the other boxer thinks: what he learns, and what answers it */
{
  const lv = Combat.LEVELS[2],
    p = (kind, h, low) => ({ kind, h, low }),
    wind = { v: 1 },
    make = (s, g = 5) => Adversaire(s, lv, seed(g));
  let A = make('complet'),
    a = 0,
    b = 0;
  for (let i = 0; i < 8; i++) a = A.saw(p('d', 0));
  A = make('complet');
  for (let i = 0; i < 9; i++) b = Math.max(b, A.saw(p('dcu'[i % 3], i % 2)));
  ok(
    'adversaire : lit un coup répété, pas des coups variés',
    a > 0.4 && b < 0.1,
    a.toFixed(2) + ' contre ' + b.toFixed(2),
  );
  A = make('complet');
  A.threw('miss', true, 'gauche');
  ok('adversaire : une esquive ouvre un seul coup', A.open() && !A.open());
  A.threw('miss', true, 'gauche');
  for (let i = 0; i < 70; i++) A.tick(1 / 60, wind, wind);
  ok('adversaire : l’ouverture se referme', !A.open());
  const kinds = way => {
      const n = { d: 0, c: 0, u: 0 },
        A = make('complet');
      for (let i = 0; i < 4 && way; i++) A.threw('miss', true, way);
      for (let i = 0; i < 400; i++) n[A.plan().kind]++;
      return n;
    },
    still = kinds(null),
    duck = kinds('dessous'),
    aside = kinds('gauche');
  ok(
    'adversaire : tête qui plonge, uppercut ; tête qui sort, crochet',
    duck.u > 1.8 * still.u && aside.c > 1.4 * still.c,
    [still, duck, aside].map(n => [n.d, n.c, n.u].join('/')).join(' '),
  );
  const backs = s => {
      let n = 0;
      for (let g = 1; g < 200; g++) {
        const A = make(s, g * 7919921);
        A.saw(p('d', 1));
        A.met('block', p('d', 1));
        for (let i = 0; i < 30; i++) {
          A.tick(1 / 60, wind, wind);
          if (A.due()) {
            n++;
            if (A.plan().h !== 0) n = NaN;
          }
        }
      }
      return n;
    },
    c = backs('contreur'),
    q = backs('pression');
  ok('adversaire : le contreur répond, du bon côté', c > 2.5 * q && q > 0, c + ' contre ' + q + ' sur 199');
  const run = style => {
      const C = Combat(BODY.male, meta, X, seed(11), { human: Joueur(), level: 0, style }),
        E = [];
      let d = 0,
        n = 0,
        t = 0;
      for (; t < 40; t += 1 / 60) {
        if (Math.round(t * 60) % 6 === 0) C.F[0].human.push(t, boxer({ fists: HIGH }), R);
        E.push(...C.step(1 / 60));
        d += C.dist();
        n++;
      }
      const L = E.filter(e => e.by === 1 && /hit|block|miss/.test(e.type));
      return {
        d: d / n,
        n: L.length,
        body: L.filter(e => e.body).length / L.length,
        straight: L.filter(e => e.k === 'd').length / L.length,
      };
    },
    m = run('mobile'),
    r = run('pression'),
    z = run('puncheur'),
    show = x => x.d.toFixed(2) + ' m, ' + x.n + ' coups';
  ok(
    'styles : le mobile reste plus loin et pique, la pression vient au corps',
    m.d > r.d + 0.08 && m.straight > r.straight && r.body > m.body,
    show(m) + ' ; ' + show(r),
  );
  ok('styles : le puncheur frappe moins souvent', z.n < r.n, show(z));
}
/* an uppercut from the hip is read low first, then to the head: it must not be lost on the way. What the
   other one dodges is his right */
{
  const T = { n: 0, lost: 0 };
  for (let g = 0; g < 10; g++) {
    const j = Joueur(),
      C = Combat(BODY.male, meta, X, seed(20 + g), {
        human: j,
        level: 1,
        why: (f, h) => !f.i && !h.air && T.lost++,
      });
    let p = null,
      next = 1.5;
    j.punches = () => {
      const L = p && !p.told ? [p] : [];
      if (p) p.told = true;
      return L;
    };
    for (let t = 0; t < 30; t += 1 / 60) {
      if (Math.round(t * 60) % 6 === 0) j.push(t, boxer({ fists: HIGH }), R);
      if (t > next) {
        next += 1.6;
        p = {
          t,
          h: T.n % 2,
          kind: 'u',
          low: true,
          to: { y: -0.3, x: 0.1 },
          speed: 7,
          rot: 40,
          wide: 1.8,
          d2: [0, 1, 0],
        };
      }
      if (p && t - p.t > 0.13) Object.assign(p, { low: false, to: { y: 0.1, x: 0.1 } });
      for (const f of C.F) f.hp = 100;
      for (const e of C.step(1 / 60)) if (e.by === 0 && /hit|block|miss/.test(e.type)) T.n++;
    }
  }
  ok('un uppercut parti de la hanche arrive', T.n > 100 && T.lost < 0.1 * T.n, T.lost + ' perdus sur ' + T.n);
}
/* harder and harder */
{
  const life = [0, 1, 2, 3].map(level => {
    const C = Combat(BODY.male, meta, X, seed(9), { human: Joueur(), level });
    C.F[0].human.push(0, boxer({ fists: LOW }), R);
    let t = 0;
    for (; t < 60 && C.F[0].hp > 0; t += 1 / 60) C.step(1 / 60);
    return t + C.F[0].hp;
  });
  ok(
    'chaque niveau d’adversaire est plus dur',
    life.every((x, i) => !i || x < life[i - 1]),
    life.map(x => x.toFixed(0)).join(' > '),
  );
}
/* the notebook: what is written is read back */
{
  const c = Carnet({ app: 'x' }),
    a = Joueur(),
    A = [],
    q = [];
  for (let t = 0; t < 8; t += 0.1) {
    const u = t % 2,
      k = t > 2 && u < 0.4 ? Math.sin((Math.PI * u) / 0.4) : 0,
      o = {
        ...boxer({ fists: [M.lerp(HIGH[0], [0, -0.03, -0.55], k), HIGH[1]], turn: -0.6 * k }),
        R,
        wait: false,
      };
    q.push(o);
    c.read(t, 0.06, o, W, H, false);
    a.push(t, o, R);
    A.push(...a.punches());
  }
  c.note(3, 'coup', { by: 0 });
  c.read(8, 0.06, null, W, H);
  const o = Carnet.open(c.text(1.5)),
    b = Joueur(),
    B = [];
  for (const r of o.reads)
    if (r.q) {
      b.push(r.t, r.q, r.R);
      B.push(...b.punches());
    }
  ok(
    'carnet : relu, il redonne les mêmes coups',
    A.length > 1 &&
      B.length === A.length &&
      B.every((p, i) => p.kind === A[i].kind && Math.abs(p.t - A[i].t) < 0.01) &&
      o.film === 1.5 &&
      o.reads[o.reads.length - 1].q === null,
    A.length + ' coups',
  );
}
process.exit(bad ? 1 : 0);
