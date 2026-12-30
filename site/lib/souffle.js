/* Endurance of a boxer in the fight, 0 to 1. A game rule, not a measure of the person. Souffle() -> { v,
   dazed, dark, rest(dt), threw(how), took(type, pw, body), power(), hurt() }
   One punch every two seconds can be held for ever, a punch a second for about 40 s, two a second much
   less: beyond three punches in two seconds, each one costs more.
   At zero he is dazed until he has breathed a little: his punches do almost nothing. If he goes on, or is
   hit, dark goes to 1: he sees nothing any more */
(function (g) {
  const BACK = 0.065 /* per s */,
    HOLD = 0.8 /* s after a punch: breathing is slow */,
    BUSY = 0.3,
    UP = 0.25;
  function Souffle() {
    let since = 9,
      now = 0,
      last = [];
    const S = {
      v: 1,
      dazed: false,
      dark: 0,
      rest,
      threw,
      took,
      power: () => (S.dazed ? 0.2 - 0.15 * S.dark : 0.5 + 0.5 * S.v),
      hurt: () => 1.6 - 0.6 * S.v,
    };
    function use(x) {
      if (S.dazed) S.dark = Math.min(1, S.dark + 5 * x);
      S.v = Math.max(0, S.v - x);
      if (S.v <= 0) S.dazed = true;
    }
    function rest(dt) {
      since += dt;
      now += dt;
      if (since > HOLD) S.dark = Math.max(0, S.dark - 0.3 * dt);
      S.v = Math.min(1, S.v + BACK * (since < HOLD ? BUSY : 1) * dt);
      if (S.v > UP) {
        S.dazed = false;
        S.dark = 0;
      }
    }
    /* a punch in the air costs more than one that lands; force: 1 = a good punch */
    function threw(type, force = 1) {
      since = 0;
      last = last.filter(t => now - t < 2);
      last.push(now);
      const rush = Math.max(0, last.length - 3);
      use(
        (0.036 + 0.018 * Math.min(1.5, force)) * (1 + 0.35 * Math.min(4, rush)) +
          (type === 'miss' || type === 'far' ? 0.015 : 0),
      );
    }
    /* a punch to the body takes the breath away */
    function took(type, pw, body) {
      use(type === 'hit' ? (body ? 0.085 : 0.065) * pw : type === 'block' ? 0.03 * pw : 0);
    }
    return S;
  }
  g.Souffle = Souffle;
})(typeof window !== 'undefined' ? window : globalThis);
