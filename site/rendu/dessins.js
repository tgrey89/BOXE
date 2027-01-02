/* What app.js draws during the live session, over the picture of the camera. Nothing is decided here: the
   orders come from session.js, the faults from eye.js.
   DEMO, ghost(): how to dodge, how to throw a punch. board(): the series in tiles.
   SHORT_(): a correction in a few words. Aim(): the one correction to draw. Feet(): the feet from the
   front. bones(): the body and its correction. STAND: somebody who stands, when there is no camera */
const Dessins = (() => {
  const { $ } = Page;
  /* how to dodge: the figure of the app does it from where the boxer stands (pictures made by
     outils/esquive.js), the red place is where the punch passes, the ring is where the head must go. P:
     his points when the order came, k: scale, s: since then (s). His left is on the right of the picture */
  const Sheet = name => {
      const S = {
        im: null,
        at: null,
        load() {
          if (S.im) return;
          const im = (S.im = new Image());
          im.src = 'img/' + name + '.webp';
          fetch('img/' + name + '.json')
            .then(r => r.json())
            .then(at =>
              im.decode().then(() => {
                S.at = at;
              }),
            )
            .catch(e => {
              console.warn(e);
              S.im = null;
            });
        },
      };
      return S;
    },
    DEMO = Sheet('esquive'),
    /* how to throw a punch, seen from three quarters (outils/coups.js) */
    BLOW = Sheet('coups');
  /* the figure alone in the middle, slowly, again and again. a: { kind, side }, s: since when (s) */
  function strike(x, a, s, lead) {
    const D = BLOW.at;
    if (!D) return;
    const flip = lead === 'R',
      row = D.rows.indexOf(a.kind + (flip ? (a.side === 'L' ? 'R' : 'L') : a.side)),
      { width: W, height: H } = x.canvas,
      k = Math.min((0.96 * W) / D.w, (0.5 * H) / D.h),
      u = Math.max(0, (s % 2) - 0.35) / 1.3,
      i = Math.round(Math.min(1, u) * (D.n - 1));
    if (row < 0) return;
    x.save();
    x.fillStyle = 'rgba(5,7,11,.72)';
    x.fillRect(0, 0, W, H);
    x.translate(W / 2, 0.31 * H); // above the words of the coach
    /* drawn with the left hand in front: turned over for the others */
    x.scale(flip ? -k : k, k);
    x.drawImage(BLOW.im, i * D.w + 1, row * D.h + 1, D.w - 2, D.h - 2, -D.w / 2, -D.h / 2, D.w - 2, D.h - 2);
    x.restore();
  }
  function ghost(x, P, k, a, s, head, lead) {
    if (!/slip|roll/.test(a.kind)) return strike(x, a, s, lead);
    const D = DEMO.at;
    if (!D) return;
    const flip = lead === 'R',
      o = flip ? -1 : 1,
      row = a.kind + (flip ? (a.side === 'L' ? 'R' : 'L') : a.side),
      way = D.rows[row],
      feet = [((P[7][0] + P[8][0]) / 2) * k, ((P[7][1] + P[8][1]) / 2) * k],
      z = Math.max(0.2, (feet[1] - P[24][1] * k) / (D.feet[1] - way[0][1])),
      M = z * D.k,
      put = p => [feet[0] + o * (p[0] - D.feet[0]) * z, feet[1] + (p[1] - D.feet[1]) * z],
      roll = a.kind === 'roll',
      T = roll ? 0.95 : 0.5,
      c = s % 1.8,
      u = c < T ? c / T : c < 1.45 ? 1 : 1 - (c - 1.45) / 0.35,
      i = Math.round(u * (D.n - 1)),
      L = way.map(put),
      e = L[D.n - 1],
      h0 = L[0],
      R = 0.13 * M;
    x.save();
    x.lineCap = x.lineJoin = 'round';
    x.fillStyle = 'rgba(5,7,11,.5)';
    x.fillRect(0, 0, x.canvas.width, x.canvas.height);
    /* where the punch passes: a column for a straight one, a bar at the height of the head for a hook */
    x.fillStyle = a.hot ? 'rgba(255,40,30,.85)' : 'rgba(255,40,30,.4)';
    x.strokeStyle = '#ff5a4d';
    x.lineWidth = 5;
    x.beginPath();
    if (roll) x.rect(h0[0] - 0.8 * M, h0[1] - R, 1.6 * M, 1.7 * R);
    else x.rect(h0[0] - R, h0[1] - 0.5 * M, 2 * R, 0.68 * M);
    x.fill();
    x.stroke();
    x.save();
    x.translate(...feet);
    x.scale(o * z, z);
    x.drawImage(
      DEMO.im,
      i * D.w + 1,
      Object.keys(D.rows).indexOf(row) * D.h + 1,
      D.w - 2,
      D.h - 2,
      1 - D.feet[0],
      1 - D.feet[1],
      D.w - 2,
      D.h - 2,
    );
    x.restore();
    const near = head && Math.hypot(head[0] * k - e[0], head[1] * k - e[1]) < 0.15 * M,
      line = (w, q) => {
        x.lineWidth = w;
        x.strokeStyle = q;
        x.beginPath();
        x.moveTo(...L[0]);
        for (let n = 1; n < L.length - 1; n++)
          x.quadraticCurveTo(...L[n], (L[n][0] + L[n + 1][0]) / 2, (L[n][1] + L[n + 1][1]) / 2);
        x.lineTo(...e);
        x.stroke();
        x.beginPath();
        x.arc(e[0], e[1], 0.16 * M, 0, 7);
        x.stroke();
      };
    line(13, '#05070b');
    line(7, near ? '#35e082' : '#fff');
    x.restore();
  }
  /* without a camera: somebody who stands facing the screen */
  const STAND = (() => {
    const P = Array.from({ length: 33 }, () => [180, 330]);
    for (const [i, x, y] of [
      [24, 0, 250],
      [16, 38, 300],
      [17, -38, 300],
      [1, 18, 412],
      [2, -18, 412],
      [7, 52, 590],
      [8, -52, 590],
    ])
      P[i] = [180 + x, y];
    return P;
  })();
  /* one sign per punch, drawn for the left hand and mirrored for the right one: straight arrow, arrow that
     turns above, arrow that digs then rises */
  const SIGN = {
    direct: '<path d="M40 3L77 46H54L59 97H21L26 46H3Z"/>',
    crochet: '<path d="M4 97V52Q4 19 36 19H42V2L78 31L42 60V42H38Q28 42 28 54V97Z"/>',
    slip: '<circle cx="54" cy="22" r="15"/><path d="M2 66L36 38V54H78V78H36V94Z"/>',
    roll: '<path d="M78 12V52Q78 96 48 96Q19 96 19 50H2L29 16L56 50H39Q39 76 48 76Q58 76 58 52V12Z"/>',
    uppercut:
      '<path d="M2 52V62Q2 97 32 97Q62 97 62 62V42H79L50 3L21 42H38V62Q38 74 32 74Q26 74 26 62V52Z"/>',
  };
  /* the parts of an order, one by one: [{ hand, kind, n }]. A text that is not understood is written as it
     is */
  function strokes(parts, lead) {
    const back = lead === 'L' ? 'R' : 'L',
      out = [];
    for (const p of parts) {
      if (p.side) {
        out.push({ hand: p.side, kind: p.kind, n: 1 });
        continue;
      }
      const kind = p.kind || 'direct';
      if (/une-deux/i.test(p.text)) out.push({ hand: lead, kind, n: 1 }, { hand: back, kind, n: 1 });
      else if (p.hand) for (let i = 0; i < p.n; i++) out.push({ hand: p.hand, kind, n: 1, low: p.low });
      else out.push({ text: p.text, n: p.n });
    }
    return out;
  }
  /* the series in big, one tile per punch: filled = to do, white frame = now, dark with a tick = seen,
     cross = the one that failed.
     A new order takes the place of the verdict at once: the voice is already saying it. The verdict then
     stays small, in the corner */
  function board(w, eyes) {
    const m = w.mark,
      v = $('sver'),
      b = $('sord'),
      on = w.parts.length > 0,
      T = performance.now();
    if (m && v.dataset.id !== String(m.id)) v.dataset.at = T;
    const flash = !!m && (!on || T - v.dataset.at < 600),
      i = on ? w.step : m ? m.i : 0,
      P = on ? w.parts : m ? m.parts : [],
      k = P.map(p => p.text).join() + '|' + [i, on, m ? m.id : '', flash, w.lead].join();
    if (b.dataset.k === k) return;
    b.dataset.k = k;
    const L = strokes(P, w.lead);
    let n = 0;
    b.className = 'n' + Math.min(L.length, 5);
    b.setAttribute('aria-label', on ? w.order : m ? m.text : '');
    b.replaceChildren(
      ...L.map(p => {
        const at = n;
        n += p.n;
        const d = document.createElement('div'),
          st =
            n <= i ? 'ok' : on ? (eyes && at <= i ? 'now' : '') : m && !m.ok ? (at <= i ? 'ko' : 'off') : '';
        d.className = 'pt ' + (/slip|roll/.test(p.kind) ? 'dg' : p.hand || '') + ' ' + st;
        if (!p.hand) {
          d.textContent = p.text;
          return d;
        }
        d.innerHTML = `<b>${/slip|roll/.test(p.kind) ? (p.hand === 'L' ? 'G' : 'D') : p.hand === w.lead ? 'AV' : 'AR'}</b><svg viewBox="0 0 80 100"><g${p.hand === 'R' ? ' transform="translate(80 0) scale(-1 1)"' : ''}>${SIGN[p.kind]}</g></svg><small>${p.kind === 'slip' ? 'Esquive' : p.kind === 'roll' ? 'Rotative' : p.kind === 'direct' ? 'Direct' : p.kind === 'crochet' ? 'Crochet' : 'Uppercut'}</small>${p.low ? '<em>Corps</em>' : ''}${st === 'ok' ? '<svg class="mk" viewBox="0 0 100 100"><path d="M20 54l20 20 40-46"/></svg>' : st === 'ko' ? '<svg class="mk" viewBox="0 0 100 100"><path d="M24 24l52 52M76 24L24 76"/></svg>' : ''}`;
        return d;
      }),
    );
    $('sbox').className = flash ? (m.ok ? 'ok' : 'ko') : '';
    v.hidden = !m;
    if (!m) return;
    v.className = (m.ok ? 'ok' : 'ko') + (on ? ' mini' : '');
    if (v.dataset.id !== String(m.id)) {
      v.dataset.id = m.id;
      v.setAttribute('aria-label', m.ok ? 'Réussi' : 'Raté');
      v.innerHTML = m.ok
        ? '<svg viewBox="0 0 100 100"><path d="M24 53l18 18 35-41"/></svg>'
        : '<svg viewBox="0 0 100 100"><path d="M30 30l40 40M70 30L30 70"/></svg>';
      v.style.animation = 'none';
      void v.offsetWidth;
      v.style.animation = '';
    }
  }
  /* a spoken correction in a few words that can be read from 3 m. A sentence that is not known stays whole */
  const SHORT = [
    [/avant-bras/i, 'Avant-bras au ventre'],
    [/au corps|le ventre/i, 'Vise plus bas'],
    [/franchement|plus grande/i, 'Sors la tête'],
    [/passe dessous/i, 'Passe dessous'],
    [/pas vu l’esquive/i, 'Esquive pas vue'],
    [/autre côté/i, 'L’autre côté'],
    [/(lève|monte) le coude/i, 'Monte le coude'],
    [/coude/i, { L: 'Coude gauche rentré', R: 'Coude droit rentré' }],
    [/hanche/i, 'Tourne la hanche'],
    [/genoux|souple sur les jambes/i, 'Plie les genoux'],
    [/pieds sont trop écartés|resserre (un peu )?les/i, 'Resserre les pieds'],
    [/pieds sont trop serrés|écarte les pieds/i, 'Écarte les pieds'],
    [/au centre|équilibre/i, 'Poids au centre'],
    [/jambe avant|pied arrière|poids devant/i, 'Poids jambe avant'],
    [/upper.*(bas en haut|jambes)/i, 'Monte de bas en haut'],
    [/bras plié|plie le bras/i, 'Garde le bras plié'],
    [/allonge|au bout de ton/i, 'Allonge le bras'],
    [/ramène|reviens tout de suite/i, 'Reviens plus vite'],
    [
      /remonte la|au menton|trop basse|haute( quand| !)|à la joue/i,
      { L: 'Main gauche haute', R: 'Main droite haute' },
    ],
  ];
  const SHORT_ = t => {
    const r = SHORT.find(q => q[0].test(t)),
      x = r && r[1];
    return !r ? t : x.L ? x[/gauche/i.test(t) ? 'L' : 'R'] : x;
  };
  /* the one correction drawn on the body: the one just said, else a fault that lasts. A fault seen on one
     picture does not make the drawing blink */
  function Aim() {
    let cand = null,
      since = 0,
      seen = 0,
      watched = false;
    const o = {
      k: null,
      see(w, t) {
        if (w.phase !== 'round' && w.phase !== 'guard') {
          o.k = cand = null;
          return;
        }
        const said = w.note ? w.fix : null;
        if (said) {
          const live = /^(guard|shell|elbow|narrow|wide|load|knees)/.test(said);
          if (!live || w.wrong.includes(said)) {
            o.k = said;
            watched = live;
            seen = t;
            return;
          }
        }
        if (o.k && watched && w.wrong.includes(o.k)) {
          seen = t;
          return;
        }
        if (o.k && watched && t - seen < 0.4) return;
        o.k = null;
        const f = w.wrong[0];
        if (!f) {
          cand = null;
          return;
        }
        if (f !== cand) {
          cand = f;
          since = t;
        } else if (t - since > 0.5) {
          o.k = f;
          watched = true;
          seen = t;
        }
      },
    };
    return o;
  }
  /* the feet from the front: how far apart, and where the weight falls. Never a figure when they are not
     seen */
  function Feet() {
    const b = $('sfeet');
    b.innerHTML =
      '<svg viewBox="0 0 340 84"><path class="ln"/><path class="mid" d="M170 52v26"/><g class="A"><rect x="-24" y="42" width="48" height="40" rx="9"/><text y="74"/></g><g class="B"><rect x="-24" y="42" width="48" height="40" rx="9"/><text y="74"/></g><text class="no" x="170" y="60">?</text><path class="ar"/><path class="ball" d="M0 46L-13 28A17 17 0 1 1 13 28Z"/></svg>';
    const q = s => b.querySelector(s),
      [A, B, ln, ar, ball] = ['.A', '.B', '.ln', '.ar', '.ball'].map(q);
    let W = null,
      X = null,
      was = '';
    b.hidden = true;
    q('.A text').textContent = 'G';
    q('.B text').textContent = 'D';

    return {
      hide() {
        b.hidden = true;
      },
      set(s, w, flip) {
        const ok = !!s && s.width !== null && s.width !== undefined,
          load = ok && Number.isFinite(s.load) ? Math.max(0, Math.min(1, s.load)) : null;
        W = ok ? (W === null ? s.width : 0.75 * W + 0.25 * s.width) : null;
        X = load === null ? null : X === null ? load : 0.7 * X + 0.3 * load;
        const half = W === null ? 80 : 2 * Math.round(Math.max(26, Math.min(118, 47 * W)) / 2),
          x = X === null ? null : Math.round(20 * X) / 20,
          bad = k => w.wrong.includes(k),
          feet = bad('narrow') ? 'narrow' : bad('wide') ? 'wide' : '',
          heavy = bad('load'),
          k = [ok, half, x, feet, heavy, flip].join();
        b.hidden = false;
        if (k === was) return;
        was = k;
        const g = flip ? -1 : 1,
          a = 170 + g * half,
          d = 170 - g * half,
          l = Math.min(a, d),
          r = Math.max(a, d);
        b.className = ok ? (feet || heavy ? 'bad' : '') : 'none';
        A.setAttribute('transform', `translate(${a} 0)`);
        B.setAttribute('transform', `translate(${d} 0)`);
        ln.setAttribute('d', `M${l} 62H${r}`);
        ar.setAttribute(
          'd',
          feet === 'narrow'
            ? `M${l - 46} 62${'l16 -14v28z'}M${r + 46} 62${'l-16 -14v28z'}`
            : feet === 'wide'
              ? `M${l + 46} 62${'l-16 -14v28z'}M${r - 46} 62${'l16 -14v28z'}`
              : '',
        );
        ball.style.display = x === null ? 'none' : '';
        if (x !== null) ball.setAttribute('transform', `translate(${d + (a - d) * x} 0)`);
        ball.setAttribute('class', heavy ? 'ball bad' : 'ball');
        b.setAttribute(
          'aria-label',
          !ok
            ? 'Pieds non vus'
            : `Appuis ${feet === 'narrow' ? 'trop serrés' : feet === 'wide' ? 'trop écartés' : 'bien écartés'}${x === null ? '' : `, ${Math.round(100 * x)} % du poids à gauche`}`,
        );
      },
    };
  }
  /* the body on the picture, and one correction in yellow: a ring on the part, an arrow for the way to go.
     k: scale, fix: Aim().k */
  function bones(x, q, k, fix, lead, load, seen) {
    const Y = '#ffe03c',
      p = i => [q.P[i][0] * k, q.P[i][1] * k],
      mix = (a, b, w) => [a[0] + (b[0] - a[0]) * w, a[1] + (b[1] - a[1]) * w],
      [what, h] = (fix === 'shell' ? 'shell_' + lead : fix || '').split('_'),
      j = h === 'R' ? 1 : 0,
      arm = /guard|shell|elbow|lift|arm/.test(what),
      legs = /narrow|wide|knees|under|load|weight/.test(what),
      L = [
        [16, 18, 0, 'L'],
        [18, 20, 0, 'L'],
        [17, 19, 1, 'R'],
        [19, 21, 1, 'R'],
        [16, 17, 2],
        [1, 2, 2],
        [16, 1, 2],
        [17, 2, 2],
        [1, 4, 0, 'legs'],
        [4, 7, 0, 'legs'],
        [2, 5, 1, 'legs'],
        [5, 8, 1, 'legs'],
      ];
    x.lineCap = x.lineJoin = 'round';
    const line = (P, w, c) => {
      x.lineWidth = w;
      x.strokeStyle = c;
      x.beginPath();
      P.forEach((a, i) => (i ? x.lineTo(...a) : x.moveTo(...a)));
      x.stroke();
    };
    for (const [a, b, c, w] of L) {
      const hot = w === 'legs' ? legs : w && arm && w === h;
      if (hot) line([p(a), p(b)], 19, '#000');
      line([p(a), p(b)], hot ? 12 : 7, hot ? Y : ['#40e0ff', '#ff9628', '#fff'][c]);
    }
    /* the fist of the punch that was just seen: 'L' or 'R' */
    if (seen) {
      const a = p(seen === 'R' ? 21 : 20),
        r = 0.2 * Math.max(40, Math.hypot(p(16)[0] - p(1)[0], p(16)[1] - p(1)[1]));
      for (const [w, c] of [
        [13, '#000'],
        [7, '#fff'],
      ]) {
        x.lineWidth = w;
        x.strokeStyle = c;
        x.beginPath();
        x.arc(a[0], a[1], r, 0, 2 * Math.PI);
        x.stroke();
      }
    }
    if (!what) return;
    const sh = mix(p(16), p(17), 0.5),
      hp = mix(p(1), p(2), 0.5),
      u = Math.max(40, Math.hypot(sh[0] - hp[0], sh[1] - hp[1])),
      F = [p(7), p(8)],
      mid = mix(...F, 0.5);
    const ring = (a, r = 0.24) => {
      for (const [w, c] of [
        [14, '#000'],
        [8, Y],
      ]) {
        x.lineWidth = w;
        x.strokeStyle = c;
        x.beginPath();
        x.arc(a[0], a[1], r * u, 0, 7);
        x.stroke();
      }
    };
    const arrow = (a, b) => {
        const D = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1,
          d = [(b[0] - a[0]) / D, (b[1] - a[1]) / D],
          s = Math.min(0.34 * u, 0.6 * D),
          e = [b[0] - d[0] * s, b[1] - d[1] * s],
          T = [
            [e[0] - d[1] * s * 0.75, e[1] + d[0] * s * 0.75],
            b,
            [e[0] + d[1] * s * 0.75, e[1] - d[0] * s * 0.75],
          ];
        for (const [w, c] of [
          [12, '#000'],
          [0, Y],
        ]) {
          line([a, e], 13 + w, c);
          x.beginPath();
          T.forEach((v, i) => (i ? x.lineTo(...v) : x.moveTo(...v)));
          x.closePath();
          x.lineWidth = w || 1;
          x.strokeStyle = x.fillStyle = c;
          x.stroke();
          x.fill();
        }
      },
      go = (a, dx, dy) => arrow(a, [a[0] + dx * u, a[1] + dy * u]);
    if (what === 'guard') {
      const n = p(Eye.NOSE),
        w = p(20 + j),
        s = p(16 + j),
        to = [n[0] + (s[0] - n[0]) * 0.6, n[1] + 0.12 * u];
      ring(to, 0.2);
      arrow(w, to);
    } else if (what === 'shell') {
      const to = mix(sh, hp, 0.65);
      ring(to, 0.2);
      arrow(p(20 + j), to);
    } else if (what === 'elbow') {
      const e = p(18 + j),
        out = Math.sign(e[0] - sh[0]) || 1;
      arrow([e[0] + out * 0.75 * u, e[1]], [e[0] + out * 0.08 * u, e[1]]);
    } else if (what === 'lift') go(p(18 + j), 0, -0.8);
    else if (what === 'arm') ring(p(20 + j));
    else if (what === 'narrow' || what === 'wide')
      for (const a of F) {
        const o = Math.sign(a[0] - mid[0]) || 1;
        what === 'narrow'
          ? go([a[0] + o * 0.12 * u, a[1]], o * 0.75, 0)
          : arrow([a[0] + o * 0.85 * u, a[1]], [a[0] + o * 0.12 * u, a[1]]);
      }
    else if (what === 'load') {
      const o = Number.isFinite(load) ? Math.sign((load - 0.5) * (F[0][0] - F[1][0])) : 0;
      ring(mid, 0.16);
      o
        ? arrow([mid[0] + o * 1.1 * u, mid[1]], [mid[0] + o * 0.22 * u, mid[1]])
        : arrow(hp, [mid[0], mid[1] - 0.25 * u]);
    } else if (what === 'weight') arrow(lead === 'L' ? F[1] : F[0], lead === 'L' ? F[0] : F[1]);
    else if (what === 'slip') ring(p(Eye.NOSE), 0.3);
    else if (what === 'knees' || what === 'under') {
      go(hp, 0, 0.8);
      ring(p(4), 0.16);
      ring(p(5), 0.16);
    } else if (what === 'hip') {
      line([p(1), p(2)], 26, '#000');
      line([p(1), p(2)], 18, Y);
      go([hp[0] - 0.55 * u, hp[1] + 0.32 * u], 1.1, 0);
    }
  }
  return { DEMO, BLOW, STAND, ghost, board, SHORT_, Aim, Feet, bones };
})();
