/* Same calculation as the phone page, on a computer (about 40 s for 5 s of video, no graphics card).
   node outils/analyse.js video start duration out.json [height_m] [male|female] [bag.json]
   [bare|glove|run] npm install first
   bag.json: {"hook":[x,y],"top":[x,y],"bottom":[x,y],"width":px} in pixels of the first image; the swing
   of the bag is not followed here
   or, for a ball on a sprung pole: {"ball":true,"center":[x,y],"radius":px,"pole":[x,y]} (pole: any point
   low on it); the ball is followed and the impacts are listened to */
const BRIQUE = require('./briques.js');
const fs = require('fs'),
  cp = require('child_process'),
  ort = require('onnxruntime-node');
for (const f of [
  'm3',
  'swing',
  'scene',
  'solve',
  'track',
  'boxing',
  'ecart',
  'presence',
  'pipeline',
  'shape',
  'foot',
  'run',
])
  require(BRIQUE(f));
for (const x of ['ffprobe', 'ffmpeg'])
  if (cp.spawnSync(x, ['-version']).error) {
    console.error(
      x + ' est introuvable : installe ffmpeg (winget install Gyan.FFmpeg), puis rouvre le terminal.',
    );
    process.exit(1);
  }
const [, , file, start, dur, out, hh, sex, bagf, hd] = process.argv,
  probe = JSON.parse(
    cp.execFileSync('ffprobe', [
      '-v',
      'error',
      '-select_streams',
      'v:0',
      '-show_entries',
      'stream=width,height:stream_side_data=rotation',
      '-of',
      'json',
      file,
    ]),
  ).streams[0],
  turn = (probe.side_data_list || []).some(d => Math.abs(d.rotation) % 180 === 90),
  W = turn ? probe.height : probe.width,
  H = turn ? probe.width : probe.height,
  f = (30 / 43.27) * Math.hypot(W, H),
  fps = 30;
(async () => {
  const s = await ort.InferenceSession.create(
      Buffer.concat(
        Array.from({ length: 11 }, (_, i) => fs.readFileSync(__dirname + '/../site/model/n' + i + '.wasm')),
      ),
    ),
    run = async x =>
      (await s.run({ [s.inputNames[0]]: new ort.Tensor('float32', x, [1, 3, 256, 256]) }))[s.outputNames[0]]
        .data;
  const ff = cp.spawn(
      'ffmpeg',
      [
        '-v',
        'error',
        '-ss',
        start,
        '-i',
        file,
        '-t',
        dur,
        '-r',
        '30',
        '-f',
        'rawvideo',
        '-pix_fmt',
        'rgb24',
        '-',
      ],
      { stdio: ['ignore', 'pipe', 'inherit'] },
    ),
    N = W * H * 3;
  let buf = [],
    n = 0;
  const k = 640 / Math.max(W, H),
    sw = Math.round(W * k),
    sh = Math.round(H * k),
    q0 = Math.max(1, Math.round(1 / k));
  let cur;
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
        for (let c = 0; c < 3; c++)
          o[c * 65536 + d] +=
            ((cur[p + c] * (1 - u) + cur[p + 3 + c] * u) * (1 - v) +
              (cur[p + 3 * W + c] * (1 - u) + cur[p + 3 * W + 3 + c] * u) * v) /
            1020;
      }
    return o;
  };
  const grey = () => {
    const o = new Uint8Array(sw * sh);
    for (let y = 0; y < sh; y++)
      for (let x = 0; x < sw; x++) {
        let t = 0;
        const X = Math.floor(x / k),
          Y = Math.floor(y / k);
        for (let j = 0; j < q0; j++)
          for (let i = 0; i < q0; i++) {
            const p = 3 * (Math.min(H - 1, Y + j) * W + Math.min(W - 1, X + i));
            t += cur[p] * 77 + cur[p + 1] * 150 + cur[p + 2] * 29;
          }
        o[y * sw + x] = (t / (q0 * q0)) >> 8;
      }
    return { w: sw, h: sh, d: o };
  };
  const L = [
    [16, 18],
    [18, 20],
    [17, 19],
    [19, 21],
    [1, 4],
    [4, 7],
    [2, 5],
    [5, 8],
    [16, 17],
    [1, 2],
    [1, 16],
    [2, 17],
  ];
  const near = (Q, r) => {
    const p = Q.map(a => [a[0] * k, a[1] * k]),
      h = (Math.max(...p.map(a => a[1])) - Math.min(...p.map(a => a[1]))) * r;
    return (x, y) => {
      for (const [a, b] of L) {
        const A = p[a],
          B = p[b],
          dx = B[0] - A[0],
          dy = B[1] - A[1],
          t = Math.max(0, Math.min(1, ((x - A[0]) * dx + (y - A[1]) * dy) / (dx * dx + dy * dy || 1)));
        if ((A[0] + t * dx - x) ** 2 + (A[1] + t * dy - y) ** 2 < h * h) return true;
      }
      const q = p[15];
      return (q[0] - x) ** 2 + (q[1] - y) ** 2 < 3 * h * h;
    };
  };
  const track = Track.Tracker(run, W, H, f, true, hd === 'run');
  const bg = bagf && bagf !== 'none' ? JSON.parse(fs.readFileSync(bagf)) : null;
  let ball = null,
    on = [],
    shake = null,
    level = null,
    obs = [],
    none = [],
    us = [],
    sk = [],
    lost = 0;
  const step = async () => {
    const im = grey(),
      r = await track(crop);
    us.push(r ? r.u : 9);
    if (!r || r.u > 0.09) {
      lost++;
      if (!obs.length) {
        console.error('Personne sur la première image : choisis un départ où le corps se voit en entier.');
        process.exit(1);
      }
      none[obs.length] = true;
      obs.push(obs[obs.length - 1]);
      return;
    }
    if (!shake) {
      const w = near(r.P, 0.16);
      level = Scene.level(im, f * k, w);
      shake = Track.Shake(im, w);
    }
    const q = hd === 'run' ? [0, 0, 0] : shake(im),
      S = [q[0] / k, q[1] / k, q[2]];
    sk.push(S);
    if (bg && bg.ball) {
      if (!ball) {
        const g = level.support > 0.08;
        ball = Scene.Ball(im, {
          cam: {
            f: f * k,
            cx: im.w / 2,
            cy: im.h / 2,
            R: Scene.camera(g ? level.tilt : 0, g ? level.roll : 0),
          },
          center: bg.center.map(v => v * k),
          radius: bg.radius * k,
          pole: bg.pole.map(v => v * k),
        });
      }
      const c = Math.cos(S[2]),
        z = Math.sin(S[2]);
      ball.step(im, p => {
        const X = p[0] - (W * k) / 2,
          Y = p[1] - (H * k) / 2;
        return [c * X - z * Y + (W * k) / 2 + q[0], z * X + c * Y + (H * k) / 2 + q[1]];
      });
    }
    obs.push(Track.steady(r, S, W, H, f));
  };

  for await (const c of ff.stdout) {
    buf.push(c);
    n += c.length;
    while (n >= N) {
      const all = Buffer.concat(buf);
      cur = all.subarray(0, N);
      buf = [all.subarray(N)];
      n = all.length - N;
      await step();
    }
  }
  if (bg) {
    try {
      const b = cp.execFileSync(
        'ffmpeg',
        [
          '-v',
          'error',
          '-ss',
          start,
          '-i',
          file,
          '-t',
          dur,
          '-map',
          '0:a:0',
          '-ac',
          '1',
          '-ar',
          '44100',
          '-f',
          'f32le',
          '-',
        ],
        { maxBuffer: 1e9 },
      );
      on = Boxing.onsets(new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)), 44100);
    } catch (e) {}
  }
  const kept = Presence.keep(obs, none, W, H, fps);
  if (kept.n < obs.length)
    console.log('sorti de l’image après', (kept.n / fps).toFixed(1), 's : la fin est coupée');
  obs.splice(0, obs.length, ...kept.obs);
  if (ball) {
    const t = ball.end();
    bg.track = {
      X: t.X.slice(0, kept.n),
      px: t.px.slice(0, kept.n).map(p => p.map(v => v / k)),
      size: t.size.slice(0, kept.n).map(v => v / k),
      seen: t.seen.slice(0, kept.n),
      p: t.p.slice(0, kept.n),
      q: t.q.slice(0, kept.n),
      kick: t.kick.map(a => a.slice(0, kept.n)),
      rest: t.rest,
      period: t.period,
      F: t.F,
      L: t.L,
    };
  } else if (bg) bg.swing = obs.map(() => 0);
  const ok = level.support > 0.08;
  console.log(
    'images',
    obs.length,
    'perdues',
    lost,
    'u med',
    M3.median(us).toFixed(4),
    'niveau',
    (level.tilt * 57.3).toFixed(1),
    (level.roll * 57.3).toFixed(1),
    'support',
    level.support.toFixed(3),
  );
  const input = {
    W,
    H,
    f,
    fps,
    start: +start,
    height: +(hh || 1.75),
    sex: sex || 'male',
    bare: hd ? hd === 'bare' : !(bg && !bg.ball),
    obs,
    tilt: ok ? level.tilt : 0,
    roll: ok ? level.roll : 0,
    bag: bg,
    onsets: on,
    impacts: null,
    look: { top: '#1d1e21', shorts: '#141518', socks: '#17181a', hair: '#4a3426', skin: '#c7987b' },
  };
  eval(
    fs.readFileSync(__dirname + '/../site/lib/commun/body.js', 'utf8').replace('var BODY', 'globalThis.BODY'),
  );
  input.run = hd === 'run';
  const r = (input.run ? Run : Pipeline).run(input);
  if (input.run) r.coach.metrics.forEach(m => console.log(m.key, m.text));
  fs.writeFileSync(out, JSON.stringify(input));
  console.log('écart image', r.reproj === undefined ? '-' : r.reproj.toFixed(0), 'px');
  r.hits.forEach(h =>
    console.log(
      h.t.toFixed(2) + ' s',
      h.hand === 'L' ? 'gauche' : 'droite',
      h.kind,
      h.sure ? '' : '(probable)',
    ),
  );
  r.coach.observations.forEach(o => console.log('-', o.confidence, o.theme, ':', o.finding));
})();
