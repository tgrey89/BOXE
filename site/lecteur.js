/* Reads the body on the pictures of the camera, away from the page so that the fight stays smooth. The
   same file serves twice: as a worker, or inside the page when the phone refuses the worker.
   Reader(model) -> read(picture, W, H, t) -> { P, J, U, wait, R, C } or null. C: colours of the clothes,
   now and then (tenue.js). R: the room seen from the camera, tilt of the phone included */
if (typeof document === 'undefined')
  importScripts(
    'ort/ort.js',
    'lib/commun/m3.js',
    'lib/lecture/swing.js',
    'lib/lecture/scene.js',
    'lib/lecture/solve.js',
    'lib/reseau/track.js',
    'lib/reseau/leger.js',
    'lib/reseau/model.js',
    'lib/reglages/reglages.js',
    'lib/lecture/tenue.js',
    'camera/image.js',
  );
function Reader(model) {
  let small = null,
    seen = 0,
    look = null,
    W = 0,
    H = 0,
    pic,
    crop,
    tilt,
    n,
    at = 0;
  const level = () => {
    const m = i => (tilt.length ? M3.median(tilt.map(x => x[i])) : 0);
    return Scene.camera(m(0), m(1));
  };
  return async (src, w, h, t) => {
    if (w !== W || h !== H) {
      W = w;
      H = h;
      small = null;
      pic = OffscreenCanvasOr(W, H);
      crop = cropper(W, H, pic, true);
      tilt = [];
      n = 0;
      look = Light.Tracker(
        model.run,
        Light.Lift(model.depth),
        W,
        H,
        (30 / 43.27) * Math.hypot(W, H),
        () => at,
        level,
        Light.Steady(),
      );
    }
    at = t;
    pic.getContext('2d').drawImage(src, 0, 0, W, H);
    if (src.close) src.close();
    const q = await look(crop);
    if (!q) return null;
    n++;
    if (n === 2 || (n % 60 === 0 && tilt.length < 5)) {
      const l = levelOf(pic, W, H, q.P);
      if (l) tilt.push([l.tilt, l.roll]);
    }
    /* the colours he wears, a few times at the start, on a picture made small */
    let C = null;
    if (!q.wait && n % 4 === 0 && seen < 40) {
      seen++;
      const w = 90,
        h = Math.round((90 * H) / W);
      small = small || OffscreenCanvasOr(w, h);
      const x = small.getContext('2d', { willReadFrequently: true });
      x.drawImage(pic, 0, 0, w, h);
      const d = x.getImageData(0, 0, w, h).data;
      C = Tenue.look(
        (a, b) => (a < 0 || b < 0 || a >= w || b >= h ? null : [0, 1, 2].map(i => d[4 * (b * w + a) + i])),
        q.P.map(p => [(p[0] * w) / W, (p[1] * h) / H]),
        w,
        h,
      );
    }
    return { P: q.P, J: q.J, U: q.U, wait: q.wait, R: level(), C };
  };
}
if (typeof document === 'undefined') {
  let read = null;
  onmessage = async e => {
    const m = e.data;
    try {
      if (m.load) {
        const tk = setInterval(() => postMessage({ part: Model.progress('w', 'l', 'z').part }), 300);
        try {
          const model = await Model.light();
          read = Reader(model);
          postMessage({ ready: true, ms: model.ms, cores: model.cores });
        } finally {
          clearInterval(tk);
        }
      } else postMessage({ t: m.t, seen: await read(m.pic, m.W, m.H, m.t) });
    } catch (x) {
      postMessage({ error: x.message || String(x) });
    }
  };
}
