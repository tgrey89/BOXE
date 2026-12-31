/* Endurance of a boxer in the fight, 0 to 1. A game rule, not a measure of the person. Souffle() -> { v,
   dazed, dark, rest(dt), threw(how), took(type, pw, body), power(), hurt() }
   One punch every two seconds can be held for ever, a punch a second for about 40 s, two a second much
   less: beyond three punches in two seconds, each one costs more.
   At zero he is dazed until he has breathed a little: his punches do almost nothing. If he goes on, or is
   hit, dark goes to 1: he sees nothing any more */
(function (g) {
  if (typeof require === 'function') require('../reglages/reglages.js');
  const { BACK, HOLD, BUSY, UP, PUNCH, FORCE, AIR, RUSH, TAKEN, POWER, HURT, DARK } = g.REGLAGES.endurance;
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
      power: () => (S.dazed ? POWER.dazed - POWER.dark * S.dark : POWER.low + POWER.gain * S.v),
      hurt: () => HURT.most - HURT.less * S.v,
    };
    function use(x) {
      if (S.dazed) S.dark = Math.min(1, S.dark + DARK.up * x);
      S.v = Math.max(0, S.v - x);
      if (S.v <= 0) S.dazed = true;
    }
    function rest(dt) {
      since += dt;
      now += dt;
      if (since > HOLD) S.dark = Math.max(0, S.dark - DARK.down * dt);
      S.v = Math.min(1, S.v + BACK * (since < HOLD ? BUSY : 1) * dt);
      if (S.v > UP) {
        S.dazed = false;
        S.dark = 0;
      }
    }
    /* a punch in the air costs more than one that lands; force: 1 = a good punch */
    function threw(type, force = 1) {
      since = 0;
      last = last.filter(t => now - t < RUSH.span);
      last.push(now);
      const rush = Math.max(0, last.length - RUSH.free);
      use(
        (PUNCH + FORCE * Math.min(1.5, force)) * (1 + RUSH.more * Math.min(4, rush)) +
          (type === 'miss' || type === 'far' ? AIR : 0),
      );
    }
    /* a punch to the body takes the breath away */
    function took(type, pw, body) {
      use(type === 'hit' ? (body ? TAKEN.body : TAKEN.head) * pw : type === 'block' ? TAKEN.block * pw : 0);
    }
    return S;
  }
  g.Souffle = Souffle;
})(typeof window !== 'undefined' ? window : globalThis);
