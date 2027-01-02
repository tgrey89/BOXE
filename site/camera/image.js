/* Pictures of the camera, for app.js, arene.js and the reader (lecteur.js, which has no page: hence the
   choice of canvas) */
function OffscreenCanvasOr(w, h) {
  if (typeof document === 'undefined') return new OffscreenCanvas(w, h);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}
/* a square of the picture, as the network wants it */
function cropper(W, H, src, mixed = false) {
  const c5 = new OffscreenCanvasOr(512, 512),
    g5 = c5.getContext('2d'),
    c2 = new OffscreenCanvasOr(256, 256),
    g2 = c2.getContext('2d', { willReadFrequently: true });
  g5.imageSmoothingQuality = g2.imageSmoothingQuality = 'high';
  return (x, y, s) => {
    g5.fillStyle = '#000';
    g5.fillRect(0, 0, 512, 512);
    const q = 512 / s,
      a = Math.max(0, x - s / 2),
      b = Math.max(0, y - s / 2),
      a2 = Math.min(W, x + s / 2),
      b2 = Math.min(H, y + s / 2);
    if (a2 > a && b2 > b)
      g5.drawImage(
        src,
        a,
        b,
        a2 - a,
        b2 - b,
        (a - x + s / 2) * q,
        (b - y + s / 2) * q,
        (a2 - a) * q,
        (b2 - b) * q,
      );
    g2.drawImage(c5, 0, 0, 256, 256);
    const d = g2.getImageData(0, 0, 256, 256).data,
      o = new Float32Array(196608);
    if (mixed)
      for (let i = 0, j = 0; i < 262144; i += 4) {
        o[j++] = d[i] / 255;
        o[j++] = d[i + 1] / 255;
        o[j++] = d[i + 2] / 255;
      }
    else
      for (let i = 0; i < 65536; i++) {
        o[i] = d[4 * i] / 255;
        o[65536 + i] = d[4 * i + 1] / 255;
        o[131072 + i] = d[4 * i + 2] / 255;
      }
    return o;
  };
}
/* the camera, without its sound. facing: 'user' or 'environment' */
const askCamera = (facing, { width = 1280, height = 720, rate = 30 } = {}) =>
  navigator.mediaDevices.getUserMedia({
    audio: false,
    video: {
      facingMode: facing,
      width: { ideal: width },
      height: { ideal: height },
      frameRate: { ideal: rate },
    },
  });
/* waits for a picture that was not read yet */
const freshOf = el => {
  if (!el.requestVideoFrameCallback) return () => new Promise(y => requestAnimationFrame(y));
  let got = false,
    wake = null;
  const arm = () =>
    el.requestVideoFrameCallback(() => {
      got = true;
      if (wake) wake();
      arm();
    });
  arm();
  return async () => {
    if (!got) {
      let t;
      await Promise.race([
        new Promise(y => {
          wake = y;
        }),
        new Promise(y => {
          t = setTimeout(y, 100);
        }),
      ]);
      clearTimeout(t);
      wake = null;
    }
    got = false;
  };
};
/* the screen stays on; asked again when the page comes back, the system drops it */
function awake() {
  let lock = null,
    on = true;
  const ask = async () => {
    if (!on || document.hidden) return;
    try {
      const l = await navigator.wakeLock.request('screen');
      if (on) lock = l;
      else l.release().catch(() => {});
    } catch (e) {}
  };
  ask();
  document.addEventListener('visibilitychange', ask);
  return {
    release() {
      on = false;
      document.removeEventListener('visibilitychange', ask);
      if (lock) lock.release();
    },
  };
}
/* tilt of the phone, read on the straight lines of the room: { tilt, roll } or null. P: the body, left out */
function levelOf(pic, W, H, P) {
  const k = 640 / Math.max(W, H),
    w = Math.round(W * k),
    h = Math.round(H * k),
    m = OffscreenCanvasOr(w, h),
    g = m.getContext('2d');
  g.drawImage(pic, 0, 0, w, h);
  const d = g.getImageData(0, 0, w, h).data,
    o = new Uint8Array(w * h);
  for (let i = 0; i < o.length; i++) o[i] = (77 * d[4 * i] + 150 * d[4 * i + 1] + 29 * d[4 * i + 2]) >> 8;
  const B = Track.boxOf(P).map(x => x * k),
    l = Scene.level(
      { w, h, d: o },
      (30 / 43.27) * Math.hypot(W, H) * k,
      (x, y) => Math.abs(x - B[0]) < B[2] * 0.3 && Math.abs(y - B[1]) < B[2] * 0.5,
    );
  return l && l.support > 0.08 ? l : null;
}
/* how clear the picture is: mean, 0 to 255, or null while the camera gives no picture. Asked now and then,
   not at each reading */
const lightOf = (() => {
  let c = null;
  return src => {
    if (src.readyState < 2) return null;
    c = c || OffscreenCanvasOr(24, 24);
    const x = c.getContext('2d', { willReadFrequently: true });
    x.drawImage(src, 0, 0, 24, 24);
    const d = x.getImageData(0, 0, 24, 24).data;
    let s = 0;
    for (let i = 0; i < d.length; i += 4) s += 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    return s / 576;
  };
})();
/* the video and its notebook, ready to be handed over: { files, text } */
async function packed(start, film, book) {
  const b = await (film ? film.stop() : null),
    n = fileName(start),
    files = [
      ...(b ? [new File([b], n + (/webm/.test(b.type) ? '.webm' : '.mp4'), { type: b.type })] : []),
      new File([book.text(b ? film.from : null)], n + '.txt', { type: 'text/plain' }),
    ],
    size = Math.max(1, Math.round(files.reduce((a, f) => a + f.size, 0) / 1e6));
  return {
    files,
    text: b
      ? `Vidéo et gestes lus (${size} Mo).`
      : 'La vidéo n’a pas pu être filmée ici. Les gestes lus sont gardés.',
  };
}
/* hands files over to the person: the sheet of the phone, else downloads. On a tap. -> true when it was
   not cancelled */
async function keepFiles(F) {
  if (navigator.canShare && navigator.canShare({ files: F })) {
    try {
      await navigator.share({ files: F });
      return true;
    } catch (e) {
      if (e.name === 'AbortError') return false;
    }
  }
  for (const f of F) {
    const a = document.createElement('a'),
      u = URL.createObjectURL(f);
    a.href = u;
    a.download = f.name;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(u), 60000);
    await new Promise(y => setTimeout(y, 400));
  }
  return true;
}
/* boxe_…2026-12-29_1640 */
const fileName = start => {
  const d = new Date(),
    two = v => String(v).padStart(2, '0');
  return `${start}_${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}_${two(d.getHours())}${two(d.getMinutes())}`;
};
/* films a stream. Film(stream) -> { from: s (performance.now) of the first picture or null, stop() ->
   Promise of the Blob or null } or null when the phone cannot */
function Film(stream, rate = 2.5e6) {
  if (!window.MediaRecorder) return null;
  const type = ['video/mp4', 'video/webm'].find(t => MediaRecorder.isTypeSupported(t)),
    bits = [];
  let r;
  try {
    r = new MediaRecorder(stream, { ...(type ? { mimeType: type } : {}), videoBitsPerSecond: rate });
  } catch (e) {
    return null;
  }
  const S = { from: null, stop };
  let done;
  const end = new Promise(y => {
    done = y;
  });
  r.ondataavailable = e => {
    if (e.data.size) bits.push(e.data);
  };
  r.onstart = () => {
    S.from = performance.now() / 1000;
  };
  r.onstop = () =>
    done(bits.length ? new Blob(bits, { type: (r.mimeType || type || 'video/mp4').split(';')[0] }) : null);
  r.onerror = () => stop();
  function stop() {
    if (r.state !== 'inactive') r.stop();
    setTimeout(() => done(null), 4000);
    return end;
  }
  try {
    r.start(1000);
  } catch (e) {
    return null;
  }
  return S;
}
