/* Draws two boxers in a ring. Ring(canvas, asset) -> { pose(i, bones), draw(w, h), cam }. The skin is bent
   by the graphics chip. */
(function (g) {
  const M = g.M3,
    bin = (s, T) => {
      const b = atob(s),
        u = new Uint8Array(b.length);
      for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i);
      return new T(u.buffer);
    };
  const NOISE =
    'float h3(vec3 p) { p = fract(p*.3183+.1); p *= 17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); } float ns(vec3 x) { vec3 i = floor(x), f = fract(x); f = f*f*(3.-2.*f); return mix(mix(mix(h3(i), h3(i+vec3(1,0,0)), f.x), mix(h3(i+vec3(0,1,0)), h3(i+vec3(1,1,0)), f.x), f.y), mix(mix(h3(i+vec3(0,0,1)), h3(i+vec3(1,0,1)), f.x), mix(h3(i+vec3(0,1,1)), h3(i+vec3(1,1,1)), f.x), f.y), f.z); }\n';
  /* The marks of the punches are painted and swollen by the graphics chip, in the place of the body at
     rest (x: his left, -y: front, z: up). uZ: zones, uA: swelling, bruise, blood, length of the trickle */
  function marks(mat, u, kind) {
    mat.onBeforeCompile = s => {
      Object.assign(s.uniforms, u);
      s.vertexShader =
        'varying vec3 vR;\n' +
        (kind === 'skin' ? 'uniform vec3 uZ[6]; uniform vec4 uA[6]; uniform float uSide;\n' : '') +
        s.vertexShader
          .replace(
            '#include <begin_vertex>',
            '#include <begin_vertex>\n vR = position;' +
              (kind === 'skin'
                ? `
 if (position.z > .78 && position.y < 0.) for (int i = 0; i < 6; i++) { float R = i == 2 ? .016 : i == 3 ? .017 : .021, H = i == 2 ? .008 : i == 3 ? .011 : .0175; vec3 c = uZ[i]; if (i < 2) c.z -= .006; vec3 d = position-c; transformed += normalize(normal+vec3(0., -.6, 0.))*H*uA[i].x*exp(-dot(d, d)/(R*R)); if (i < 2) { vec3 e = position-uZ[i]; transformed.z -= e.z*.8*smoothstep(.15, .9, uA[i].x)*exp(-dot(e.xz, e.xz)/(.0135*.0135)); } }`
                : ''),
          )
          .replace(
            '#include <beginnormal_vertex>',
            '#include <beginnormal_vertex>' +
              (kind === 'skin'
                ? `
 if (position.z > .78 && position.y < 0.) for (int i = 0; i < 6; i++) { float R = i == 2 ? .016 : i == 3 ? .017 : .021, H = i == 2 ? .008 : i == 3 ? .011 : .0175; vec3 c = uZ[i]; if (i < 2) c.z -= .006; vec3 d = position-c; objectNormal += 2.*H*uA[i].x*exp(-dot(d, d)/(R*R))/(R*R)*(d-normal*dot(d, normal)); } objectNormal = normalize(objectNormal);`
                : ''),
          );
      s.fragmentShader =
        'varying vec3 vR;\n' +
        NOISE +
        (kind === 'skin' ? 'uniform vec3 uZ[6]; uniform vec4 uA[6]; uniform vec4 uLeg;' : '') +
        'uniform float uS; float wet = 0.;\n' +
        s.fragmentShader
          .replace(
            '#include <color_fragment>',
            '#include <color_fragment>\n' +
              (kind === 'skin'
                ? `
 /* long trousers */ if (uLeg.a > .5 && vR.z < .62 && vR.z > .045 && abs(vR.x) < .19) { diffuseColor.rgb = uLeg.rgb*(.9+.2*ns(vR*60.)); }
 if (vR.z > .74 && vR.y < .02) { float n = ns(vR*70.), n2 = ns(vR*240.); for (int i = 0; i < 6; i++) { vec3 d = vR-uZ[i]; float R = i < 2 ? .024 : i == 2 ? .017 : i == 3 ? .02 : .026, g = exp(-dot(d, d)/(R*R))*(.65+.7*n), b = uA[i].y; diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb*vec3(1.05, .42, .38), clamp(g*b*1.6, 0., .85)); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb*vec3(.42, .2, .36), clamp(g*smoothstep(.25, .85, b)*1.5, 0., .9)); }
  for (int i = 0; i < 6; i++) { float a = uA[i].z, L = uA[i].w; if (a < .03) continue; for (int k = 0; k < 2; k++) { float sd = k == 0 ? 1. : -1.; if (i != 2 && k == 1) continue; vec3 c = uZ[i]; float o = c.x > 0. ? 1. : -1.; if (i < 2) c += vec3(o*.006, 0., .019); else if (i == 2) c += vec3(sd*.0075, 0., -.011); else if (i == 3) c += vec3(.012, 0., -.001);
   float down = c.z-vR.z, len = .012+.105*L*(k == 0 ? 1. : .55), w = (.0016+.0034*a)*(1.-.45*clamp(down/len, 0., 1.)), x = vR.x-c.x-(ns(vec3(vR.z*55., float(i)*7.+float(k)*3., 1.))-.5)*.011*smoothstep(0., .02, down)-(i < 2 ? o*down*.12 : 0.), m = smoothstep(w, w*.55, abs(x)+n2*.0012)*step(0., down)*smoothstep(len, len*.93, down); vec2 q = (vR-c).xz; m = max(m, smoothstep(.004+.006*a, .002+.003*a, length(q*vec2(i < 2 ? .6 : 1., 1.35))+n2*.003)); m = max(m, .55*a*smoothstep(.62, .74, n)*exp(-dot(q, q)/(.022*.022))); wet = max(wet, m*step(vR.y, -.03)); } } diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.20, .006, .006), wet*.93); }`
                : kind === 'top'
                  ? `
 { float n = .6*ns(vR*38.)+.4*ns(vR*130.); wet = uS*smoothstep(.02, -.06, vR.y)*smoothstep(.48, .74, vR.z)*exp(-vR.x*vR.x/.012); wet = smoothstep(.62, .5, n+.5-.85*wet-.02); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.10, .004, .004), wet*.92*step(.02, uS)); }`
                  : `
 { float n = .6*ns(vR*45.)+.4*ns(vR*160.); wet = smoothstep(.74-.42*uS, .66-.42*uS, 1.-n)*step(.01, uS); wet = uS*smoothstep(.5, .62, n+.18*uS); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.10, .003, .003), wet*.85); }`),
          )
          .replace(
            '#include <roughnessmap_fragment>',
            '#include <roughnessmap_fragment>\n roughnessFactor = mix(roughnessFactor, .22, clamp(wet, 0., 1.)*' +
              (kind === 'top' ? '.3' : '1.') +
              ');',
          );
    };
    mat.customProgramCacheKey = () => 'marks-' + kind;
  }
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
      m = asset.mesh,
      nb = asset.bones.length;
    R.outputEncoding = T3.sRGBEncoding;
    R.shadowMap.enabled = true;
    R.shadowMap.type = T3.PCFSoftShadowMap;
    sc.background = new T3.Color(0x070a10);
    sc.fog = new T3.Fog(0x070a10, 8.5, 20);
    const lin = c => new T3.Color(c).convertSRGBToLinear(),
      std = (c, r, o) => new T3.MeshStandardMaterial({ color: lin(c), roughness: r, metalness: 0, ...o });
    sc.add(new T3.HemisphereLight(0xdfe8ff, 0x3a3f4c, 0.55));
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
    const tag = [],
      looks = [
        { skin: '#c7987b', top: '#a02a2e', short: '#8f1d22', glove: '#c2262c', hair: '#33261d' },
        { skin: '#8f6247', top: '#22498f', short: '#17346e', glove: '#2358c4', hair: '#15100d' },
      ],
      men = looks.map((L, who) => {
        const uf = {
            uZ: { value: zones.map(p => V(p)) },
            uA: { value: zones.map(() => new T3.Vector4()) },
            uS: { value: 0 },
            uLeg: { value: new T3.Vector4() },
          },
          us = { uS: { value: 0 } },
          ug = { uS: { value: 0 } };
        tag[who] = { uf, us, ug };
        const mats = [
            [L.skin, 0.6],
            [L.top, 0.85],
            [L.short, 0.8],
            ['#e4e4e4', 0.95],
            [L.hair, 0.9],
            ['#ffffff', 0.22],
          ].map(([c, r], i) =>
            std(c, r, {
              vertexColors: true,
              skinning: true,
              side: i === 1 || i === 2 ? T3.DoubleSide : T3.FrontSide,
            }),
          ),
          _m =
            (marks(mats[0], uf, 'skin'),
            marks(mats[1], us, 'top'),
            (tag[who].skin = mats[0]),
            (tag[who].mats = mats),
            (tag[who].hair = mats[4])),
          bones = asset.bones.map(() => {
            const b = new T3.Bone();
            return b;
          }),
          root = new T3.Group();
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
        const gm = std(L.glove, 0.38, { side: T3.DoubleSide }),
          _g = marks(gm, ug, 'glove'),
          sm = std('#e9e9e9', 0.8, { side: T3.DoubleSide }),
          hang = (b, q, geom, mat) => {
            const p = new T3.Mesh(geom, mat);
            p.matrixAutoUpdate = false;
            p.matrix.copy(q);
            p.castShadow = true;
            p.frustumCulled = false;
            bones[b].add(p);
          },
          S = new T3.Matrix4().makeScale(K, K, K);
        m.feet.forEach(h => {
          let q = new T3.BufferGeometry();
          q.setAttribute('position', new T3.Float32BufferAttribute(h.v, 3));
          q.setIndex(h.f);
          q = q.toNonIndexed();
          q.computeVertexNormals();
          hang(h.b, S, q, sm);
        });
        m.gl.forEach(h => {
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
          tag[who].glove = gm;
          hang(
            h.b,
            S.clone()
              .multiply(new T3.Matrix4().makeTranslation(...h.p))
              .multiply(new T3.Matrix4().makeBasis(x, d, z)),
            q,
            gm,
          );
        });
        return { root, bones };
      });
    /* ---- drops: sweat and blood; what falls on the floor stays ---- */
    const ND = 900,
      dp = new Float32Array(3 * ND),
      dc = new Float32Array(4 * ND),
      ds = new Float32Array(ND),
      D = Array.from({ length: ND }, () => ({ life: 0 })),
      dg = new T3.BufferGeometry();
    dg.setAttribute('position', new T3.BufferAttribute(dp, 3));
    dg.setAttribute('rgba', new T3.BufferAttribute(dc, 4));
    dg.setAttribute('size', new T3.BufferAttribute(ds, 1));
    const uH = { value: 600 },
      dot_ = add_ =>
        new T3.ShaderMaterial({
          uniforms: { uH },
          transparent: true,
          depthWrite: false,
          blending: add_ ? T3.AdditiveBlending : T3.NormalBlending,
          vertexShader:
            'attribute vec4 rgba; attribute float size; varying vec4 vC; uniform float uH; void main() { vC = rgba; vec4 p = modelViewMatrix*vec4(position, 1.); gl_Position = projectionMatrix*p; gl_PointSize = max(size > 0. ? 1.6 : 0., size*uH/-p.z); }',
          fragmentShader: add_
            ? 'varying vec4 vC; void main() { vec2 q = gl_PointCoord-.5; float l = length(q), a = exp(-l*l*60.)+.35*exp(-l*l*14.)*smoothstep(.5, .2, l)+.5*(exp(-abs(q.y)*70.)*smoothstep(.5, 0., abs(q.x))+exp(-abs(q.x)*70.)*smoothstep(.5, 0., abs(q.y))); gl_FragColor = vec4(vC.rgb, vC.a*a); }'
            : 'varying vec4 vC; void main() { float l = length(gl_PointCoord-.5); gl_FragColor = vec4(vC.rgb, vC.a*(vC.a < .2 ? smoothstep(.5, 0., l) : smoothstep(.5, .3, l))); }',
        }),
      drops = new T3.Points(dg, dot_(false));
    drops.frustumCulled = false;
    sc.add(drops);
    const NS = 260,
      spots = new T3.InstancedMesh(
        new T3.CircleGeometry(1, 10),
        new T3.MeshStandardMaterial({
          color: lin('#5a0a0a'),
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
      nd = 0,
      R1 = (() => {
        let s = 7;
        return () => (s = (s * 16807) % 2147483647) / 2147483647;
      })();
    const gs = () => R1() + R1() + R1() - 1.5;
    function drop(p, v, size, c, a, life, blood) {
      const d = D[(nd = (nd + 1) % ND)];
      Object.assign(d, { p: p.slice(), v, size, c, a, life, all: life, blood });
    }
    function burst(e, blood, wet) {
      const n = Math.round((45 + 70 * wet) * Math.min(1.5, e.pw || 0.3) * (e.type === 'hit' ? 1 : 0.35)),
        w = e.way,
        l = Math.hypot(...w) || 1;
      for (let i = 0; i < n; i++) {
        const s = 1.1 + 2.9 * R1();
        drop(
          e.p.map(x => x + 0.05 * gs()),
          [(w[0] / l) * s + 1.1 * gs(), 1.3 + w[1] * 1.1 + 1.3 * gs(), (w[2] / l) * s + 1.1 * gs()],
          0.008 + 0.012 * R1() * R1(),
          [0.88, 0.94, 1],
          0.6 + 0.4 * R1(),
          0.6 + 0.5 * R1(),
          false,
        );
      }
      if (e.type === 'hit' && e.zone >= 0)
        for (let i = 0; i < 3; i++)
          drop(
            e.p.map(x => x + 0.04 * gs()),
            [(w[0] / l) * 0.7 + 0.3 * gs(), 0.3 + 0.2 * gs(), (w[2] / l) * 0.7 + 0.3 * gs()],
            0.16 + 0.12 * R1(),
            [0.75, 0.82, 0.95],
            0.09 + 0.07 * wet,
            0.32,
            false,
          );
      if (e.type === 'hit')
        for (let i = 0; i < 26 * blood * (e.pw || 1); i++) {
          const s = 0.8 + 2.2 * R1();
          drop(
            e.p.map(x => x + 0.03 * gs()),
            [(w[0] / l) * s + 0.8 * gs(), 0.6 + w[1] + 0.9 * gs(), (w[2] / l) * s + 0.8 * gs()],
            0.006 + 0.01 * R1() * R1(),
            [0.33, 0.008, 0.01],
            0.95,
            1.5,
            true,
          );
        }
    }
    function rain(dt) {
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
              stain(d.p, d.size * (0.7 + 1.1 * R1()));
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
      sm4.scale(new T3.Vector3(r_, r_ * (0.7 + 0.6 * R1()), 1));
      sm4.setPosition(p[0], 0.004 + 0.0004 * R1(), p[2]);
      spots.setMatrixAt(ns_ % NS, sm4);
      ns_++;
      spots.count = Math.min(NS, ns_);
      spots.instanceMatrix.needsUpdate = true;
    }
    /* ---- the hall: rows of people in the dark, who rise on a good punch, and the flashes of the cameras
       ---- */
    /* the public is one painted picture behind the ropes: one drawing for the graphics chip */
    const uT = { value: 0 },
      uX = { value: 0 },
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
          if (R1() < 0.06) continue;
          const px = ((i + 0.5 * (k % 2) + 0.22 * gs()) * W_) / n,
            py = y + 2.5 * gs(),
            t = R1(),
            v = (0.45 + 0.55 * R1()) * l;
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
        new T3.ShaderMaterial({
          side: T3.BackSide,
          uniforms: { t: { value: t }, uT, uX },
          vertexShader:
            'varying vec2 u; void main() { u = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position, 1.); }',
          fragmentShader:
            'uniform sampler2D t; uniform float uT, uX; varying vec2 u; void main() { vec2 q = vec2(u.x*3., u.y); q.y -= (.0025+.02*uX)*(sin(q.x*190.+uT*(2.+5.*uX))*sin(q.x*67.-uT*1.7))+.012*uX; q.x += .0012*sin(uT*.9+u.y*40.); vec3 c = texture2D(t, q).rgb*(.8+.5*uX)*smoothstep(1., .72, u.y); gl_FragColor = vec4(c, 1.); }',
        }),
      );
      wall.position.y = 1.75;
      sc.add(wall);
    }
    const seat = () => {
      const p = seats[Math.floor(R1() * seats.length)],
        u = ((p[0] + Math.floor(3 * R1())) / 3) * 2 * Math.PI,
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
    const fm = new T3.Points(fg, dot_(true));
    fm.frustumCulled = false;
    sc.add(fm);
    let mood = 0,
      nf = 0,
      due = 0.3;
    function hall(dt) {
      uT.value += dt;
      mood *= Math.exp(-dt / 1.1);
      uX.value += (Math.min(1, mood) - uX.value) * Math.min(1, dt * 6);
      due -= dt * (5 + 38 * Math.max(0, mood - 0.3));
      while (due < 0) {
        due += 0.4 + 1.2 * R1();
        const p = seat(),
          i = (nf = (nf + 1) % NF);
        FL[i].l = 1;
        FL[i].s = 0.5 + 0.8 * R1();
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
    function state(i, f, time) {
      const t = tag[i];
      f.face.forEach((z, k) => t.uf.uA.value[k].set(z.swell, z.bruise, z.blood, z.flow));
      t.us.uS.value = f.stain;
      t.ug.uS.value = f.gloves;
      t.skin.roughness = 0.6 - 0.24 * Math.min(1, time / 70);
    }
    function hit(e, victim, time) {
      burst(
        e,
        e.zone >= 0 ? Math.max(0.12 * victim.face[e.zone].bruise, victim.face[e.zone].blood) : 0,
        Math.min(1, 0.35 + time / 60),
      );
      if (e.type === 'hit') mood = Math.min(1.4, mood + 0.45 * e.pw);
    }
    /* clothes, skin and gloves of one of them; leg: long trousers, or null */
    function dress(i, L) {
      const t = tag[i],
        c = x => lin(x);
      [L.skin, L.top, L.short, null, L.hair].forEach((x, k) => {
        if (x) t.mats[k].color.copy(c(x));
      });
      t.glove.color.copy(c(L.glove));
      const l = L.leg ? c(L.leg) : null;
      t.uf.uLeg.value.set(l ? l.r : 0, l ? l.g : 0, l ? l.b : 0, l ? 1 : 0);
    }
    /* the public stays warm: 0 to 1 */
    function warm(x) {
      mood = Math.max(mood, x);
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
        m.side = on ? T3.FrontSide : m.side;
        m.needsUpdate = true;
      }
    }
    function clean() {
      ns_ = 0;
      spots.count = 0;
      D.forEach(d => {
        d.life = 0;
      });
      mood = 0;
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
      rain(dt);
      hall(dt);
      /* what stands between the camera and the boxers is not drawn */
      for (const [o, x, z] of near)
        o.visible = !(
          (x && x * cam.position.x > 2.6 && (!z || z * cam.position.z > 0)) ||
          (z && z * cam.position.z > 2.6 && (!x || x * cam.position.x > 0))
        );
      if (!blind) R.render(sc, cam);
    }
    return { pose, hit, state, dress, looks, warm, clean, light, ghost, draw, cam, info: R.info };
  }
  g.Ring = Ring;
})(typeof window !== 'undefined' ? window : globalThis);
