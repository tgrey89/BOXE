/* The way from the tunnel to the ring, only drawn during the entrance: lit door, smoke, strips of light,
   public on both sides, beams over the ring. Allee(scene, rnd, uH, set)
   -> { show(on), follow(p), tick(dt), group }.
   set: REGLAGES.entree. Nothing here casts a shadow, nothing adds a lamp: the phone keeps its speed */
function Allee(sc, rnd, uH, set) {
  const T3 = THREE,
    G = new T3.Group(),
    { FLOOR, DOOR, START } = set,
    { at: Z, wide: W, high: H, deep } = DOOR,
    lin = c => new T3.Color(c).convertSRGBToLinear(),
    flat = (c, o) => new T3.MeshBasicMaterial({ color: lin(c), fog: false, ...o }),
    put = (geo, mat, x, y, z) => {
      const m = new T3.Mesh(geo, mat);
      m.position.set(x, y, z);
      G.add(m);
      return m;
    },
    paint = (w, h, f) => {
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      f(c.getContext('2d'), w, h);
      const t = new T3.CanvasTexture(c);
      t.encoding = T3.sRGBEncoding;
      return t;
    },
    glow = (map, c, o) =>
      flat(c, {
        map,
        transparent: true,
        depthWrite: false,
        blending: T3.AdditiveBlending,
        side: T3.DoubleSide,
        ...o,
      });
  /* a soft round light, and a light that fades to one side */
  const round = paint(128, 128, (x, w) => {
      const g = x.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
      for (const [k, a] of [
        [0, 1],
        [0.25, 0.55],
        [0.55, 0.16],
        [1, 0],
      ])
        g.addColorStop(k, `rgba(255,255,255,${a})`);
      x.fillStyle = g;
      x.fillRect(0, 0, w, w);
    }),
    fade = paint(8, 128, (x, w, h) => {
      const g = x.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#fff');
      g.addColorStop(0.35, 'rgb(96,96,96)');
      g.addColorStop(1, '#000');
      x.fillStyle = g;
      x.fillRect(0, 0, w, h);
    });
  /* the tunnel: dark walls, hoops of light, tubes of light at the end. Open on the side of the hall */
  const dark = flat('#070b14', { side: T3.BackSide }),
    line = flat('#9fd0ff'),
    dim = flat('#2f62ad');
  put(
    new T3.BoxGeometry(W, H, deep),
    [dark, dark, dark, dark, dark, flat('#000', { visible: false })],
    0,
    FLOOR + H / 2,
    Z + deep / 2,
  );
  for (const d of [0.9, 1.8, 2.7]) {
    for (const s of [-1, 1])
      put(new T3.BoxGeometry(0.02, H, 0.05), dim, s * (W / 2 - 0.02), FLOOR + H / 2, Z + d);
    put(new T3.BoxGeometry(W, 0.02, 0.05), dim, 0, FLOOR + H - 0.02, Z + d);
  }
  const tubes = paint(256, 256, (x, w, h) => {
    x.fillStyle = '#081226';
    x.fillRect(0, 0, w, h);
    x.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 7; i++)
      for (const [r, c] of [
        [26, 'rgba(38,84,170,.34)'],
        [11, 'rgba(80,140,235,.45)'],
        [3.5, 'rgba(235,245,255,1)'],
      ]) {
        x.fillStyle = c;
        x.fillRect(((i + 0.5) * w) / 7 - r / 2, 0, r, h);
      }
  });
  put(
    new T3.PlaneGeometry(W, H),
    flat('#fff', { map: tubes }),
    0,
    FLOOR + H / 2,
    Z + deep - 0.02,
  ).rotation.y = Math.PI;
  const halo = put(new T3.PlaneGeometry(4.4, 3.6), glow(round, '#2a4f92'), 0, FLOOR + 1.1, Z + deep - 0.1);
  /* its frame, with a line of light */
  const steel = new T3.MeshStandardMaterial({ color: lin('#171c27'), roughness: 0.45, metalness: 0.4 });
  for (const s of [-1, 1]) {
    put(new T3.BoxGeometry(0.2, H + 0.34, 0.5), steel, s * (W / 2 + 0.1), FLOOR + H / 2 + 0.17, Z);
    put(new T3.BoxGeometry(0.035, H, 0.02), line, s * (W / 2 + 0.05), FLOOR + H / 2, Z - 0.26);
  }
  put(new T3.BoxGeometry(W, 0.34, 0.5), steel, 0, FLOOR + H + 0.17, Z);
  put(new T3.BoxGeometry(W + 0.13, 0.035, 0.02), line, 0, FLOOR + H + 0.05, Z - 0.26);
  /* the floor of the aisle, the light of the door lying on it, a strip on each side */
  const from = 3.35,
    long = Z + deep - from,
    half = W / 2 + 0.1,
    mid = from + long / 2,
    carpet = new T3.MeshStandardMaterial({ color: lin('#0a0d14'), roughness: 1 });
  {
    const f = put(new T3.PlaneGeometry(2 * half, long), carpet, 0, FLOOR + 0.004, mid);
    f.rotation.x = -Math.PI / 2;
    f.receiveShadow = true;
    const l = put(new T3.PlaneGeometry(2 * half, long), glow(fade, '#0b1a36'), 0, FLOOR + 0.01, mid);
    l.rotation.x = -Math.PI / 2;
    l.rotation.z = Math.PI;
  }
  for (const s of [-1, 1]) {
    put(new T3.BoxGeometry(0.03, 0.03, Z - from), line, s * half, FLOOR + 0.02, (from + Z) / 2);
    const g = put(
      new T3.PlaneGeometry(0.7, Z - from),
      glow(
        paint(64, 8, (x, w, h) => {
          const g = x.createLinearGradient(0, 0, w, 0);
          g.addColorStop(0, '#000');
          g.addColorStop(0.5, '#fff');
          g.addColorStop(1, '#000');
          x.fillStyle = g;
          x.fillRect(0, 0, w, h);
        }),
        '#15336a',
      ),
      s * half,
      FLOOR + 0.014,
      (from + Z) / 2,
    );
    g.rotation.x = -Math.PI / 2;
    /* barriers */
    for (const y of [0.5, 0.95]) {
      const r = put(
        new T3.CylinderGeometry(0.02, 0.02, Z - from - 0.3, 6),
        steel,
        s * (half + 0.05),
        FLOOR + y,
        (from + Z) / 2,
      );
      r.rotation.x = Math.PI / 2;
    }
  }
  /* people along the aisle, against the light: dark, an edge of blue, some arms and telephones up */
  const crowd = [0, 1, 2].map(() =>
      paint(512, 256, (x, w, h) => {
        for (let k = 1; k >= 0; k--)
          for (let i = 0; i < 6; i++) {
            const X = ((i + 0.5 + 0.35 * (rnd() - 0.5) + 0.5 * k) * w) / 6.3,
              y = h * (0.36 - 0.08 * k) + 26 * (rnd() - 0.5),
              r = 15 + 2 * rnd(),
              up = rnd() < 0.3,
              side = rnd() < 0.5 ? -1 : 1,
              phone = up && rnd() < 0.6;
            const one = (c, d) => {
              x.fillStyle = x.strokeStyle = c;
              x.beginPath();
              x.ellipse(X + d, y + d / 2, r * 0.82, r, 0, 0, 7);
              x.fill();
              x.beginPath();
              x.ellipse(X + d, y + 74, r * 2.15, 54, 0, 0, 7);
              x.fill();
              x.fillRect(X - r * 2.1 + d, y + 70, r * 4.2, h);
              if (up) {
                x.lineWidth = r * 0.72;
                x.lineCap = x.lineJoin = 'round';
                x.beginPath();
                x.moveTo(X + side * r * 1.7 + d, y + 44);
                x.lineTo(X + side * r * 2.3 + d, y + 2);
                x.lineTo(X + side * r * 1.6 + d, y - 38);
                x.stroke();
              }
            };
            one(k ? '#1b2740' : '#2c4066', side * 2.2);
            one(k ? '#080b12' : '#04060a', 0);
            if (phone) {
              x.fillStyle = '#cfe4ff';
              x.fillRect(X + side * r * 1.6 - 6, y - 54, 12, 18);
            }
          }
      }),
    ),
    rows = [];
  for (const s of [-1, 1])
    for (let i = 0; i < 6; i++) {
      const m = put(
        new T3.PlaneGeometry(2.7, 1.5),
        new T3.MeshBasicMaterial({
          map: crowd[(i + (s > 0 ? 1 : 0)) % 3],
          transparent: true,
          alphaTest: 0.5,
        }),
        s * (half + 0.02 + 1.35),
        FLOOR + 0.98,
        from + 0.55 + i * 0.78,
      );
      m.material.side = T3.DoubleSide;
      if (i % 2) m.scale.x = -1;
      rows.push({ m, y: m.position.y, p: 6.28 * rnd(), v: 3 + 2.5 * rnd() });
    }
  /* beams: cones of light in the smoke, brighter where the eye looks through more of it */
  const uT = { value: 0 },
    uP = { value: new T3.Vector3(0, FLOOR, START) }, // where he is
    beams = [],
    beam = (c, from, to, r, a, sway = 0.07) => {
      const A = new T3.Vector3(...from),
        d = new T3.Vector3(...to).sub(A),
        geo = new T3.CylinderGeometry(0.06, r, d.length(), 28, 1, true),
        m = put(geo, Nuances.beam({ uT, uC: { value: lin(c) }, uA: { value: a * set.BEAMS } }), 0, 0, 0);
      geo.translate(0, -d.length() / 2, 0);
      m.position.copy(A);
      const q = new T3.Quaternion().setFromUnitVectors(new T3.Vector3(0, -1, 0), d.normalize());
      m.quaternion.copy(q);
      const b = { m, q, sway, p: 6.28 * rnd(), v: 0.5 + 0.4 * rnd() };
      beams.push(b);
      return b;
    };
  for (const [x, z] of [
    [-1.9, -1.9],
    [1.9, -1.9],
    [-1.9, 1.9],
    [1.9, 1.9],
  ])
    beam('#ffe6c0', [x, 5.6, z], [x * 0.3, 0, z * 0.3], 1.15, 0.45);
  /* a row of lamps over the door, turned towards the hall: they sweep the aisle */
  const lamp = new T3.CylinderGeometry(0.1, 0.13, 0.24, 14);
  put(new T3.CylinderGeometry(0.03, 0.03, 5.4, 8), steel, 0, FLOOR + 3.55, Z - 0.35).rotation.z = Math.PI / 2;
  for (const [x, to, c, a] of [
    [-2.3, 0.9, '#7fb0ff', 0.75],
    [-1.15, -1.5, '#ffe2b8', 0.65],
    [-0.4, 0.35, '#bcd8ff', 0.75],
    [0.4, -0.35, '#bcd8ff', 0.75],
    [1.15, 1.5, '#ffe2b8', 0.65],
    [2.3, -0.9, '#7fb0ff', 0.75],
  ]) {
    const at = [x, FLOOR + 3.4, Z - 0.4];
    beam(c, at, [x + to, FLOOR, Z - 4.3], 0.62, a, 0.16);
    put(lamp, steel, x, at[1] + 0.06, at[2] + 0.06).rotation.x = 0.85;
    put(new T3.PlaneGeometry(0.85, 0.85), glow(round, c), x, at[1], at[2] - 0.12);
  }
  /* and the one that follows him */
  const SPOT = [1.5, FLOOR + 5.2, 4.1],
    spot = beam('#fff3dc', SPOT, [0, FLOOR, 8], 0.75, 0.8, 0);
  /* smoke: large soft spots that drift */
  const N = 64,
    LOW = 34 /* rolling on the floor of the aisle */,
    DOOR_ = 50 /* pouring out of the door */,
    P = new Float32Array(3 * N),
    C = new Float32Array(4 * N),
    R = new Float32Array(N),
    smoke = new T3.BufferGeometry(),
    puff = Array.from({ length: N }, (_, i) => {
      const low = i < LOW,
        door = !low && i < DOOR_;
      return {
        x: (low ? 1.25 : door ? 0.75 : 2.6) * (2 * rnd() - 1),
        y: FLOOR + (low ? 0.05 + 0.3 * rnd() : door ? 0.3 + 1.5 * rnd() : 1.6 + 1.8 * rnd()),
        z: low ? from + 0.8 + (Z - from) * rnd() : door ? Z + 1.6 * rnd() - 0.4 : Z - 0.6 - 2.6 * rnd(),
        a: low ? 0.27 : door ? 0.15 : 0.2,
        v: 0.1 + 0.2 * rnd(),
        p: 6.28 * rnd(),
      };
    });
  puff.forEach((q, i) => {
    R[i] = 1.4 + 1.2 * rnd();
    C.set([0.4, 0.55, 0.88, q.a * set.SMOKE], 4 * i);
  });
  smoke.setAttribute('position', new T3.BufferAttribute(P, 3));
  smoke.setAttribute('rgba', new T3.BufferAttribute(C, 4));
  smoke.setAttribute('size', new T3.BufferAttribute(R, 1));
  const mist = new T3.Points(smoke, Nuances.mist(uH, uT, uP, { value: FLOOR }));
  mist.frustumCulled = false;
  G.add(mist);
  G.visible = false;
  sc.add(G);
  return {
    group: G,
    /* p: where he walks */
    follow(p) {
      uP.value.set(p[0], p[1] + 0.9, p[2]);
      const d = new T3.Vector3(p[0] - SPOT[0], p[1] - SPOT[1], p[2] - SPOT[2]).normalize();
      spot.q.setFromUnitVectors(new T3.Vector3(0, -1, 0), d);
    },
    show(on) {
      G.visible = on;
    },
    tick(dt) {
      if (!G.visible) return;
      const t = (uT.value += dt);
      for (const b of beams) {
        b.m.quaternion.copy(b.q);
        b.m.rotateX(b.sway * Math.sin(t * b.v + b.p));
        b.m.rotateZ(b.sway * Math.cos(t * b.v * 0.8 + b.p));
      }
      for (const r of rows) r.m.position.y = r.y + 0.035 * Math.max(0, Math.sin(t * r.v + r.p));
      halo.material.opacity = 0.85 + 0.15 * Math.sin(t * 1.3);
      puff.forEach((q, i) =>
        P.set(
          [
            q.x + 0.25 * Math.sin(t * q.v + q.p),
            q.y + 0.06 * Math.sin(t * 0.5 + q.p),
            q.z - ((t * q.v) % 1.2),
          ],
          3 * i,
        ),
      );
      smoke.attributes.position.needsUpdate = true;
    },
  };
}
