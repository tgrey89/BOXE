/* Guided sparring: the coach calls a series, the partner in the ring lets it be done or throws the punch to
   dodge; each round ends with free sparring. Shown in the ring by Meneur.Sparring (meneur.js).
   Sparring({ level: 1 to 3, lead: front hand L or R, style: of the coach, for its series, rnd })
     -> { tick(t, s), saw(t, e), free, wanted, result() }.
   No screen, no camera, no sound, no clock.
   tick  s: { busy: the coach is still speaking, dazed: he has no breath left }
         -> { say, text, foe, phase, left, round }; foe: null or { kind, hand, side } = the punch the
         partner must throw now. phase: work, free, rest, end
   saw   e: event of combat.js (punches of both, dodges)
   Series, words and dodges come from session.js: one book for the whole app */
(function (g) {
  if (typeof require === 'function')
    ['../reglages/reglages.js', '../coach/session.js'].forEach(f => require(f));
  const { ROUNDS, WORK, REST, FREE, DODGES, STRIKE, DODGE, PRAISE, LEVELS } = g.REGLAGES.sparring;
  const KIND = { direct: 'd', crochet: 'c', uppercut: 'u' };
  const SIDE = { L: 'gauche', R: 'droite' };
  const GOOD = ['Oui !', 'Bien !', 'C’est ça !', 'Parfait !', 'Joli travail !', 'Voilà, comme ça !'];
  const SAY = {
    round: n => `C’est le round numéro ${n}.`,
    free: 'Boxe librement, avec des esquives.',
    rest: 'C’est bon, repose-toi.',
    ready: 'Dix secondes. Remets-toi en place.',
    end: 'La séance est terminée.',
    breath: 'Souffle, garde haute.',
    unseen: f => `Je n’ai pas vu la main ${f}. On la refait.`,
    nododge: 'Je n’ai pas vu l’esquive. On la refait.',
    side: 'C’était de l’autre côté. On la refait.',
    kind: 'Pas tout à fait. On la refait.',
  };

  function Sparring({ level = 1, lead = 'L', style = '', rnd = Math.random } = {}) {
    const { STYLES, spell } = g.Session;
    const { BOOK = g.Session.BOOK, DODGE = g.Session.DODGE } = STYLES[style] || {};
    const pace = LEVELS[level];
    let from = null; // start of the phase
    let phase = 'start';
    let round = 0;
    let order = null;
    let next = 0; // when the next order may be called
    let warned = false;
    let again = null; // series to do once more
    let last = '';
    let praised = 0;
    const seen = { asked: 0, done: 0, dodges: 0, dodged: 0, missed: {} };

    const pick = L => L[Math.min(L.length - 1, Math.floor(rnd() * L.length))];

    function choose() {
      const book = rnd() < DODGES[Math.min(round, DODGES.length) - 1] ? DODGE[level] : BOOK[level];
      return pick(book.filter(code => code !== last)); // never the same order twice in a row
    }

    /* the series as a list of steps: his punches, and the punches of the partner to dodge */
    function call(code, retry) {
      const words = spell(code, lead, level > 1);
      const steps = words.kinds.map((kind, i) => {
        const hand = words.hands[i].slice(-1); // 'toL' for a dodge, 'L' for a punch
        return KIND[kind] ? { hand, kind: KIND[kind] } : { hand, dodge: kind };
      });
      order = {
        code,
        steps,
        retry,
        i: 0,
        wrong: null,
        due: null,
        foe: null,
        thrown: false,
        text: words.text,
      };
      last = code;
      seen.asked++;
      return words;
    }

    function close(t, problem) {
      const o = order;
      order = null;
      next = t + pace.gap;
      if (!problem) {
        seen.done++;
        if (rnd() >= PRAISE) return null;
        return { say: GOOD[praised++ % GOOD.length] };
      }
      seen.missed[problem.key] = (seen.missed[problem.key] || 0) + 1;
      if (!pace.redo || o.retry) return null; // asked twice at most: then on to something else
      again = o.code;
      return { say: problem.say };
    }

    /* what a missing step is called. Not seen is not "not done" */
    function lack(step) {
      if (step.dodge) return { key: 'esquive', say: SAY.nododge };
      return { key: step.hand, say: SAY.unseen(step.hand === lead ? 'avant' : 'arrière') };
    }

    function saw(t, e) {
      if (phase !== 'work' || !order || order.due === null) return;
      const step = order.steps[order.i];
      if (!step) return;
      if (e.by === 0 && !step.dodge && /hit|block|miss|far/.test(e.type)) {
        if ((e.h ? 'R' : 'L') !== step.hand) return; // the other hand: an extra punch does not spoil the series
        /* hook and uppercut are too often read one for the other to blame him: only straight against
           bent is told */
        if ((e.k === 'd') !== (step.kind === 'd'))
          order.wrong = order.wrong || { key: 'geste', say: SAY.kind };
        advance(t);
      }
      if (e.by === 1 && step.dodge && order.thrown && /hit|block|miss/.test(e.type)) {
        seen.dodges++;
        const under = step.dodge === 'roll';
        const good = e.dodged && (under ? e.side === 'dessous' : e.side === SIDE[step.hand]);
        /* any way out of the line keeps him safe: only a dodge to the other side is told */
        if (e.dodged) seen.dodged++;
        if (!good) {
          /* safe, but not as asked: another way out is not "not seen" */
          const say = !e.dodged ? SAY.nododge : under || !/gauche|droite/.test(e.side) ? SAY.kind : SAY.side;
          order.wrong = order.wrong || { key: 'esquive', say };
        }
        advance(t);
      }
    }

    function advance(t) {
      order.i++;
      order.thrown = false;
      order.foe = null;
      order.due = t + pace.late + pace.per;
    }

    /* one step of an order; -> sentence, or the punch of the partner */
    function follow(t, busy) {
      const o = order;
      if (o.due === null) {
        if (busy) return null; // the sentence first
        o.due = t + pace.late + pace.per * o.steps.length;
      }
      if (o.i >= o.steps.length) return close(t, o.wrong);
      const step = o.steps[o.i];
      if (step.dodge && !o.thrown) {
        if (o.foe === null) o.foe = t + STRIKE;
        if (t < o.foe) return null;
        o.thrown = true;
        o.due = t + DODGE;
        /* a straight punch on the side he leaves; a hook to pass under */
        const hand = step.hand === 'L' ? 1 : 0;
        return { foe: { kind: step.dodge === 'roll' ? 'c' : 'd', hand, side: SIDE[step.hand] } };
      }
      return t > o.due ? close(t, lack(step)) : null;
    }

    function enter(t, name) {
      phase = name;
      from = t;
      warned = false;
      order = again = null;
      next = t + 1;
    }

    function tick(t, s) {
      const out = x => ({
        say: '',
        foe: null,
        ...x,
        text: order ? order.text : '',
        phase,
        round,
        left: left(t),
      });
      if (phase === 'end') return out();
      if (phase === 'start' || (phase === 'rest' && t - from >= REST)) {
        round++;
        enter(t, 'work');
        next = t + 2;
        return out({ say: SAY.round(round) });
      }
      if (phase === 'rest') {
        if (!warned && t - from >= REST - 10) {
          warned = true;
          return out({ say: SAY.ready });
        }
        return out();
      }
      if (t - from >= WORK) {
        enter(t, round < ROUNDS ? 'rest' : 'end');
        return out({ say: phase === 'end' ? SAY.end : SAY.rest });
      }
      if (phase === 'free') return out();
      if (!order && t - from >= WORK - FREE) {
        phase = 'free'; // same clock as the round
        return out({ say: SAY.free });
      }
      if (order) return out(follow(t, s.busy));
      if (s.busy || t < next) return out();
      if (s.dazed) {
        next = t + 6; // no order to somebody out of breath
        return out({ say: SAY.breath });
      }
      const retry = again !== null;
      const words = call(again || choose(), retry);
      again = null;
      return out({ say: words.said });
    }

    function left(t) {
      if (from === null) return WORK;
      return Math.max(0, (phase === 'rest' ? REST : phase === 'end' ? 0 : WORK) - (t - from));
    }

    return {
      tick,
      saw,
      get free() {
        return phase === 'free';
      },
      /* what is waited for now: { hand, kind } or { hand, dodge }, or null */
      get wanted() {
        return order && order.due !== null ? order.steps[order.i] || null : null;
      },
      result: () => ({ ...seen, missed: { ...seen.missed } }),
    };
  }

  Sparring.SAY = SAY;
  /* all that can be said, but the series: session.js already gives them */
  Sparring.phrases = () => [
    ...GOOD,
    ...Array.from({ length: ROUNDS }, (_, i) => SAY.round(i + 1)),
    ...['avant', 'arrière'].map(SAY.unseen),
    ...Object.values(SAY).filter(x => typeof x === 'string'),
  ];
  g.Sparring = Sparring;
})(typeof window !== 'undefined' ? window : globalThis);
