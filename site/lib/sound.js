/* Sound of a video filmed with a phone. Recent iPhones record two sound tracks, AAC stereo and Apple
   spatial sound (apac), and the browser may refuse the whole file:
   the AAC track is taken out of the .mov/.mp4 here, and handed over as a plain AAC file. Only the passage
   is read, not the whole video */
(function (g) {
  const RATES = [96000, 88200, 64000, 48000, 44100, 32000, 24000, 22050, 16000, 12000, 11025, 8000];
  const bytes = async (f, a, b) => new Uint8Array(await f.slice(a, b).arrayBuffer());
  /* boxes of one level: {type, from, to} relative to the array */
  function boxes(b, a = 0, z = b.length) {
    const v = new DataView(b.buffer, b.byteOffset),
      L = [];
    while (a + 8 <= z) {
      let n = v.getUint32(a),
        h = 8;
      const type = String.fromCharCode(b[a + 4], b[a + 5], b[a + 6], b[a + 7]);
      if (n === 1) {
        n = v.getUint32(a + 8) * 2 ** 32 + v.getUint32(a + 12);
        h = 16;
      }
      if (n === 0) n = z - a;
      if (n < h) break;
      L.push({ type, from: a + h, to: Math.min(z, a + n) });
      a += n;
    }
    return L;
  }
  async function aac(file, start, dur) {
    let p = 0,
      moov = null;
    while (p + 8 <= file.size && !moov) {
      const h = await bytes(file, p, p + 16),
        v = new DataView(h.buffer);
      let n = v.getUint32(0),
        k = 8;
      if (n === 1) {
        n = v.getUint32(8) * 2 ** 32 + v.getUint32(12);
        k = 16;
      }
      if (n === 0) n = file.size - p;
      if (n < k) break;
      if (String.fromCharCode(...h.slice(4, 8)) === 'moov') moov = await bytes(file, p + k, p + n);
      p += n;
    }
    if (!moov) return null;
    const V = new DataView(moov.buffer),
      get = (box, ...path) => {
        for (const t of path) {
          box = box && boxes(moov, box.from, box.to).find(q => q.type === t);
        }
        return box;
      },
      top = boxes(moov),
      mvhd = top.find(q => q.type === 'mvhd'),
      movie = mvhd ? V.getUint32(mvhd.from + (moov[mvhd.from] ? 20 : 12)) : 600;
    for (const trak of top.filter(q => q.type === 'trak')) {
      const stbl = get(trak, 'mdia', 'minf', 'stbl'),
        stsd = stbl && get(stbl, 'stsd'),
        mdhd = get(trak, 'mdia', 'mdhd');
      if (!stsd || !mdhd) continue;
      const e = stsd.from + 8;
      if (String.fromCharCode(...moov.slice(e + 4, e + 8)) !== 'mp4a') continue;
      /* decoder settings: AudioSpecificConfig in esds */
      let cfg = null;
      for (let i = e; i < stsd.to - 8 && !cfg; i++)
        if (moov[i] === 0x65 && moov[i + 1] === 0x73 && moov[i + 2] === 0x64 && moov[i + 3] === 0x73)
          for (let q = i + 8; q < Math.min(stsd.to, i + 80); q++)
            if (moov[q] === 0x05) {
              let r = q + 1;
              while (moov[r] & 0x80) r++;
              cfg = moov.slice(r + 1, r + 1 + moov[r]);
              break;
            }
      const scale = V.getUint32(mdhd.from + (moov[mdhd.from] ? 20 : 12));
      let type = cfg ? cfg[0] >> 3 : 2,
        rate = cfg ? ((cfg[0] & 7) << 1) | (cfg[1] >> 7) : RATES.indexOf(scale),
        ch = cfg ? (cfg[1] >> 3) & 15 : 2;
      if (type > 4 || type < 1) type = 2;
      if (rate < 0 || rate > 12) continue;
      if (!ch) ch = 2;
      /* silence at the head of the track, hidden by the edit list */
      let head = 0;
      const el = get(trak, 'edts', 'elst');
      if (el) {
        const w = moov[el.from],
          n = V.getUint32(el.from + 4);
        let o = el.from + 8,
          empty = 0;
        for (let i = 0; i < n; i++) {
          const d = w ? V.getUint32(o) * 2 ** 32 + V.getUint32(o + 4) : V.getUint32(o),
            m = w ? V.getInt32(o + 8) * 2 ** 32 + V.getUint32(o + 12) : V.getInt32(o + 4);
          if (m < 0) empty += d / movie;
          else {
            head = m / scale - empty;
            break;
          }
          o += w ? 20 : 12;
        }
      }
      const table = n => {
          const q = get(stbl, n);
          return q && { q, n: V.getUint32(q.from + 4), at: q.from + 8 };
        },
        sz = table('stsz'),
        sc = table('stsc'),
        co = table('stco') || table('co64'),
        long = !table('stco');
      if (!sz || !sc || !co) continue;
      const same = V.getUint32(sz.q.from + 4),
        count = V.getUint32(sz.q.from + 8),
        size = i => same || V.getUint32(sz.q.from + 12 + 4 * i);
      const first = Math.max(0, Math.floor(((start + head) * scale) / 1024) - 3),
        last = Math.min(count, Math.ceil(((start + dur + head) * scale) / 1024) + 2),
        out = [];
      let s = 0,
        r = 0;
      for (let c = 0; c < co.n && s < last; c++) {
        while (r + 1 < sc.n && V.getUint32(sc.at + 12 * (r + 1)) <= c + 1) r++;
        const per = V.getUint32(sc.at + 12 * r + 4);
        let o = long
            ? V.getUint32(co.at + 8 * c) * 2 ** 32 + V.getUint32(co.at + 8 * c + 4)
            : V.getUint32(co.at + 4 * c),
          a = -1,
          L = [],
          z = o;
        for (let i = 0; i < per && s < count; i++, s++) {
          const n = size(s);
          if (s >= first && s < last) {
            if (a < 0) a = z;
            L.push([z - a, n]);
          }
          z += n;
        }
        if (L.length) {
          const b = await bytes(file, a, a + L[L.length - 1][0] + L[L.length - 1][1]);
          for (const [q, n] of L) out.push(b.subarray(q, q + n));
        }
      }
      const total = out.reduce((a, b) => a + b.length + 7, 0),
        A = new Uint8Array(total);
      let q = 0;
      for (const f of out) {
        const n = f.length + 7;
        A.set(
          [
            0xff,
            0xf1,
            ((type - 1) << 6) | (rate << 2) | (ch >> 2),
            ((ch & 3) << 6) | (n >> 11),
            (n >> 3) & 255,
            ((n & 7) << 5) | 0x1f,
            0xfc,
          ],
          q,
        );
        A.set(f, q + 7);
        q += n;
      }
      return { data: A, offset: (first * 1024) / scale - head, frames: out.length, scale };
    }
    return null;
  }
  /* {x, sr}: first channel of the passage, or null when the sound cannot be read */
  async function read(file, start, dur) {
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return null;
    const c = new C(),
      decode = b =>
        new Promise((ok, no) => {
          const p = c.decodeAudioData(b, ok, no);
          if (p && p.then) p.then(ok, no);
        });
    const cut = (b, t0) => {
        const sr = b.sampleRate,
          n = Math.round(dur * sr),
          o = Math.round((start - t0) * sr),
          s = b.getChannelData(0),
          x = new Float32Array(n);
        for (let i = 0; i < n; i++) x[i] = s[i + o] || 0;
        return { x, sr };
      },
      heard = r => r && r.x.some(v => Math.abs(v) > 1e-4);
    try {
      try {
        const a = await aac(file, start, dur);
        if (a && a.frames) {
          const r = cut(await decode(a.data.buffer), a.offset);
          if (heard(r)) return r;
        }
      } catch (e) {
        console.warn('piste aac', e);
      }
      /* the whole file in memory: never for a big video, the phone would close the page */
      if (file.size > 150e6) return null;
      try {
        const r = cut(await decode(await file.arrayBuffer()), 0);
        if (heard(r)) return r;
      } catch (e) {
        console.warn('son', e);
      }
      return null;
    } finally {
      try {
        c.close && c.close();
      } catch (e) {}
    }
  }
  g.Sound = { read, aac };
})(typeof window !== 'undefined' ? window : globalThis);
