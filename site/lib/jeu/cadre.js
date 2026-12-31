/* Where the camera of the ring stands. Cadre() -> { at(s) -> { from, to } }: it follows both boxers softly.
   s: { me, him: their places, view: 0 three quarters, 1 from behind, 2 from the side, turn: rad given by the
   finger, tall: screen upright, dt }. No screen here */
(function (g) {
  if (typeof require === 'function') ['../reglages/reglages.js', '../commun/m3.js'].forEach(f => require(f));
  const SET = g.REGLAGES.ecran,
    { wrap } = g.M3;
  function Cadre() {
    const mid = [0, 0, 0];
    let way,
      first = true;
    return {
      at({ me, him, view, turn, tall, dt }) {
        const soft = first ? 1 : Math.min(1, dt * 4),
          w = Math.atan2(him[0] - me[0], him[2] - me[2]),
          wide = tall ? 0 : 1;
        for (const i of [0, 2]) mid[i] += ((me[i] + him[i]) / 2 - mid[i]) * soft;
        way = first ? w : way + wrap(w - way) * soft;
        first = false;
        const s = Math.sin(way),
          k = Math.cos(way);
        if (view === 1) {
          const back = SET.BACK.back[wide],
            off = SET.BACK.off[wide],
            ahead = SET.BACK.ahead;
          return {
            from: [mid[0] - s * back - k * off, SET.BACK.h, mid[2] - k * back + s * off],
            to: [mid[0] + s * ahead, SET.BACK.look, mid[2] + k * ahead],
          };
        }
        /* three quarters: from the side, a little behind the person, who stays on the left */
        const place = view ? SET.SIDE : SET.QUARTER,
          q = way + (view ? -Math.PI / 2 : Math.PI + SET.QUARTER.turn[wide]) + turn,
          apart = Math.hypot(me[0] - him[0], me[2] - him[2]),
          d = place.far[wide] + Math.max(0, apart - 1) * 0.8;
        return {
          from: [mid[0] + d * Math.sin(q), place.h, mid[2] + d * Math.cos(q)],
          to: [mid[0], SET.LOOK, mid[2]],
        };
      },
    };
  }
  g.Cadre = Cadre;
})(typeof window !== 'undefined' ? window : globalThis);
