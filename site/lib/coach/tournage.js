/* ---- filming to teach the network ----
   Shoot(voice, sfx) -> { tick(t) -> view, marks, done }: the coach asks for known moves, one per beep. No
   camera, no screen, no clock of its own.
   view { text, left: moves still to do or null, guide: { kind, side } for a dodge, done }; marks [{ t, k,
   d }]: instant of each beep (s), what was asked (direct_L, slip_R, legs_straight...), d: length when it
   is held. */
(function (g) {
  const PLACE = 'Place-toi face au téléphone, à trois mètres, le corps entier dans l’image.',
    END = 'C’est fini, merci. Reviens au téléphone.',
    EACH = 'Un coup à chaque bip, puis reviens en garde.';
  const hand = (kind, name, n, every) => ['L', 'R'].map(h => ({ k: kind + '_' + h, say: name(h), n, every })),
    G = h => (h === 'L' ? 'gauche' : 'droite'),
    B = h => (h === 'L' ? 'gauche' : 'droit');
  const STEPS = [
    { k: 'guard', say: 'Mets-toi en garde et ne bouge plus.', hold: 5 },
    { say: EACH },
    ...hand('direct', h => `Direct du ${B(h)}.`, 5, 1.6),
    ...hand('crochet', h => `Crochet du ${B(h)}.`, 5, 1.7),
    ...hand('uppercut', h => `Uppercut ${B(h)}, de bas en haut.`, 5, 1.7),
    ...hand('slip', h => `Esquive à ${G(h)}, à chaque bip.`, 4, 2.2),
    ...hand('roll', h => `Rotative à ${G(h)}, à chaque bip.`, 4, 2.6),
    { k: 'legs_straight', say: 'Reste en garde, les jambes tendues.', hold: 5 },
    { k: 'legs_bent', say: 'Maintenant, plie bien les genoux.', hold: 5 },
    { k: 'free', say: 'Boxe librement, avec des esquives.', hold: 15 },
  ];
  function Shoot(voice, sfx) {
    const marks = [];
    let i = -1,
      n = 0,
      next = 0,
      from = null,
      said = false,
      over = false;
    const step = () => STEPS[i];
    const go = t => {
      i++;
      n = 0;
      from = null;
      said = true;
      if (i >= STEPS.length) {
        over = true;
        voice.say(END);
      } else voice.say(step().say);
      next = t + 0.3;
    };
    /* time to walk back to the place before the first move */
    function tick(t) {
      if (!said) {
        said = true;
        voice.say(PLACE);
        next = t + 9;
      } else if (!over && !voice.busy() && t >= next) {
        const s = step();
        if (!s || (!s.n && !s.hold)) go(t);
        else if (s.hold) {
          if (from === null) {
            from = t + 0.8;
            marks.push({ t: from, k: s.k, d: s.hold });
          } else if (t >= from + s.hold) go(t);
        } else if (n < s.n) {
          sfx('beep');
          marks.push({ t, k: s.k });
          n++;
          next = t + s.every;
        } else go(t);
      }
      const s = step(),
        dodge = s && /^(slip|roll)_(.)/.exec(s.k || '');
      return {
        text: over ? END : s ? s.say : PLACE,
        left:
          s && s.n
            ? s.n - n
            : s && s.hold && from !== null
              ? Math.max(0, Math.ceil(from + s.hold - t))
              : null,
        guide: dodge ? { kind: dodge[1], side: dodge[2] } : null,
        step: Math.max(0, i),
        steps: STEPS.length,
        done: over && !voice.busy(),
      };
    }
    return { tick, marks };
  }
  Shoot.phrases = () => [PLACE, END, ...STEPS.map(s => s.say)];
  Shoot.STEPS = STEPS;
  g.Shoot = Shoot;
})(typeof window !== 'undefined' ? window : globalThis);
