/* Real recordings of gloves on pads, bag and guard. Son(files or promises of files) -> { open(),
   play(kind, power, side, slow), on }. Opened by a touch: the phone asks for it. */
(function (g) {
  const { HALL, CROWD } = g.REGLAGES.sons;
  function Son(files) {
    let ac = null,
      out,
      hall,
      bank = {},
      last = {},
      S = { on: false, ready: null, open, play, crowd, mood, count: 0 },
      bed = null;
    function open() {
      if (!(g.AudioContext || g.webkitAudioContext)) return (S.ready = Promise.resolve());
      S.on = true;
      if (ac) {
        ac.resume();
        return S.ready;
      }
      ac = new (g.AudioContext || g.webkitAudioContext)();
      ac.resume();
      out = ac.createDynamicsCompressor();
      out.threshold.value = -8;
      out.ratio.value = 5;
      out.connect(ac.destination);
      /* a little of the hall behind each punch */
      const n = Math.floor(0.9 * ac.sampleRate),
        b = ac.createBuffer(2, n, ac.sampleRate);
      for (let c = 0; c < 2; c++) {
        const d = b.getChannelData(c);
        let y = 0;
        for (let i = 0; i < n; i++) {
          y += 0.35 * (Math.random() * 2 - 1 - y);
          d[i] = i < 0.012 * ac.sampleRate ? 0 : y * Math.exp(-i / ac.sampleRate / 0.17);
        }
      }
      hall = ac.createConvolver();
      hall.buffer = b;
      const w = ac.createGain();
      w.gain.value = HALL;
      hall.connect(w);
      w.connect(out);
      return (S.ready = Promise.all(
        Object.entries(files).map(([name, data]) =>
          Promise.resolve(data)
            .then(d => new Promise((ok, no) => ac.decodeAudioData(d.slice(0), ok, no)))
            .then(b => {
              const d = b.getChannelData(0),
                k = name.replace(/\d+$/, '');
              let m = 0,
                i = 0;
              for (const x of d) m = Math.max(m, Math.abs(x));
              while (Math.abs(d[i]) < 0.08 * m) i++;
              (bank[k] = bank[k] || []).push({ b, at: Math.max(0, i / b.sampleRate - 0.002), g: 0.8 / m });
            }),
        ),
      ));
    }
    function one(kind, vol, tone, side, rate) {
      const L = bank[kind];
      if (!L) return;
      let i;
      do i = Math.floor(Math.random() * L.length);
      while (L.length > 1 && i === last[kind]);
      last[kind] = i;
      const s = ac.createBufferSource(),
        f = ac.createBiquadFilter(),
        v = ac.createGain();
      s.buffer = L[i].b;
      s.playbackRate.value = rate * (0.93 + 0.14 * Math.random());
      f.type = 'lowpass';
      f.frequency.value = tone;
      v.gain.value = vol * L[i].g;
      s.connect(f);
      f.connect(v);
      if (ac.createStereoPanner) {
        const p = ac.createStereoPanner();
        p.pan.value = side;
        v.connect(p);
        p.connect(out);
        p.connect(hall);
      } else {
        v.connect(out);
        v.connect(hall);
      }
      s.start(0, L[i].at);
      S.count++;
    }
    /* the harder, the louder and the brighter; a heavy punch also has the dull weight of the bag under it */
    function play(kind, pw, side = 0, slow = 1) {
      if (!S.on || !ac) return;
      const p = Math.max(0.15, Math.min(1.4, pw)),
        r = slow < 1 ? 0.6 : 1;
      if (kind === 'bloc') return one('bloc', 0.32 + 0.5 * p, 5000 + 9000 * p, side, r);
      one(kind, 0.3 + 0.6 * p, 2500 + 9000 * p, side, r);
      if (kind === 'tete' && p > 0.9) one('corps', 0.45 * p, 900, side, 0.85 * r);
    }
    /* the public: one recording that turns without an end (its end melts into its beginning), louder when
       the fight is hot, lower when the coach speaks */
    function crowd(on) {
      if (!on) {
        if (bed) {
          const b = bed;
          bed = null;
          b.v.gain.setTargetAtTime(0, ac.currentTime, 0.4);
          b.s.stop(ac.currentTime + 2.5);
        }
        return;
      }
      if (bed || !ac || !bank.foule) return;
      const src = bank.foule[0],
        r = src.b.sampleRate,
        d = src.b.getChannelData(0),
        a = Math.floor(0.12 * r),
        n = d.length - 2 * a,
        m = Math.floor(1.5 * r),
        b = ac.createBuffer(1, n - m, r),
        o = b.getChannelData(0);
      for (let i = 0; i < n - m; i++) o[i] = d[a + i];
      for (let i = 0; i < m; i++) {
        const w = i / m;
        o[i] = d[a + i] * Math.sqrt(w) + d[a + n - m + i] * Math.sqrt(1 - w);
      }
      const s = ac.createBufferSource(),
        f = ac.createBiquadFilter(),
        v = ac.createGain();
      s.buffer = b;
      s.loop = true;
      f.type = 'lowpass';
      f.frequency.value = 1500;
      v.gain.value = 0;
      s.connect(f);
      f.connect(v);
      v.connect(out);
      s.start(0);
      bed = { s, f, v, g: src.g };
    }
    function mood(x, hush) {
      if (!bed) return;
      const T = ac.currentTime;
      bed.v.gain.setTargetAtTime(
        S.on ? bed.g * (CROWD.quiet + CROWD.hot * x) * (hush ? CROWD.hush : 1) : 0,
        T,
        hush ? 0.12 : 0.35,
      );
      bed.f.frequency.setTargetAtTime(1200 + 6000 * x, T, 0.4);
    }
    return S;
  }
  g.Son = Son;
})(window);
