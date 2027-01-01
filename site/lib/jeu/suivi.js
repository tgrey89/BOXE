/* Between two readings of the camera, 8 to 15 a second, the figure must go on, without a jolt and without
   being late. Suivi(strong, ahead) -> follow(x, t, dt) -> the list of numbers now. x: the last reading,
   t: its time, dt: time since the last picture. Each number is drawn by a spring that never bounces, towards
   where the reading is going. strong: of the spring, 1/s. ahead: how much of its speed is believed */
(function (g) {
  if (typeof require === 'function') require('../reglages/reglages.js');
  const { HOLD, FADE } = g.REGLAGES.suivi;
  function Suivi(strong, ahead) {
    let now = null,
      speed,
      way,
      last,
      at = null,
      age = 0;
    return (x, t, dt) => {
      if (!now) {
        now = x.slice();
        speed = x.map(() => 0);
        way = speed.slice();
        last = now.slice();
        at = t;
      }
      age += dt;
      if (t !== at) {
        const d = Math.max(0.04, t - at);
        /* lost for a while: the jump is not a speed */
        way = x.map((v, i) => (d > 0.4 ? 0 : (v - last[i]) / d));
        last = x.slice();
        at = t;
        age = 0;
      }
      /* no news: back to what was read */
      const on = ahead * Math.min(age, HOLD) * Math.max(0, Math.min(1, 1 - (age - HOLD) / FADE)),
        e = Math.exp(-strong * dt);
      for (let i = 0; i < now.length; i++) {
        const goal = last[i] + way[i] * on,
          a = now[i] - goal,
          b = (speed[i] + strong * a) * dt;
        now[i] = goal + (a + b) * e;
        speed[i] = (speed[i] - strong * b) * e;
      }
      return now;
    };
  }
  g.Suivi = Suivi;
})(typeof window !== 'undefined' ? window : globalThis);
