/* The colours of the person, so that his figure wears them: read on the phone, on a few pictures; only the
   colours are kept, never a picture.
   Tenue.look(get, P, w, h) -> one reading { top, short, leg, skin, glove }, the light of the room taken
   off ; get(x, y): [r, g, b] 0..255 or null outside. P: points of the reader, px.
   Tenue() -> { add(reading), colors() -> null or { me, him } } : him is made as different as possible.
   bare: no shirt; when in doubt, a shirt */
(function (g) {
  if (typeof require === 'function') ['../reglages/reglages.js', '../commun/m3.js'].forEach(f => require(f));
  const lum = c => 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2],
    { clamp, middle } = g.M3,
    { ENOUGH, WHITE, TINT, KEEP, SKINS, HAIRS, BARE } = g.REGLAGES.couleurs;
  const mix = (a, b, w) => [a[0] + (b[0] - a[0]) * w, a[1] + (b[1] - a[1]) * w];
  /* colour of a group of points: the most usual one, not the mean: folds, letters and a glove in front do
     not count */
  function usual(L) {
    L = L.filter(Boolean);
    if (L.length < 3) return null;
    const c = [0, 1, 2].map(i => middle(L.map(p => p[i]))),
      near = L.map(p => [Math.hypot(...p.map((v, i) => v - c[i])), p])
        .sort((a, b) => a[0] - b[0])
        .slice(0, Math.ceil(L.length * 0.6))
        .map(x => x[1]);
    return [0, 1, 2].map(i => middle(near.map(p => p[i])));
  }
  /* the light of the room, on the whole picture: its tint (a yellow lamp) and its strength. Bare greys
     come back grey */
  function light(get, w, h) {
    const L = [];
    for (let y = 0; y < 14; y++)
      for (let x = 0; x < 10; x++) {
        const c = get(Math.round(((x + 0.5) * w) / 10), Math.round(((y + 0.5) * h) / 14));
        if (c && Math.max(...c) < 250) L.push(c);
      }
    if (L.length < 30) return [1, 1, 1];
    const m = [0, 1, 2].map(i => L.reduce((a, c) => a + c[i], 0) / L.length),
      grey = (m[0] + m[1] + m[2]) / 3,
      hi = L.map(lum).sort((a, b) => a - b)[Math.floor(L.length * 0.85)],
      k = clamp(WHITE / Math.max(30, hi), 0.9, 1.7);
    return m.map(v => k * (1 + TINT * (grey / Math.max(8, v) - 1)));
  }
  function look(get0, P, w, h) {
    const K = light(get0, w, h),
      get = (x, y) => {
        const c = get0(x, y);
        return c && c.map((v, i) => Math.min(255, v * K[i]));
      },
      leg = [];
    const sh = [P[16], P[17]],
      hip = [P[1], P[2]],
      at = p => get(Math.round(p[0]), Math.round(p[1])),
      top = [],
      short = [],
      skin = [],
      glove = [],
      W = Math.hypot(P[25][0] - P[26][0], P[25][1] - P[26][1]);
    for (const v of [0.4, 0.55, 0.7, 0.85])
      for (const u of [0.2, 0.35, 0.5, 0.65, 0.8])
        top.push(at(mix(mix(sh[0], sh[1], u), mix(hip[0], hip[1], u), v)));
    for (const j of [0, 1]) {
      for (const v of [0.15, 0.25, 0.35, 0.45])
        for (const s of [-0.12, 0, 0.12]) {
          const a = mix(P[1 + j], P[4 + j], v),
            d = Math.hypot(P[1][0] - P[2][0], P[1][1] - P[2][1]);
          short.push(at([a[0] + s * d, a[1]]));
        }
      for (const v of [0.25, 0.4, 0.55, 0.7]) leg.push(at(mix(P[4 + j], P[7 + j], v)));
      /* the glove goes on after the wrist, the way of the forearm */
      for (const v of [1.05, 1.18, 1.3]) glove.push(at(mix(P[18 + j], P[20 + j], v)));
    }
    /* the face, between nose and ears; the forehead a little above */
    for (const e of [25, 26])
      for (const v of [0.2, 0.4, 0.6]) {
        const p = mix(P[24], P[e], v);
        skin.push(at(p), at([p[0], p[1] - 0.18 * W]));
      }
    return { top: usual(top), short: usual(short), leg: usual(leg), skin: usual(skin), glove: usual(glove) };
  }
  const hsl = c => {
    const [r, g_, b] = c.map(v => v / 255),
      M = Math.max(r, g_, b),
      m = Math.min(r, g_, b),
      l = (M + m) / 2,
      d = M - m;
    if (d < 0.004) return [0, 0, l];
    const s = d / (1 - Math.abs(2 * l - 1)),
      h = M === r ? ((g_ - b) / d + 6) % 6 : M === g_ ? (b - r) / d + 2 : (r - g_) / d + 4;
    return [60 * h, Math.min(1, s), l];
  };
  const hex = ([h, s, l]) => {
    const f = n => {
      const k = (n + h / 30) % 12;
      return Math.round(255 * (l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1))))
        .toString(16)
        .padStart(2, '0');
    };
    return '#' + f(0) + f(8) + f(4);
  };
  const rgb = x => [1, 3, 5].map(i => parseInt(x.slice(i, i + 2), 16));
  /* cloth: the light of a room is weak, the ring is bright; a grey stays grey */
  const cloth = c => {
    const [h, s, l] = hsl(c);
    return [h, clamp(s * clamp((s - 0.05) * 3.2, 0.3, 1.15), 0, 0.85), clamp(l * 1.12, 0.07, 0.86)];
  };
  /* skin has a warm hue; what has not (a mask, a wall, a glove) is not believed */
  const skinny = c => {
    const [h, s, l] = hsl(c);
    return (h < 50 || h > 340) && s > 0.1 && l > 0.1 && l < 0.93;
  };
  const naked = (top, face) => {
    if (!face || !skinny(top)) return false;
    const [a, b] = [hsl(top), hsl(face)],
      turn = Math.abs(((a[0] - b[0] + 540) % 360) - 180),
      l = lum(top) / lum(face);
    return turn < BARE.hue && Math.abs(a[1] - b[1]) < BARE.sat && l > BARE.light[0] && l < BARE.light[1];
  };
  const apart = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]));
  function Tenue() {
    let L = [];
    const part = k => {
      const Q = L.map(x => x[k]).filter(Boolean);
      return Q.length < ENOUGH ? null : usual(Q);
    };
    function colors() {
      const top = part('top'),
        short = part('short');
      if (!top) return null;
      const faces = L.map(x => x.skin).filter(c => c && skinny(c)),
        skin = faces.length >= ENOUGH ? usual(faces) : null,
        glove = part('glove'),
        leg = part('leg'),
        long =
          !!leg &&
          !!short &&
          (apart(leg, short) < 25 || apart(leg, short) < (skin ? 0.8 * apart(leg, skin) : 45)),
        T = cloth(top),
        S = short ? cloth(short) : [T[0], T[1], T[2] * 0.8];
      /* the room dims the skin: weighed against what a face gives, not against white */
      const l = skin ? lum(skin) * 1.15 : 165,
        i = skin
          ? SKINS.reduce(
              (b, x, n) => (Math.abs(lum(rgb(x)) - l) < Math.abs(lum(rgb(SKINS[b])) - l) ? n : b),
              0,
            )
          : 1;
      /* bare hands: the figure keeps red gloves. Gloves are told from skin and from the shirt */
      const G =
        glove && (!skin || apart(glove, skin) > 60) && hsl(glove)[1] > 0.25
          ? cloth(glove)
          : [357, 0.68, 0.46];
      /* the other one: light against dark, opposite hue; a grey has no hue: then a strong colour */
      const dark = T[2] < 0.45,
        hue = T[1] > 0.16 ? (T[0] + 180) % 360 : 215,
        far = [hue, 0.75, dark ? 0.62 : 0.24],
        gh = (G[0] + 180) % 360,
        j = i < 3 ? 4 : 0;
      return {
        me: {
          skin: SKINS[i],
          top: hex(T),
          short: hex(S),
          glove: hex(G),
          leg: long ? hex(S) : null,
          trim: hex(S),
          hair: HAIRS.light,
          bare: naked(top, skin),
        },
        him: {
          skin: SKINS[j],
          top: hex(far),
          short: hex([hue, 0.75, dark ? 0.5 : 0.16]),
          glove: hex([gh, 0.75, 0.42]),
          hair: j > 2 ? HAIRS.dark : HAIRS.light,
          bare: true,
        },
      };
    }
    return {
      add(x) {
        L.push(x);
        if (L.length > KEEP) L.shift();
      },
      get n() {
        return L.length;
      },
      colors,
    };
  }
  Tenue.look = look;
  g.Tenue = Tenue;
})(typeof window !== 'undefined' ? window : globalThis);
