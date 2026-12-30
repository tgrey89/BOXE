// node outils/calibrer.js : pictures of our own bodies, with known proportions, read by the network. Prints
// READ and checks that changed proportions are found again
const { chromium } = require('playwright'),
  fs = require('fs'),
  path = require('path'),
  ort = require('onnxruntime-node'),
  cp = require('child_process');
for (const f of ['m3', 'track', 'shape']) require(__dirname + '/../site/lib/' + f + '.js');
(0, eval)(fs.readFileSync(__dirname + '/../site/lib/body.js', 'utf8'));
const W = 1080,
  H = 1920,
  f = (30 / 43.27) * Math.hypot(W, H),
  fov = (2 * Math.atan(H / 2 / f) * 180) / Math.PI;
const STD = { arm: 1, fore: 1, shoulder: 1, thigh: 1, shin: 1, trunk: 1 };
fs.mkdirSync('captures', { recursive: true });
const srv = require('../serveur.js')
  .serve()
  .listen(8170, '127.0.0.1', async () => {
    const b = await chromium.launch({
        args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
      }),
      p = await b.newPage({ bypassCSP: true, viewport: { width: 1200, height: 2000 } });
    p.on('pageerror', e => console.log(e.message));
    await p.goto('http://localhost:8170/');
    await p.addScriptTag({ url: '/lib/shape.js' });
    await p.evaluate(() => {
      document.getElementById('res').hidden = false;
      const s = startViewer
        .toString()
        .replace(/return \{\s*again/, 'window.V={setFrame,view,cam,R,sc};return{again');
      (0, eval)('window.sv=' + s);
      window.shot = (sex, ratios, dist, ang, turn, height, W, H, fov, hc) => {
        const A = Shape.apply(BODY[sex], ratios),
          M = M3,
          id = n => A.bones.indexOf(n),
          K = height / A.height,
          nb = A.bones.length,
          Z = Math.cos(turn),
          X = Math.sin(turn),
          base = [Z, -X, 0, 0, 0, -1, X, Z, 0].map(v => v),
          GR = A.bones.map(() => base.slice());
        for (const [s, x] of [
          ['.L', 1],
          ['.R', -1],
        ]) {
          const a = id('upperarm01' + s),
            e = id('lowerarm01' + s),
            w = id('wrist' + s),
            d = M.unit([x * Math.sin(ang), -0.02, -Math.cos(ang)]),
            R1 = M.align(M.unit(M.sub(A.joint[e], A.joint[a])), d),
            R2 = M.align(M.unit(M.sub(A.joint[w], A.joint[e])), d);
          GR[a] = M.mm(base, R1);
          GR[e] = GR[w] = M.mm(base, R2);
        }
        const Gt = [],
          P = [0, -A.sole * K * -1, dist];
        const bones = new Float32Array(nb * 12);
        const J = A.joint.map(q => M.mul(q, K));
        Gt[0] = M.sub([0, 0, 0], M.app(GR[0], [0, 0, 0]));
        for (let i = 1; i < nb; i++) {
          const q = A.parent[i];
          Gt[i] = M.sub(M.add(Gt[q], M.app(GR[q], J[i])), M.app(GR[i], J[i]));
        }
        const up0 = -A.sole * K;
        GR.forEach((m, i) => {
          const o = i * 12;
          for (let k = 0; k < 9; k++) bones[o + k] = (k < 3 ? 1 : -1) * m[k] * K;
          bones[o + 9] = Gt[i][0];
          bones[o + 10] = up0 - Gt[i][1];
          bones[o + 11] = -Gt[i][2] - dist;
        });
        const two = new Float32Array(nb * 24);
        two.set(bones);
        two.set(bones, nb * 12);
        const m = A.mesh,
          z = Array(28).fill([0, 1, -dist]);
        const D = {
          n: 2,
          fps: 30,
          nv: m.nv,
          nb,
          groups: m.groups,
          v: m.v,
          f: m.f,
          wi: m.wi,
          ww: m.ww,
          p: m.p,
          scale: K,
          bones: two,
          gl: m.gl,
          feet: m.feet,
          J: [z, z],
          G: [
            [
              [0, 1, -dist],
              [0, 1, -dist],
            ],
            [
              [0, 1, -dist],
              [0, 1, -dist],
            ],
          ],
          bt: null,
          bb: null,
          br: 0,
          hook: null,
          center: [0, 1, -dist],
          S: [
            [0, 0],
            [0, 0],
          ],
          vis: [
            [1, 1],
            [1, 1],
          ],
          imp: [],
          coach: { observations: [], metrics: [] },
          look: { top: '#77777a', shorts: '#4a322e', socks: '#d0c8c0', hair: '#33261d', skin: '#c7987b' },
          cam: { pos: [0, hc, 0], right: [1, 0, 0], up: [0, 1, 0], fwd: [0, 0, -1], fov, aspect: W / H },
        };
        sv(D, '');
        document.querySelector('[data-s=std]').click();
        V.setFrame(0);
        V.R.setPixelRatio(1);
        V.R.setSize(W, H, false);
        V.cam.aspect = W / H;
        V.cam.fov = fov;
        V.cam.position.set(0, hc, 0);
        V.cam.up.set(0, 1, 0);
        V.cam.lookAt(0, hc - 0.02 * 0, -1);
        V.cam.updateProjectionMatrix();
        V.R.render(V.sc, V.cam);
        return document.getElementById('v').toDataURL('image/jpeg', 0.95);
      };
    });
    const S = await ort.InferenceSession.create(
        Buffer.concat(
          Array.from({ length: 11 }, (_, i) => fs.readFileSync(__dirname + '/../site/model/n' + i + '.wasm')),
        ),
      ),
      run = async x =>
        (await S.run({ [S.inputNames[0]]: new ort.Tensor('float32', x, [1, 3, 256, 256]) }))[S.outputNames[0]]
          .data;
    let k = 0;
    const look = async (sex, r, dist, ang, turn, hc = 1.1) => {
      const u = await p.evaluate(
        a => shot(...a),
        [sex, { ...STD, ...r }, dist, ang, turn, 1.76, W, H, fov, hc],
      );
      const n = 'captures/cal' + k++ + '.jpg';
      fs.writeFileSync(n, Buffer.from(u.split(',')[1], 'base64'));
      const c = cp.execFileSync(
        'ffmpeg',
        ['-v', 'error', '-i', n, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'],
        { maxBuffer: 1e8 },
      );
      const crop = (x, y, sz) => {
        const o = new Float32Array(196608),
          q = sz / 512;
        for (let j = 0; j < 512; j++)
          for (let i = 0; i < 512; i++) {
            const X = x - sz / 2 + (i + 0.5) * q - 0.5,
              Y = y - sz / 2 + (j + 0.5) * q - 0.5,
              a = Math.floor(X),
              b = Math.floor(Y);
            if (a < 0 || b < 0 || a >= W - 1 || b >= H - 1) continue;
            const u = X - a,
              v = Y - b,
              p = 3 * (b * W + a),
              d = (j >> 1) * 256 + (i >> 1);
            for (let e = 0; e < 3; e++)
              o[e * 65536 + d] +=
                ((c[p + e] * (1 - u) + c[p + 3 + e] * u) * (1 - v) +
                  (c[p + 3 * W + e] * (1 - u) + c[p + 3 * W + 3 + e] * u) * v) /
                1020;
          }
        return o;
      };
      const t = Track.Tracker(run, W, H, f);
      await t(crop);
      return Shape.closer(run, crop, await t(crop));
    };
    const views = [
      [3.2, 0.75, 0],
      [3.2, 0.95, 0.12],
      [3.6, 0.6, -0.12],
      [2.9, 0.85, 0.05],
    ];
    const read = async (sex, r) => {
      const O = [];
      for (const v of views) {
        const q = await look(sex, r, ...v);
        O.push(q);
      }
      return O;
    };
    for (const sex of ['male', 'female']) {
      const O = await read(sex, {}),
        m = Shape.lengths(O);
      console.log(
        sex,
        JSON.stringify(Object.fromEntries(Object.entries(m.o).map(([a, b]) => [a, +b.toFixed(4)]))),
      );
    }
    const cm = (r, sex) => {
      const t = Shape.tape(BODY[sex], 1.76, r);
      return Object.values(t)
        .map(v => (100 * v).toFixed(1))
        .join(' / ');
    };
    for (const [sex, r] of [
      ['male', { reach: 1, shoulder: 1, legs: 1 }],
      ['male', { reach: 1.06, shoulder: 1, legs: 1 }],
      ['male', { reach: 0.94, shoulder: 1.06, legs: 1 }],
      ['male', { reach: 1.03, shoulder: 0.95, legs: 1.05 }],
      ['male', { reach: 1, shoulder: 1.08, legs: 0.95 }],
      ['female', { reach: 1.05, shoulder: 1.05, legs: 0.97 }],
    ]) {
      const O = await read(sex, {
          arm: r.reach,
          fore: r.reach,
          shoulder: r.shoulder,
          thigh: r.legs,
          shin: r.legs,
        }),
        m = Shape.measure(O, sex, BODY[sex]);
      console.log(sex, 'vrai envergure/épaules/entrejambe', cm(r, sex), '-> mesuré', cm(m.ratios, sex));
    }
    await b.close();
    srv.close();
  });
