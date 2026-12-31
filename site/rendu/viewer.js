/* 3D viewer (same as the offline page). startViewer(D, NOTE) builds it inside #viewer and returns
   {dispose} */
const VIEWER_HTML =
  '<div id="stage"><canvas id="v"></canvas><div id="st" role="status"></div><div id="card" hidden><b id="ct"></b><p id="cf"></p><p class="ad" id="ca"></p><div class="row"><span class="n" id="cn"></span><button id="cx">Continuer</button></div></div></div>\n<div class="tl"><div class="bar"><div id="mk"></div><input id="sl" type="range" min="0" value="0" aria-label="Instant"></div><span id="tx"></span></div>\n<div class="tr"><button id="pv" aria-label="Coup précédent"><svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 5 9 12l10 7zM5 5v14"/></svg></button><button id="pl" aria-label="Lecture"><span class="a"><svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 4.5v15l12-7.5z"/></svg></span><span class="b"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 5v14M16 5v14" stroke-width="4"/></svg></span></button><button id="nx" aria-label="Coup suivant"><svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 5 10 7-10 7zM19 5v14"/></svg></button><i></i><button id="sp" aria-label="Vitesse">×0,25</button><button id="sn" aria-label="Son"><span class="a"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16.5 9a4 4 0 0 1 0 6M19 6.5a8 8 0 0 1 0 11"/></svg></span><span class="b"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9z"/><path d="m17 9.5 5 5m0-5-5 5"/></svg></span></button><button id="gr" aria-label="Réglages d’affichage" aria-expanded="false"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h9m5 0h2M4 17h2m5 0h9"/><circle cx="15.5" cy="7" r="2.3"/><circle cx="8.5" cy="17" r="2.3"/></svg></button></div>\n<div id="opt" hidden><div class="seg"><button data-s="std">Standard</button><button data-s="plus">Amélioré</button></div><div class="seg"><button data-m="real" aria-pressed="true">Réaliste</button><button data-m="wire">Filaire</button><button data-m="both">Les deux</button></div><p class="n">Un doigt pour tourner, deux pour zoomer.<br>En filaire : gauche en vert, droite en rouge.</p></div>\n<div class="seg vw"><button data-v="cam">Caméra</button><button data-v="34">3/4</button><button data-v="side">Profil</button><button data-v="top">Dessus</button><button data-v="bag">Sac</button></div>\n<div class="two pp"><button id="p1">Voir le round</button><button id="p2">Voir avec le coach</button></div>\n<div class="tabs" role="tablist"><button role="tab" data-t="co">Conseils</button><button role="tab" data-t="hi">Coups</button><button role="tab" data-t="me">Mesures</button></div>\n<div id="t-co" role="tabpanel"><div id="co"></div></div>\n<div id="t-hi" role="tabpanel" hidden><p class="n" id="hs0"></p><div id="tb"></div><div id="fixslot"></div></div>\n<div id="t-me" role="tabpanel" hidden><h3>Vitesse des gants</h3><p class="n lg"><i class="L"></i>gauche<i class="R"></i>droite<span>en m/s</span></p><canvas id="c"></canvas><div id="mt"></div><details><summary>Comment c’est calculé</summary><ul id="fb"></ul></details></div>\n';
let viewerTab = 'co';
function startViewer(D, NOTE) {
  document.getElementById('viewer').innerHTML = D.run
    ? VIEWER_HTML.replace('Vitesse des gants', 'Vitesse et appuis')
        .replace('<span>en m/s</span>', '<span>en km/h</span>')
        .replace(
          '<canvas id="c"></canvas>',
          '<canvas id="c"></canvas><p class="n">Barre haute : talon. Pleine : à plat. Basse : avant du pied. Sans barre des deux côtés : en l’air.</p>',
        )
        .replace('>Coups<', '>Appuis<')
        .replace('Voir le round', 'Voir la course')
        .replace('Coup précédent', 'Appui précédent')
        .replace('Coup suivant', 'Appui suivant')
        .replace('>droite<', '>droit<')
    : VIEWER_HTML;
  const N = D.n,
    $ = i => document.getElementById(i),
    V3 = a => new THREE.Vector3(...a);
  const bin = (s, T) => {
    const b = atob(s),
      u = new Uint8Array(b.length);
    for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i);
    return new T(u.buffer);
  };
  const rv = Float32Array.from(bin(D.v, Int16Array), x => x / 8000),
    idx = bin(D.f, Uint16Array),
    wi = bin(D.wi, Uint8Array),
    ww = Float32Array.from(bin(D.ww, Uint8Array), x => x / 255),
    B = D.bones;
  const R = new THREE.WebGLRenderer({ canvas: $('v'), antialias: true, preserveDrawingBuffer: true });
  R.shadowMap.enabled = true;
  R.shadowMap.type = THREE.PCFSoftShadowMap;
  R.outputEncoding = THREE.sRGBEncoding;
  const sc = new THREE.Scene();
  sc.background = new THREE.Color(0xf4f3f0);
  const cam = new THREE.PerspectiveCamera(36, 1, 0.05, 50);
  sc.add(new THREE.HemisphereLight(0xffffff, 0x8c857c, 0.72));
  const sun = new THREE.DirectionalLight(0xfff4e6, 0.85),
    mid = V3(D.center).setY(0);
  sun.position.copy(mid).add(V3([0.25, 4, 0.35]));
  sun.target.position.copy(mid);
  sc.add(sun, sun.target);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -2.2, right: 2.2, top: 2.6, bottom: -2.2 });
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.02;
  const fill = new THREE.DirectionalLight(0xdfe8ff, 0.3);
  fill.position.set(-3, 1.5, -1);
  sc.add(fill);
  const std = (c, r = 0.8, o = {}) =>
    new THREE.MeshStandardMaterial(
      Object.assign({ color: new THREE.Color(c).convertSRGBToLinear(), roughness: r, metalness: 0 }, o),
    );
  const mesh = (g, m, p, parent = sc) => {
    const o = new THREE.Mesh(g, m);
    o.castShadow = o.receiveShadow = true;
    if (p) o.position.set(...p);
    parent.add(o);
    return o;
  };
  const hemi = sc.children[0];
  const floor = mesh(new THREE.PlaneGeometry(14, 14), std(0xd9d6cf, 0.95), [mid.x, 0, mid.z]);
  floor.rotation.x = -Math.PI / 2;
  floor.castShadow = false;
  const grid = new THREE.GridHelper(8, 16, 0xbbb6ac, 0xc9c5bc);
  grid.position.set(mid.x, 0.002, mid.z);
  sc.add(grid);
  /* body */
  const mats = [
      std(D.look.skin, 0.62),
      std(D.look.top, 0.9),
      std(D.look.shorts, 0.85),
      std(D.look.socks, 0.95),
      std(D.look.hair, 0.9),
      std(0xffffff, 0.22),
    ],
    skin = mats[0];
  mats.forEach(m => (m.vertexColors = true));
  mats[1].side = mats[2].side = THREE.DoubleSide;
  const bg = new THREE.BufferGeometry(),
    pos = new Float32Array(rv.length),
    dye = D.p ? Float32Array.from(bin(D.p, Uint8Array), x => x / 255) : new Float32Array(rv.length).fill(1),
    tint = dye.slice();
  bg.setAttribute('color', new THREE.BufferAttribute(tint, 3));
  bg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  bg.setIndex(new THREE.BufferAttribute(idx, 1));
  let o0 = 0;
  D.groups.forEach((n, m) => {
    bg.addGroup(o0 * 3, n * 3, m);
    o0 += n;
  });
  const body = mesh(bg, mats);
  body.frustumCulled = false;
  /* gloves */
  const leathers = [0, 1].map(() => std(0x17181b, 0.42)),
    flesh = std(D.look.skin, 0.62),
    band = std(0x8d9096, 0.5);
  function sph(g, m, r, s, p) {
    const o = mesh(new THREE.SphereGeometry(r, 28, 20), m, p, g);
    o.scale.set(...s);
    return o;
  }
  const gloves = D.gl.map((h, hi) => {
    const leather = leathers[hi],
      g = new THREE.Group(),
      d = V3(h.d),
      th = V3(h.thumb),
      pa = V3(h.palm);
    const x = th.clone().addScaledVector(d, -th.dot(d)).normalize(),
      z = new THREE.Vector3().crossVectors(x, d);
    g.userData = { b: h.b, h: hi, p: V3(h.p), q: new THREE.Matrix4().makeBasis(x, d, z) };
    const s = z.dot(pa) > 0 ? 1 : -1;
    /* one closed shell from forearm cuff to knuckles */
    const c = h.r + 0.006,
      NU = !!D.bare,
      hand = new THREE.Group(),
      P = NU
        ? [
            [-0.095, h.r * 0.7, h.r * 0.7, 0],
            [-0.092, c - 0.004, c - 0.004, 0],
            [-0.02, c - 0.003, c - 0.004, 0],
            [0.004, 0.031, 0.024, 0],
            [0.03, 0.039, 0.027, 0.002],
            [0.06, 0.043, 0.029, 0.004],
            [0.078, 0.042, 0.027, 0.005],
            [0.086, 0.036, 0.02, 0.005],
            [0.088, 0.001, 0.001, 0.005],
          ]
        : [
            [-0.095, h.r * 0.7, h.r * 0.7, 0],
            [-0.092, c, c, 0],
            [-0.055, c + 0.003, c + 0.003, 0],
            [-0.015, c, c, 0],
            [0.012, 0.04, 0.035, 0],
            [0.045, 0.054, 0.045, 0.004],
            [0.085, 0.061, 0.051, 0.008],
            [0.12, 0.058, 0.048, 0.01],
            [0.145, 0.045, 0.038, 0.01],
            [0.158, 0.027, 0.023, 0.01],
            [0.163, 0.001, 0.001, 0.01],
          ];
    const N = 32,
      v = [],
      ix = [];
    P.forEach(([y, a, b, o]) => {
      for (let i = 0; i < N; i++) {
        const f = (i / N) * 2 * Math.PI;
        v.push(a * Math.cos(f), y, b * Math.sin(f) + s * o);
      }
    });
    for (let j = 0; j < P.length - 1; j++)
      for (let i = 0; i < N; i++) {
        const p = j * N + i,
          q = j * N + ((i + 1) % N);
        ix.push(p, p + N, q, q, p + N, q + N);
      }
    const gg = new THREE.BufferGeometry();
    gg.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
    gg.setIndex(ix);
    gg.computeVertexNormals();
    mesh(gg, leather, null, g);
    /* bare: a wrapped hand, four fingers folded on the palm, the thumb across them */
    if (NU) {
      g.add(hand);
      [
        [0.031, 0.083, 0.0118],
        [0.0105, 0.0865, 0.0122],
        [-0.01, 0.085, 0.0116],
        [-0.03, 0.08, 0.0105],
      ].forEach(([a, b, r]) => {
        sph(hand, flesh, r, [1, 1.45, 1.5], [a, b, s * 0.006]);
        sph(hand, flesh, r * 0.95, [1, 1.75, 1.15], [a, b - 0.018, s * 0.031]);
        sph(hand, flesh, r * 0.9, [1, 1.3, 1.1], [a, b - 0.036, s * 0.026]);
      });
    }
    const t = NU
      ? sph(hand, flesh, 0.0125, [1, 2.3, 1], [0.022, 0.052, s * 0.043])
      : sph(g, leather, 0.022, [1, 2.1, 1], [0.047, 0.062, s * 0.022]);
    t.rotation.z = NU ? 1.0 : 0.28;
    /* the hand turns at the wrist: the cuff stays on the forearm, the leather bends in between */
    const p0 = Float32Array.from(v),
      tp = t.position.clone(),
      tq = t.quaternion.clone(),
      QI = new THREE.Quaternion(),
      v_ = new THREE.Vector3();
    let was = 0;
    g.userData.bend = (ax, an) => {
      if (an < 0.004 && was < 0.004) return;
      was = an;
      const P = gg.attributes.position;
      for (let i = 0; i < P.count; i++) {
        v_.fromArray(p0, i * 3);
        const u = Math.max(0, Math.min(1, (v_.y + 0.05) / 0.07));
        P.setXYZ(i, ...v_.applyQuaternion(QI.setFromAxisAngle(ax, an * u * u * (3 - 2 * u))).toArray());
      }
      P.needsUpdate = true;
      gg.computeVertexNormals();
      QI.setFromAxisAngle(ax, an);
      if (NU) {
        hand.quaternion.copy(QI);
        return;
      }
      t.position.copy(tp).applyQuaternion(QI);
      t.quaternion.copy(QI).multiply(tq);
    };
    if (!NU)
      mesh(new THREE.CylinderGeometry(c + 0.0042, c + 0.0042, 0.022, 32, 1, true), band, [0, -0.055, 0], g);
    g.matrixAutoUpdate = false;
    sc.add(g);
    return g;
  });
  const sock = std(D.look.socks, 0.9);
  const caps = D.feet.map(h => {
    const g = new THREE.Group();
    g.userData = { b: h.b };
    let q = new THREE.BufferGeometry();
    q.setAttribute('position', new THREE.Float32BufferAttribute(h.v, 3));
    q.setIndex(h.f);
    q = q.toNonIndexed();
    q.computeVertexNormals();
    mesh(q, sock, null, g);
    g.matrixAutoUpdate = false;
    sc.add(g);
    return g;
  });
  /* running shoes: made on the foot of the figure, slice by slice; the sole comes under it. Same place as
     the lowest points of lib/lecture/foot.js */
  if (D.run)
    D.feet.forEach((h, i) => {
      const v = h.v,
        K = D.scale,
        NS = 26,
        NA = 18,
        cl = (x, a, b) => Math.max(a, Math.min(b, x));
      let y0 = 9,
        y1 = -9,
        z0 = 9;
      for (let k = 0; k < v.length; k += 3) {
        y0 = Math.min(y0, v[k + 1]);
        y1 = Math.max(y1, v[k + 1]);
        z0 = Math.min(z0, v[k + 2]);
      }
      const L = y1 - y0,
        so = D.sole / K,
        sl = [];
      for (let n = 0; n < NS; n++) {
        const s = n / (NS - 1),
          yc = y1 - s * L;
        let a = 9,
          b = -9;
        /* crossings of the edges of the foot with this slice */
        for (let k = 0; k < h.f.length; k += 3)
          for (let e = 0; e < 3; e++) {
            const p = 3 * h.f[k + e],
              q = 3 * h.f[k + ((e + 1) % 3)],
              d = v[q + 1] - v[p + 1],
              u = Math.abs(d) < 1e-9 ? -1 : (yc - v[p + 1]) / d;
            if (u < 0 || u > 1) continue;
            const x = v[p] + u * (v[q] - v[p]);
            a = Math.min(a, x);
            b = Math.max(b, x);
          }
        sl.push(a <= b ? [a, b] : null);
      }
      const have = sl.map((q, n) => (q ? n : -1)).filter(n => n >= 0);
      sl.forEach((q, n) => {
        if (!q) sl[n] = sl[have.reduce((m, k) => (Math.abs(k - n) < Math.abs(m - n) ? k : m), have[0])];
      });
      const avg = (n, j) => {
          let w = 0,
            q = 0;
          for (let k = -3; k <= 3; k++) {
            const m = sl[cl(n + k, 0, NS - 1)],
              e = Math.exp((-k * k) / 4);
            w += e;
            q += e * m[j];
          }
          return q / w;
        },
        S = sl.map((_, n) => {
          const s = n / (NS - 1),
            r = Math.min(
              1,
              Math.sqrt(1 - Math.pow(cl(1 - s / 0.13, 0, 1), 2)) + 0.02,
              Math.sqrt(1 - Math.pow(cl((s - 0.8) / 0.2, 0, 1), 2.4)) + 0.03,
            ),
            a = avg(n, 0),
            b = avg(n, 1);
          return {
            y: y1 + 0.008 - s * (L + 0.022),
            x: (a + b) / 2,
            w: ((b - a) / 2 + 0.004) * r,
            r,
            up:
              (s < 0.3
                ? 0.074
                : s < 0.52
                  ? 0.074 - (0.012 * (s - 0.3)) / 0.22
                  : 0.062 - 0.03 * Math.pow((s - 0.52) / 0.48, 0.8)) * Math.min(1, 0.45 + r * 0.55),
            lift:
              (s > 0.8 ? 0.016 * Math.pow((s - 0.8) / 0.2, 1.7) : 0) +
              (s < 0.06 ? 0.007 * Math.pow((0.06 - s) / 0.06, 1.5) : 0),
          };
        });
      const loft = (ring, m) => {
        const p = [],
          ix = [];
        S.forEach(q => ring(q).forEach(e => p.push(...e)));
        const c = p.length / 3 / NS;
        for (let n = 0; n < NS - 1; n++)
          for (let k = 0; k < c - 1; k++) {
            const a = n * c + k;
            ix.push(a, a + c, a + 1, a + 1, a + c, a + c + 1);
          }
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
        g.setIndex(ix);
        g.computeVertexNormals();
        m.side = THREE.DoubleSide;
        return mesh(g, m, null, caps[i]);
      };
      caps[i].children.slice().forEach(o => {
        o.visible = false;
      });
      const top = z0 + 0.012,
        A = Array.from({ length: NA + 1 }, (_, k) => (Math.PI * k) / NA);
      loft(
        q =>
          A.map(a => [
            q.x + q.w * Math.cos(a) * (1 - 0.1 * Math.sin(a)),
            q.y,
            top + q.lift + (q.up - 0.01) * Math.pow(Math.sin(a), 0.75),
          ]),
        std(D.look.shoes || '#c9c7bd', 0.75),
      );
      loft(
        q => {
          const w = q.w + 0.005 * q.r,
            b = z0 - so + q.lift,
            t = top + q.lift + 0.006,
            o = [];
          o.push([q.x + w * 0.96, q.y, t]);
          o.push([q.x + w * 1.05, q.y, (b + t) / 2]);
          o.push([q.x + w, q.y, b + 0.003]);
          o.push([q.x + w * 0.9, q.y, b]);
          o.push([q.x - w * 0.9, q.y, b]);
          o.push([q.x - w, q.y, b + 0.003]);
          o.push([q.x - w * 1.05, q.y, (b + t) / 2]);
          o.push([q.x - w * 0.96, q.y, t]);
          return o;
        },
        std('#f4f4f0', 0.55),
      );
      loft(
        q => [
          [q.x + q.w * 0.92, q.y, z0 - so + q.lift - 0.0008],
          [q.x - q.w * 0.92, q.y, z0 - so + q.lift - 0.0008],
        ],
        std('#cfe04a', 0.6),
      );
      /* laces */
      for (let k = 0; k < 4; k++) {
        const q = S[Math.round((0.42 + 0.07 * k) * (NS - 1))],
          m = mesh(
            new THREE.CylinderGeometry(0.0022, 0.0022, q.w * 1.05, 6),
            std('#ffffff', 0.6),
            [q.x, q.y, top + q.lift + q.up - 0.0085],
            caps[i],
          );
        m.rotation.z = Math.PI / 2;
      }
    });
  const bag = new THREE.Group();
  sc.add(bag);
  function grain() {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const g = c.getContext('2d'),
      im = g.createImageData(256, 256);
    let s = 7;
    for (let i = 0; i < im.data.length; i += 4) {
      s = (s * 16807) % 2147483647;
      const v = 110 + (s % 60);
      im.data[i] = im.data[i + 1] = im.data[i + 2] = v;
      im.data[i + 3] = 255;
    }
    g.putImageData(im, 0, 0);
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(5, 6);
    return t;
  }
  if (D.ball) {
    const L = V3(D.bt[0]).distanceTo(V3(D.bb[0])),
      r = D.br,
      bl = std(0x17181b, 0.34),
      or = std(0xe8701e, 0.5),
      steel = std(0x8f9298, 0.35, { metalness: 0.8 }),
      P = [];
    /* pear, rubber sleeve, pole; the foot stays on the floor */
    for (let i = 0; i <= 20; i++) {
      const a = (i / 20) * Math.PI * 0.62;
      P.push([Math.sin(a) * r, Math.cos(a) * r]);
    }
    P.push(
      [r * 0.72, -r * 0.95],
      [r * 0.5, -r * 1.4],
      [r * 0.34, -r * 1.75],
      [r * 0.34, -r * 1.9],
      [r * 0.42, -r * 1.95],
      [r * 0.4, -r * 3.3],
      [r * 0.3, -r * 3.45],
      [0, -r * 3.45],
    );
    mesh(
      new THREE.LatheGeometry(
        P.reverse().map(p => new THREE.Vector2(Math.max(0, p[0]), p[1])),
        48,
      ),
      bl,
      null,
      bag,
    );
    const t = mesh(new THREE.TorusGeometry(r * 0.985, 0.004, 8, 64), or, [0, -r * 0.18, 0], bag);
    t.rotation.x = Math.PI / 2;
    mesh(new THREE.CylinderGeometry(0.014, 0.014, L - r * 3.4, 16), steel, [0, -(L + r * 3.4) / 2, 0], bag);
    const b = D.hook,
      h = Math.max(0.05, b[1]);
    mesh(new THREE.CylinderGeometry(0.03, 0.034, h, 20), std(0x222428, 0.5), [b[0], h / 2, b[2]]);
    mesh(new THREE.CylinderGeometry(0.23, 0.25, 0.07, 48), std(0x1b1c1f, 0.7), [b[0], 0.035, b[2]]);
  } else if (D.bt) {
    const bt0 = V3(D.bt[0]),
      L = bt0.distanceTo(V3(D.bb[0])),
      r = D.br,
      _ = 0;
    const bl = std(0x1b1c1f, 0.46, { bumpMap: grain(), bumpScale: 0.0022 }),
      seam = std(0x3a3c41, 0.6),
      steel = std(0x9a9da3, 0.35, { metalness: 0.8 });
    const prof = [
      [0, -L],
      [r * 0.72, -L + 0.004],
      [r * 0.9, -L + 0.016],
      [r * 0.98, -L + 0.04],
      [r, -L + 0.09],
      [r * 1.012, -L * 0.62],
      [r, -L * 0.3],
      [r, -0.05],
      [r * 0.96, -0.015],
      [r * 0.8, 0.008],
      [r * 0.5, 0.022],
      [0, 0.028],
    ].map(p => new THREE.Vector2(...p));
    mesh(new THREE.LatheGeometry(prof, 48), bl, null, bag);
    [-0.085, -L + 0.09].forEach(y => {
      const t = mesh(new THREE.TorusGeometry(r * 1.004, 0.0035, 8, 64), seam, [0, y, 0], bag);
      t.rotation.x = Math.PI / 2;
    });
    mesh(
      new THREE.CylinderGeometry(r * 1.012, r * 1.012, 0.075, 48, 1, true),
      std(0x222327, 0.6),
      [0, -0.047, 0],
      bag,
    );
    const hookL = V3(D.hook).distanceTo(bt0),
      ringY = hookL * 0.62;
    const rod = (a, b, rad, m, parent) => {
      const d = new THREE.Vector3().subVectors(b, a),
        o = mesh(new THREE.CylinderGeometry(rad, rad, d.length(), 10), m, null, parent);
      o.position.copy(a).addScaledVector(d, 0.5);
      o.quaternion.setFromUnitVectors(V3([0, 1, 0]), d.normalize());
      return o;
    };
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2 + 0.5,
        p = V3([Math.cos(a) * r * 0.86, 0, Math.sin(a) * r * 0.86]),
        q = V3([0, ringY, 0]);
      const s = rod(p, q, 0.013, std(0x141518, 0.8), bag);
      s.scale.z = 0.35;
      s.rotateY(-a + Math.PI / 2);
      mesh(
        new THREE.BoxGeometry(0.04, 0.075, 0.012),
        std(0x141518, 0.8),
        [Math.cos(a) * r * 1.015, -0.05, Math.sin(a) * r * 1.015],
        bag,
      ).rotation.y = -a + Math.PI / 2;
    }
    mesh(new THREE.TorusGeometry(0.028, 0.006, 10, 24), steel, [0, ringY + 0.018, 0], bag);
    for (let i = 0, y = ringY + 0.055; y < hookL - 0.02; i++, y += 0.032) {
      const t = mesh(new THREE.TorusGeometry(0.018, 0.005, 8, 18), steel, [0, y, 0], bag);
      t.scale.y = 1.45;
      t.rotation.y = ((i % 2) * Math.PI) / 2;
    }
    mesh(new THREE.BoxGeometry(0.17, 0.015, 0.07), std(0x2b2d31, 0.5, { metalness: 0.6 }), [
      D.hook[0],
      D.hook[1] + 0.012,
      D.hook[2],
    ]);
  }
  /* running: the ground goes by under the runner at the measured speed */
  let ground = null;
  const CY_ = 0x40e0ff,
    OR_ = 0xff9628;
  if (D.run) {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 256;
    const g = c.getContext('2d');
    g.fillStyle = '#24272c';
    g.fillRect(0, 0, 128, 256);
    g.fillStyle = '#34383f';
    for (let i = 0; i < 900; i++) g.fillRect((i * 37) % 128, (i * 91) % 256, 1.5, 1.5);
    g.fillStyle = '#dfe3e8';
    g.fillRect(0, 0, 128, 7);
    g.fillStyle = '#6b727c';
    g.fillRect(0, 126, 128, 4);
    const tx = new THREE.CanvasTexture(c);
    tx.wrapS = tx.wrapT = THREE.RepeatWrapping;
    const L = 2.4,
      U = 0.5;
    tx.repeat.set(1, L / U);
    tx.anisotropy = 4;
    const G = new THREE.Group(),
      b = mesh(
        new THREE.PlaneGeometry(0.62, L),
        new THREE.MeshStandardMaterial({ map: tx, roughness: 0.95, color: 0xb4b9c2 }),
        [0, 0.004, 0],
        G,
      );
    b.rotation.x = -Math.PI / 2;
    b.castShadow = false;
    [-1, 1].forEach(q =>
      mesh(new THREE.BoxGeometry(0.035, 0.03, L), std(0x7d848e, 0.5), [q * 0.328, 0.012, 0], G),
    );
    G.position.set(mid.x - D.fwd[0] * 0.45, 0, mid.z - D.fwd[2] * 0.45);
    G.rotation.y = Math.atan2(-D.fwd[0], -D.fwd[2]);
    sc.add(G);
    grid.visible = false;
    /* where each foot presses the ground: a mark that goes away with it. Heel, whole sole, ball of the
       foot */
    const pad = [0, 1].map(h =>
      [0, 1].map(() => {
        const m = new THREE.Mesh(
          new THREE.CircleGeometry(0.052, 28),
          new THREE.MeshBasicMaterial({
            color: h ? OR_ : CY_,
            transparent: true,
            opacity: 0,
            depthWrite: false,
          }),
        );
        m.rotation.x = -Math.PI / 2;
        sc.add(m);
        return m;
      }),
    );
    ground = q => {
      const n = Math.min(N - 1, Math.floor(q)),
        n2 = Math.min(N - 1, n + 1),
        u = q - n;
      tx.offset.y = ((D.dist[n] * (1 - u) + D.dist[n2] * u) / U) % 1;
      [0, 1].forEach(h => {
        const c = D.touch[h][u > 0.5 ? n2 : n],
          J = k => V3(mixv(D.J[n][k], D.J[n2][k], u)),
          heel = J(21 + h),
          toe = J(17 + h).lerp(J(19 + h), 0.4),
          on = [c == 'talon' || c == 'plat', c == 'avant' || c == 'plat'];
        [heel, toe].forEach((p, i) => {
          const m = pad[h][i];
          m.material.opacity = on[i] ? 0.75 : 0;
          m.position.set(p.x, 0.008, p.z);
        });
      });
    };
  }
  /* wireframe */
  const wire = new THREE.Group();
  sc.add(wire);
  const GR = 0x178a3d,
    RD = 0xc62828,
    GY = 0x2f3136;
  const basic = (c, o = 1) =>
    new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthTest: false });
  /* 0 nez 1,2 yeux 3,4 oreilles 5.. ; 23 bassin 24 dos 25 thorax 26 cou 27 tete */
  const E = [
    [23, 24, GY],
    [24, 25, GY],
    [25, 26, GY],
    [26, 27, GY],
    [25, 5, GR],
    [25, 6, RD],
    [26, 5, GR],
    [26, 6, RD],
    [5, 6, GY],
    [11, 12, GY],
    [23, 11, GR],
    [23, 12, RD],
    [5, 11, GR],
    [6, 12, RD],
    [5, 7, GR],
    [7, 9, GR],
    [6, 8, RD],
    [8, 10, RD],
    [11, 13, GR],
    [13, 15, GR],
    [12, 14, RD],
    [14, 16, RD],
    [15, 21, GR],
    [21, 17, GR],
    [17, 15, GR],
    [16, 22, RD],
    [22, 18, RD],
    [18, 16, RD],
    [3, 4, GY],
    [3, 0, GY],
    [4, 0, GY],
  ];
  const cyl = new THREE.CylinderGeometry(1, 1, 1, 8),
    up = V3([0, 1, 0]);
  const bones = E.map(([a, b, c]) => {
    const m = new THREE.Mesh(cyl, basic(c, c == GY && (a == 5 || a == 11) ? 0.55 : 1));
    m.renderOrder = 5;
    wire.add(m);
    return m;
  });
  const dots = [5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 23, 26].map(j => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.024, 12, 8), basic(GY));
    m.renderOrder = 6;
    wire.add(m);
    return [j, m];
  });
  const headW = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.11, 1),
    new THREE.MeshBasicMaterial({
      color: GY,
      wireframe: true,
      depthTest: false,
      transparent: true,
      opacity: 0.6,
    }),
  );
  headW.renderOrder = 6;
  wire.add(headW);
  const gw = [GR, RD].map(c => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.06, 20, 14), basic(c, 0.9));
    m.renderOrder = 7;
    wire.add(m);
    return m;
  });
  const trail = [GR, RD].map(c => {
    const l = new THREE.Line(
      new THREE.BufferGeometry(),
      new THREE.LineBasicMaterial({ color: c, transparent: true, opacity: 0.6 }),
    );
    l.frustumCulled = false;
    sc.add(l);
    return l;
  });
  let fr = 0,
    mode = 'real',
    play = false,
    rate = 0.25;
  const Bn = new Float32Array(D.nb * 12),
    mixv = (a, b, u) => a.map((x, i) => x + (b[i] - x) * u);
  function blend(n) {
    const i = Math.min(N - 1, Math.floor(n)),
      j = Math.min(N - 1, i + 1),
      u = n - i,
      L = D.nb * 12;
    for (let k = 0; k < L; k++) Bn[k] = B[i * L + k] * (1 - u) + B[j * L + k] * u;
    return [i, j, u];
  }
  function skinBody() {
    const B = Bn,
      o = 0;
    for (let v = 0, i = 0; v < D.nv; v++, i += 3) {
      const x = rv[i],
        y = rv[i + 1],
        z = rv[i + 2];
      let a = 0,
        b = 0,
        c = 0;
      for (let k = 0; k < 4; k++) {
        const w = ww[v * 4 + k];
        if (!w) continue;
        const m = o + wi[v * 4 + k] * 12;
        a += w * (B[m] * x + B[m + 1] * y + B[m + 2] * z + B[m + 9]);
        b += w * (B[m + 3] * x + B[m + 4] * y + B[m + 5] * z + B[m + 10]);
        c += w * (B[m + 6] * x + B[m + 7] * y + B[m + 8] * z + B[m + 11]);
      }
      pos[i] = a;
      pos[i + 1] = b;
      pos[i + 2] = c;
    }
    bg.attributes.position.needsUpdate = true;
    bg.computeVertexNormals();
  }
  /* ---- enhanced look: coloured gloves, light trails, impact flashes ---- */
  const CY = 0x40e0ff,
    OR = 0xff9628,
    fxg = new THREE.Group();
  sc.add(fxg);
  let style = 'std';
  const halo = (() => {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d'),
      r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, 'rgba(255,255,255,1)');
    r.addColorStop(0.25, 'rgba(255,255,255,.45)');
    r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r;
    g.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  })();
  const ringT = (() => {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d');
    g.strokeStyle = '#fff';
    g.lineWidth = 7;
    g.shadowColor = '#fff';
    g.shadowBlur = 9;
    g.beginPath();
    g.arc(64, 64, 50, 0, 7);
    g.stroke();
    return new THREE.CanvasTexture(c);
  })();
  const spr = (t, c, add = true) => {
    const s = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: t,
        color: c,
        transparent: true,
        depthWrite: false,
        blending: add ? THREE.AdditiveBlending : THREE.NormalBlending,
      }),
    );
    fxg.add(s);
    return s;
  };
  const NT = 40,
    tr = [CY, OR].map(c => Array.from({ length: NT }, () => spr(halo, c))),
    shock = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial({
        map: ringT,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    ),
    dent = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial({
        map: halo,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    ),
    flash = new THREE.PointLight(0xffffff, 0, 2.2);
  fxg.add(flash);
  sc.add(shock, dent);
  shock.visible = dent.visible = false;
  const HITS = D.imp
    .map((e, i) => ({ e, s: D.hit && D.hit[i] }))
    .filter(q => q.e[1] != '?')
    .map(({ e, s }) => ({ f: s ? s.f : Math.round(e[0] * D.fps), h: e[1] == 'G' ? 0 : 1, s }));
  function gAt(q, h) {
    q = Math.max(0, Math.min(N - 1, q));
    const i = Math.floor(q),
      j = Math.min(N - 1, i + 1);
    return V3(mixv(D.G[i][h], D.G[j][h], q - i));
  }
  /* an impact lies on the surface that was hit, facing its normal */
  function impact(q) {
    const now = V3(
      mixv(
        D.bt ? D.bt[Math.floor(q)] : [0, 0, 0],
        D.bt ? D.bt[Math.min(N - 1, Math.floor(q) + 1)] : [0, 0, 0],
        q - Math.floor(q),
      ),
    );
    const L = 0.28 * D.fps,
      e = HITS.filter(e => e.s && q >= e.f && q - e.f < L).sort((a, b) => b.f - a.f)[0];
    shock.visible = dent.visible = !!e;
    if (!e) return;
    const P = style == 'plus',
      k = (q - e.f) / L,
      n = V3(e.s.n),
      r = 0.12 + 0.34 * k,
      B = P ? THREE.AdditiveBlending : THREE.NormalBlending,
      c = P ? [CY, OR][e.h] : 0xc8102e;
    [shock, dent].forEach((m, i) => {
      m.position
        .copy(V3(e.s.p))
        .add(now)
        .sub(V3(D.bt[e.s.f]))
        .addScaledVector(n, 0.014 + 0.002 * i);
      m.quaternion.setFromUnitVectors(V3([0, 0, 1]), n);
      m.material.blending = B;
      m.material.color.set(i ? c : P ? 0xffffff : c);
    });
    shock.scale.set(r, r, r);
    dent.scale.setScalar(0.24);
    shock.material.opacity = 1 - k;
    dent.material.opacity = 0.9 * (1 - k);
  }
  function fx(q, GG) {
    impact(q);
    if (style != 'plus') return;
    if (D.run) {
      fxg.visible = false;
      return;
    }
    const S = 0.3 * D.fps;
    [0, 1].forEach(h =>
      tr[h].forEach((s, i) => {
        const a = i / NT;
        s.visible = q - a * S >= 0;
        if (!s.visible) return;
        s.position.copy(gAt(q - a * S, h));
        const sp = Math.min(1, D.S[Math.max(0, Math.round(q - a * S))][h] / 5);
        s.material.opacity = (1 - a) * 0.34 * sp;
        const k = 0.21 * (1 - 0.6 * a);
        s.scale.set(k, k, k);
      }),
    );
    const e = HITS.filter(e => q >= e.f && q - e.f < 0.28 * D.fps).sort((a, b) => b.f - a.f)[0];
    flash.intensity = 0;
    if (e) {
      const k = (q - e.f) / (0.28 * D.fps);
      flash.position.copy(e.s ? V3(e.s.p).addScaledVector(V3(e.s.n), 0.1) : gAt(e.f, e.h));
      flash.color.set(e.h ? OR : CY);
      flash.intensity = (e.s ? 2 : 3) * (1 - k);
    }
  }
  const rims = [
    [CY, -3, 1.8, -2.5],
    [OR, 3, 1.4, -2.5],
  ].map(([c, x, y, z]) => {
    const l = new THREE.DirectionalLight(c, 0.55);
    l.position.copy(mid).add(V3([x, y, z]));
    l.target = sun.target;
    sc.add(l);
    return l;
  });
  const lin = c => new THREE.Color(c).convertSRGBToLinear();
  function setStyle(s) {
    style = s;
    const P = s == 'plus';
    document.body.classList.toggle('plus', P);
    sc.background = new THREE.Color(P ? 0x0b0f17 : 0xf4f3f0);
    sc.fog = P ? new THREE.Fog(0x0b0f17, 4.2, 8.5) : null;
    floor.material.color.copy(lin(P ? 0x1a212e : 0xd9d6cf));
    floor.material.roughness = P ? 0.55 : 0.95;
    grid.material.vertexColors = !P;
    grid.material.color.set(P ? 0x2f6f86 : 0xffffff);
    grid.material.transparent = P;
    grid.material.opacity = P ? 0.55 : 1;
    grid.material.needsUpdate = true;
    hemi.intensity = P ? 0.58 : 0.72;
    sun.intensity = P ? 0.95 : 0.85;
    fill.intensity = P ? 0.12 : 0.3;
    rims.forEach(l => (l.visible = P));
    fxg.visible = P;
    document.querySelectorAll('[data-s]').forEach(b => b.setAttribute('aria-pressed', b.dataset.s == s));
    paint();
    trail.forEach((l, h) => {
      l.material.color.set(P ? [CY, OR][h] : [GR, RD][h]);
      l.visible = !P || mode != 'real';
    });
    setFrame(fr);
    render();
    chart();
    try {
      localStorage.setItem('boxe3d-style', s);
    } catch (e) {}
  }
  /* ---- coach marks: what is wrong, drawn on the mannequin ---- */
  const mk = new THREE.Group();
  sc.add(mk);
  let bad = { gl: [], seg: [] },
    cur = null,
    saved = null;
  const OKC = 0x22b765;
  let BAD = 0xff2f3c,
    LBL = '#ff5a64',
    TN = [2.2, 0.28, 0.28];
  const tone = o => {
    BAD = o.good ? OKC : 0xff2f3c;
    LBL = o.good ? '#3cdc82' : '#ff5a64';
    TN = o.good ? [0.5, 4.2, 1.3] : [2.2, 0.28, 0.28];
  };
  function paint() {
    leathers.forEach((m, h) =>
      m.color.copy(
        lin(
          D.run
            ? D.look.skin
            : bad.gl.includes(h)
              ? BAD
              : style == 'plus'
                ? [0x1f9fbd, 0xd9801c][h]
                : 0x17181b,
        ),
      ),
    );
  }
  function tintBody() {
    tint.set(dye);
    const p = new THREE.Vector3(),
      q = new THREE.Vector3();
    for (const [a, b, r] of bad.seg) {
      const A = jAt(fr, a),
        d = jAt(fr, b).sub(A),
        L = d.lengthSq() || 1;
      for (let i = 0; i < pos.length; i += 3) {
        p.set(pos[i], pos[i + 1], pos[i + 2]);
        const t = Math.max(0, Math.min(1, q.copy(p).sub(A).dot(d) / L));
        if (q.copy(A).addScaledVector(d, t).distanceTo(p) < r) {
          tint[i] = TN[0];
          tint[i + 1] = TN[1];
          tint[i + 2] = TN[2];
        }
      }
    }
    bg.attributes.color.needsUpdate = true;
  }
  function jAt(q, k) {
    const i = Math.min(N - 1, Math.floor(q)),
      j = Math.min(N - 1, i + 1);
    return V3(mixv(D.J[i][k], D.J[j][k], q - i));
  }
  const mm = (c, o = 1) =>
    new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthTest: false, fog: false });
  function bar(a, b, r, c, o = 1) {
    const d = b.clone().sub(a),
      m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, d.length(), 12), mm(c, o));
    m.position.copy(a).addScaledVector(d, 0.5);
    m.quaternion.setFromUnitVectors(V3([0, 1, 0]), d.normalize());
    m.renderOrder = 9;
    mk.add(m);
  }
  function arrow(a, b, c) {
    const d = b.clone().sub(a),
      L = d.length();
    if (L < 0.09) return bar(a, b, 0.009, c);
    const u = d.normalize(),
      e = b.clone().addScaledVector(u, -0.07);
    bar(a, e, 0.009, c);
    const k = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.07, 16), mm(c));
    k.position.copy(e).addScaledVector(u, 0.035);
    k.quaternion.setFromUnitVectors(V3([0, 1, 0]), u);
    k.renderOrder = 9;
    mk.add(k);
  }
  function ball(a, r, c, o) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 16), mm(c, o));
    m.position.copy(a);
    m.renderOrder = 8;
    mk.add(m);
  }
  function label(t, a, c) {
    const cv = document.createElement('canvas'),
      g = cv.getContext('2d'),
      F = '700 44px Inter,system-ui,sans-serif';
    g.font = F;
    const w = Math.ceil(g.measureText(t).width) + 36;
    cv.width = w;
    cv.height = 68;
    g.font = F;
    g.fillStyle = 'rgba(10,13,19,.9)';
    g.beginPath();
    const r = 16;
    g.moveTo(r, 0);
    g.arcTo(w, 0, w, 68, r);
    g.arcTo(w, 68, 0, 68, r);
    g.arcTo(0, 68, 0, 0, r);
    g.arcTo(0, 0, w, 0, r);
    g.fill();
    g.fillStyle = c;
    g.textBaseline = 'middle';
    g.fillText(t, 18, 36);
    const s = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: new THREE.CanvasTexture(cv),
        transparent: true,
        depthTest: false,
        fog: false,
      }),
    );
    s.position.copy(a);
    s.scale.set(w * 0.0019, 68 * 0.0019, 1);
    s.renderOrder = 11;
    mk.add(s);
  }
  const OBS = D.coach.observations
    .map((o, i) => {
      const [name, k] = ((o.keys && o.keys[0]) || '').split('@'),
        hit = k != null ? HITS[+k] : null;
      const free = [];
      for (let n = Math.floor(0.6 * N); n < N; n++)
        if (HITS.every(e => Math.abs(n - e.f) > 0.3 * D.fps)) free.push(n);
      const f = o.frame != null ? o.frame : free.length ? free[Math.floor(free.length / 3)] : N >> 1;
      const val = (D.coach.metrics.find(m => m.key == (o.keys || [])[0]) || {}).value;
      return {
        ...o,
        i,
        name,
        hit,
        f,
        val: D.run ? o.val : val,
        from: Math.max(0, hit ? hit.f - Math.round(0.3 * D.fps) : f - 8),
      };
    })
    .sort((a, b) => a.f - b.f);
  const sideDir = (q, h) =>
    jAt(q, 5 + h)
      .sub(jAt(q, 6 - h))
      .setY(0)
      .normalize();
  /* camera of a remark: [az, el, dist, target] */
  function shot(o) {
    if (D.run) {
      const back = /drop|cross|uneven/.test(o.name),
        p = jAt(o.f, 11).add(jAt(o.f, 12)).multiplyScalar(0.5);
      if (o.name == 'strike')
        return [
          base + ((o.side ? -1 : 1) * Math.PI) / 2,
          0.05,
          1.15,
          jAt(o.f, 15 + (o.side || 0))
            .clone()
            .setY(0.2),
        ];
      return [
        back ? base + Math.PI : base + ((o.side ? -1 : 1) * Math.PI) / 2,
        back ? 0.05 : 0.04,
        /shin|knee|cross/.test(o.name) ? 2.2 : 3.1,
        p.setY(/shin|knee|cross/.test(o.name) ? 0.5 : 0.95),
      ];
    }
    const f = o.f,
      az_ = v => Math.atan2(v.x, v.z),
      pel = jAt(f, 11).add(jAt(f, 12)).multiplyScalar(0.5),
      front = V3(D.center).sub(pel).setY(0).normalize();
    const h = o.name == 'other_drop' ? 1 - o.hit.h : o.hit ? o.hit.h : o.name.endsWith('R') ? 1 : 0;
    if (o.name.startsWith('stance')) {
      const l = jAt(f, 15).sub(jAt(f, 16)).setY(0).normalize(),
        n = V3([-l.z, 0, l.x]);
      if (n.dot(toCam) < 0) n.negate();
      return [az_(n), 0.3, 2.9, pel.clone().setY(0.75)];
    }
    if (o.name == 'hip_turn' || o.name == 'shoulder_turn') return [camAz, 1.0, 2.5, pel.clone().setY(0.95)];
    if (o.name.startsWith('knee')) return [az_(sideDir(f, h)), 0.1, 2.6, pel.clone().setY(0.7)];
    const d = sideDir(f, h).addScaledVector(front, 0.35).normalize();
    return [
      az_(d),
      0.12,
      o.name == 'return' ? 2.6 : 2.25,
      pel.lerp(gAt(f, h), o.name == 'return' ? 0.45 : 0.1).setY(1.22),
    ];
  }
  function hipStart(o, i, j) {
    let b = o.from,
      m = -1;
    const y = q => {
        const d = jAt(q, i).sub(jAt(q, j));
        return Math.atan2(d.x, d.z);
      },
      e = y(o.f);
    for (let q = o.from; q <= o.f; q++) {
      let a = Math.abs(y(q) - e);
      a = Math.min(a, 2 * Math.PI - a);
      if (a > m) {
        m = a;
        b = q;
      }
    }
    return b;
  }
  /* speed and phase at this instant, over the 3D */
  const NAME_ = { talon: 'talon', plat: 'à plat', avant: 'avant du pied' };
  function live(q) {
    let b = $('lv');
    if (!b) {
      b = document.createElement('div');
      b.id = 'lv';
      b.innerHTML = '<b></b><small>km/h</small><span></span>';
      $('stage').append(b);
    }
    const n = Math.min(N - 1, Math.round(q)),
      on = [0, 1].filter(h => D.touch[h][n]);
    b.children[0].textContent = D.kmh[n].toFixed(1).replace('.', ',');
    const p = b.children[2];
    p.className = on.length ? (on[0] ? 'R' : 'L') : 'air';
    p.textContent = on.length ? (on[0] ? 'Droit : ' : 'Gauche : ') + NAME_[D.touch[on[0]][n]] : 'En l’air';
  }
  function runMarks(o) {
    const f = o.f,
      s = o.side || 0,
      c = o.good ? OKC : BAD,
      U = V3([0, 1, 0]),
      F = V3(D.fwd),
      t = x => String(Math.round(x));
    const k = jAt(f, 13 + s),
      a = jAt(f, 15 + s),
      hL = jAt(f, 11),
      hR = jAt(f, 12),
      p = hL.clone().lerp(hR, 0.5);
    if (o.name == 'strike') {
      const hl = jAt(f, 21 + s),
        te = jAt(f, 17 + s).lerp(jAt(f, 19 + s), 0.4),
        g0 = hl.clone().setY(0.01).addScaledVector(F, -0.12),
        g1 = te.clone().setY(0.01).addScaledVector(F, 0.2);
      bar(g0, g1, 0.006, 0xffffff, 0.95);
      bar(hl, te, 0.01, c);
      ball(o.kind == 'avant' ? te : hl, 0.035, c, 0.6);
      if (o.kind == 'plat') ball(te, 0.035, c, 0.6);
      label(
        (o.kind == 'avant' ? 'avant du pied ' : o.kind == 'plat' ? 'à plat ' : 'talon ') +
          t(Math.abs(o.val)) +
          '°',
        a
          .clone()
          .addScaledVector(F, -0.2)
          .add(V3([0, 0.17, 0])),
        LBL,
      );
      const L_ = mk.children[mk.children.length - 1];
      L_.scale.multiplyScalar(0.5);
    } else if (o.name == 'shin' || o.name == 'knee') {
      bar(k, a, 0.014, c);
      if (o.name == 'shin') {
        bar(k, k.clone().setY(Math.max(0.01, a.y)), 0.005, 0xffffff, 0.9);
        label('tibia ' + t(o.val) + '°', k.clone().addScaledVector(F, 0.3), LBL);
      } else {
        bar(jAt(f, 11 + s), k, 0.014, c);
        label('genou ' + t(o.val) + '°', k.clone().addScaledVector(F, 0.3), LBL);
      }
    } else if (o.name.startsWith('drop')) {
      const d = hR.clone().sub(hL).normalize(),
        w = d.clone().setY(0).normalize();
      bar(p.clone().addScaledVector(d, -0.26), p.clone().addScaledVector(d, 0.26), 0.012, c);
      bar(p.clone().addScaledVector(w, -0.26), p.clone().addScaledVector(w, 0.26), 0.004, 0xffffff, 0.9);
      label('bassin ' + t(o.val) + '°', p.clone().add(V3([0, 0.3, 0])), LBL);
    } else if (o.name == 'lean') {
      const n = jAt(f, 5).lerp(jAt(f, 6), 0.5);
      bar(p, n, 0.014, c);
      bar(p, p.clone().add(V3([0, p.distanceTo(n), 0])), 0.005, 0xffffff, 0.9);
      label(
        'buste ' + t(o.val) + '°',
        p
          .clone()
          .addScaledVector(F, 0.42)
          .add(V3([0, -0.12, 0])),
        LBL,
      );
    } else if (o.name == 'cross')
      label('croisés de ' + t(Math.abs(o.val)) + ' cm', a.clone().setY(0.35), LBL);
    else
      label(
        {
          cadence: t(o.val) + ' pas/min',
          strike: '',
          bounce: 'rebond ' + t(o.val) + ' cm',
          uneven: 'écart ' + t(o.val) + ' %',
        }[o.name] || '',
        p
          .clone()
          .addScaledVector(F, 0.45)
          .add(V3([0, -0.12, 0])),
        LBL,
      );
  }
  function marks(o) {
    while (mk.children.length) mk.remove(mk.children[0]);
    if (D.run) return runMarks(o);
    const f = o.f,
      nose = jAt(f, 0),
      chinY = nose.y - 0.07,
      U = V3([0, 1, 0]);
    const h = o.name == 'other_drop' ? 1 - o.hit.h : o.hit ? o.hit.h : o.name.endsWith('R') ? 1 : 0;
    if (o.name == 'other_drop' || o.name.startsWith('guard')) {
      const g = gAt(f, h),
        top = g.clone().setY(chinY),
        cheek = nose.clone().add(sideDir(f, h).multiplyScalar(0.1));
      cheek.y = chinY + 0.03;
      const fw = nose
        .clone()
        .sub(jAt(f, 3).add(jAt(f, 4)).multiplyScalar(0.5))
        .setY(0)
        .normalize();
      cheek.addScaledVector(fw, 0.05);
      ball(cheek, 0.075, OKC, 0.45);
      bar(cheek.clone().setY(chinY), top, 0.004, OKC, 0.9);
      arrow(top, g, BAD);
      const s = sideDir(f, h).multiplyScalar(0.02);
      label('ici', cheek.clone().add(V3([0, 0.15, 0])), '#3cdc82');
      label(
        (g.y - chinY < 0 ? '−' : '+') + Math.abs(Math.round((chinY - g.y) * 100)) + ' cm',
        top
          .clone()
          .lerp(g, 0.5)
          .add(s)
          .add(V3([0, 0, 0]))
          .addScaledVector(fw, -0.24),
        LBL,
      );
    } else if (o.name == 'return') {
      const a = o.hit.f,
        P = [];
      for (let i = 0; i <= 24; i++) P.push(gAt(a + ((f - a) * i) / 24, h));
      for (let i = 0; i < 24; i++)
        bar(P[i], P[i + 1].clone().add(V3([1e-5, 0, 0])), 0.011, BAD, 0.35 + (0.65 * i) / 24);
      ball(P[0], 0.03, 0xffffff, 0.9);
      label(
        'retour ' + ((f - a) / D.fps).toFixed(2).replace('.', ',') + ' s',
        P[12].clone().add(V3([0, -0.24, 0])),
        LBL,
      );
    } else if (o.name.startsWith('stance')) {
      const a = jAt(f, 15).setY(0.03),
        b = jAt(f, 16).setY(0.03),
        w = jAt(f, 5).distanceTo(jAt(f, 6)),
        m = a.clone().lerp(b, 0.5),
        d = b.clone().sub(a).normalize();
      bar(a, b, 0.012, BAD);
      ball(a, 0.035, BAD, 1);
      ball(b, 0.035, BAD, 1);
      const A = m.clone().addScaledVector(d, -w / 2),
        C = m.clone().addScaledVector(d, w / 2);
      bar(A, C, 0.02, OKC, 0.95);
      [
        [5, A, C],
        [6, A, C],
      ].forEach(([k]) => {
        const s = jAt(f, k),
          t = s.distanceTo(A) < s.distanceTo(C) ? A : C;
        bar(s, t, 0.003, OKC, 0.7);
      });
      label('largeur d’épaules', m.clone().add(V3([0, 0.13, 0])), '#3cdc82');
      label(
        o.val.toFixed(1).replace('.', ',') + ' × épaules',
        b
          .clone()
          .lerp(a, 0.08)
          .add(V3([0, -0.13, 0])),
        LBL,
      );
    } else if (o.name == 'hip_turn' || o.name == 'shoulder_turn') {
      const [i, j] = o.name == 'hip_turn' ? [11, 12] : [5, 6],
        ln = (q, c, r, y) => {
          const a = jAt(q, i),
            b = jAt(q, j),
            m = a.clone().lerp(b, 0.5),
            d = b.sub(a).setY(0).normalize();
          m.y += y;
          bar(m.clone().addScaledVector(d, -0.34), m.clone().addScaledVector(d, 0.34), r, c);
          return m.clone().addScaledVector(d, 0.34);
        };
      ln(hipStart(o, i, j), 0xffffff, 0.007, 0.02);
      const e = ln(f, BAD, 0.013, 0);
      const s = o.name == 'hip_turn' ? 'hanches' : 'épaules';
      label(
        s + ' : ' + Math.round(o.val) + '° de rotation',
        jAt(f, i)
          .lerp(jAt(f, j), 0.5)
          .add(V3([0, -0.42, 0])),
        LBL,
      );
    } else if (o.name.startsWith('knee')) {
      const k = jAt(f, 13 + h);
      ball(k, 0.09, BAD, 0.35);
      label('flexion ' + Math.round(o.val) + '°', k.clone().add(V3([0, 0.2, 0])), LBL);
    } else {
      ball(nose, 0.16, BAD, 0.25);
      if (o.val != null && typeof o.val == 'number')
        label(
          String(Math.round(o.val)) + (o.name == 'head_motion' ? ' cm' : ''),
          nose.clone().add(V3([0, 0.3, 0])),
          LBL,
        );
    }
  }
  function badParts(o) {
    tone(o);
    if (D.run) {
      const s = o.side || 0;
      return {
        gl: [],
        seg: /shin|knee/.test(o.name)
          ? [[13 + s, 15 + s, 0.12]]
          : o.name.startsWith('drop')
            ? [[11, 12, 0.17]]
            : o.name == 'lean'
              ? [[23, 25, 0.2]]
              : [],
      };
    }
    const h = o.name == 'other_drop' ? 1 - o.hit.h : o.hit ? o.hit.h : o.name.endsWith('R') ? 1 : 0;
    if (o.name == 'other_drop' || o.name.startsWith('guard') || o.name == 'return')
      return { gl: [h], seg: [[7 + h, 9 + h, 0.085]] };
    if (o.name.startsWith('stance'))
      return {
        gl: [],
        seg: [
          [13, 15, 0.12],
          [14, 16, 0.12],
        ],
      };
    if (o.name.startsWith('knee'))
      return {
        gl: [],
        seg: [
          [11 + h, 13 + h, 0.13],
          [13 + h, 15 + h, 0.12],
        ],
      };
    if (o.name == 'hip_turn') return { gl: [], seg: [[11, 12, 0.17]] };
    return { gl: [], seg: [] };
  }
  function markOn(o, full = true) {
    bad = badParts(o);
    paint();
    setFrame(o.f);
    tintBody();
    if (full) marks(o);
  }
  function markOff() {
    bad = { gl: [], seg: [] };
    while (mk.children.length) mk.remove(mk.children[0]);
    paint();
    tint.set(dye);
    bg.attributes.color.needsUpdate = true;
  }
  function setFrame(q) {
    fr = q;
    if (ground) ground(q);
    const [n, n2, u] = blend(q),
      B = Bn;
    skinBody();
    gloves.forEach(g => {
      const w = g.userData,
        m = w.b * 12,
        M = new THREE.Matrix4().set(
          B[m],
          B[m + 1],
          B[m + 2],
          B[m + 9],
          B[m + 3],
          B[m + 4],
          B[m + 5],
          B[m + 10],
          B[m + 6],
          B[m + 7],
          B[m + 8],
          B[m + 11],
          0,
          0,
          0,
          1,
        );
      g.matrix
        .copy(M)
        .multiply(new THREE.Matrix4().makeTranslation(w.p.x, w.p.y, w.p.z))
        .multiply(w.q);
      g.matrixWorldNeedsUpdate = true;
      if (D.hd) {
        const l = V3(mixv(D.hd[n][w.h], D.hd[n2][w.h], u))
            .normalize()
            .transformDirection(new THREE.Matrix4().copy(g.matrix).invert()),
          ax = new THREE.Vector3().crossVectors(up, l),
          s = ax.length();
        w.bend(s > 1e-5 ? ax.multiplyScalar(1 / s) : ax.set(1, 0, 0), Math.atan2(s, l.y));
      }
    });
    caps.forEach(g => {
      const m = g.userData.b * 12;
      g.matrix.set(
        B[m],
        B[m + 1],
        B[m + 2],
        B[m + 9],
        B[m + 3],
        B[m + 4],
        B[m + 5],
        B[m + 10],
        B[m + 6],
        B[m + 7],
        B[m + 8],
        B[m + 11],
        0,
        0,
        0,
        1,
      );
      g.matrixWorldNeedsUpdate = true;
    });
    if (D.bt) {
      const bt = V3(mixv(D.bt[n], D.bt[n2], u)),
        dn = V3(mixv(D.bb[n], D.bb[n2], u))
          .sub(bt)
          .normalize();
      bag.position.copy(bt);
      bag.quaternion.setFromUnitVectors(V3([0, -1, 0]), dn);
    }
    const J = D.J[n].map((a, k) => V3(mixv(a, D.J[n2][k], u))),
      GG = [0, 1].map(h => V3(mixv(D.G[n][h], D.G[n2][h], u)));
    E.forEach(([a, b], i) => {
      const m = bones[i],
        d = J[b].clone().sub(J[a]),
        len = d.length(),
        t = i >= 22 ? 0.007 : 0.012;
      m.position.copy(J[a]).addScaledVector(d, 0.5);
      m.quaternion.setFromUnitVectors(up, d.normalize());
      m.scale.set(t, len, t);
    });
    dots.forEach(([j, m]) => m.position.copy(J[j]));
    headW.position.copy(J[3]).add(J[4]).multiplyScalar(0.5);
    [0, 1].forEach(h => {
      const hid = D.vis[n][h] < 0.35;
      gw[h].position.copy(GG[h]);
      gw[h].material.opacity = hid ? 0.35 : 0.9;
      bones[h ? 17 : 15].material.opacity = hid ? 0.4 : 1;
      bones[h ? 16 : 14].material.opacity = hid ? 0.6 : 1;
      trail[h].geometry.setFromPoints(
        D.G.slice(Math.max(0, n - 12), n + 1)
          .map(g => V3(g[h]))
          .concat([GG[h]]),
      );
    });
    fx(q, GG);
    $('tx').textContent = (q / D.fps).toFixed(2).replace('.', ',') + ' s';
    if (D.run) live(q);
    $('sl').value = q;
    const hid = ['gauche', 'droite'].filter((_, h) => D.vis[n][h] < 0.35);
    $('st').textContent =
      hid.length && !D.run ? (hid.length > 1 ? 'Mains estimées' : 'Main ' + hid[0] + ' estimée') : '';
    if (D.onframe) D.onframe(q, play, rate);
  }
  function setMode(m) {
    mode = m;
    wire.visible = m != 'real';
    body.visible = m != 'wire';
    gloves.forEach(g => (g.visible = m != 'wire'));
    caps.forEach(g => (g.visible = m != 'wire'));
    mats.forEach(x => {
      x.transparent = m == 'both';
      x.opacity = m == 'both' ? 0.45 : 1;
      x.depthWrite = true;
      x.needsUpdate = true;
    });
    document.querySelectorAll('[data-m]').forEach(b => b.setAttribute('aria-pressed', b.dataset.m == m));
    trail.forEach(l => (l.visible = style != 'plus' || m != 'real'));
    render();
  }
  /* view */
  const tg = V3([0, 0.95, 0]);
  {
    const p = D.J[0][23];
    tg.set((p[0] + D.center[0]) / 2, 0.98, (p[2] + D.center[2]) / 2);
  }
  let az = 0,
    el = 0.1,
    dist = 3.3,
    camView = false;
  const tg0_ = tg.clone(),
    toBag = V3(D.center).sub(V3(D.J[0][23])).setY(0).normalize(),
    base = Math.atan2(toBag.x, toBag.z);
  const toCam = V3(D.cam.pos).sub(tg),
    camAz = Math.atan2(toCam.x, toCam.z),
    sgn = Math.sin(camAz - base) >= 0 ? 1 : -1;
  const views = {
    '34': [D.run ? base + sgn * 0.75 : camAz, 0.22, 3.6],
    side: [base + (sgn * Math.PI) / 2, 0.06, 3.6],
    top: [base + (sgn * Math.PI) / 2, 1.5, 3.8],
    bag: D.run ? [base + (sgn * Math.PI) / 2, 0.07, 1.55] : [base, 0.16, 3.0],
  };
  function size() {
    const c = $('v'),
      w = c.clientWidth,
      h = c.clientHeight;
    R.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    R.setSize(w, h, false);
    cam.aspect = w / h;
    return w / h;
  }
  /* ---- sound: at normal speed the track of the video, in slow motion the real noise of each impact when
     the fist touches ---- */
  let ac = null,
    sb = null,
    src = null,
    sndOn = true;
  try {
    sndOn = localStorage.getItem('boxe3d-son') != '0';
  } catch (e) {}
  function wake() {
    if (!D.sound || !sndOn) return;
    try {
      if (!ac) {
        ac = new (window.AudioContext || window.webkitAudioContext)();
        const { x, sr } = D.sound;
        let m = 0;
        for (let i = 0; i < x.length; i += 7) m = Math.max(m, Math.abs(x[i]));
        sb = ac.createBuffer(1, x.length, sr);
        const o = sb.getChannelData(0),
          g = m ? Math.min(8, 0.9 / m) : 1;
        for (let i = 0; i < x.length; i++) o[i] = Math.max(-1, Math.min(1, x[i] * g));
      }
      if (ac.state != 'running') ac.resume();
    } catch (e) {
      ac = null;
    }
  }
  function hush() {
    if (src) {
      try {
        src.stop();
      } catch (e) {}
      src = null;
    }
  }
  function noise(at, len) {
    if (!ac || !sb || !sndOn) return null;
    const s = ac.createBufferSource(),
      g = ac.createGain(),
      t = ac.currentTime,
      a = Math.max(0, at);
    s.buffer = sb;
    s.connect(g);
    g.connect(ac.destination);
    g.gain.setValueAtTime(len ? 0 : 1, t);
    if (len) {
      g.gain.linearRampToValueAtTime(1, t + 0.004);
      g.gain.setValueAtTime(1, t + len * 0.6);
      g.gain.linearRampToValueAtTime(0, t + len);
      s.start(t, a, len + 0.02);
    } else s.start(t, a);
    return s;
  }
  function hear(q0, q) {
    if (!D.sound || rate == 1) return;
    D.imp.forEach((e, i) => {
      const h = D.hit && D.hit[i];
      if (!h || !(h.f > q0 && h.f <= q)) return;
      const nx = D.imp.filter(k => k[0] > e[0] + 0.05).map(k => k[0])[0] || 1e9;
      noise(e[0] - 0.015, Math.min(0.26, Math.max(0.1, nx - e[0] - 0.02)));
    });
  }
  /* the whole track follows the picture at normal speed; put back in place if it drifts */
  let sAt = 0,
    sFr = 0;
  function follow(q) {
    if (rate != 1 || !play || cur) return hush();
    if (!ac || ac.state != 'running') return;
    const d = src ? ac.currentTime - sAt - (q - sFr) / D.fps : 9;
    if (Math.abs(d) > 0.09) {
      hush();
      src = noise(q / D.fps, 0);
      sAt = ac.currentTime;
      sFr = q;
    }
  }
  function render() {
    const a = size();
    if (camView) {
      const K = D.cam;
      cam.position.set(...K.pos);
      cam.up.set(...K.up);
      cam.lookAt(V3(K.pos).add(V3(K.fwd)));
      cam.fov =
        a < K.aspect
          ? (2 * Math.atan((Math.tan((K.fov * Math.PI) / 360) * K.aspect) / a) * 180) / Math.PI
          : K.fov;
    } else {
      cam.up.set(0, 1, 0);
      cam.fov = 36;
      const d = dist * Math.max(1, 0.85 / a);
      cam.position.set(
        tg.x + d * Math.sin(az) * Math.cos(el),
        tg.y + d * Math.sin(el),
        tg.z + d * Math.cos(az) * Math.cos(el),
      );
      cam.lookAt(tg);
    }
    cam.updateProjectionMatrix();
    R.render(sc, cam);
  }
  function view(n) {
    document.querySelectorAll('[data-v]').forEach(b => b.setAttribute('aria-pressed', b.dataset.v == n));
    camView = n == 'cam';
    if (D.run) tg.copy(n == 'bag' ? tg0_.clone().setY(0.27) : tg0_);
    if (!camView) [az, el, dist] = views[n];
    render();
  }
  function draw() {
    setFrame(fr);
    render();
    chart();
  }
  function runChart() {
    const c = $('c'),
      dpr = devicePixelRatio || 1,
      w = c.clientWidth,
      h = 190;
    if (!w) return;
    c.width = w * dpr;
    c.height = h * dpr;
    c.style.height = h + 'px';
    const g = c.getContext('2d');
    g.scale(dpr, dpr);
    const DK = style == 'plus',
      X = i => 28 + (i / (N - 1)) * (w - 32),
      lo = Math.max(0, Math.floor(Math.min(...D.kmh) - 1)),
      hi = Math.ceil(Math.max(...D.kmh) + 1),
      Y = v => 104 - ((v - lo) / (hi - lo)) * 94,
      q = Math.max(1, Math.ceil((hi - lo) / 4)),
      TX = DK ? '#96a0af' : '#666';
    g.font = '11px system-ui';
    g.fillStyle = TX;
    for (let v = lo; v <= hi; v += q) {
      g.fillText(v, 4, Y(v) + 4);
      g.globalAlpha = 0.4;
      g.fillRect(26, Y(v), w - 30, 0.6);
      g.globalAlpha = 1;
    }
    g.beginPath();
    D.kmh.forEach((v, i) => (i ? g.lineTo(X(i), Y(v)) : g.moveTo(X(i), Y(v))));
    g.strokeStyle = DK ? '#fff' : '#111';
    g.lineWidth = 2;
    g.stroke();
    const C = DK ? ['#40e0ff', '#ff9628'] : ['#178a3d', '#c62828'];
    [0, 1].forEach(s => {
      const y = 122 + s * 22;
      g.fillStyle = TX;
      g.fillText(s ? 'D' : 'G', 8, y + 11);
      D.touch[s].forEach((k, i) => {
        if (!k) return;
        g.fillStyle = C[s];
        g.globalAlpha = k == 'plat' ? 0.55 : 1;
        g.fillRect(
          X(i - 0.5),
          k == 'avant' ? y + 8 : y,
          Math.max(1, X(i + 0.5) - X(i - 0.5) + 0.3),
          k == 'plat' ? 14 : 6,
        );
      });
      g.globalAlpha = 1;
    });
    g.fillStyle = TX;
    for (let s = 0; s <= N / D.fps; s += Math.max(1, Math.round(N / D.fps / 8)))
      g.fillText(s + ' s', X(s * D.fps) - 6, h - 6);
    g.fillStyle = DK ? '#fff' : '#000';
    g.fillRect(X(fr), 4, 1.5, 164);
  }
  function chart() {
    if (D.run) return runChart();
    const c = $('c'),
      dpr = devicePixelRatio || 1,
      w = c.clientWidth,
      h = 150;
    if (!w) return;
    c.width = w * dpr;
    c.height = h * dpr;
    c.style.height = h + 'px';
    const g = c.getContext('2d');
    g.scale(dpr, dpr);
    const m = Math.ceil(Math.max(...D.S.flat())) + 1,
      qv = Math.max(2, Math.ceil(m / 6 / 5) * 5 * (m > 12)),
      X = i => 24 + (i / (N - 1)) * (w - 28),
      Y = v => h - 16 - (v / m) * (h - 22);
    const DK = style == 'plus';
    g.font = '11px system-ui';
    g.fillStyle = DK ? '#96a0af' : '#666';
    for (let v = 0; v <= m; v += qv) {
      g.fillText(v, 4, Y(v) + 4);
      g.fillRect(22, Y(v), w - 26, 0.3);
    }
    for (let s = 0; s <= N / D.fps; s += Math.max(1, Math.round(N / D.fps / 8)))
      g.fillText(s + ' s', X(s * D.fps) - 6, h - 3);
    D.imp.forEach(e => {
      g.fillStyle = e[3] ? '#999' : '#ccc';
      g.fillRect(X(e[0] * D.fps), 4, 1, h - 20);
    });
    (DK ? ['#40e0ff', '#ff9628'] : ['#178a3d', '#c62828']).forEach((col, j) => {
      g.beginPath();
      D.S.forEach((s, i) => (i ? g.lineTo(X(i), Y(s[j])) : g.moveTo(X(i), Y(s[j]))));
      g.strokeStyle = col;
      g.lineWidth = 1.5;
      g.stroke();
    });
    g.fillStyle = DK ? '#fff' : '#000';
    g.fillRect(X(fr), 2, 1.5, h - 18);
  }
  /* ---- three short lists under the player ---- */
  const el_ = (t, c, x) => {
      const d = document.createElement(t);
      if (c) d.className = c;
      if (x != null) d.textContent = x;
      return d;
    },
    comma = x => String(x).replace('.', ','),
    cap = x => x[0].toUpperCase() + x.slice(1);
  const top_ = () => $('stage').scrollIntoView({ behavior: 'smooth', block: 'start' }),
    hitF = i => (D.hit && D.hit[i] ? D.hit[i].f : Math.round(D.imp[i][0] * D.fps));
  const jump = i => {
    closeCard();
    coachOn = once = false;
    stop();
    fr = Math.max(0, Math.min(N - 1, hitF(i)));
    draw();
  };
  /* a remark in two lines: what, then how often and how much; the instants are in the list of punches */
  const TITLE = {
    strike: 'Pose du pied',
    cadence: 'Cadence basse pour cette allure',
    lean: 'Position du buste',
    other_drop: 'L’autre main descend',
    return: 'Le poing revient lentement',
    guard_low_L: 'Poing gauche trop bas',
    guard_low_R: 'Poing droit trop bas',
    knee_L: 'Jambe gauche presque tendue',
    knee_R: 'Jambe droite presque tendue',
    head_motion: 'Tête presque fixe',
  };
  const short = o => {
    if (D.run) {
      const f = o.finding.split(', ');
      return { t: cap(f[0]), d: f[1] ? cap(f.slice(1).join(', ')) : '' };
    }
    const k = ((o.keys && o.keys[0]) || '').split('@')[0],
      f = o.finding
        .replace(/ du bras arrière/, '')
        .replace(/(\d) (?=cm|s\b|%|m\/s)/g, '$1\u00a0')
        .replace(/\s*\((?=[^)]*\d\ss)[^)]*\)/, ''),
      n = /\d+ (?:coups?|directs?)[^,]*/.exec(f),
      t =
        TITLE[k] ||
        (k == 'hip_turn'
          ? o.good
            ? 'Hanches bien engagées'
            : 'Hanches peu engagées'
          : k == 'stance_width'
            ? cap(f.split(' (')[0])
            : ''),
      v = f.split(', ').slice(1).join(', '),
      p = /\(([^)]*)\)/.exec(f),
      q = /\d+\s%.*/.exec(f);
    return t
      ? { t, d: cap([n && n[0], n ? v : q ? q[0] : p ? p[1] : v].filter(Boolean).join(' · ')) }
      : { t: cap(f), d: '' };
  };
  for (const o of D.coach.observations) {
    const q = short(o),
      b = el_('button', 'ob' + (o.good ? ' good' : ''));
    b.append(
      el_(
        'span',
        'k',
        o.keys && o.keys[0] == 'strike' ? 'À savoir' : o.good ? 'Point fort' : 'À corriger · ' + o.theme,
      ),
      el_('b', '', q.t),
    );
    if (q.d) b.append(el_('span', 'n', q.d));
    b.append(
      el_(
        'span',
        'ad',
        o.good ? o.advice.replace(/^Point fort : /, '').replace(/^./, c => c.toUpperCase()) : o.advice,
      ),
    );
    if (o.confidence != 'solide') b.append(el_('span', 'n i', 'Tendance, à confirmer'));
    b.onclick = () => {
      stop();
      coachOn = false;
      openRemark(OBS.find(x => x.theme == o.theme && x.finding == o.finding));
      top_();
    };
    $('co').append(b);
  }
  if (!OBS.length) {
    $('p2').disabled = true;
    $('co').append(
      el_(
        'p',
        'n',
        D.run
          ? 'Rien à signaler sur ce passage. Les chiffres sont dans Mesures.'
          : D.legs === false
            ? 'Rien à corriger sur le haut du corps. Jambes et hanches hors champ : non jugées.'
            : 'Rien à corriger sur ce passage.',
      ),
    );
  }
  {
    const b = document.querySelector('[data-v=bag]');
    if (b) {
      if (D.run) b.textContent = 'Pieds';
      else if (!D.hook) b.remove();
      else if (D.ball) b.textContent = 'Boule';
    }
  }
  const M_ = Object.fromEntries(D.coach.metrics.map(m => [m.key, m]));
  D.imp.forEach((e, i) => {
    const L = e[1] == 'G',
      b = el_('button', 'ht'),
      name = e[2].replace(' (probable)', ''),
      z = D.run && D.strikes[i],
      x = D.run
        ? [
            z.angle === null ? '' : (z.angle < 0 ? '−' : '') + Math.abs(z.angle) + '°',
            z.flight ? 'en l’air ' + comma(z.flight.toFixed(2)) + ' s' : '',
          ]
            .filter(Boolean)
            .join(' · ')
        : ['return@', 'hip_turn@']
            .map((k, j) => M_[k + i] && (j ? 'hanches ' : 'retour ') + M_[k + i].text)
            .filter(Boolean)
            .join(' · ');
    b.dataset.i = i;
    const m = el_('span', 'm');
    m.append(
      el_(
        'b',
        '',
        D.run
          ? (L ? 'Gauche : ' : 'Droit : ') + name
          : cap(name) + (L ? ' gauche' : e[1] == 'D' ? ' droit' : ''),
      ),
    );
    if (!e[3]) m.append(el_('span', 'q', 'à vérifier'));
    if (x) m.append(el_('span', 'n', cap(x)));
    const v = el_('span', 'v', D.run ? comma(z.kmh.toFixed(1)) : e[4] ? comma(e[4].toFixed(1)) : '–');
    v.append(el_('small', '', D.run ? 'km/h' : 'm/s'));
    b.append(el_('i', L ? 'L' : 'R'), el_('span', 't', comma(e[0].toFixed(2)) + ' s'), m, v);
    b.onclick = () => {
      jump(i);
      top_();
    };
    $('tb').append(b);
    const k = el_('i', (L ? 'L' : 'R') + (e[3] ? '' : ' u'));
    k.style.left = 100 * Math.min(1, hitF(i) / (N - 1)) + '%';
    $('mk').append(k);
  });
  {
    const n = D.imp.length,
      g = D.imp.filter(e => e[1] == 'G').length,
      m = Math.max(0, ...D.imp.map(e => e[4] || 0));
    if (D.run)
      $('hs0').append(
        el_(
          'span',
          '',
          n ? `${n} appuis : ${g} gauche, ${n - g} droit` : 'Aucun appui trouvé sur ce passage.',
        ),
        el_('span', '', n ? 'vitesse' : ''),
      );
    else if (!n) $('hs0').textContent = 'Aucun coup trouvé sur ce passage.';
    else
      $('hs0').append(
        el_('span', '', `${n} coup${n > 1 ? 's' : ''} : ${g} gauche, ${n - g} droite`),
        el_('span', '', `max ${comma(m.toFixed(1))}\u00a0m/s`),
      );
    const R_ = [...$('tb').children].slice(12);
    if (R_.length > 2) {
      R_.forEach(b => (b.hidden = true));
      const b = el_('button', '', `Voir les ${R_.length} autres`);
      b.id = 'more';
      b.onclick = () => {
        R_.forEach(x => (x.hidden = false));
        b.remove();
      };
      $('tb').after(b);
    }
  }
  for (const [t, L] of [
    [
      'Garde',
      [
        ['guard_height_L', 'Poing gauche par rapport au menton'],
        ['guard_height_R', 'Poing droit par rapport au menton'],
        ['guard_low_L', 'Poing gauche bas', 'du temps'],
        ['guard_low_R', 'Poing droit bas', 'du temps'],
      ],
    ],
    [
      'Appuis',
      [
        ['lead_foot', 'Pied avant'],
        ['stance_width', 'Écart des pieds', '× épaules'],
        ['knee_L', 'Genou gauche fléchi'],
        ['knee_R', 'Genou droit fléchi'],
      ],
    ],
    [
      'Mouvement',
      [
        ['rhythm', 'Entre deux coups'],
        ['head_motion', 'Mouvement de tête'],
        ['range', 'Distance à la cible'],
      ],
    ],
    [
      'Allure',
      [
        ['speed', 'Vitesse estimée'],
        ['cadence', 'Cadence'],
        ['stepLength', 'Longueur d’un pas'],
      ],
    ],
    [
      'Appui',
      [
        ['contact', 'Temps au sol, environ'],
        ['contact_L', 'Temps au sol, gauche'],
        ['contact_R', 'Temps au sol, droit'],
        ['flight', 'Temps en l’air, environ'],
        ['jump', 'Hauteur du saut, environ'],
        ['land', 'Pose du pied'],
        ['shin', 'Tibia au contact'],
        ['ahead', 'Pied devant le bassin'],
        ['knee', 'Genou au contact'],
        ['kneeStance', 'Genou, flexion à l’appui'],
      ],
    ],
    [
      'Posture',
      [
        ['bounce', 'Rebond'],
        ['kneeSwing', 'Genou, flexion en l’air'],
        ['drop_L', 'Bassin sur appui gauche'],
        ['drop_R', 'Bassin sur appui droit'],
        ['cross', 'Écart entre les pieds'],
        ['uneven', 'Écart gauche / droite'],
        ['lean', 'Buste vers l’avant, environ'],
        ['elbow', 'Angle des coudes'],
      ],
    ],
  ]) {
    const R_ = L.filter(([k]) => M_[k]);
    if (!R_.length) continue;
    $('mt').append(el_('h3', '', t));
    const d = el_('dl');
    for (const [k, n, u] of R_)
      d.append(el_('dt', '', n), el_('dd', '', M_[k].text.replace(/^-/, '−') + (u ? ' ' + u : '')));
    $('mt').append(d);
  }
  for (const x of [].concat(NOTE)) $('fb').append(el_('li', '', x));
  const tab = n => {
    viewerTab = n;
    document.querySelectorAll('[data-t]').forEach(b => {
      const on = b.dataset.t == n;
      b.setAttribute('aria-selected', on);
      $('t-' + b.dataset.t).hidden = !on;
    });
    if (n == 'me') chart();
  };
  document.querySelectorAll('[data-t]').forEach(b => (b.onclick = () => tab(b.dataset.t)));
  {
    const c = document.querySelector('[data-t=co]'),
      h = document.querySelector('[data-t=hi]');
    if (OBS.length) c.textContent += ' ' + D.coach.observations.length;
    if (D.imp.length) h.textContent += ' ' + D.imp.length;
  }
  $('gr').onclick = () => {
    const o = $('opt');
    o.hidden = !o.hidden;
    $('gr').setAttribute('aria-expanded', !o.hidden);
  };
  $('pv').onclick = () => {
    for (let i = D.imp.length - 1; i >= 0; i--) if (hitF(i) < fr - 1) return jump(i);
  };
  $('nx').onclick = () => {
    const i = D.imp.findIndex((_, i) => hitF(i) > fr + 1);
    if (i >= 0) jump(i);
  };
  if (!D.imp.length) $('pv').disabled = $('nx').disabled = true;
  const playing = p => {
    $('pl').classList.toggle('on', p);
    $('pl').setAttribute('aria-label', p ? 'Pause' : 'Lecture');
  };
  $('sl').max = N - 1;
  $('sl').step = 'any';
  let last = 0,
    once = false,
    coachOn = false,
    next = 0,
    glide = null;
  const tg0 = tg.clone();
  function stop() {
    play = false;
    hush();
    if (D.onframe) D.onframe(fr, false, rate);
    playing(false);
  }
  function closeCard() {
    if (!cur) return;
    cur = null;
    $('card').hidden = true;
    markOff();
    if (saved) {
      [az, el, dist] = saved.v;
      camView = saved.c;
      tg.copy(tg0);
      saved = null;
    }
  }
  function openRemark(o) {
    closeCard();
    stop();
    cur = o;
    saved = { v: [az, el, dist], c: camView };
    const S = shot(o),
      from = camView ? views['34'] : [az, el, dist],
      T0 = tg.clone(),
      t0 = performance.now();
    camView = false;
    let da = S[0] - from[0];
    da -= 2 * Math.PI * Math.round(da / 2 / Math.PI);
    markOn(o, false);
    $('ct').textContent = short(o).t;
    $('card').classList.toggle('good', !!o.good);
    $('cf').textContent = short(o).d;
    $('ca').textContent = o.advice;
    $('cn').textContent =
      OBS.indexOf(o) +
      1 +
      ' / ' +
      OBS.length +
      ' · ' +
      (o.confidence == 'solide' && o.name != 'hip_turn' ? 'mesuré' : 'tendance');
    $('cx').textContent = coachOn ? 'Continuer' : 'Fermer';
    $('card').hidden = false;
    (function go(t) {
      if (cur !== o) return;
      const raw = Math.min(1, (t - t0) / 1800),
        k = raw * raw * (3 - 2 * raw);
      az = from[0] + da * k;
      el = from[1] + (S[1] - from[1]) * k;
      dist = from[2] + (S[2] - from[2]) * k;
      tg.lerpVectors(T0, S[3], k);
      setFrame(o.from + (o.f - o.from) * Math.min(1, raw * 1.15));
      tintBody();
      if (raw >= 1) {
        markOn(o);
        render();
        chart();
        return;
      }
      render();
      requestAnimationFrame(go);
    })(t0);
  }
  function tick(t) {
    if (!play) return;
    if (D.late && D.late()) {
      hush();
      last = t;
      requestAnimationFrame(tick);
      return;
    }
    if (last) {
      let q = fr + Math.min(0.1, (t - last) / 1000) * D.fps * rate;
      if (coachOn && next < OBS.length && q >= OBS[next].f) {
        fr = OBS[next].f;
        draw();
        openRemark(OBS[next++]);
        return;
      }
      if (q >= N - 1) {
        if (once) {
          fr = N - 1;
          draw();
          stop();
          once = false;
          coachOn = false;
          return;
        }
        q = 0;
      }
      hear(fr, q);
      fr = q;
      draw();
      follow(q);
    }
    last = t;
    requestAnimationFrame(tick);
  }
  function start() {
    play = true;
    last = 0;
    wake();
    if (D.oncue) D.oncue(fr);
    playing(true);
    requestAnimationFrame(tick);
  }
  $('p1').onclick = () => {
    closeCard();
    coachOn = false;
    once = true;
    fr = 0;
    rate = 1;
    spd();
    start();
    top_();
  };
  $('p2').onclick = () => {
    closeCard();
    coachOn = true;
    once = true;
    next = 0;
    fr = 0;
    rate = 0.5;
    spd();
    start();
    top_();
  };
  $('cx').onclick = () => {
    const f = cur.f;
    closeCard();
    fr = f;
    draw();
    if (coachOn) start();
  };
  $('pl').onclick = () => {
    if (play) return stop();
    if (cur) closeCard();
    start();
  };
  const spd = () => ($('sp').textContent = '×' + String(rate).replace('.', ','));
  $('sp').onclick = () => {
    rate = rate == 0.25 ? 1 : rate == 1 ? 0.5 : rate == 0.5 ? 0.1 : 0.25;
    spd();
  };
  $('sl').oninput = e => {
    closeCard();
    coachOn = once = false;
    stop();
    fr = +e.target.value;
    draw();
  };
  document.querySelectorAll('[data-v]').forEach(
    b =>
      (b.onclick = () => {
        closeCard();
        view(b.dataset.v);
      }),
  );
  document.querySelectorAll('[data-m]').forEach(b => (b.onclick = () => setMode(b.dataset.m)));
  document.querySelectorAll('[data-s]').forEach(b => (b.onclick = () => setStyle(b.dataset.s)));
  const P = new Map();
  let pd = 0;
  const c = $('v');
  c.onpointerdown = e => {
    c.setPointerCapture(e.pointerId);
    P.set(e.pointerId, [e.clientX, e.clientY]);
    pd = 0;
  };
  c.onpointerup = c.onpointercancel = e => {
    P.delete(e.pointerId);
    pd = 0;
  };
  c.onpointermove = e => {
    const o = P.get(e.pointerId);
    if (!o) return;
    P.set(e.pointerId, [e.clientX, e.clientY]);
    if (camView) {
      camView = false;
      [az, el, dist] = views['34'];
    }
    if (P.size == 1) {
      az -= (e.clientX - o[0]) * 0.01;
      el = Math.max(0, Math.min(1.5, el + (e.clientY - o[1]) * 0.008));
    } else {
      const [a, b] = [...P.values()],
        d = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (pd) dist *= pd / d;
      pd = d;
    }
    render();
  };
  c.addEventListener(
    'wheel',
    e => {
      e.preventDefault();
      dist *= Math.exp(e.deltaY * 0.001);
      render();
    },
    { passive: false },
  );
  addEventListener('resize', draw);
  tab(viewerTab);
  spd();
  view('34');
  fr = Math.min(20, N - 1);
  setFrame(fr);
  setMode('real');
  let s0 = 'plus';
  try {
    s0 = localStorage.getItem('boxe3d-style') || s0;
  } catch (e) {}
  setStyle(s0);

  const sn = $('sn');
  if (!D.sound) sn.hidden = true;
  else {
    const w = () => {
      sn.classList.toggle('on', !sndOn);
      sn.setAttribute('aria-label', sndOn ? 'Couper le son' : 'Mettre le son');
    };
    w();
    sn.onclick = () => {
      sndOn = !sndOn;
      w();
      sndOn ? wake() : hush();
      try {
        localStorage.setItem('boxe3d-son', sndOn ? '1' : '0');
      } catch (e) {}
    };
  }
  return {
    again() {
      if (play && D.oncue) D.oncue(fr);
      else draw();
    },
    goto(f) {
      closeCard();
      stop();
      fr = f;
      draw();
    },
    dispose() {
      play = false;
      cur = null;
      hush();
      if (ac) ac.close();
      removeEventListener('resize', draw);
      R.dispose();
      R.forceContextLoss && R.forceContextLoss();
    },
  };
}
