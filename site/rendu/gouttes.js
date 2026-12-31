/* Sweat and blood: they fly on a punch, and what falls on the floor stays. Gouttes(scene, rnd, uH) ->
   { burst(e, blood, wet): e, event of combat.js, tick(dt), clean() } */
function Gouttes(sc, rnd, uH) {
  const T3 = THREE;
  const ND = 900,
    dp = new Float32Array(3 * ND),
    dc = new Float32Array(4 * ND),
    ds = new Float32Array(ND),
    D = Array.from({ length: ND }, () => ({ life: 0 })),
    dg = new T3.BufferGeometry();
  dg.setAttribute('position', new T3.BufferAttribute(dp, 3));
  dg.setAttribute('rgba', new T3.BufferAttribute(dc, 4));
  dg.setAttribute('size', new T3.BufferAttribute(ds, 1));
  const drops = new T3.Points(dg, Nuances.dot(uH, false));
  drops.frustumCulled = false;
  sc.add(drops);
  const NS = 260,
    spots = new T3.InstancedMesh(
      new T3.CircleGeometry(1, 10),
      new T3.MeshStandardMaterial({
        color: new T3.Color('#5a0a0a').convertSRGBToLinear(),
        roughness: 0.35,
        polygonOffset: true,
        polygonOffsetFactor: -4,
      }),
      NS,
    ),
    sm4 = new T3.Matrix4();
  spots.count = 0;
  spots.frustumCulled = false;
  sc.add(spots);
  let ns_ = 0,
    nd = 0;
  const gs = () => rnd() + rnd() + rnd() - 1.5;
  function drop(p, v, size, c, a, life, blood) {
    const d = D[(nd = (nd + 1) % ND)];
    Object.assign(d, { p: p.slice(), v, size, c, a, life, all: life, blood });
  }
  function burst(e, blood, wet) {
    const n = Math.round((45 + 70 * wet) * Math.min(1.5, e.pw || 0.3) * (e.type === 'hit' ? 1 : 0.35)),
      w = e.way,
      l = Math.hypot(...w) || 1;
    for (let i = 0; i < n; i++) {
      const s = 1.1 + 2.9 * rnd();
      drop(
        e.p.map(x => x + 0.05 * gs()),
        [(w[0] / l) * s + 1.1 * gs(), 1.3 + w[1] * 1.1 + 1.3 * gs(), (w[2] / l) * s + 1.1 * gs()],
        0.008 + 0.012 * rnd() * rnd(),
        [0.88, 0.94, 1],
        0.6 + 0.4 * rnd(),
        0.6 + 0.5 * rnd(),
        false,
      );
    }
    if (e.type === 'hit' && e.zone >= 0)
      for (let i = 0; i < 3; i++)
        drop(
          e.p.map(x => x + 0.04 * gs()),
          [(w[0] / l) * 0.7 + 0.3 * gs(), 0.3 + 0.2 * gs(), (w[2] / l) * 0.7 + 0.3 * gs()],
          0.16 + 0.12 * rnd(),
          [0.75, 0.82, 0.95],
          0.09 + 0.07 * wet,
          0.32,
          false,
        );
    if (e.type === 'hit')
      for (let i = 0; i < 26 * blood * (e.pw || 1); i++) {
        const s = 0.8 + 2.2 * rnd();
        drop(
          e.p.map(x => x + 0.03 * gs()),
          [(w[0] / l) * s + 0.8 * gs(), 0.6 + w[1] + 0.9 * gs(), (w[2] / l) * s + 0.8 * gs()],
          0.006 + 0.01 * rnd() * rnd(),
          [0.33, 0.008, 0.01],
          0.95,
          1.5,
          true,
        );
      }
  }
  function tick(dt) {
    for (let i = 0; i < ND; i++) {
      const d = D[i];
      if (d.life > 0) {
        d.life -= dt;
        const mist = d.a < 0.2,
          k = Math.exp(-dt * (mist ? 5 : 0.9));
        d.v = [d.v[0] * k, d.v[1] * k - (mist ? 0.4 : 9.8) * dt, d.v[2] * k];
        d.p = d.p.map((x, j) => x + d.v[j] * dt);
        if (d.p[1] < 0.004) {
          d.life = 0;
          if (d.blood && Math.abs(d.p[0]) < 3 && Math.abs(d.p[2]) < 3)
            stain(d.p, d.size * (0.7 + 1.1 * rnd()));
        }
      }
      dp.set(d.life > 0 ? d.p : [0, -9, 0], 3 * i);
      ds[i] = d.life > 0 ? d.size * (d.a < 0.2 ? 1.6 - (0.6 * d.life) / d.all : 1) : 0;
      if (d.life > 0) dc.set([...d.c, d.a * Math.min(1, (3 * d.life) / d.all)], 4 * i);
    }
    dg.attributes.position.needsUpdate =
      dg.attributes.rgba.needsUpdate =
      dg.attributes.size.needsUpdate =
        true;
  }
  function stain(p, r_) {
    sm4.makeRotationX(-Math.PI / 2);
    sm4.scale(new T3.Vector3(r_, r_ * (0.7 + 0.6 * rnd()), 1));
    sm4.setPosition(p[0], 0.004 + 0.0004 * rnd(), p[2]);
    spots.setMatrixAt(ns_ % NS, sm4);
    ns_++;
    spots.count = Math.min(NS, ns_);
    spots.instanceMatrix.needsUpdate = true;
  }
  return {
    burst,
    tick,
    clean() {
      ns_ = 0;
      spots.count = 0;
      D.forEach(d => {
        d.life = 0;
      });
    },
  };
}
