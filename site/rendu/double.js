/* The athlete's double: our 3D body in the pose of the last picture, drawn from the place of the camera,
   so that it can stand next to the picture or on top of it.
   Double(canvas) -> { body(asset, height), pose(solution, cam), draw(w, h, over), dispose } */
(function (g) {
  const M = g.M3,
    bin = (s, T) => {
      const b = atob(s),
        u = new Uint8Array(b.length);
      for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i);
      return new T(u.buffer);
    };
  function Double(canvas) {
    const T3 = g.THREE,
      V = a => new T3.Vector3(...a),
      R = new T3.WebGLRenderer({ canvas, antialias: true, alpha: true }),
      sc = new T3.Scene(),
      cam = new T3.PerspectiveCamera(50, 1, 0.05, 60);
    R.outputEncoding = T3.sRGBEncoding;
    const back = new T3.Color(0x0b0f17);
    sc.add(new T3.HemisphereLight(0xffffff, 0x6c6a70, 0.8));
    const sun = new T3.DirectionalLight(0xfff4e6, 0.8);
    sun.position.set(0.6, 3, 1);
    sc.add(sun);
    const grid = new T3.GridHelper(12, 24, 0x2f6f86, 0x1f4656);
    sc.add(grid);
    const std = (c, r) =>
        new T3.MeshStandardMaterial({
          color: new T3.Color(c).convertSRGBToLinear(),
          roughness: r,
          metalness: 0,
        }),
      mats = [
        ['#c7987b', 0.62],
        ['#7d8894', 0.9],
        ['#2a3350', 0.85],
        ['#d8d8d8', 0.95],
        ['#33261d', 0.9],
        ['#ffffff', 0.22],
      ].map(a => std(...a));
    mats.forEach(m => {
      m.vertexColors = true;
    });
    mats[1].side = mats[2].side = T3.DoubleSide;
    let A = null,
      K = 1,
      rv,
      wi,
      ww,
      pos,
      geo = null,
      skin = null,
      parts = [];
    /* same skin, other lengths: only the points move */
    function body(asset, height) {
      const m = asset.mesh,
        first = !A;
      A = asset;
      K = height / asset.height;
      rv = Float32Array.from(bin(m.v, Int16Array), x => x / 8000);
      if (first) {
        wi = bin(m.wi, Uint8Array);
        ww = Float32Array.from(bin(m.ww, Uint8Array), x => x / 255);
        pos = new Float32Array(rv.length);
        geo = new T3.BufferGeometry();
        geo.setAttribute('position', new T3.BufferAttribute(pos, 3));
        geo.setAttribute(
          'color',
          new T3.BufferAttribute(
            Float32Array.from(bin(m.p, Uint8Array), x => x / 255),
            3,
          ),
        );
        geo.setIndex(new T3.BufferAttribute(bin(m.f, Uint16Array), 1));
        let o = 0;
        m.groups.forEach((n, i) => {
          geo.addGroup(3 * o, 3 * n, i);
          o += n;
        });
        skin = new T3.Mesh(geo, mats);
        skin.frustumCulled = false;
        sc.add(skin);
      }
      parts.forEach(p => {
        sc.remove(p.o);
        p.o.geometry.dispose();
      });
      parts = m.feet.map(h => {
        let q = new T3.BufferGeometry();
        q.setAttribute('position', new T3.Float32BufferAttribute(h.v, 3));
        q.setIndex(h.f);
        q = q.toNonIndexed();
        q.computeVertexNormals();
        return { b: h.b, q: new T3.Matrix4(), o: new T3.Mesh(q, sock) };
      });
      m.gl.forEach((h, i) => {
        const d = V(h.d),
          t = V(h.thumb),
          x = t.addScaledVector(d, -t.dot(d)).normalize(),
          z = new T3.Vector3().crossVectors(x, d),
          c = h.r + 0.006,
          q = new T3.LatheGeometry(
            [
              [c * 0.7, -0.092],
              [c, -0.09],
              [c, -0.015],
              [0.042, 0.012],
              [0.054, 0.045],
              [0.06, 0.085],
              [0.057, 0.12],
              [0.042, 0.148],
              [0.02, 0.161],
              [0, 0.163],
            ].map(p => new T3.Vector2(...p)),
            24,
          );
        parts.push({
          b: h.b,
          q: new T3.Matrix4().makeTranslation(...h.p).multiply(new T3.Matrix4().makeBasis(x, d, z)),
          o: new T3.Mesh(q, fist[i]),
        });
      });
      parts.forEach(p => {
        p.o.matrixAutoUpdate = false;
        p.o.frustumCulled = false;
        sc.add(p.o);
      });
    }
    const sock = std('#d8d8d8', 0.9),
      fist = [std('#1f9fbd', 0.45), std('#d9801c', 0.45)];
    [sock, ...fist].forEach(m => {
      m.side = T3.DoubleSide;
    });
    /* r: result of Solve.solve, its last instant is shown, or the one `back` images before. c: { R, f, H } */
    function pose(r, c, back = 0) {
      const t = r.GR.length - 1 - back,
        nb = r.B.nb,
        B = new Float32Array(12 * nb),
        HC = r.HC;
      r.GR[t].forEach((m, b) => {
        const o = 12 * b,
          p = r.Gt[t][b];
        for (let i = 0; i < 9; i++) B[o + i] = (i < 3 ? 1 : -1) * m[i] * K;
        B[o + 9] = p[0];
        B[o + 10] = HC - p[1];
        B[o + 11] = -p[2];
      });
      for (let v = 0, i = 0; i < rv.length; v++, i += 3) {
        const x = rv[i],
          y = rv[i + 1],
          z = rv[i + 2];
        let a = 0,
          b = 0,
          d = 0;
        for (let k = 0; k < 4; k++) {
          const w = ww[4 * v + k];
          if (!w) continue;
          const m = 12 * wi[4 * v + k];
          a += w * (B[m] * x + B[m + 1] * y + B[m + 2] * z + B[m + 9]);
          b += w * (B[m + 3] * x + B[m + 4] * y + B[m + 5] * z + B[m + 10]);
          d += w * (B[m + 6] * x + B[m + 7] * y + B[m + 8] * z + B[m + 11]);
        }
        pos[i] = a;
        pos[i + 1] = b;
        pos[i + 2] = d;
      }
      geo.attributes.position.needsUpdate = true;
      geo.computeVertexNormals();
      for (const p of parts) {
        const m = 12 * p.b;
        p.o.matrix
          .set(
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
          )
          .multiply(p.q);
        p.o.matrixWorldNeedsUpdate = true;
      }
      const col = i => {
          const v = M.col(M.T(c.R), i);
          return [v[0], -v[1], -v[2]];
        },
        up = col(1).map(v => -v),
        fwd = col(2);
      cam.position.set(0, HC, 0);
      cam.up.set(...up);
      cam.lookAt(fwd[0], HC + fwd[1], fwd[2]);
      cam.fov = (2 * Math.atan(c.H / 2 / c.f) * 180) / Math.PI;
    }
    function draw(w, h, over) {
      R.setPixelRatio(1);
      R.setSize(w, h, false);
      cam.aspect = w / h;
      cam.updateProjectionMatrix();
      sc.background = over ? null : back;
      grid.visible = !over;
      if (skin) R.render(sc, cam);
    }
    return {
      body,
      pose,
      draw,
      dispose() {
        R.dispose();
        R.forceContextLoss && R.forceContextLoss();
      },
    };
  }
  g.Double = Double;
})(typeof window !== 'undefined' ? window : globalThis);
