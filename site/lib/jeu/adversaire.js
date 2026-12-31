/* The head of the other boxer: what he does with what he sees of the person. No body, no screen, no clock
   here (combat.js moves him).
   Adversaire(style, lv, rnd) ; lv.mind 0..1: how much he uses what he sees.
   He sees: the punches that come back (he reads them), a burst that ends or a punch that found nothing (he
   strikes back), the head that always leaves the same way (he changes punch), hands high or low, a person
   out of breath.
   Each of these has an answer: vary, come back to guard, change dodge, breathe. And when his punch is
   dodged he is open for a moment: OPEN s, for one punch */
(function (g) {
  if (typeof require === 'function') ['../reglages/reglages.js', '../commun/m3.js'].forEach(f => require(f));
  const STYLES = g.REGLAGES.styles,
    { OPEN, BURST, END, HAB, REST, WEAK } = g.REGLAGES.reaction;
  const { clamp } = g.M3;
  const key = p => p.kind + p.h + (p.low ? 'b' : '');
  function Adversaire(style, lv, rnd = Math.random) {
    const st = STYLES[style] || STYLES.complet,
      mind = lv.mind;
    let now = 0,
      last = [],
      due = null,
      open = -9,
      away = -9,
      rest = false,
      press = false,
      side = null;
    const seen = {},
      out = { gauche: 0, droite: 0, dessous: 0 };
    /* me, him: Souffle of each */
    function tick(dt, me, him) {
      now += dt;
      rest = me.v < (rest ? REST[1] : REST[0]);
      press = him.dazed || him.v < WEAK;
      if (last.length > 2 && now - last[last.length - 1].t > END) {
        back(0.9, last[last.length - 1]);
        last = [];
      }
    }
    const back = (k, p, wait = 0) => {
      if (!due && rnd() < k * st.back * mind) {
        due = now + wait;
        side = p.h;
      }
    };
    /* share of the last punches that were this one; nothing is said on fewer than four */
    const share = p => {
      const all = Object.values(seen).reduce((a, b) => a + b, 0);
      return all < 2.4 ? 0 : (seen[key(p)] || 0) / all;
    };
    const S = {
      style: st,
      tick,
      /* a punch of the person leaves: how well he expects it (0..1), then he remembers it */
      saw(p) {
        const s = share(p),
          q = clamp((s - 0.4) * 1.5, 0, 0.8) * mind;
        for (const k in seen) seen[k] *= HAB;
        seen[key(p)] = (seen[key(p)] || 0) + 1;
        last = last.filter(x => now - x.t < BURST);
        last.push({ t: now, h: p.h });
        return q;
      },
      /* what became of it: nothing found, he strikes back on the side left open */
      met(type, p) {
        if (type !== 'hit' && last.length < 3) back(0.8, p, 0.12);
      },
      /* his own punch: dodged, he is open */
      threw(type, dodged, way) {
        if (dodged) {
          open = now;
          for (const k in out) out[k] *= 0.75;
          if (way in out) out[way]++;
        }
      },
      /* one dodge, one punch: the opening is used up */
      open() {
        const o = now - open < OPEN;
        open = -9;
        return o;
      },
      resting: () => rest,
      burst: () => last.filter(x => now - x.t < BURST).length > 2,
      /* time to strike back: said once */
      due() {
        if (due === null || now < due) return false;
        const ok = now - due < 0.6;
        due = null;
        if (!ok) side = null;
        return ok;
      },
      pace: () => lv.wait * st.wait * (press ? 1 - 0.35 * mind : 1),
      keep: () =>
        rest ? 1.6 : now < away ? 1.6 : press ? Math.min(1.15, st.keep[0]) : st.keep[0] + st.keep[1] * rnd(),
      held: () => clamp(st.keep[0] - 0.08, 1.02, 1.4),
      left(sec) {
        away = now + sec + st.leave;
      },
      /* the next attack: the head that ducks meets an uppercut, the one that goes aside a hook. h: the
         hand that finds the open side */
      plan() {
        const m = st.mix.slice(),
          n = out.gauche + out.droite + out.dessous;
        if (n > 1.5) {
          const low = out.dessous / n;
          m[2] += 0.9 * mind * Math.max(0, low - 0.5);
          m[1] += 0.9 * mind * Math.max(0, 0.5 - low);
        }
        const r = rnd() * (m[0] + m[1] + m[2]),
          h = side === null ? null : 1 - side;
        side = null;
        return {
          kind: r < m[0] ? 'd' : r < m[0] + m[1] ? 'c' : 'u',
          n: 1 + Math.floor(rnd() * lv.series * st.series),
          h,
          sure: h !== null || n > 1.5 ? 0.5 : 0.3,
        };
      },
      /* chance to go to the body; high: his hands are up (undefined: not seen) */
      body: high => Math.min(0.7, (high === undefined || rnd() > lv.eye ? 0.2 : high ? 0.5 : 0.08) * st.body),
      /* the punch he had not stopped: chance to stop it all the same */
      save: known =>
        clamp(lv.save * st.guard + known + (S.burst() ? 0.3 * mind : 0) + (rest ? 0.15 * mind : 0), 0, 0.9),
    };
    return S;
  }
  Adversaire.STYLES = STYLES;
  Adversaire.any = rnd => {
    const L = Object.keys(STYLES);
    return L[Math.min(L.length - 1, Math.floor((rnd || Math.random)() * L.length))];
  };
  g.Adversaire = Adversaire;
})(typeof window !== 'undefined' ? window : globalThis);
