/* Is he well placed in the picture, and how to put it right? No screen, no camera.
   Cadrage(P, W, H, light) -> { feet: both ankles are in the picture, tilt: they are cut but there is room
   above the head, turning the phone down is enough, dark: too little light to read the fists }
   P: points of the body, px ; light: mean of the picture, 0 to 255 (lightOf in image.js), or null */
(function (g) {
  if (typeof require === 'function') require('../reglages/reglages.js');
  const { EDGE, FOOT, ROOM, DARK } = g.REGLAGES.cadrage;
  g.Cadrage = (P, W, H, light = null) => {
    const inside = i => P[i][0] > 0 && P[i][0] < W && P[i][1] > 0.01 * H && P[i][1] < EDGE * H,
      feet = inside(7) && inside(8),
      low = Math.max(P[7][1], P[8][1]) / H,
      top = Math.min(...[24, 25, 26].map(i => P[i][1])) / H;
    return {
      feet,
      tilt: low >= EDGE && top - (low - FOOT) > ROOM,
      dark: light !== null && light < DARK,
    };
  };
})(typeof window !== 'undefined' ? window : globalThis);
