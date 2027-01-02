/* labo.html: a simulated boxer strikes, what the network understands is shown on the mannequin of the app;
   an exam on hundreds of punches, and the missed ones to be seen again */
(async () => {
  const { $, Store } = Page,
    SITE = '../../../site/',
    KIND = { d: 'Direct', c: 'Crochet', u: 'Uppercut' },
    HAND = ['gauche', 'droit'],
    PLACE = { tete: 'tête', corps: 'corps', '': 'entre tête et corps' },
    /* ways of the simulator, in plain words */
    WAY = {
      direct: 'Direct',
      court: 'Direct court, bras plié',
      direct_corps: 'Direct au corps',
      crochet: 'Crochet',
      crochet_serre: 'Crochet serré',
      crochet_large: 'Crochet large',
      crochet_arme: 'Crochet très armé',
      crochet_tendu: 'Crochet bras presque tendu',
      crochet_bas: 'Crochet à mi-hauteur',
      crochet_corps: 'Crochet au corps',
      uppercut: 'Uppercut',
      uppercut_serre: 'Uppercut serré',
      uppercut_hanche: 'Uppercut parti de la hanche',
      uppercut_plat: 'Uppercut à mi-hauteur',
      uppercut_tendu: 'Uppercut bras long',
      uppercut_corps: 'Uppercut au corps',
    },
    BONES = [
      [16, 17],
      [1, 2],
      [16, 1],
      [17, 2],
      [1, 4],
      [4, 7],
      [2, 5],
      [5, 8],
      [12, 15],
    ],
    ARMS = [
      [16, 18, 20],
      [17, 19, 21],
    ],
    pc = v => (v === null ? '–' : Math.round(100 * v) + ' %'),
    /* a piece of page, always as text */
    el = (tag, text, cls) => {
      const e = document.createElement(tag);
      if (text !== undefined) e.textContent = text;
      if (cls) e.className = cls;
      return e;
    };
  const say = (...L) => $('res').replaceChildren(...L);
  const get = async (f, as) => {
    const r = await fetch(f, { cache: 'no-cache' });
    if (!r.ok) throw Error(f + ' : ' + r.status);
    return r[as]();
  };
  /* the simulator is made for node: it finds here what it asks for */
  const tool = async (f, known = {}) => {
    const m = { exports: {} };
    new Function('module', 'require', '__dirname', await get(f, 'text'))(
      m,
      n => (typeof n === 'string' && known[n.split('/').pop()]) || (() => ''),
      '',
    );
    return m.exports;
  };
  let sim, depth, net, clips, moves, mesh;
  try {
    const body = await tool('../squelette/boxeur.js');
    sim = await tool('simuler.js', { 'boxeur.js': body });
    [depth, net, clips, moves, mesh] = await Promise.all([
      get(SITE + 'model/z0.wasm', 'arrayBuffer').then(Light.unpack),
      get(SITE + 'combat/coups.json', 'json'),
      get(SITE + 'combat/clips.json', 'json'),
      get(SITE + 'combat/clips.bin', 'arrayBuffer').then(b => Combat.unpack(b, BODY.male.bones.length)),
      get(SITE + 'combat/corps.json', 'json'),
    ]);
  } catch (e) {
    console.error(e);
    return say(el('span', 'Le labo ne s’est pas chargé. Recharge la page.', 'no'));
  }
  for (const k in WAY) $('move').append(new Option(WAY[k], k));

  /* ---- bars of the network ---- */
  const bars = HAND.map((h, j) => {
    const box = el('div', undefined, 'arm');
    box.append(el('b', 'Bras ' + h));
    const L = ['Rien', 'Direct', 'Crochet', 'Uppercut'].map((n, i) => {
      const r = el('div', undefined, 'bar' + (i ? '' : ' off')),
        b = el('i');
      r.append(el('span', n), b);
      box.append(r);
      return b;
    });
    $('bars').append(box);
    return L;
  });

  /* ---- the film: readings pushed at their time into the app itself ---- */
  let ring = null,
    film = null,
    paused = false,
    number = 0;
  const name = (k, h, place) => `${KIND[k]} ${HAND[h]}, ${place}`;
  /* obs: readings; axis: deg; from, to: s shown; truth: rows of the exam, or [] */
  function start(q) {
    const j = Joueur(net, { axis: q.axis }),
      C = Combat(BODY.male, clips, moves, Math.random, { human: j, calm: true, level: 1 });
    if (!ring) ring = Ring($('ring'), { ...BODY.male, mesh }, clips, C.ZONE);
    ring.clean();
    film = { ...q, j, C, cadre: Cadre(), t: q.from, i: 0, last: null, read: [] };
    while (film.i < q.obs.length && q.obs[film.i].t < q.from) push();
    j.punches();
    for (let n = 0; n < 60; n++) C.step(1 / 60);
    paused = false;
    $('pause').textContent = 'Pause';
    for (const b of ['play', 'again', 'pause']) $(b).disabled = false;
    tell();
  }
  function push() {
    const o = film.obs[film.i++];
    if (!o.wait) film.j.push(o.t, { ...o, size: [720, 1280] }, o.R);
    film.last = o;
  }
  /* what was thrown, what was read */
  function tell() {
    const L = [],
      row = (a, b, cls) => {
        const p = el('div');
        p.append(el('span', a + ' ', 'dim'), el('b', b, cls));
        return p;
      };
    const r = film.truth[film.truth.length - 1],
      e = film.read[film.read.length - 1];
    if (r) L.push(row('Donné :', name(r.k, r.h, PLACE[r.place])));
    if (e) {
      const good = !r || (e.k === r.k && e.h === r.h && (!r.place || e.body === (r.place === 'corps')));
      L.push(row('Lu :', Cible.text(e) + (r ? (good ? ' ✓' : ' ✗') : ''), r ? (good ? 'ok' : 'no') : ''));
    } else if (r)
      L.push(film.t > r.t + 0.8 ? row('Lu :', 'rien, coup manqué', 'no') : row('Lu :', '…', 'dim'));
    if (!L.length) L.push(el('span', 'Combat relu : les coups lus s’affichent ici.', 'dim'));
    say(...L);
  }
  function see() {
    const c = $('cam'),
      d = Math.min(2, devicePixelRatio || 1),
      w = c.clientWidth,
      h = c.clientHeight;
    if (c.width !== Math.round(w * d) || c.height !== Math.round(h * d)) {
      c.width = Math.round(w * d);
      c.height = Math.round(h * d);
    }
    const x = c.getContext('2d'),
      box = film.box,
      s = Math.min(w / box[2], h / box[3]),
      at = p => [w / 2 + (p[0] - box[0]) * s, h / 2 + (p[1] - box[1]) * s];
    x.setTransform(d, 0, 0, d, 0, 0);
    x.clearRect(0, 0, w, h);
    const draw = (P, col, arms, size) => {
      const line = (L, k, z) => {
        x.strokeStyle = k;
        x.lineWidth = z;
        x.lineCap = x.lineJoin = 'round';
        x.beginPath();
        L.forEach((i, n) => x[n ? 'lineTo' : 'moveTo'](...at(P[i])));
        x.stroke();
      };
      for (const b of BONES) line(b, col, size);
      ARMS.forEach((a, j) => line(a, arms[j], size + 1));
      const o = at([25, 26, 24].reduce((m, i) => [m[0] + P[i][0] / 3, m[1] + P[i][1] / 3], [0, 0]));
      x.strokeStyle = col;
      x.beginPath();
      x.arc(o[0], o[1], 0.13 * Math.hypot(...P[16].map((v, i) => v - P[1][i])) * s + 4, 0, 7);
      x.stroke();
    };
    if (film.picture) draw(film.picture(film.t), '#5a6680', ['#77839c', '#77839c'], 5);
    if (film.last) draw(film.last.P, '#8fa3c7', ['#40e0ff', '#ffb35c'], 2);
  }
  /* what the picture has to hold: the body over the whole film, without the few points that jump */
  function frame(obs) {
    const X = obs.flatMap(o => o.P.map(p => p[0])).sort((a, b) => a - b),
      Y = obs.flatMap(o => o.P.map(p => p[1])).sort((a, b) => a - b),
      q = (L, k) => L[Math.floor(k * (L.length - 1))],
      [a, b, c, d] = [q(X, 0.002), q(X, 0.998), q(Y, 0.002), q(Y, 0.998)];
    return [(a + b) / 2, (c + d) / 2, 1.15 * (b - a) + 1, 1.12 * (d - c) + 1];
  }
  let before = 0;
  function turn(now) {
    requestAnimationFrame(turn);
    const dt = Math.min(0.05, (now - before) / 1000);
    before = now;
    if (!film || document.hidden) return;
    const q = film,
      go = paused || q.t > q.to ? 0 : dt * (+$('slow').value / 100);
    if (go) {
      q.t += go;
      /* a reading arrives a little after its picture, as on the phone */
      while (q.i < q.obs.length && q.obs[q.i].t + 0.05 <= q.t) push();
      q.C.F.forEach(f => {
        f.hp = 100;
        f.wind.v = 1;
      });
      for (const e of q.C.step(go)) {
        if (e.by !== 0 || !e.k) continue;
        q.read.push(e);
        if (e.p && /hit|block/.test(e.type)) ring.hit({ ...e, zone: -1 }, q.C.F[1], 0);
      }
      tell();
      q.j.says().forEach((p, j) =>
        bars[j].forEach((b, i) => {
          b.style.width = Math.round(100 * (p ? p[i] : i ? 0 : 1)) + '%';
        }),
      );
    }
    see();
    q.C.F.forEach((f, i) => ring.pose(i, q.C.bones(f)));
    const c = $('ring'),
      v = q.cadre.at({ me: q.C.F[0].pos, him: q.C.F[1].pos, view: 0, turn: 0, tall: true, dt });
    ring.cam.position.set(...v.from);
    ring.cam.lookAt(...v.to);
    ring.draw(c.clientWidth, c.clientHeight, go, Math.min(2, devicePixelRatio || 1));
  }

  /* ---- one chosen punch, or one of the exam ---- */
  const exam = Examen(sim, depth, net);
  function show(n, want, t) {
    const m = sim.Simuler(EXAM_AT(n), depth, 22, want),
      r = exam.one(n, want).rows.filter(r => (t === undefined ? r.t > 5 : Math.abs(r.t - t) < 1e-6))[0];
    if (!r) return;
    const from = r.t - 1.1;
    start({
      obs: m.obs,
      axis: (m.axis * 180) / Math.PI,
      picture: m.picture,
      box: frame(m.obs),
      truth: [r],
      from,
      to: r.t + 1.3,
      again: () => show(n, want, t),
    });
  }
  const EXAM_AT = n => Examen.FIRST + n;
  const wish = () => ({
    move: $('move').value,
    hand: $('hand').value,
    view: +$('view').value,
    fps: +$('fps').value,
  });
  const labels = () => {
    $('viewT').textContent = $('view').value + '°';
    $('fpsT').textContent = $('fps').value;
    $('slowT').textContent = $('slow').value + ' %';
  };
  for (const i of ['view', 'fps', 'slow']) $(i).oninput = labels;
  for (const i of ['move', 'hand', 'view', 'fps']) $(i).onchange = () => show(number, wish());
  $('play').onclick = () => show(++number, wish());
  $('again').onclick = () => film.again();
  $('pause').onclick = () => {
    paused = !paused;
    $('pause').textContent = paused ? 'Continuer' : 'Pause';
  };

  /* ---- the exam ---- */
  const color = v => (v === null ? '' : v >= 0.95 ? 'ok' : v < 0.85 ? 'no' : 'mid');
  const GROUPS = [
    ...['d', 'c', 'u'].flatMap(k =>
      ['tete', 'corps'].map(p => [
        `${KIND[k]} ${p === 'tete' ? 'à la tête' : 'au corps'}`,
        r => r.k === k && r.place === p,
      ]),
    ),
    ['Face au téléphone (moins de 30°)', r => r.view < 30],
    ['De biais (30 à 60°)', r => r.view >= 30 && r.view < 60],
    ['Presque de côté (plus de 60°)', r => r.view >= 60],
    ['Moins de 12 lectures par seconde', r => r.fps < 12],
    ['12 lectures par seconde et plus', r => r.fps >= 12],
    ...Object.keys(WAY).map(k => ['· ' + WAY[k], r => r.move === k]),
  ];
  function report(all, extra, sec) {
    const n = +$('many').value,
      old = Store.get('labo-' + n, null),
      keep = {},
      head = el('tr');
    for (const t of ['', 'Coups', 'Vus', 'Bon type', 'Tête ou corps']) head.append(el('th', t));
    const T = [['Tous les coups', () => true], ...GROUPS].map(([name, f]) => {
      const s = Examen.sum(all.filter(f)),
        tr = el('tr');
      keep[name] = [s.seen, s.kind, s.place];
      tr.append(el('td', name), el('td', String(s.n)));
      keep[name].forEach((v, i) => {
        const td = el('td', pc(v), color(v)),
          was =
            old && old.v !== JSON.stringify(net.W[0][2].slice(0, 9)) && old.rows[name] && old.rows[name][i];
        if (was !== null && was !== undefined && was !== false && v !== null) {
          const d = Math.round(100 * v) - Math.round(100 * was);
          if (d) td.append(' ', el('small', (d > 0 ? '+' : '−') + Math.abs(d)));
        }
        tr.append(td);
      });
      return { tr, name, s };
    });
    $('tab').replaceChildren(head, ...T.map(t => t.tr));
    const bad = T.slice(1)
      .filter(t => t.name.startsWith('· ') && t.s.n > 10)
      .map(t => ({ name: t.name.slice(2), v: t.s.seen * t.s.kind }))
      .sort((a, b) => a.v - b.v)
      .slice(0, 3);
    $('worst').textContent =
      `À améliorer d’abord : ${bad.map(b => `${b.name.toLowerCase()} (${pc(b.v)} bien lus)`).join(', ')}. ` +
      `Coups inventés : ${((60 * extra) / sec).toFixed(1).replace('.', ',')} par minute.`;
    /* the last exam of another network stays the one to compare with */
    const v = JSON.stringify(net.W[0][2].slice(0, 9));
    if (!old || old.v !== v) Store.set('labo-' + n, { v, rows: keep });
    const miss = all.filter(r => !Examen.good(r));
    $('miss').replaceChildren(
      ...miss.slice(0, 24).map(r => {
        const b = el('button');
        b.append(
          el('span', name(r.k, r.h, PLACE[r.place])),
          el('br'),
          el(
            'span',
            r.seen ? `lu : ${name(r.read.kind, r.h, r.read.low ? 'corps' : 'tête').toLowerCase()}` : 'pas vu',
            'no',
          ),
        );
        b.onclick = () => {
          show(r.n, undefined, r.t);
          scrollTo({ top: 0, behavior: 'smooth' });
        };
        return b;
      }),
    );
    $('out').hidden = false;
  }
  $('exam').onclick = async () => {
    const n = +$('many').value,
      all = [];
    let extra = 0,
      sec = 0;
    $('exam').disabled = true;
    paused = true;
    $('pause').textContent = 'Continuer';
    try {
      for (let i = 0; i < n; i++) {
        const r = exam.one(i);
        all.push(...r.rows);
        extra += r.extra;
        sec += r.sec;
        $('state').textContent = `Boxeur ${i + 1} sur ${n}`;
        await new Promise(y => setTimeout(y));
      }
      $('state').textContent = `${all.length} coups lus, version ${VERSION.n}.`;
      report(all, extra, sec);
    } catch (e) {
      console.error(e);
      $('state').textContent = 'L’examen s’est arrêté. Relance-le.';
    }
    $('exam').disabled = false;
  };

  /* ---- a recorded fight ---- */
  $('file').onchange = async () => {
    const f = $('file').files[0];
    if (!f) return;
    try {
      const c = Carnet.open(await f.text()),
        obs = c.reads.filter(q => q.q).map(q => ({ ...q.q, t: q.t, R: q.R })),
        S = c.notes.filter(n => n[1] === 'fight').pop(),
        ax = c.notes.filter(n => n[1] === 'axe').pop(),
        go = () =>
          start({
            obs,
            axis: ax ? ax[2] : 0,
            box: frame(obs),
            truth: [],
            from: S ? S[0] : obs[0].t + 2,
            to: obs[obs.length - 1].t,
            again: go,
          });
      go();
      scrollTo({ top: 0, behavior: 'smooth' });
    } catch (e) {
      console.error(e);
      say(el('span', 'Ce fichier n’est pas un combat enregistré.', 'no'));
    }
  };
  labels();
  $('exam').disabled = false;
  show(number, wish());
  requestAnimationFrame(turn);
})();
