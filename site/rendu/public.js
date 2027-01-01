/* The hall: rows of people in the dark, who rise on a good punch, and the flashes of the cameras.
   Public(scene, rnd, uH) -> { tick(dt), cheer(x): they rise a little more, warm(x): at least that lively,
   0 to 1, calm(), door(on): the opening of the tunnel (allee.js) } */
function Public(sc, rnd, uH) {
  const T3 = THREE;
  const gs = () => rnd() + rnd() + rnd() - 1.5;
  /* the public is one painted picture behind the ropes: one drawing for the graphics chip */
  const uT = { value: 0 },
    uX = { value: 0 },
    { DOOR, FLOOR } = REGLAGES.entree,
    /* the picture goes once round the hall, 5.2 m high from -0.85 */
    uD = {
      value: new T3.Vector3(DOOR.wide / 2 / (2 * Math.PI * DOOR.at), (FLOOR + DOOR.high + 0.85) / 5.2, 0),
    },
    seats = [];
  {
    const c = document.createElement('canvas'),
      W_ = (c.width = 1024),
      H_ = (c.height = 256),
      x = c.getContext('2d');
    x.fillStyle = '#06080d';
    x.fillRect(0, 0, W_, H_);
    for (let k = 9; k >= 0; k--) {
      const y = 34 + (H_ - 34) * Math.pow(1 - k / 10, 1.15),
        z = 8.5 + (9 - k) * 1.35,
        l = 1 - 0.085 * k,
        n = Math.round(W_ / (z * 1.75));
      for (let i = 0; i < n; i++) {
        if (rnd() < 0.06) continue;
        const px = ((i + 0.5 * (k % 2) + 0.22 * gs()) * W_) / n,
          py = y + 2.5 * gs(),
          t = rnd(),
          v = (0.45 + 0.55 * rnd()) * l;
        const one = X => {
          x.fillStyle = `hsl(${[215, 225, 20, 0, 150][Math.floor(5 * t)]},${10 + 18 * t}%,${4 + 11 * v}%)`;
          x.beginPath();
          x.ellipse(X, py + z * 1.25, z * 0.78, z * 0.95, 0, 0, 7);
          x.fill();
          x.fillStyle = `hsl(20,${22 + 10 * t}%,${6 + 13 * v}%)`;
          x.beginPath();
          x.ellipse(X, py, z * 0.34, z * 0.42, 0, 0, 7);
          x.fill();
        };
        one(px);
        if (px < 20) one(px + W_);
        if (px > W_ - 20) one(px - W_);
        if (k > 2) seats.push([px / W_, 1 - py / H_]);
      }
    }
    const t = new T3.CanvasTexture(c);
    t.wrapS = T3.RepeatWrapping;
    const wall = new T3.Mesh(
      new T3.CylinderGeometry(10.5, 8.2, 5.2, 40, 1, true),
      Nuances.wall({ t: { value: t }, uT, uX, uD }),
    );
    wall.position.y = 1.75;
    sc.add(wall);
  }
  const seat = () => {
    const p = seats[Math.floor(rnd() * seats.length)],
      u = ((p[0] + Math.floor(3 * rnd())) / 3) * 2 * Math.PI,
      q = 8.1 + 2.3 * p[1];
    return [q * Math.sin(u), -0.85 + 5.2 * p[1], q * Math.cos(u)];
  };
  const NF = 40,
    fp = new Float32Array(3 * NF).fill(-99),
    fc = new Float32Array(4 * NF),
    fs = new Float32Array(NF),
    fg = new T3.BufferGeometry(),
    FL = Array.from({ length: NF }, () => ({ l: 0 }));
  fg.setAttribute('position', new T3.BufferAttribute(fp, 3));
  fg.setAttribute('rgba', new T3.BufferAttribute(fc, 4));
  fg.setAttribute('size', new T3.BufferAttribute(fs, 1));
  const fm = new T3.Points(fg, Nuances.dot(uH, true));
  fm.frustumCulled = false;
  sc.add(fm);
  let mood = 0,
    nf = 0,
    due = 0.3;
  function tick(dt) {
    uT.value += dt;
    mood *= Math.exp(-dt / 1.1);
    uX.value += (Math.min(1, mood) - uX.value) * Math.min(1, dt * 6);
    due -= dt * (5 + 38 * Math.max(0, mood - 0.3));
    while (due < 0) {
      due += 0.4 + 1.2 * rnd();
      const p = seat(),
        i = (nf = (nf + 1) % NF);
      FL[i].l = 1;
      FL[i].s = 0.5 + 0.8 * rnd();
      fp.set(p, 3 * i);
    }
    for (let i = 0; i < NF; i++) {
      const q = FL[i];
      if (q.l > 0.02) q.l *= Math.exp(-dt / 0.075);
      else q.l = 0;
      fs[i] = q.l ? 1.5 * q.s : 0;
      fc.set([0.86, 0.93, 1, q.l], 4 * i);
    }
    for (const k in fg.attributes) fg.attributes[k].needsUpdate = true;
  }
  return {
    tick,
    cheer(x) {
      mood = Math.min(1.4, mood + x);
    },
    warm(x) {
      mood = Math.max(mood, x);
    },
    calm() {
      mood = 0;
    },
    door(on) {
      uD.value.z = on ? 1 : 0;
    },
  };
}
