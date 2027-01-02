/* Draws two boxers in a ring. Ring(canvas, asset) -> { pose(i, bones), draw(w, h), cam, show(i, on),
   lens(deg), wear(on, text): the robe of the other one, his style on the back, stage(pos, behind) }.
   stage: the lamps follow the one who walks in, at pos [x, y, z], seen from his back or not; 'ring': the
   lamps are back, the aisle is still there; null: the fight. The skin is bent by the graphics chip. */
(function (g) {
  const bin = (s, T) => {
    const b = atob(s),
      u = new Uint8Array(b.length);
    for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i);
    return new T(u.buffer);
  };
  function Ring(canvas, asset, meta, zones) {
    const T3 = g.THREE,
      V = a => new T3.Vector3(...a),
      R = new T3.WebGLRenderer({
        canvas,
        antialias: true,
        preserveDrawingBuffer: /film/.test(location.search),
      }),
      sc = new T3.Scene(),
      cam = new T3.PerspectiveCamera(38, 1, 0.1, 60),
      K = meta.height / asset.height,
      m = asset.mesh;
    R.outputEncoding = T3.sRGBEncoding;
    R.shadowMap.enabled = true;
    R.shadowMap.type = T3.PCFSoftShadowMap;
    sc.background = new T3.Color(0x070a10);
    sc.fog = new T3.Fog(0x070a10, 8.5, 20);
    const lin = c => new T3.Color(c).convertSRGBToLinear(),
      std = (c, r, o) => new T3.MeshStandardMaterial({ color: lin(c), roughness: r, metalness: 0, ...o });
    const sky = new T3.HemisphereLight(0xdfe8ff, 0x3a3f4c, 0.55);
    sc.add(sky);
    const sun = new T3.SpotLight(0xfff1de, 1.15, 0, 0.62, 0.5, 0);
    sun.position.set(1.6, 6.5, 2.2);
    sun.castShadow = true;
    sun.shadow.mapSize.set(768, 768);
    sun.shadow.bias = -0.0006;
    sun.shadow.normalBias = 0.02;
    sun.shadow.camera.near = 3;
    sun.shadow.camera.far = 11;
    sc.add(sun, sun.target);
    const rim = new T3.DirectionalLight(0x8fb6ff, 0.5);
    rim.position.set(-3, 3, -4);
    sc.add(rim);
    const near = [];
    {
      const f = new T3.Mesh(new T3.BoxGeometry(6.2, 0.5, 6.2), [
        std('#1b2a4a', 0.9),
        std('#1b2a4a', 0.9),
        std('#8d949d', 0.95),
        std('#222', 1),
        std('#1b2a4a', 0.9),
        std('#1b2a4a', 0.9),
      ]);
      f.position.y = -0.25;
      f.receiveShadow = true;
      sc.add(f);
      const l = new T3.Mesh(
        new T3.RingGeometry(0.9, 0.94, 64),
        std('#3f6fb5', 0.9, { polygonOffset: true, polygonOffsetFactor: -2 }),
      );
      l.rotation.x = -Math.PI / 2;
      l.position.y = 0.003;
      l.receiveShadow = true;
      sc.add(l);
      for (const x of [-1, 1])
        for (const z of [-1, 1]) {
          const p = new T3.Mesh(
            new T3.CylinderGeometry(0.06, 0.06, 1.45, 16),
            std(x === z ? (x > 0 ? '#b3282d' : '#2456b8') : '#e4e4e4', 0.5),
          );
          p.position.set(2.8 * x, 0.72, 2.8 * z);
          sc.add(p);
          near.push([p, x, z]);
        }
      [
        ['#c8343a', 0.45],
        ['#e8e8e8', 0.8],
        ['#2f63c4', 1.15],
      ].forEach(([c, y]) => {
        for (let i = 0; i < 4; i++) {
          const r = new T3.Mesh(new T3.CylinderGeometry(0.018, 0.018, 5.6, 8), std(c, 0.6));
          r.rotation[i % 2 ? 'x' : 'z'] = Math.PI / 2;
          r.position.set(i % 2 ? (i > 1 ? 2.8 : -2.8) : 0, y, i % 2 ? 0 : i ? 2.8 : -2.8);
          sc.add(r);
          near.push([r, i % 2 ? (i > 1 ? 1 : -1) : 0, i % 2 ? 0 : i ? 1 : -1]);
        }
      });
      const gr = new T3.Mesh(new T3.PlaneGeometry(40, 40), std('#0c1018', 1));
      gr.rotation.x = -Math.PI / 2;
      gr.position.y = -0.5;
      sc.add(gr);
    }
    /* one geometry for both; the joint turns about its own point: bones keep the place of the origin of
       the body, as in the solver */
    const v = Float32Array.from(bin(m.v, Int16Array), x => (x / 8000) * K),
      geo = new T3.BufferGeometry();
    geo.setAttribute('position', new T3.BufferAttribute(v, 3));
    geo.setAttribute(
      'color',
      new T3.BufferAttribute(
        Float32Array.from(bin(m.p, Uint8Array), x => x / 255),
        3,
      ),
    );
    geo.setAttribute('skinIndex', new T3.BufferAttribute(new Uint16Array(bin(m.wi, Uint8Array)), 4));
    geo.setAttribute(
      'skinWeight',
      new T3.BufferAttribute(
        Float32Array.from(bin(m.ww, Uint8Array), x => x / 255),
        4,
      ),
    );
    geo.setIndex(new T3.BufferAttribute(bin(m.f, Uint16Array), 1));
    let o = 0;
    m.groups.forEach((n, i) => {
      geo.addGroup(3 * o, 3 * n, i);
      o += n;
    });
    geo.computeVertexNormals();
    /* the shirt, or the skin that is under it; long trousers, or the shorts and the legs */
    const cut = (mats, L) => {
      mats[6].visible = !!L.bare;
      mats[1].visible = !L.bare;
      mats[8].visible = !!L.leg;
      mats[2].visible = mats[3].visible = mats[9].visible = !L.leg;
    };
    const soles = m.feet.map(h => Chaussure(h, asset.joint[h.b]));
    const tag = [],
      looks = g.REGLAGES.couleurs.LOOKS,
      men = looks.map((L, who) => {
        const uf = {
            uZ: { value: zones.map(p => V(p)) },
            uA: { value: zones.map(() => new T3.Vector4()) },
            uS: { value: 0 },
          },
          us = { uS: { value: 0 } },
          ug = { uS: { value: 0 } },
          ub = { uT: { value: lin(L.trim) }, uF: { value: new T3.Vector4(...soles[0].foot) } };
        ub.uG = { value: new T3.Vector2(...soles[0].laces) };
        tag[who] = { uf, us, ug, ub };
        const mats = [
            [L.skin, 0.6],
            [L.top, 0.85],
            [L.short, 0.8],
            ['#e4e4e4', 0.95],
            [L.hair, 0.9],
            ['#ffffff', 0.22],
            [L.skin, 0.6], // under the shirt
            [L.shoe, 0.5],
            [L.leg || L.short, 0.9],
            [L.skin, 0.6], // legs
            ['#e4e4e4', 0.95],
          ].map(([c, r], i) =>
            std(c, r, {
              vertexColors: true,
              skinning: true,
              side: [1, 2, 7, 8].includes(i) ? T3.DoubleSide : T3.FrontSide,
            }),
          ),
          bones = asset.bones.map(() => {
            const b = new T3.Bone();
            return b;
          }),
          root = new T3.Group(),
          marks = Nuances.marks;
        marks(mats[0], uf, 'skin');
        marks(mats[6], uf, 'skin');
        marks(mats[9], uf, 'skin');
        cut(mats, L);
        marks(mats[1], us, 'top');
        Object.assign(tag[who], { skin: mats[0], mats });
        bones.forEach(b => root.add(b));
        const mesh = new T3.SkinnedMesh(geo, mats);
        mesh.frustumCulled = false;
        mesh.castShadow = mesh.receiveShadow = true;
        mesh.bindMode = 'detached';
        mesh.bind(
          new T3.Skeleton(
            bones,
            bones.map(() => new T3.Matrix4()),
          ),
          new T3.Matrix4(),
        );
        sc.add(root, mesh);
        const gm = std(L.glove, 0.38, { side: T3.DoubleSide, vertexColors: true }),
          cuff = std('#ffffff', 0.55, { side: T3.DoubleSide, vertexColors: true });
        marks(gm, ug, 'glove');
        const upper = std(L.shoe, 0.5),
          sole = std('#f2f0ea', 0.7);
        marks(mats[7], ub, 'boot');
        marks(upper, ub, 'boot');
        tag[who].upper = upper;
        const hang = (b, q, geom, mat) => {
            const p = new T3.Mesh(geom, mat);
            p.matrixAutoUpdate = false;
            p.matrix.copy(q);
            p.castShadow = true;
            p.frustumCulled = false;
            bones[b].add(p);
          },
          S = new T3.Matrix4().makeScale(K, K, K);
        m.feet.forEach((h, i) => hang(h.b, S, soles[i].geometry, [upper, sole]));
        m.gl.forEach(h => {
          const d = V(h.d),
            t = V(h.thumb),
            x = t.addScaledVector(d, -t.dot(d)).normalize(),
            z = new T3.Vector3().crossVectors(x, d);
          tag[who].glove = gm;
          hang(
            h.b,
            S.clone()
              .multiply(new T3.Matrix4().makeTranslation(...h.p))
              .multiply(new T3.Matrix4().makeBasis(x, d, z)),
            g.Gants(h),
            [gm, cuff],
          );
        });
        return { root, bones, mesh };
      });
    /* always the same chance: two fights show the same hall */
    const rnd = (() => {
        let s = 7;
        return () => (s = (s * 16807) % 2147483647) / 2147483647;
      })(),
      uH = { value: 600 }, // pixels for one metre at one metre
      drops = Gouttes(sc, rnd, uH),
      hall = Public(sc, rnd, uH),
      way = Allee(sc, rnd, uH, g.REGLAGES.entree);
    let staged = null;
    /* the same three lamps are moved: one more would make the phone prepare every colour again */
    function stage(p, behind) {
      const walk = Array.isArray(p),
        k = walk ? 'walk' : p;
      if (k !== staged) {
        staged = k;
        way.show(!!p);
        hall.door(!!p);
        sky.intensity = walk ? 0.3 : 0.55;
        sun.intensity = walk ? 0.8 : 1.15;
        rim.color.set(walk ? 0x9cc4ff : 0x8fb6ff);
        rim.position.set(...(walk ? [0.9, 2.3, 4.5] : [-3, 3, -4]));
        if (!walk) {
          sun.position.set(1.6, 6.5, 2.2);
          sun.target.position.set(0, 0, 0);
        }
      }
      rim.intensity = walk ? (behind ? 0.35 : 0.95) : 0.5;
      if (walk) {
        sun.position.set(p[0] - 1.1, p[1] + 6.2, p[2] - 2.6);
        sun.target.position.set(...p);
        way.follow(p);
      }
    }
    /* field of view, 38 for the fight */
    function lens(fov = 38) {
      if (cam.fov === fov) return;
      cam.fov = fov;
      cam.updateProjectionMatrix();
    }
    /* the other one enters in a robe: the colour of his top, darker, and his style on the back */
    let robe = null;
    function wear(on, text = '') {
      if (on && !robe) {
        robe = Peignoir(asset, K, men[1].mesh.skeleton, v);
        sc.add(robe.group);
      }
      if (!robe) return;
      robe.group.visible = on;
      if (!on) return;
      const top = tag[1].mats[1].color,
        k = 0.13 / Math.max(0.13, top.r + top.g + top.b),
        gold = lin('#e3bd6a');
      robe.wear(text, top.clone().multiplyScalar(k), gold);
    }
    function show(i, on) {
      men[i].root.visible = men[i].mesh.visible = on;
    }
    function state(i, f, time) {
      const t = tag[i];
      f.face.forEach((z, k) => t.uf.uA.value[k].set(z.swell, z.bruise, z.blood, z.flow));
      t.us.uS.value = f.stain;
      t.ug.uS.value = f.gloves;
      t.skin.roughness = t.mats[6].roughness = t.mats[9].roughness = 0.6 - 0.24 * Math.min(1, time / 70);
    }
    function hit(e, victim, time) {
      drops.burst(
        e,
        e.zone >= 0 ? Math.max(0.12 * victim.face[e.zone].bruise, victim.face[e.zone].blood) : 0,
        Math.min(1, 0.35 + time / 60),
      );
      if (e.type === 'hit') hall.cheer(0.45 * e.pw);
    }
    /* clothes, skin and gloves of one of them; leg: long trousers, or null; bare: no shirt; shoe,
       trim: shoes and their laces */
    function dress(i, L) {
      const t = tag[i],
        c = x => lin(x);
      cut(t.mats, L);
      [L.skin, L.top, L.short, null, L.hair, null, L.skin, L.shoe, L.leg, L.skin].forEach((x, k) => {
        if (x) t.mats[k].color.copy(c(x));
      });
      t.glove.color.copy(c(L.glove));
      if (L.shoe) t.upper.color.copy(c(L.shoe));
      if (L.trim) t.ub.uT.value.copy(c(L.trim));
    }
    /* the phone also has to watch the boxer: shadows are the last thing to go */
    function light(on) {
      sun.castShadow = on;
    }
    /* the boxer of the person is seen through, his gloves are not */
    function ghost(i, on) {
      for (const m of tag[i].mats) {
        m.transparent = on;
        m.opacity = on ? 0.32 : 1;
        if (m.userData.side === undefined) m.userData.side = m.side;
        m.side = on ? T3.FrontSide : m.userData.side;
        m.needsUpdate = true;
      }
    }
    function clean() {
      drops.clean();
      hall.calm();
    }
    function pose(i, list) {
      list.forEach((b, k) => {
        men[i].bones[k].quaternion.set(...b.q);
        men[i].bones[k].position.set(...b.p);
      });
    }
    let W = 0,
      H = 0,
      P_ = 0;
    function draw(w, h, dt, pr, blind) {
      if (w !== W || h !== H || pr !== P_) {
        P_ = pr;
        R.setPixelRatio(pr || 1);
        R.setSize(w, h, false);
        cam.aspect = w / h;
        cam.updateProjectionMatrix();
        W = w;
        H = h;
      }
      uH.value = (h * (pr || 1)) / 2 / Math.tan((cam.fov * Math.PI) / 360);
      drops.tick(dt);
      hall.tick(dt);
      way.tick(dt);
      /* what stands between the camera and the boxers is not drawn */
      for (const [o, x, z] of near)
        o.visible = !(
          staged !== 'walk' &&
          ((x && x * cam.position.x > 2.6 && (!z || z * cam.position.z > 0)) ||
            (z && z * cam.position.z > 2.6 && (!x || x * cam.position.x > 0)))
        );
      if (!blind) R.render(sc, cam);
    }
    return {
      lens,
      wear,
      stage,
      show,
      pose,
      hit,
      state,
      dress,
      looks,
      warm: hall.warm,
      clean,
      light,
      ghost,
      draw,
      cam,
      info: R.info,
    };
  }
  g.Ring = Ring;
})(typeof window !== 'undefined' ? window : globalThis);
