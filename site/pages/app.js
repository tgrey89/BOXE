{
  const { $, put, Store: store } = Page,
    { DEMO, BLOW, STAND, ghost, board, SHORT_, Aim, Feet, bones } = Dessins;
  const SECT = ['rec', 'home', 'coa', 'ses', 'bil', 'prof', 'mir', 'setup', 'wait', 'res'],
    v = $('src'),
    cv = $('cv'),
    g = cv.getContext('2d'),
    fr = (x, n = 1) => x.toFixed(n).replace('.', ','),
    VU = REGLAGES_COACH.vu,
    NAME_ = { direct: 'Direct', crochet: 'Crochet', uppercut: 'Uppercut' };
  $('ver').textContent = `Version ${VERSION.n} du ${VERSION.date}`;
  const show = id => {
      for (const s of SECT) $(s).hidden = s !== id;
      $('err').hidden = true;
      scrollTo(0, 0);
    },
    fail = m => {
      $('err').textContent = m;
      $('err').hidden = false;
      scrollTo(0, 0);
    };
  let file = null,
    url = '',
    step = 1,
    grab = null,
    run_ = 0,
    input = null,
    out = null,
    view = null;
  $('cm').value = store.get('cm', '');
  $('sex').value = store.get('sex', 'male');
  $('hd').value = store.get('hands', 'auto');
  $('hd').onchange = () => store.set('hands', $('hd').value);

  /* ---- profiles: name, height and proportions, kept on the phone ---- */
  /* what is kept on the phone may be damaged or old: only what can be used is taken */
  const kept = (k, ok) => {
      const L = store.get(k, []);
      return Array.isArray(L) ? L.filter(ok) : [];
    },
    past = () => kept('sessions', q => q && q.at > 0 && q.punches >= 0);
  let profs = kept('profiles', Profil.ok),
    mine = store.get('profile', null),
    edit = null,
    read_ = null,
    was = null;
  const athlete = () => profs.find(p => p.id === mine) || null,
    body0 = () => BODY[$('ps').value];
  const facts = p => {
    if (Object.values(p.shape).every(r => r === 1)) return 'Proportions moyennes';
    const t = Shape.tape(BODY[p.sex], p.cm / 100, p.shape);
    return `Envergure ${Math.round(100 * t.span)} · épaules ${Math.round(100 * t.shoulder)} · entrejambe ${Math.round(100 * t.inseam)}`;
  };
  function home() {
    const p = athlete();
    $('mt1').textContent = p
      ? `Profil : ${p.name}, ${fr(p.cm / 100, 2)} m`
      : profs.length
        ? 'Choisir un profil'
        : 'Créer mon profil';
    $('mt2').textContent = p ? facts(p) : 'Ton prénom et ta taille suffisent';
    $('who').hidden = !!p;
    $('pw0').hidden = !p;
    if (p) {
      $('pw0').textContent = `Profil : ${p.name}, ${fr(p.cm / 100, 2)} m`;
      $('cm').value = p.cm;
      $('sex').value = p.sex;
    }
    show('home');
  }
  function list() {
    $('f0').hidden = false;
    $('f1').hidden = true;
    $('pload').hidden = false;
    $('pl0').replaceChildren(
      ...[...profs, null]
        .filter((p, i) => p || (profs.length && mine))
        .map(p => {
          const d = document.createElement('div'),
            a = document.createElement('button'),
            n = document.createElement('span'),
            t = document.createElement('small');
          d.className = 'pf';
          n.textContent = p ? `${p.name}, ${fr(p.cm / 100, 2)} m` : 'Aucun profil';
          t.textContent = p ? facts(p) : 'Proportions moyennes';
          a.append(n, t);
          if (p && p.id === mine) a.className = 'on';
          a.onclick = () => {
            mine = p ? p.id : null;
            store.set('profile', mine);
            home();
          };
          d.append(a);
          if (p) {
            const b = document.createElement('button');
            b.textContent = 'Modifier';
            b.onclick = () => form(p);
            d.append(b);
          }
          return d;
        }),
    );
    show('prof');
  }
  /* p: what fills the page; old: the kept profile that it will replace, null for a new one */
  function form(p, old = p) {
    edit = old;
    read_ = p && !old ? p.id : null;
    $('f0').hidden = true;
    $('f1').hidden = false;
    $('ft').textContent = p ? p.name : 'Nouveau profil';
    $('nm').value = p ? p.name : '';
    $('pc').value = p ? p.cm : store.get('cm', '');
    $('ps').value = p ? p.sex : store.get('sex', 'male');
    $('pdel').hidden = !old;
    $('pload').hidden = !!old;
    $('pmore').open = false;
    was = null;
    $('vi').textContent = '';
    for (const i in BOX) $(i).value = '';
    hints();
    if (p) values(p.shape, p.how === 'video');
    show('prof');
  }
  const whoOk = () => {
    const h = +$('pc').value;
    if (!$('nm').value.trim()) {
      fail('Indique un prénom.');
      return false;
    }
    if (!(h >= 120 && h <= 220)) {
      fail('Indique la taille en centimètres.');
      return false;
    }
    $('err').hidden = true;
    return true;
  };
  const BOX = { m1: 'span', m2: 'shoulder', m3: 'inseam' },
    tall = () => +$('pc').value >= 120 && +$('pc').value <= 220;
  /* an empty box means average: the usual length is written in grey */
  function hints() {
    const U = tall() ? Profil.usual(body0(), +$('pc').value) : null;
    for (const i in BOX) $(i).placeholder = U ? `environ ${Math.round(U[BOX[i]])}` : '';
  }
  /* was: proportions read by the video, until a box is corrected by hand */
  function values(shape, video) {
    const t = Profil.tape(body0(), +$('pc').value, shape);
    was = video ? shape : null;
    for (const i in BOX)
      $(i).value = video || shape[Profil.OF[BOX[i]]] !== 1 ? Math.round(2 * t[BOX[i]]) / 2 : '';
    if (video) $('vi').textContent = 'Mesuré par la vidéo.';
  }
  /* height or body changed: what the video read keeps its proportions, what was typed stays */
  $('pc').onchange = $('ps').onchange = () => {
    hints();
    if (was && tall()) values(was, true);
  };
  for (const i in BOX)
    $(i).oninput = () => {
      was = null;
      $('vi').textContent = '';
    };
  $('me').onclick = () => (profs.length ? list() : form(null));
  $('pn').onclick = () => form(null);
  $('pback').onclick = () => (profs.length ? list() : home());
  document.querySelector('[data-h]').onclick = home;
  $('pdel').onclick = () => {
    if ($('pdel').dataset.sure !== '1') {
      $('pdel').dataset.sure = '1';
      $('pdel').textContent = 'Appuie encore pour supprimer';
      setTimeout(() => {
        $('pdel').dataset.sure = '';
        $('pdel').textContent = 'Supprimer ce profil';
      }, 3000);
      return;
    }
    profs = profs.filter(p => p !== edit);
    if (mine === edit.id) mine = null;
    store.set('profiles', profs);
    store.set('profile', mine);
    profs.length ? list() : home();
  };
  const LONG = { span: 'L’envergure', shoulder: 'La largeur d’épaules', inseam: 'L’entrejambe' };
  /* the profile of the page, kept; null when something is wrong in it */
  function save() {
    if (!whoOk()) return null;
    const cm = +$('pc').value,
      got = {};
    for (const i in BOX) got[BOX[i]] = +$(i).value || 0;
    const { shape, wrong } = was ? { shape: was } : Profil.shape(body0(), cm, got);
    if (wrong) {
      if (wrong[0] !== 'span') $('pmore').open = true;
      fail(
        `${LONG[wrong[0]]} semble fausse pour ${fr(cm / 100, 2)} m : autour de ${wrong[1]} cm en moyenne.`,
      );
      return null;
    }
    const p = {
      id: edit ? edit.id : read_ || Date.now(),
      name: $('nm').value.trim(),
      cm,
      sex: $('ps').value,
      shape,
      how: was ? 'video' : Object.values(got).some(Boolean) ? 'ruban' : 'moyen',
    };
    profs = edit ? profs.map(q => (q === edit ? p : q)) : [...profs, p];
    mine = p.id;
    store.set('profiles', profs);
    store.set('profile', mine);
    store.set('cm', cm);
    store.set('sex', p.sex);
    return p;
  }
  $('psave').onclick = () => save() && home();
  /* a file to keep: the phone may forget everything, or be changed */
  $('pkeep').onclick = () => {
    const p = save();
    if (!p) return;
    form(p);
    const name = p.name.normalize('NFD').replace(/[^a-z0-9]+/gi, '') || 'moi';
    keepFiles([new File([Profil.text(p, VERSION.n)], `boxe_profil_${name}.txt`, { type: 'text/plain' })]);
  };
  /* nothing is replaced before « Enregistrer » */
  $('pfile').onchange = async e => {
    const f = e.target.files[0];
    e.target.value = '';
    if (!f) return;
    const p = f.size < 1e5 ? Profil.read(await f.text().catch(() => '')) : null;
    if (!p) return fail('Ce fichier n’est pas un profil de l’appli.');
    form(p, profs.find(q => q.id === p.id) || null);
    $('vi').textContent = edit
      ? 'Profil relu. « Enregistrer » remplace celui du téléphone.'
      : 'Profil relu. Touche « Enregistrer » pour l’ajouter.';
  };
  for (const i of ['pcam', 'ppick']) {
    $(i).onclick = e => {
      if (!whoOk()) e.preventDefault();
    };
    $(i).onchange = e => {
      const f = e.target.files[0];
      e.target.value = '';
      if (f) mirror(f);
    };
  }
  /* ---- live check: the picture, the double next to it, and the lengths measured on the way ---- */
  const NEED = 5,
    ASK = {
      cadre: 'Recule : je dois te voir des pieds aux mains',
      face: 'Mets-toi bien face à la caméra',
      debout: 'Tiens-toi droit, jambes tendues',
      bras: 'Écarte les bras, bien tendus',
    };
  let facing = 'user',
    overlay = false,
    found_ = null,
    redo = false,
    talk = true;
  const say = (t, aloud = true) => {
    if ($('say').textContent === t) return;
    $('say').textContent = t;
    try {
      if (aloud && talk && window.speechSynthesis) {
        speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance(t);
        u.lang = 'fr-FR';
        speechSynthesis.speak(u);
      }
    } catch (e) {}
  };
  document.querySelectorAll('[data-o]').forEach(b => {
    b.onclick = () => {
      overlay = b.dataset.o === '1';
      document.querySelectorAll('[data-o]').forEach(x => x.setAttribute('aria-pressed', x === b));
      $('duo').classList.toggle('over', overlay);
    };
  });
  $('mlive').onclick = () => {
    if (whoOk()) {
      try {
        sessionStorage.setItem('boxe-form', JSON.stringify(['nm', 'pc', 'ps'].map(i => $(i).value)));
      } catch (e) {}
      mirror(null);
    }
  };
  $('mst').onclick = () => {
    run_++;
    form2();
  };
  $('mre').onclick = () => {
    redo = true;
  };
  $('mfl').onclick = () => {
    facing = facing === 'user' ? 'environment' : 'user';
    mirror(null);
  };
  $('mok').onclick = () => {
    run_++;
    form2();
    values(found_.ratios, true);
    $('pmore').open = true;
    $('vi').textContent =
      `Mesuré par la vidéo sur ${found_.n} images. Corrige si tu as un mètre ruban, puis enregistre.`;
  };
  /* next picture of the camera. One that came during the calculation is taken at once, instead of waiting
     for the following one */
  const chip = m =>
    m.ep === 'webgpu' ? 'puce graphique' : 'processeur, ' + m.cores + (m.cores > 1 ? ' cœurs' : ' cœur');
  async function mirror(f) {
    const id = ++run_,
      dead = () => id !== run_,
      live = !f,
      el = live ? document.createElement('video') : v;
    leave = () => form2();
    found_ = null;
    redo = false;
    $('nocam').hidden = true;
    let stream = null,
      lock = null,
      twin = null;
    try {
      if (live) {
        el.muted = true;
        el.playsInline = true;
        el.setAttribute('playsinline', '');
        try {
          if (!navigator.mediaDevices) throw Object.assign(Error(), { name: 'NotAllowedError' });
          stream = await askCamera(facing);
        } catch (e) {
          if (dead()) return;
          form2();
          $('nocam').textContent =
            e.name === 'NotFoundError'
              ? 'Aucune caméra trouvée.'
              : 'La caméra en direct n’est pas autorisée ici. L’application Claude la bloque : ouvre cette page dans Safari. Ou touche « Filmer » : la même vérification se fait juste après.';
          $('nocam').hidden = false;
          return;
        }
        if (dead()) return;
        el.srcObject = stream;
        await el.play();
      } else {
        if (url) URL.revokeObjectURL(url);
        url = URL.createObjectURL(f);
        show('wait');
        const ok = new Promise((y, n) => {
          v.onloadedmetadata = y;
          v.onerror = () => n(Error('Cette vidéo ne s’ouvre pas.'));
        });
        v.src = url;
        v.load();
        await ok;
        await v
          .play()
          .then(() => v.pause())
          .catch(() => {});
      }
      if (dead()) return;
      show('wait');
      $('enough').hidden = true;
      $('live').width = 1;
      lock = awake();
      const model = await loadModel(dead);
      if (dead()) return;
      show('mir');
      $('mok').hidden = true;
      $('mfl').hidden = !live;
      $('duo').classList.toggle('flip', live && facing === 'user');
      $('dots').replaceChildren(...Array.from({ length: NEED }, () => document.createElement('i')));
      for (const k of ['v1', 'v2', 'v3', 'v4']) $(k).textContent = '–';
      $('say').textContent = '';
      say('Recule, de face, bras écartés');
      const W = el.videoWidth,
        H = el.videoHeight,
        F = (30 / 43.27) * Math.hypot(W, H),
        height = +$('pc').value / 100,
        cv1 = $('cL'),
        g1 = cv1.getContext('2d'),
        cw = 540,
        ch = Math.round((cw * H) / W),
        snap = new OffscreenCanvasOr(W, H),
        sg = snap.getContext('2d'),
        frz = new OffscreenCanvasOr(W, H),
        fg = frz.getContext('2d'),
        crop = cropper(W, H, frz),
        still = cropper(W, H, snap),
        look = Track.Tracker(model.run, W, H, F),
        base =
          edit && edit.shape && edit.sex === $('ps').value ? edit.shape : { reach: 1, shoulder: 1, legs: 1 };
      cv1.width = cw;
      cv1.height = ch;
      twin = Double($('cR'));
      /* the double is shown two pictures late, together with its picture: knowing what comes next, it does
         not jump */
      const LATE = 2,
        pics = Array.from({ length: LATE + 1 }, () => new OffscreenCanvasOr(cw, ch));
      let asset = Shape.apply(body0(), base),
        good = [],
        busy = false,
        calm = 0,
        done = false,
        last = null,
        tilt = [],
        n = 0,
        why = {},
        clock = -1,
        gap = [],
        fps = 0,
        lap = 0;
      twin.body(asset, height);
      const win = [],
        keep = r => {
          const t = Shape.tape(body0(), height, r);
          $('v1').textContent = Math.round(100 * t.span) + ' cm';
          $('v2').textContent = Math.round(100 * t.shoulder) + ' cm';
          $('v3').textContent = Math.round(100 * t.inseam) + ' cm';
        };
      if (edit && edit.shape) keep(base);
      const fresh = live && freshOf(el),
        next = async () => {
          if (live) {
            await fresh();
            return true;
          }
          if (busy) await new Promise(y => setTimeout(y, 30));
          else clock += 1 / 15;
          if (clock < 0) clock = 0;
          if (clock > Math.min(el.duration - 0.05, 40)) return false;
          await frameAt(clock);
          return true;
        };
      /* close-ups on a frozen picture while the double goes on moving */
      const measure = async q => {
        busy = true;
        try {
          sg.drawImage(el, 0, 0, W, H);
          const mineG = good,
            r = await Shape.closer(model.run, still, q);
          if (dead() || mineG !== good) return;
          good.push(r);
          const m = Shape.measure(good, $('ps').value, body0());
          found_ = { ratios: m.ratios, n: good.length };
          asset = Shape.apply(body0(), m.ratios);
          twin.body(asset, height);
          keep(m.ratios);
          [...$('dots').children].forEach((d, i) => d.classList.toggle('on', i < good.length));
          if (good.length >= NEED) {
            done = true;
            $('mok').hidden = false;
            say('C’est mesuré. Bouge et compare avec ton double');
          }
        } finally {
          busy = false;
        }
      };
      while (!dead()) {
        const t0 = performance.now();
        if (!(await next()) || dead()) break;
        /* phone turned: start again in the new format */
        if (live && el.videoWidth && (el.videoWidth !== W || el.videoHeight !== H)) {
          if (busy) continue;
          return mirror(null);
        }
        if (redo) {
          redo = false;
          good = [];
          done = false;
          calm = 0;
          $('mok').hidden = true;
          [...$('dots').children].forEach(d => d.classList.remove('on'));
          say('On recommence : de face, bras écartés');
        }
        const pic = pics[n % pics.length];
        fg.drawImage(el, 0, 0, W, H);
        pic.getContext('2d').drawImage(frz, 0, 0, cw, ch);
        const q = await look(crop);
        if (dead()) break;
        n++;
        if (!q || q.u > 0.06) {
          calm = 0;
          last = null;
          win.length = 0;
          if (!done) {
            why.cadre = (why.cadre || 0) + 1;
            if (n % 8 === 0) say(ASK.cadre);
          }
          continue;
        }
        if (n === 3 || (n % 40 === 0 && tilt.length < 5)) {
          const l = levelOf(el, W, H, q.P);
          if (l) tilt.push([l.tilt, l.roll]);
        }
        q.pic = pic;
        win.push(q);
        if (win.length > 12) win.shift();
        if (win.length < 5) {
          g1.drawImage(pic, 0, 0);
          continue;
        }
        const med = i => (tilt.length ? M3.median(tilt.map(x => x[i])) : 0),
          C = { f: F, cx: W / 2, cy: H / 2, R: Scene.camera(med(0), med(1)) },
          rate = Math.max(5, Math.min(30, fps || 15)),
          sol = Solve.solve(
            asset,
            height,
            { P: win.map(x => x.P), J: win.map(x => x.J), U: win.map(x => x.U), partial: false },
            C,
            rate,
          ).result();
        const shown = win[win.length - 1 - LATE];
        twin.pose(sol, { R: C.R, f: F, H }, LATE);
        g1.drawImage(shown.pic, 0, 0);
        twin.draw(cw, ch, overlay);
        /* how far the double is from the picture */
        {
          const k = sol.kp[sol.kp.length - 1 - LATE],
            E = [5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16].map(j => {
              const c = M3.app(C.R, k[j]),
                o = shown.P[Solve.KP[j]];
              return (
                (Math.hypot((F * c[0]) / c[2] + W / 2 - o[0], (F * c[1]) / c[2] + H / 2 - o[1]) * c[2]) / F
              );
            });
          gap.push(M3.median(E));
          if (gap.length > 15) gap.shift();
          if (n % 5 === 0) $('v4').textContent = Math.round(100 * M3.median(gap)) + ' cm';
        }
        if (!overlay) {
          g1.lineWidth = 4;
          g1.lineCap = 'round';
          for (const [a, b, c] of LIMBS) {
            g1.strokeStyle = ['#40e0ff', '#ff9628', '#fff'][c];
            g1.beginPath();
            g1.moveTo((shown.P[a][0] * cw) / W, (shown.P[a][1] * cw) / W);
            g1.lineTo((shown.P[b][0] * cw) / W, (shown.P[b][1] * cw) / W);
            g1.stroke();
          }
        }
        if (!done && !busy) {
          const w = Shape.ready(q, W, H),
            moved = last
              ? Math.max(
                  ...[7, 8, 20, 21].map(i => Math.hypot(q.P[i][0] - last.P[i][0], q.P[i][1] - last.P[i][1])),
                ) / Math.max(W, H)
              : 1;
          if (w) {
            calm = 0;
            why[w] = (why[w] || 0) + 1;
            if (why[w] % 6 === 3) say(ASK[w]);
          } else if (moved > 0.02) {
            calm = 0;
            say('Ne bouge plus');
          } else if (++calm >= 2) {
            say('Ne bouge plus', good.length === 0);
            measure(q);
          }
        }
        last = q;
        const dt = performance.now() - t0;
        lap = lap ? 0.9 * lap + 0.1 * dt : dt;
        fps = 1000 / lap;
      }
      if (!dead()) {
        while (busy) await new Promise(y => setTimeout(y, 50));
        if (good.length >= 3) {
          $('mok').hidden = false;
          say('Vidéo terminée. Compare, puis garde ces mesures');
        } else if (edit && edit.shape) say('Vidéo terminée');
        else {
          const w = Object.entries(why).sort((a, b) => b[1] - a[1])[0];
          form2();
          fail(
            'Je n’ai pas assez d’images pour mesurer : ' +
              (w ? WHY[w[0]] : 'je ne trouve personne') +
              '. Recommence, ou saisis tes mesures au mètre ruban.',
          );
        }
      }
      if (!live) while (!dead()) await new Promise(y => setTimeout(y, 200));
    } catch (e) {
      if (!dead()) {
        console.error(e);
        form2();
        fail(/[àéè’]| ne /.test(e.message) ? e.message : 'La vérification s’est arrêtée : ' + e.message);
      }
    } finally {
      if (stream) stream.getTracks().forEach(t => t.stop());
      if (lock) lock.release();
      if (twin) {
        twin.dispose();
        const c = $('cR'),
          d = c.cloneNode();
        c.replaceWith(d);
      }
    }
  }
  const WHY = {
    cadre: 'on ne te voit pas en entier, des pieds aux mains',
    face: 'tu n’es pas bien face à la caméra',
    debout: 'tes jambes ne sont pas tendues',
    bras: 'tes bras ne sont pas tendus et écartés du corps',
  };
  const form2 = () => {
    const k = ['nm', 'pc', 'ps'].map(i => $(i).value);
    show('prof');
    $('f0').hidden = true;
    $('f1').hidden = false;
    ['nm', 'pc', 'ps'].forEach((i, j) => {
      $(i).value = k[j];
    });
  };
  let leave = () => home();

  let GESTES = null;
  fetch('combat/coups.json')
    .then(r => (r.ok ? r.json() : null))
    .then(w => (GESTES = w))
    .catch(() => {});
  /* real glove sounds for the punches seen in a free session: fetched now, decoded once the sound is open */
  const RAW = [];
  let taps = null;
  VU.FILES.forEach(n =>
    fetch('combat/' + n + '.mp3')
      .then(r => (r.ok ? r.arrayBuffer() : null))
      .then(b => b && RAW.push(b))
      .catch(() => {}),
  );
  const tap = () => {
    if (!taps && snd.ready()) {
      taps = [];
      RAW.forEach(b =>
        snd
          .clip(b.slice(0))
          .then(x => taps.push(x))
          .catch(() => {}),
      );
    }
    if (taps && taps.length)
      snd.play('tick', taps[Math.floor(Math.random() * taps.length)], VU.LOUD, VU.RATE);
  };
  /* ---- session with the coach: lib/lecture/eye.js watches, lib/coach/session.js decides, lib/coach/voice.js speaks ---- */
  const snd = Sounds(),
    voice = Coach(snd, Voice(), 'voice/coach'),
    CF = ['csty', 'clev', 'cside', 'crd', 'cwk', 'crs', 'cdod', 'cfoc', 'cstr'],
    WATCHES = {
      all: 'Garde, appuis et coups, une correction à la fois.',
      pro: 'Le premier round reprend ta dernière séance. Ensuite, chaque round travaille le défaut le plus fréquent.',
      guard:
        'Rien d’autre que les mains et les coudes. Le round attend que ta garde soit bonne, 45 s au plus.',
      feet: 'Écart des pieds, poids, genoux. Le reste est noté, pas dit.',
      punch: 'Bras, coude, retour, hanche. Le reste est noté, pas dit.',
    },
    MODE = {
      guide: 'Le coach annonce les coups, vérifie que tu les fais et corrige ta garde et tes appuis.',
      libre: 'Tu travailles comme tu veux. Le coach surveille et ne parle que pour corriger.',
      style: '',
    },
    /* what a lesson decides by itself */
    OWN = ['csty', 'clev', 'crd', 'cwk', 'crs', 'cdod', 'cfoc'];
  let cmode = 'guide';
  /* ---- learning a style: lib/coach/lecons.js ---- */
  const LEARN = Lecons.styles()[0];
  let lec = 0;
  const lessons = () => store.get('lecons', {});
  function showLessons() {
    const q = Lecons.at(lessons(), LEARN),
      L = Lecons.list(LEARN);
    lec = Math.min(lec, q.open);
    $('clec').replaceChildren(
      ...L.map((x, i) => {
        const b = document.createElement('button'),
          won = q.won.includes(i);
        b.type = 'button';
        b.className = won ? 'won' : '';
        b.disabled = i > q.open;
        b.setAttribute('aria-pressed', i === lec);
        for (const [k, t] of [
          ['i', won ? '✓' : String(i + 1)],
          ['b', x.name],
          ['span', x.say],
          ['span', (won ? 'Réussie. ' : '') + 'Objectif : ' + x.goal + '.'],
        ]) {
          const e = document.createElement(k);
          e.textContent = t;
          b.append(e);
        }
        b.onclick = () => {
          lec = i;
          showLessons();
        };
        return b;
      }),
    );
    put('cgo', 'Commencer la leçon ' + (lec + 1));
  }
  const openLesson = i => {
    lec = i;
    coachForm('style');
  };
  /* the lesson under the title of the report */
  function told(i, r) {
    const q = Lecons.judge(LEARN, i, r),
      last = i === Lecons.list(LEARN).length - 1,
      pass = ok => {
        store.set('lecons', Lecons.after(lessons(), LEARN, i, ok));
        openLesson(Math.min(i + 1, Lecons.list(LEARN).length - 1));
      };
    if (q.ok) store.set('lecons', Lecons.after(lessons(), LEARN, i, true));
    $('blec').className = q.ok ? 'good' : '';
    put('blt', `Leçon ${i + 1} ${q.title}`);
    put('blx', q.text);
    put('bln', q.ok && !last ? 'Leçon suivante' : 'Refaire la leçon');
    $('bln').onclick = () => openLesson(q.ok && !last ? i + 1 : i);
    $('bls').hidden = !!q.ok || last;
    $('bls').onclick = () => pass(false);
    voice.say(q.say);
  }
  Eye.NOSE = Solve.KP[0];
  const setMode = m => {
    cmode = m;
    document
      .querySelectorAll('#cmode button')
      .forEach(b => b.setAttribute('aria-pressed', b.dataset.m === m));
    const learn = m === 'style';
    $('cmt').textContent = learn
      ? `Style ${Session.STYLES[LEARN].name}. ${Session.STYLES[LEARN].say}`
      : MODE[m];
    for (const k of OWN) $(k).closest('label').hidden = learn;
    $('cstt').hidden = $('cft').hidden = learn;
    $('clec').hidden = !learn;
    $('cblind').hidden = m !== 'guide';
    if (m === 'libre') $('cdod').parentElement.hidden = true;
    if (learn) {
      $('csti').hidden = $('cgar').hidden = true;
      showLessons();
    } else {
      put('cgo', 'Commencer');
      showStyle();
    }
  };
  document.querySelectorAll('#cmode button').forEach(b => {
    b.onclick = () => {
      if (b.dataset.m === 'style') lec = Lecons.at(lessons(), LEARN).open;
      setMode(b.dataset.m);
    };
  });
  /* the styles of the coach: from the settings, a new one fills the menu by itself */
  for (const [k, s] of Object.entries(Session.STYLES)) $('csty').append(new Option(s.name, k));
  const showStyle = () => {
    const s = Session.STYLES[$('csty').value] || Session.STYLES.classique;
    $('cstt').textContent = s.say;
    $('csti').hidden = !s.garde;
    if (s.garde) {
      $('csti').src = 'img/' + s.garde.image;
      $('csti').alt = s.garde.say;
    }
    showFocus();
  };
  const showFocus = () => {
    $('cft').textContent = WATCHES[$('cfoc').value];
    /* these pictures are the classic guard: not for a style that has its own */
    $('cgar').hidden = $('cfoc').value !== 'guard' || !$('csti').hidden;
  };
  $('csty').onchange = showStyle;
  $('cfoc').onchange = showFocus;
  $('clev').onchange = () => {
    voice.pace(+$('clev').value > 1);
    voice.load();
  };
  function coachForm(mode) {
    const p = store.get('coach', {
      csty: 'classique',
      clev: '1',
      cside: 'auto',
      crd: '3',
      cwk: '60',
      crs: '30',
      cfoc: 'all',
      cstr: '2',
      mode: 'guide',
    });
    for (const k of CF) if (p[k]) $(k).value = p[k];
    if (!p.cfoc) $('cfoc').value = 'all';
    if (!p.cstr) $('cstr').value = '2';
    if (!Session.STYLES[$('csty').value]) $('csty').value = 'classique';
    setMode(MODE[mode] === undefined ? p.mode || 'guide' : mode);
    $('clev').onchange();
    $('cno').hidden = true;
    const H = past().slice(-5).reverse(),
      b = $('chist');
    b.replaceChildren();
    if (H.length) {
      const h = document.createElement('h3');
      h.textContent = 'Dernières séances';
      b.append(
        h,
        table(
          ['Date', 'Coups', 'Garde haute'],
          H.map(q => [
            new Date(q.at).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' }),
            (q.about ? '≈ ' : '') + q.punches,
            q.guard === null ? '–' : q.guard + ' %',
          ]),
        ),
      );
    }
    show('coa');
  }
  const table = (h, L) => {
    const t = document.createElement('table'),
      row = (a, k) => {
        const r = document.createElement('tr');
        a.forEach(x => {
          const c = document.createElement(k);
          c.textContent = x;
          r.append(c);
        });
        return r;
      };
    t.append(row(h, 'th'), ...L.map(a => row(a, 'td')));
    return t;
  };
  $('ck').checked = store.read('garder-seance') === '1';
  $('ck').onchange = () => store.write('garder-seance', $('ck').checked ? '1' : '0');
  $('cb').onclick = () => {
    lec = Lecons.at(lessons(), LEARN).open;
    coachForm();
  };
  $('cback').onclick = () => {
    run_++;
    voice.stop();
    home();
  };
  $('ctest').onclick = async () => {
    voice.unlock();
    snd.unlock();
    voice.on = snd.on = true;
    snd.play('bell');
    const ok = await Promise.race([
      Promise.all([voice.load(), new Promise(y => setTimeout(y, 900))]).then(r => r[0]),
      new Promise(y => setTimeout(() => y(false), 6000)),
    ]);
    voice.say('Remonte la droite ! Allez, on travaille !');
    $('cno').hidden = ok || 'speechSynthesis' in window;
    $('cno').textContent = 'Ce navigateur ne sait pas parler : les consignes s’afficheront en grand.';
  };
  $('cgo').onclick = () => {
    if (cmode === 'style' && Lecons.list(LEARN)[lec].ring) location.href = 'combat.html?lecon=' + LEARN;
    else lesson(true);
  };
  $('cblind').onclick = () => lesson(false);
  $('bh').onclick = home;
  $('bag1').onclick = () => coachForm();
  /* aim of the last session that left something to work on */
  const lastAim = () => {
      const q = past().slice(-1)[0],
        f = q && q.faults && q.faults[0];
      return f && f[1] > 1 ? Session.groupOf(f[0]) : null;
    },
    GUARD = new Image();
  async function lesson(eyes) {
    voice.unlock();
    snd.unlock();
    voice.on = snd.on = true;
    const keep = { mode: cmode };
    for (const k of CF) keep[k] = $(k).value;
    store.set('coach', keep);
    const learn = cmode === 'style' ? lec : null,
      plan = {
        ...(learn === null
          ? {
              mode: cmode,
              level: +$('clev').value,
              rounds: +$('crd').value,
              work: +$('cwk').value,
              rest: +$('crs').value,
              focus: $('cfoc').value,
              style: $('csty').value,
              first: lastAim(),
              known: past().length > 4,
              dodge: $('cdod').value === '1',
            }
          : Lecons.plan(LEARN, learn)),
        eyes,
        strict: +$('cstr').value,
        side: $('cside').value === 'auto' ? null : $('cside').value,
      };
    if (plan.dodge) DEMO.load();
    if (plan.mode === 'guide' && plan.level === 1 && !plan.known) BLOW.load();
    const own = (Session.STYLES[plan.style] || {}).garde;
    GUARD.src = 'img/' + (own ? own.image : 'garde.webp');
    voice.pace(plan.level > 1);
    const spoken = voice.load(),
      id = ++run_,
      dead = () => id !== run_;
    let stream = null,
      lock = null,
      timer = null,
      lost = () => {};
    leave = coachForm;
    const el = document.createElement('video'),
      open_cam = async () => {
        if (stream) stream.getTracks().forEach(t => t.stop());
        const s = await askCamera(facing);
        if (dead()) {
          s.getTracks().forEach(t => t.stop());
          throw Error('fini');
        }
        stream = s;
        s.getVideoTracks()[0].onended = () => {
          if (stream === s && !dead()) lost();
        };
        el.srcObject = stream;
        await el.play();
      };
    try {
      let look = null,
        W = 0,
        H = 0,
        model = null,
        crop = null;
      const c = $('sc'),
        g1 = c.getContext('2d');
      if (eyes) {
        el.muted = true;
        el.playsInline = true;
        el.setAttribute('playsinline', '');
        try {
          if (!navigator.mediaDevices) throw Object.assign(Error(), { name: 'NotAllowedError' });
          await open_cam();
        } catch (e) {
          if (dead()) return;
          show('coa');
          $('cno').textContent =
            e.name === 'NotFoundError'
              ? 'Aucune caméra trouvée. La voix seule marche quand même.'
              : 'La caméra en direct est bloquée ici. Ouvre cette page dans Safari, ou choisis « Sans caméra » : le coach annonce les coups mais ne peut rien vérifier.';
          $('cno').hidden = false;
          return;
        }
        show('wait');
        $('enough').hidden = true;
        $('live').width = 1;
        model = await loadModel(dead, true);
        if (dead()) return;
      }
      await Promise.race([spoken, new Promise(y => setTimeout(y, 6000))]);
      if (dead()) return;
      lock = awake();
      const p = athlete(),
        eye = Eye({ height: (p ? p.cm : +$('cm').value || 175) / 100 }),
        /* the network of gestures sees the punches leave, the eye measures them. Taught on the light
           reading only; without its weights the eye works alone */
        seer = () => (GESTES && model.light ? Joueur(GESTES) : null),
        abs = () => performance.now() / 1000,
        book =
          eyes && $('ck').checked
            ? Carnet({
                kind: 'seance',
                app: VERSION.n,
                mode: plan.mode,
                level: plan.level,
                style: plan.style,
                lesson: learn,
                screen: [innerWidth, innerHeight, devicePixelRatio],
                cores: model.cores,
              })
            : null,
        note = (k, d) => book && book.note(abs(), k, d),
        S = Session(
          plan,
          {
            busy: () => voice.busy(),
            say(x, o) {
              note('dit', x);
              voice.say(x, o);
            },
          },
          k => snd.play(k),
        );
      show('ses');
      document.body.style.overflow = 'hidden';
      let t0 = performance.now(),
        paused = null,
        hits = [],
        vu = null,
        sees = null,
        seenAt = -9,
        fps = 0,
        lap = 0,
        view = null,
        tilt = [],
        n = 0,
        at = 0 /* instant of the picture being read */,
        pic = new OffscreenCanvasOr(2, 2),
        body = null,
        film = null,
        light = null,
        readAt = 0,
        seat = null,
        told_ = { phase: '', order: '', mark: 0 };
      let model_ = null;
      /* the figure starts from where the boxer stood when the order came */
      const show_ = q => {
          const a = view && view.guide;
          if (!a) {
            model_ = null;
            return;
          }
          if (!model_ || model_.key !== a.key) model_ = { key: a.key, t: clock(), P: q ? q.P : STAND };
          ghost(g1, model_.P, q ? c.width / W : 1, a, clock() - model_.t, q && q.P[24], view.lead);
        },
        aim = Aim(),
        level = () => {
          const md = i => (tilt.length ? M3.median(tilt.map(x => x[i])) : 0);
          return Scene.camera(md(0), md(1));
        };
      const clock = () => (performance.now() - t0) / 1000;
      const setup = () => {
        W = el.videoWidth;
        H = el.videoHeight;
        const k = 640 / Math.max(W, H);
        c.width = Math.round(W * k);
        c.height = Math.round(H * k);
        c.classList.toggle('flip', facing === 'user');
        pic = new OffscreenCanvasOr(W, H);
        {
          const f = (30 / 43.27) * Math.hypot(W, H);
          crop = cropper(W, H, pic, model.light);
          look = model.light
            ? Light.Tracker(model.run, Light.Lift(model.depth), W, H, f, () => at, level)
            : Track.Tracker(model.run, W, H, f, false);
        }
        eye.reset();
        sees = seer();
        tilt = [];
        n = 0;
      };
      c.hidden = !eyes;
      /* another camera would cut the film */
      $('sfl').hidden = !eyes || !!book;
      if (eyes) setup();
      $('sver').hidden = true;
      $('sver').dataset.id = '';
      $('sord').replaceChildren();
      $('sord').dataset.k = '';
      $('sbox').className = '';
      $('sbox').dataset.eyes = eyes ? 1 : 0;
      $('sbox').dataset.phase = '';
      const feet = Feet();
      $('spa').textContent = 'Pause';
      $('svo').setAttribute('aria-pressed', 'true');
      g1.clearRect(0, 0, c.width, c.height);
      const pause = v => {
        if (v === (paused !== null)) return;
        if (v) {
          paused = performance.now();
          voice.stop();
        } else {
          t0 += performance.now() - paused;
          paused = null;
          eye.reset();
          sees = seer();
          hits = [];
        }
        $('spa').textContent = v ? 'Reprendre' : 'Pause';
        $('stop1').classList.toggle('off', v);
        if (v) {
          $('sord').textContent = 'Pause';
          $('sord').dataset.k = 'pause';
          $('sver').hidden = true;
          $('sbox').className = '';
          $('snote').textContent = '';
          feet.hide();
        }
      };
      lost = () => {
        pause(true);
        $('snote').textContent = 'La caméra s’est arrêtée. Touche Reprendre.';
        $('snote').className = 'bad';
      };
      $('spa').onclick = async () => {
        if (paused === null) return pause(true);
        if (turning) return;
        snd.unlock();
        if (eyes) {
          turning = true;
          try {
            if (!stream || stream.getVideoTracks()[0].readyState !== 'live') {
              await open_cam();
              setup();
            } else await el.play();
          } catch (e) {
            turning = false;
            if (!dead()) lost();
            return;
          }
          turning = false;
        }
        if (!dead()) pause(false);
      };
      $('svo').onclick = () => {
        voice.on = snd.on = !voice.on;
        if (!voice.on) voice.stop();
        $('svo').setAttribute('aria-pressed', voice.on);
      };
      $('sen').onclick = () => finish();
      document.onvisibilitychange = () => {
        if (document.hidden && !dead()) pause(true);
      };
      let turning = false;
      $('sfl').onclick = async () => {
        if (turning) return;
        turning = true;
        const old = facing;
        facing = facing === 'user' ? 'environment' : 'user';
        try {
          await open_cam();
          setup();
        } catch (e) {
          facing = old;
          if (dead()) return;
          try {
            await open_cam();
            setup();
          } catch (e2) {
            if (!dead()) lost();
          }
        }
        turning = false;
      };
      let ended = false;
      const finish = () => {
        if (ended || dead()) return;
        ended = true;
        const r = S.report();
        note('bilan', r);
        $('bkeep').hidden = !book || !book.size;
        if (!$('bkeep').hidden) hand(film, book);
        run_++;
        if (S.phase !== 'end') voice.stop();
        result(r, eyes, fps, model, learn);
      };
      /* the coach has its own beat: it goes on when a picture is late */
      const mmss = x => {
        const q = Math.ceil(x);
        return Math.floor(q / 60) + ':' + String(q % 60).padStart(2, '0');
      };
      timer = setInterval(() => {
        if (dead() || paused !== null) return;
        const t = clock(),
          s = eyes && t - seenAt < 0.8 ? eye.state() : null;
        if (s && n > 25) {
          Object.assign(s, { tilt: seat && seat.tilt, dark: seat && seat.dark });
          s.slow = fps < 9;
          s.rough = fps < 12;
        }
        const fresh_ = hits.splice(0);
        view = S.tick(t, fresh_, s);
        if (book) {
          for (const p of fresh_) note('coup', { t: p.t + t0 / 1000, hand: p.hand, kind: p.kind });
          if (view.phase !== told_.phase) {
            /* « fight »: the word the tools look for, the first time he works (releve.js) */
            if (view.phase === 'round' && view.round === 1) note('fight');
            note((told_.phase = view.phase), view.round);
          }
          if (view.order !== told_.order) note('consigne', (told_.order = view.order));
          if (view.mark && view.mark.id !== told_.mark) {
            told_.mark = view.mark.id;
            note('verdict', { ok: view.mark.ok, text: view.mark.text });
          }
        }
        /* free session: a small sound and its name tell that a punch was seen */
        if (plan.mode === 'libre' && view.phase === 'round')
          for (const p of fresh_) {
            vu = { t, hand: p.hand, kind: p.kind };
            if (VU.LOUD) tap();
          }
        if (vu && t - vu.t > VU.SHOW) vu = null;
        put('svu', vu ? NAME_[vu.kind] + (vu.hand === (view.lead || 'L') ? ' avant' : ' arrière') : '');
        body = s;
        $('sbox').dataset.phase = view.phase;
        put(
          'srd',
          view.phase === 'rest'
            ? 'Repos'
            : view.phase === 'round' || view.phase === 'ready'
              ? (view.aim ? '' : 'Round ') +
                `${view.round}/${view.rounds}` +
                (view.aim ? ' · ' + Session.AIM[view.aim].replace(/^l(a|es) /, '') : '')
              : '',
        );
        put('stm', view.left === null ? '' : mmss(view.left));
        put(
          'sct',
          eyes && view.phase === 'round' ? `${view.punches} coup${view.punches > 1 ? 's' : ''}` : '',
        );
        const all = view.phase === 'rest' ? plan.rest : plan.work,
          part = view.left === null ? 0 : Math.ceil(view.left) / all;
        if ($('sleft').dataset.p !== String(part)) {
          $('sleft').dataset.p = part;
          $('sleft').style.transform = `scaleX(${Math.min(1, part)})`;
        }
        $('stm').className = view.phase === 'round' && view.left < 10 ? 'last' : '';
        board(view, eyes);
        /* a series with a dodge: the tiles go down, the head stays in sight */
        const low = view.parts.some(p => p.side) || !!view.guide;
        $('sbox').dataset.guide = low ? 1 : 0;
        if (!eyes) {
          c.hidden = !view.guide;
          if (view.guide) {
            c.width = 360;
            c.height = 640;
            c.classList.add('flip');
            show_(null);
          }
        }
        aim.see(view, t);
        const short = view.bad && view.note ? SHORT_(view.note) : view.note;
        put('snote', short);
        $('snote').className = (view.bad ? 'bad' : '') + (short.length > 26 ? ' long' : '');
        if (eyes && !low && (view.phase === 'guard' || view.phase === 'round'))
          feet.set(s, view, c.classList.contains('flip'));
        else feet.hide();
        if (view.phase === 'end' && !voice.busy()) finish();
      }, 80);
      if (!eyes) {
        while (!dead()) await new Promise(y => setTimeout(y, 200));
        return;
      }
      const fresh = freshOf(el);
      while (!dead()) {
        const a = performance.now();
        await fresh();
        if (dead()) break;
        if (paused !== null || turning) {
          await new Promise(y => setTimeout(y, 60));
          continue;
        }
        if (el.videoWidth !== W || el.videoHeight !== H) setup();
        if (view && view.phase === 'rest') {
          /* nothing at stake: the phone keeps cool for the next round */
          const rest = 1000 / REGLAGES.cadrage.PACE - (performance.now() - readAt);
          if (rest > 0) await new Promise(y => setTimeout(y, rest));
          if (dead()) break;
          if (paused !== null || turning) continue;
        }
        readAt = performance.now();
        const t = (at = clock());
        /* one frozen picture for the reading, the drawing and the instant */
        pic.getContext('2d').drawImage(el, 0, 0, W, H);
        const q = await look(crop);
        if (dead()) break;
        if (paused !== null || turning) continue;
        n++;
        if (view && view.phase === 'place' && n % 10 === 1) light = lightOf(pic);
        seat = q ? Cadrage(q.P, W, H, light) : null;
        if (book) {
          book.read(t + t0 / 1000, clock() - t, q && { ...q, R: level() }, W, H, !!seat && !seat.feet);
          /* on an iPhone the start of the film stops the pictures for 2 to 4 s: before the work */
          if (!film && n > 5) film = Film(stream) || { from: null, stop: async () => null };
        }
        const k = c.width / W;
        g1.drawImage(pic, 0, 0, c.width, c.height);
        if (q && q.u <= 0.06) {
          if (n === 2 || (n % 60 === 0 && tilt.length < 5)) {
            const l = levelOf(pic, W, H, q.P);
            if (l) tilt.push([l.tilt, l.roll]);
          }
          if (!q.wait) {
            const tq = t - (q.lag || 0),
              R = level();
            if (sees) sees.push(tq, { ...q, size: [W, H] }, R);
            hits.push(...eye.push(tq, q, R, W, H, sees ? sees.punches() : null));
            seenAt = t;
          }
          bones(g1, q, k, aim.k, view ? view.lead : 'L', body ? body.load : null, vu && vu.hand);
          show_(q);
        }
        /* the guard to copy, in a corner */
        if (view && view.phase === 'guard' && GUARD.complete && GUARD.naturalWidth) {
          const w = 0.36 * c.width,
            h = w * 1.05;
          g1.fillStyle = 'rgba(0,0,0,.72)';
          g1.fillRect(0, 0, w, h);
          /* drawn for a boxer whose left hand is in front: turned over for the others */
          const turn = own && view.lead === 'R';
          g1.save();
          if (turn) g1.transform(-1, 0, 0, 1, w, 0);
          g1.drawImage(GUARD, 0, 0, 300, 315, 0, 0, w, h);
          g1.restore();
        }
        const dt = performance.now() - a;
        lap = lap ? 0.93 * lap + 0.07 * dt : dt;
        fps = 1000 / lap;
      }
    } catch (e) {
      if (!dead()) {
        console.error(e);
        run_++;
        coachForm();
        fail('La séance s’est arrêtée : ' + e.message);
      }
    } finally {
      clearInterval(timer);
      document.body.style.overflow = '';
      document.onvisibilitychange = null;
      if (stream) stream.getTracks().forEach(t => t.stop());
      if (lock) lock.release();
    }
  }
  /* ---- filming to teach the network: lib/coach/tournage.js asks for the moves, the phone films and notes the
     instant of each. Nothing leaves the phone unless the boxer shares the file himself ---- */
  $('crec').onclick = () => film();
  async function film() {
    voice.unlock();
    snd.unlock();
    voice.on = snd.on = true;
    voice.pace(false);
    voice.load();
    DEMO.load();
    const id = ++run_,
      dead = () => id !== run_,
      el = $('rv'),
      c = $('rg'),
      x = c.getContext('2d');
    let stream = null,
      lock = null,
      timer = null,
      rec = null,
      kept = false,
      wrong = '',
      stop = () => {};
    leave = coachForm;
    const say = t => put('rt', t),
      btn = (...on) => {
        for (const b of ['rgo', 'rgo2', 'rcam', 'rsend', 'ragain']) $(b).hidden = !on.includes(b);
      },
      clear = () => x.clearRect(0, 0, c.width, c.height);
    const open_cam = async () => {
      if (stream) stream.getTracks().forEach(t => t.stop());
      const s = await askCamera(facing, { rate: 60 });
      if (dead()) {
        s.getTracks().forEach(t => t.stop());
        return;
      }
      stream = s;
      el.srcObject = s;
      $('rbox').classList.toggle('flip', facing === 'user');
      await el.play();
    };
    const end = () => {
        stop();
        clearInterval(timer);
        voice.stop();
        if (stream) stream.getTracks().forEach(t => t.stop());
        if (lock) lock.release();
        el.srcObject = null;
        document.onvisibilitychange = null;
        document.body.style.overflow = '';
      },
      quit = () => {
        run_++;
        end();
        coachForm();
      };
    try {
      if (!navigator.mediaDevices || !window.MediaRecorder) throw Error();
      await open_cam();
    } catch (e) {
      if (!dead()) {
        run_++;
        end();
        show('coa');
        $('cno').textContent = 'La caméra ou l’enregistrement est bloqué ici. Ouvre cette page dans Safari.';
        $('cno').hidden = false;
      }
      return;
    }
    if (dead()) return;
    show('rec');
    document.body.style.overflow = 'hidden';
    lock = awake();
    const ready = () => {
      clear();
      put('rn', '');
      say(
        kept
          ? 'Garde d’abord la vidéo : le prochain film la remplace.'
          : 'Pose le téléphone à 3 m, pieds visibles. Deux films : les coups, puis les esquives.',
      );
      btn('rgo', 'rgo2', 'rcam', kept && 'rsend');
    };
    ready();
    $('rend').onclick = quit;
    let turning = false;
    $('rcam').onclick = async () => {
      if (turning) return;
      turning = true;
      const old = facing;
      facing = facing === 'user' ? 'environment' : 'user';
      try {
        await open_cam();
      } catch (e) {
        facing = old;
        try {
          await open_cam();
        } catch (e2) {
          quit();
        }
      }
      turning = false;
    };
    $('ragain').onclick = async () => {
      try {
        if (stream.getVideoTracks()[0].readyState !== 'live') await open_cam();
        ready();
      } catch (e) {
        quit();
      }
    };
    $('rgo').onclick = () => shoot('coups');
    $('rgo2').onclick = () => shoot('esquives');
    const shoot = part => {
      if (turning || rec) return;
      snd.unlock();
      const type = ['video/mp4', 'video/webm'].find(t => MediaRecorder.isTypeSupported(t)),
        bits = [];
      wrong = '';
      try {
        rec = new MediaRecorder(stream, { ...(type ? { mimeType: type } : {}), videoBitsPerSecond: 4e6 });
      } catch (e) {
        say('Ce téléphone ne sait pas enregistrer ici.');
        return;
      }
      const r = rec,
        S = Shoot(voice, k => snd.play(k), part),
        track = stream.getVideoTracks()[0],
        set = track.getSettings();
      let t0 = null,
        g = null;
      btn();
      say('…');
      r.ondataavailable = e => {
        if (e.data.size) bits.push(e.data);
      };
      r.onstart = () => {
        t0 = performance.now();
      };
      r.onerror = () => {
        wrong = 'L’enregistrement s’est arrêté.';
        stop();
      };
      track.onended = () => {
        wrong = 'La caméra s’est arrêtée.';
        stop();
      };
      stop = () => {
        clearInterval(timer);
        if (r.state !== 'inactive') r.stop();
      };
      document.onvisibilitychange = () => {
        if (document.hidden) {
          wrong = 'Interrompu : la page est passée en arrière-plan.';
          voice.stop();
          stop();
        }
      };
      r.onstop = () => {
        rec = null;
        stop = () => {};
        document.onvisibilitychange = null;
        track.onended = null;
        if (dead()) return;
        clear();
        put('rn', '');
        if (!S.marks.length) {
          say(wrong || 'Rien n’a été filmé.');
          return btn('ragain');
        }
        const kind = (r.mimeType || type || 'video/mp4').split(';')[0],
          name = fileName('boxe_' + part),
          p = athlete(),
          film_ = new Blob(bits, { type: kind }),
          F = [
            new File([film_], name + (/webm/.test(kind) ? '.webm' : '.mp4'), { type: kind }),
            new File(
              [
                JSON.stringify({
                  app: VERSION.n,
                  part,
                  w: set.width,
                  h: set.height,
                  fps: set.frameRate,
                  cm: p ? p.cm : null,
                  span: p ? Math.round(Profil.tape(BODY[p.sex], p.cm, p.shape).span) : null,
                  marks: S.marks.map(m => ({ ...m, t: +m.t.toFixed(3) })),
                }),
              ],
              name + '.txt',
              { type: 'text/plain' },
            ),
          ];
        say(
          `${wrong ? wrong + ' ' : ''}Vidéo prête (${Math.max(1, Math.round(film_.size / 1e6))} Mo), avec sa liste de gestes. Garde les deux fichiers. Rien n’est envoyé sans toi.`,
        );
        kept = true;
        btn('rsend', 'ragain');
        $('rsend').onclick = () => keepFiles(F);
      };
      r.start(1000);
      timer = setInterval(() => {
        if (dead() || t0 === null) return;
        const v = S.tick((performance.now() - t0) / 1000);
        say(v.text);
        put('rn', v.left === null ? '' : String(v.left));
        clear();
        if (v.guide) {
          const T = performance.now(),
            k = v.guide.kind + v.guide.side;
          if (!g || g.k !== k) g = { k, T };
          ghost(x, STAND, 1, { ...v.guide, hot: false }, (T - g.T) / 1000, null, 'L');
        } else g = null;
        if (v.done) stop();
      }, 60);
    };
  }
  /* the film of the session, to be taken from the report */
  async function hand(film, book) {
    const b = $('bks');
    b.hidden = true;
    put('bkt', 'Préparation de l’enregistrement…');
    const { files, text } = await packed('boxe_seance', film, book);
    put('bkt', text + ' Garde-les avant de quitter cette page.');
    b.hidden = false;
    b.onclick = async () => {
      if (await keepFiles(files)) put('bkt', 'Enregistrement remis à ton téléphone.');
    };
  }
  function result(r, eyes, fps, model, learn = null) {
    show('bil');
    $('blec').hidden = learn === null;
    put('bt', learn === null ? 'Bilan de la séance' : 'Bilan de la leçon');
    put('bag1', learn === null ? 'Refaire une séance' : 'Toutes les leçons');
    $('bag1').classList.toggle('go', learn === null);
    if (learn !== null) told(learn, r);
    const m = Math.floor(r.time / 60),
      s = Math.round(r.time % 60),
      box = (v, t) => {
        const d = document.createElement('div'),
          b = document.createElement('b'),
          l = document.createElement('span');
        b.textContent = v;
        l.textContent = t;
        d.append(b, l);
        return d;
      };
    $('bk').replaceChildren(
      box(m + ':' + String(s).padStart(2, '0'), 'de travail'),
      ...(eyes
        ? [
            box((r.about ? '≈ ' : '') + r.punches, 'coups vus'),
            box(r.guard === null ? '–' : r.guard + ' %', 'garde haute'),
          ]
        : [box(r.asked, 'annonces')]),
    );
    const card = (t, d, good) => {
        const o = document.createElement('div'),
          b = document.createElement('b'),
          l = document.createElement('span');
        o.className = 'ob' + (good ? ' good' : '');
        b.textContent = t;
        l.className = 'n';
        l.textContent = d;
        o.append(b, l);
        return o;
      },
      cap = x => x[0].toUpperCase() + x.slice(1);
    /* where the correction is, on a small body seen as in a mirror: left on the left */
    const SPOT = {
        slip: [[40, 14]],
        under: [
          [29, 90],
          [51, 90],
        ],
        guard_L: [[20, 38]],
        guard_R: [[60, 38]],
        drop_L: [[20, 38]],
        drop_R: [[60, 38]],
        elbow_L: [[14, 56]],
        elbow_R: [[66, 56]],
        flat: [
          [14, 56],
          [66, 56],
        ],
        shell: [[40, 54]],
        narrow: [
          [26, 112],
          [54, 112],
        ],
        wide: [
          [26, 112],
          [54, 112],
        ],
        load: [
          [26, 112],
          [54, 112],
        ],
        weight: [
          [26, 112],
          [54, 112],
        ],
        knees: [
          [29, 90],
          [51, 90],
        ],
        hip: [[40, 68]],
      },
      fig = k =>
        `<svg viewBox="0 0 80 120" aria-hidden="true" fill="none" stroke-linecap="round" stroke-linejoin="round"><g stroke="#eef2f7" stroke-width="6"><circle cx="40" cy="14" r="8"/><path d="M26 32H54L49 66H31ZM26 32L14 56L24 40M54 32L66 56L56 40M33 66L29 90L26 112M47 66L51 90L54 112"/></g><g stroke="#ffe03c" stroke-width="5">${(
          SPOT[k] || [
            [24, 40],
            [56, 40],
          ]
        )
          .map(c => `<circle cx="${c[0]}" cy="${c[1]}" r="11"/>`)
          .join('')}</g></svg>`;
    const todo = (f, i) => {
      const o = card(cap(f.tip), `Dit ${f.count} fois pendant la séance`),
        t = document.createElement('span');
      o.classList.add('fig');
      t.className = 'n k';
      t.textContent = i ? 'Ensuite' : 'À travailler en premier';
      o.prepend(t);
      o.insertAdjacentHTML('afterbegin', fig(f.k));
      return o;
    };
    const judged = r.asked - r.skip,
      good =
        !eyes || r.time <= 20
          ? null
          : judged > 4 && r.done / judged >= 0.8
            ? 'Tes séries passent bien'
            : r.guard !== null && r.guard >= 85
              ? 'Ta garde est bien tenue'
              : null;
    $('bf').replaceChildren(
      ...(!eyes
        ? []
        : [
            ...(good ? [card(good, 'Ton point fort aujourd’hui', true)] : []),
            ...(r.faults.length
              ? r.faults.slice(0, 3).map(todo)
              : r.time > 20
                ? [card('Rien à signaler', 'Aucune correction pendant la séance.', true)]
                : []),
          ]),
    );
    /* two bars that read without the table: series done, left against right */
    const gauge = (a, b, L) => {
        const o = document.createElement('div'),
          t = document.createElement('p'),
          d = document.createElement('div');
        o.className = 'gau';
        for (const x of [a, b]) {
          const s = document.createElement('span');
          s.textContent = x;
          t.append(s);
        }
        d.append(
          ...L.filter(q => q[0] > 0).map(([n, c, x]) => {
            const i = document.createElement('i');
            i.className = c;
            i.style.flex = n + ' 0 0';
            i.textContent = x;
            return i;
          }),
        );
        o.append(t, d);
        return o;
      },
      both = r.L + r.R;
    $('bd').replaceChildren(
      ...(eyes && judged > 0
        ? [
            gauge('Séries validées', `${r.done} sur ${judged}`, [
              [r.done, 'W', ''],
              [judged - r.done, '', ''],
            ]),
          ]
        : []),
      ...(eyes && r.elbows !== null
        ? [
            gauge('Coudes serrés', r.elbows + ' % du temps', [
              [r.elbows, 'W', ''],
              [100 - r.elbows, '', ''],
            ]),
          ]
        : []),
      ...(eyes && r.attacks > 0
        ? [
            gauge('Esquives vues', `${r.evaded} sur ${r.attacks}`, [
              [r.evaded, 'W', ''],
              [r.attacks - r.evaded, '', ''],
            ]),
          ]
        : []),
      ...(eyes && both > 0
        ? [
            gauge(`Gauche ${r.L}`, `Droite ${r.R}`, [
              [r.L, 'L', r.L / both > 0.15 ? Math.round((100 * r.L) / both) + ' %' : ''],
              [r.R, 'R', r.R / both > 0.15 ? 100 - Math.round((100 * r.L) / both) + ' %' : ''],
            ]),
          ]
        : []),
    );
    $('br').replaceChildren(
      eyes
        ? table(
            ['Round', 'Gauche', 'Droite', ...(r.asked ? ['Annonces'] : []), 'Garde'],
            r.rounds.map(q => [
              q.n,
              q.L,
              q.R,
              ...(r.asked ? [`${q.done}/${q.asked - q.skip}`] : []),
              q.guard === null ? '–' : q.guard + ' %',
            ]),
          )
        : table(
            ['Round', 'Annonces'],
            r.rounds.map(q => [q.n, q.asked]),
          ),
    );
    $('bn').textContent = !eyes
      ? 'Sans caméra, rien n’est vérifié.'
      : fps < 12
        ? `Ton téléphone a suivi ${fps.toFixed(0)} images par seconde : des coups rapides ont pu m’échapper.`
        : 'Quelques coups très rapides peuvent m’échapper : compte-les comme un ordre de grandeur.';
    if (eyes && model)
      $('bn').textContent +=
        ` Mesuré : ${fps.toFixed(0)} images par seconde (${chip(model)}, ${Math.round(model.ms)} ms par lecture, version ${VERSION.n}).`;
    if (eyes && r.skip)
      $('bn').textContent +=
        ` ${r.skip} annonce${r.skip > 1 ? 's' : ''} non jugée${r.skip > 1 ? 's' : ''}, faute d’images : elles ne comptent pas comme ratées.`;
    if (eyes && r.attacks)
      $('bn').textContent +=
        ' Esquives : je vois si ta tête bouge du bon côté, pas si le coup t’aurait touché.';
    /* a lesson is not a session: what it asks is not what he does by himself */
    if (eyes && r.time > 20 && learn === null)
      store.set(
        'sessions',
        [
          ...past(),
          {
            at: Date.now(),
            punches: r.punches,
            about: r.about,
            fps: Math.round(fps),
            guard: r.guard,
            time: Math.round(r.time),
            faults: r.faults.map(f => [f.k, f.count]),
          },
        ].slice(-60),
      );
  }

  /* ---- passage, then the four points of the bag ---- */
  const SETS = {
    bag: {
      P: { hook: [0.5, 0.08], top: [0.5, 0.2], bottom: [0.5, 0.6], edge: [0.58, 0.4] },
      NAME: { hook: 'attache', top: 'haut', bottom: 'bas', edge: 'bord' },
      title: 'Place les points sur le sac',
      help: 'Glisse les 4 points : l’attache au plafond, le haut et le bas du sac au milieu, et un bord.',
    },
    ball: {
      P: { center: [0.5, 0.5], edge: [0.6, 0.5], pole: [0.5, 0.8] },
      NAME: { center: 'centre', edge: 'bord', pole: 'tige' },
      title: 'Place les points sur la boule',
      help: 'Glisse les 3 points : le centre du rond de la boule, son bord, et la tige le plus bas possible.',
    },
  };
  let P = SETS.bag.P,
    NAME = SETS.bag.NAME;
  const kind = () => $('ex').value;
  for (const i of ['cam', 'pick'])
    $(i).onchange = e => {
      const f = e.target.files[0];
      if (f) open_(f);
      e.target.value = '';
    };
  function open_(f) {
    file = f;
    leave = () => home();
    viewerTab = 'co';
    if (url) URL.revokeObjectURL(url);
    url = URL.createObjectURL(f);
    step = 1;
    halt();
    found = null;
    missed = byHand = false;
    $('ex').value = store.get('ex', '') === 'run' ? 'run' : 'auto';
    $('hd').parentElement.hidden = kind() === 'run';
    $('seen').hidden = true;
    show('setup');
    panel();
    cv.width = 720;
    cv.height = 960;
    v.onloadedmetadata = () => {
      const k = 1080 / Math.max(v.videoWidth, v.videoHeight);
      cv.width = v.videoWidth * k;
      cv.height = v.videoHeight * k;
      $('t0').max = Math.max(0, v.duration - 1).toFixed(1);
      $('t0').value = 0;
      v.play()
        .then(() => v.pause())
        .catch(() => {})
        .finally(seek);
    };
    v.onerror = () => {
      if (!$('setup').hidden) {
        show('home');
        fail('Cette vidéo ne peut pas être lue ici.');
      }
    };
    v.src = url;
    v.load();
    Model.finder()
      .then(() => Model.ahead())
      .catch(() => {});
  }
  let found = null,
    missed = false;
  const seek = () => {
    v.currentTime = Math.min(+$('t0').value + 0.001, v.duration || 0);
    $('tt').textContent = `Début à ${fr(+$('t0').value)} s sur ${fr(v.duration || 0)} s`;
  };
  v.addEventListener('seeked', () => {
    if (!$('setup').hidden) draw();
  });
  $('t0').oninput = seek;
  function panel() {
    $('s1').hidden = step !== 1;
    $('s2').hidden = step !== 2;
    const S = SETS[kind()] || SETS.bag;
    $('st1').textContent =
      step === 1 ? 'Choisis le passage' : found === kind() ? 'Vérifie les points' : S.title;
    $('sh').textContent =
      step === 2 && found === kind()
        ? (found === 'ball' ? 'Boule trouvée. ' : 'Sac trouvé. ') +
          (S.late
            ? found === 'ball'
              ? 'Elle est floue sur cette image, mais je la suis à partir d’images plus nettes : tu peux lancer. '
              : 'Il était caché sur cette image : replace bien les points. '
            : '') +
          'Corrige les points au doigt si besoin. ' +
          S.help
        : step === 2 && missed
          ? (kind() === 'ball'
              ? 'Je n’ai pas trouvé la boule toute seule. '
              : 'Je n’ai pas trouvé le sac tout seul. ') + S.help
          : step === 1 && kind() === 'run'
            ? 'Corps entier, pieds compris, de profil ou de dos. La caméra peut bouger, sur tapis ou dehors. Prends 8 s ou plus.'
            : step === 1
              ? 'La première image doit te montrer, en garde (et le sac ou la boule au repos, si tu en as un).'
              : S.help;
  }
  const half = () => {
    const W = cv.width,
      H = cv.height,
      [a, b, e] = ['top', 'bottom', 'edge'].map(k => [P[k][0] * W, P[k][1] * H]);
    return (
      Math.abs((b[0] - a[0]) * (e[1] - a[1]) - (b[1] - a[1]) * (e[0] - a[0])) /
      (Math.hypot(b[0] - a[0], b[1] - a[1]) || 1)
    );
  };
  function draw() {
    const W = cv.width,
      H = cv.height;
    g.drawImage(v, 0, 0, W, H);
    if (step !== 2) return;
    if (kind() === 'ball') {
      const q = k => [P[k][0] * W, P[k][1] * H],
        [x, y] = q('center'),
        e = q('edge');
      g.lineWidth = 5;
      g.strokeStyle = '#40e0ff';
      g.fillStyle = 'rgba(64,224,255,.16)';
      g.beginPath();
      g.arc(x, y, Math.hypot(e[0] - x, e[1] - y), 0, 7);
      g.fill();
      g.stroke();
      g.setLineDash([12, 10]);
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(...q('pole'));
      g.stroke();
      g.setLineDash([]);
      return dots();
    }
    const p = k => [P[k][0] * W, P[k][1] * H],
      [tx, ty] = p('top'),
      [bx, by] = p('bottom'),
      L = Math.hypot(bx - tx, by - ty) || 1,
      n = [(by - ty) / L, -(bx - tx) / L],
      w = half();
    g.lineWidth = 5;
    g.strokeStyle = '#40e0ff';
    g.fillStyle = 'rgba(64,224,255,.16)';
    g.beginPath();
    g.moveTo(tx + n[0] * w, ty + n[1] * w);
    g.lineTo(bx + n[0] * w, by + n[1] * w);
    g.lineTo(bx - n[0] * w, by - n[1] * w);
    g.lineTo(tx - n[0] * w, ty - n[1] * w);
    g.closePath();
    g.fill();
    g.stroke();
    g.setLineDash([12, 10]);
    g.beginPath();
    g.moveTo(...p('hook'));
    g.lineTo(tx, ty);
    g.stroke();
    g.setLineDash([]);
    dots();
  }
  function dots() {
    const W = cv.width,
      H = cv.height,
      p = k => [P[k][0] * W, P[k][1] * H];
    for (const k in P) {
      const [x, y] = p(k);
      g.beginPath();
      g.arc(x, y, grab === k ? 12 : 24, 0, 7);
      g.fillStyle = k === 'edge' ? '#ff9628' : '#40e0ff';
      g.globalAlpha = 0.85;
      g.fill();
      g.globalAlpha = 1;
      g.lineWidth = 4;
      g.strokeStyle = '#fff';
      g.stroke();
      g.font = '700 30px system-ui';
      g.lineWidth = 7;
      g.strokeStyle = '#0a0d13';
      g.strokeText(NAME[k], x + 32, y + 10);
      g.fillStyle = '#fff';
      g.fillText(NAME[k], x + 32, y + 10);
    }
    if (grab) {
      const [x, y] = p(grab),
        R = 150,
        cx = x < W / 2 ? W - R - 14 : R + 14,
        cy = R + 14,
        q = v.videoWidth / W;
      g.save();
      g.beginPath();
      g.arc(cx, cy, R, 0, 7);
      g.clip();
      g.fillStyle = '#000';
      g.fill();
      g.drawImage(
        v,
        (x - R / 3) * q,
        (y - R / 3) * q,
        ((2 * R) / 3) * q,
        ((2 * R) / 3) * q,
        cx - R,
        cy - R,
        2 * R,
        2 * R,
      );
      g.strokeStyle = '#ff9628';
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(cx - 24, cy);
      g.lineTo(cx + 24, cy);
      g.moveTo(cx, cy - 24);
      g.lineTo(cx, cy + 24);
      g.stroke();
      g.restore();
      g.beginPath();
      g.arc(cx, cy, R, 0, 7);
      g.strokeStyle = '#fff';
      g.lineWidth = 5;
      g.stroke();
    }
  }
  let off = [0, 0];
  const at = e => {
    const r = cv.getBoundingClientRect();
    return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height];
  };
  cv.onpointerdown = e => {
    if (step !== 2) return;
    const q = at(e),
      a = cv.height / cv.width;
    let b = 0.16;
    for (const k in P) {
      const d = Math.hypot(P[k][0] - q[0], (P[k][1] - q[1]) * a);
      if (d < b) {
        b = d;
        grab = k;
      }
    }
    if (!grab) return;
    cv.setPointerCapture(e.pointerId);
    off = [P[grab][0] - q[0], P[grab][1] - q[1]];
    draw();
  };
  cv.onpointermove = e => {
    if (!grab) return;
    looks_ = null;
    const q = at(e);
    P[grab] = [q[0] + off[0], q[1] + off[1]].map(x => Math.max(0, Math.min(1, x)));
    draw();
  };
  cv.onpointerup = cv.onpointercancel = () => {
    grab = null;
    if (step === 2) draw();
  };
  /* looks for the bag or the ball at the start of the passage and puts the points on it. Three pictures,
     two must agree: a blurred fist can look like a ball, but not twice */
  let looks_ = null;
  const mo = p =>
    `${Math.floor(100 * p.part)} % (${Math.round(p.got / 1e6)} sur ${Math.round(p.total / 1e6)} Mo)`;
  async function spot() {
    const me = ++run_,
      W = v.videoWidth,
      H = v.videoHeight,
      b = $('next'),
      t0 = +$('t0').value,
      seen = {},
      stop = Symbol();
    b.disabled = true;
    $('skip').hidden = false;
    looks_ = null;
    let r = null;
    const label = () => {
        const p = Model.progress('w', 'd');
        b.textContent = p.part < 1 ? 'Téléchargement ' + mo(p) : 'Préparation…';
      },
      tick = setInterval(label, 300);
    label();
    const look = async n => {
      if (seen[n] !== undefined) return seen[n];
      await frameAt(Math.min(t0 + (n + 0.5) / 30, v.duration - 0.05));
      if (me !== run_) throw stop;
      b.textContent = `Je cherche… image ${Object.keys(seen).length + 1}`;
      const [d, p] = await Model.find(Target.input(v, W, H, OffscreenCanvasOr));
      if (me !== run_) throw stop;
      const q = Target.read(d, p, W, H);
      return (seen[n] = q && { ...q, t: n });
    };
    try {
      await Model.finder();
      clearInterval(tick);
      if (me !== run_) throw stop;
      const L = [];
      for (const n of [0, 12, 27]) {
        L.push(await look(n));
        if (
          L.length === 2 &&
          ((!L[0] && !L[1] && kind() !== 'ball') || (L[0] && L[1] && L[0].kind === L[1].kind))
        )
          break;
      }
      for (const q of ['bag', 'ball']) {
        const M_ = L.filter(x => x && x.kind === q);
        if (M_.length > 1) {
          r = L[0] && L[0].kind === q ? L[0] : M_[0];
          r.moved = r !== L[0];
        }
      }
      /* a ball swings: more looks along the passage give its foot, its clearest picture and places to go
         through. Further looks when the first ones are not enough */
      if (r ? r.kind === 'ball' : kind() === 'ball') {
        const len_ = Math.min(+$('dur').value, v.duration - t0),
          G = [],
          AT = [0, 12, 27, 50, 80, 110, 140];
        /* up to the end of the passage: where the ball was not looked for, the tracking can lose it */
        for (let n = 180, d = Math.max(40, Math.ceil((30 * len_ - 140) / 24)); n < 30 * len_; n += d)
          AT.push(n);
        for (const n of AT) {
          if (n / 30 > len_ - 0.1) break;
          const q = await look(n);
          if (q && q.kind === 'ball') G.push(q);
        }
        looks_ = Target.settle(G);
        if (looks_) {
          looks_.key = $('t0').value;
          if (!r) {
            const [x, y] = looks_.center;
            r = {
              kind: 'ball',
              moved: true,
              points: { center: [x, y], edge: [x + looks_.radius, y], pole: looks_.pole },
            };
          }
        }
      }
      await frameAt(t0 + 0.001);
      if (me !== run_) throw stop;
      draw();
    } catch (e) {
      if (e === stop || me !== run_) return undefined;
      throw e;
    } finally {
      clearInterval(tick);
      if (me === run_) {
        b.disabled = false;
        b.textContent = 'Continuer';
        $('skip').hidden = true;
      }
    }
    if ($('setup').hidden) return undefined;
    if (r)
      for (const k in r.points)
        SETS[r.kind].P[k] = [r.points[k][0] / W, r.points[k][1] / H].map(x => Math.max(0, Math.min(1, x)));
    return r;
  }
  /* stops the search; the points are then placed by hand */
  let byHand = false;
  const halt = () => {
    run_++;
    $('next').disabled = false;
    $('next').textContent = 'Continuer';
    $('skip').hidden = true;
  };
  const place = () => {
    P = SETS[kind()].P;
    NAME = SETS[kind()].NAME;
    step = 2;
    panel();
    seek();
    scrollTo(0, 0);
  };
  $('skip').onclick = () => {
    halt();
    found = null;
    looks_ = null;
    if (kind() !== 'auto') return place();
    byHand = true;
    $('ex').value = 'bag';
    $('seen').textContent = 'Choisis l’exercice, puis Continuer : tu placeras les points à la main.';
    $('seen').hidden = false;
  };
  $('ex').onchange = $('t0').onchange = () => {
    $('seen').hidden = true;
    if (step === 1) panel();
    $('hd').parentElement.hidden = kind() === 'run';
  };
  $('next').onclick = async () => {
    const cm = +$('cm').value;
    if (!(cm >= 120 && cm <= 220)) {
      fail('Indique ta taille en centimètres : elle fixe l’échelle de la 3D.');
      return;
    }
    store.set('cm', cm);
    store.set('sex', $('sex').value);
    store.set('ex', kind());
    $('err').hidden = true;
    if (kind() === 'shadow' || kind() === 'run') return compute();
    if (byHand) {
      byHand = false;
      found = null;
      looks_ = null;
      return place();
    }
    const auto = kind() === 'auto',
      tell = t => {
        $('seen').textContent = t;
        $('seen').hidden = false;
      };
    let r = null;
    found = null;
    missed = false;
    try {
      r = await spot();
      if (r === undefined) return;
    } catch (e) {
      console.warn(e);
      if (auto) {
        $('ex').value = 'bag';
        byHand = true;
        return tell(
          'La recherche automatique n’a pas marché. ' +
            (/téléchargement/.test(e.message) ? e.message + ' ' : '') +
            'Choisis l’exercice, puis Continuer : tu placeras les points à la main.',
        );
      }
    }
    if (r && (auto || r.kind === kind())) {
      $('ex').value = r.kind;
      found = r.kind;
      if (r.moved) SETS[r.kind].late = true;
      else SETS[r.kind].late = false;
    } else if (auto) {
      $('ex').value = 'shadow';
      return tell(
        'Je ne vois ni sac ni boule au début de ce passage. « Dans le vide » est choisi : change-le si je me trompe, puis Continuer.',
      );
    }
    missed = !found;
    P = SETS[kind()].P;
    NAME = SETS[kind()].NAME;
    step = 2;
    panel();
    draw();
    scrollTo(0, 0);
  };
  $('back').onclick = () => {
    if (step === 2) {
      step = 1;
      panel();
      draw();
    } else {
      halt();
      home();
    }
  };
  $('send').onclick = () => {
    if (kind() === 'ball') {
      const r =
        Math.hypot((P.edge[0] - P.center[0]) * cv.width, (P.edge[1] - P.center[1]) * cv.height) /
        Math.max(cv.width, cv.height);
      if (P.pole[1] <= P.center[1]) return fail('Le point de la tige doit être sous la boule.');
      if (r < 0.012) return fail('Écarte le point « bord » : le cercle doit entourer la boule.');
      return compute();
    }
    if (P.bottom[1] - P.top[1] < 0.05) return fail('Le bas du sac doit être sous le haut.');
    compute();
  };
  $('cancel').onclick = () => {
    run_++;
    leave();
  };
  $('again').onclick = () => {
    close3d();
    home();
  };

  /* ---- the calculation ---- */
  const left = s => (s < 90 ? Math.ceil(s) + ' s' : Math.round(s / 60) + ' min');
  let enough = false;
  $('enough').onclick = () => {
    enough = true;
    $('enough').hidden = true;
  };
  const prog = (a, p, t) => {
    $('ws').textContent = a;
    $('bar').firstChild.style.width = Math.round(100 * p) + '%';
    $('wt').textContent = t || '';
  };
  const until = (el, ev, ms) =>
    new Promise(r => {
      const f = () => {
          clearTimeout(k);
          el.removeEventListener(ev, f);
          r();
        },
        k = setTimeout(f, ms);
      el.addEventListener(ev, f);
    });
  async function frameAt(t) {
    if (Math.abs(v.currentTime - t) < 1e-4 && v.readyState >= 2) return;
    const w = until(v, 'seeked', 3000),
      s = v.requestVideoFrameCallback
        ? new Promise(r => {
            v.requestVideoFrameCallback(r);
          })
        : null;
    v.currentTime = t;
    await w;
    if (s) await Promise.race([s, new Promise(r => setTimeout(r, 60))]);
  }
  /* the sound of the passage: gives the instant of the impacts, and is played again on the 3D */
  let track = null,
    mute = false;
  async function sounds(start, dur) {
    track = null;
    const r = await Sound.read(file, start, dur);
    mute = !r;
    if (!r) return [];
    track = r;
    return Boxing.onsets(r.x, r.sr);
  }
  const LIMBS = [
    [16, 18, 0],
    [18, 20, 0],
    [17, 19, 1],
    [19, 21, 1],
    [1, 4, 0],
    [4, 7, 0],
    [2, 5, 1],
    [5, 8, 1],
    [16, 17, 2],
    [1, 2, 2],
    [1, 16, 2],
    [2, 17, 2],
  ];
  async function loadModel(dead, live) {
    const say = () => {
        if (dead()) return;
        const p = live ? Model.progress('w', 'l', 'z') : Model.progress('w', 'n');
        p.part < 1
          ? prog(
              'Téléchargement du modèle 3D',
              p.part,
              mo(p) + '. Ensuite il reste sur le téléphone, s’il l’accepte.',
            )
          : prog('Préparation du modèle 3D', 1, 'Quelques secondes.');
      },
      tk = setInterval(say, 300);
    say();
    try {
      if (live)
        try {
          return await Model.light();
        } catch (e) {
          console.warn('réseau léger', e);
          live = false;
        }
      return await Model.load();
    } finally {
      clearInterval(tk);
    }
  }
  async function compute() {
    const me = ++run_,
      dead = () => me !== run_,
      tick0 = performance.now(),
      start = +$('t0').value,
      dur = Math.min(+$('dur').value, v.duration - start),
      fps = 30,
      T = Math.max(2, Math.floor(dur * fps)),
      W = v.videoWidth,
      H = v.videoHeight,
      f = (30 / 43.27) * Math.hypot(W, H),
      running = kind() === 'run',
      shadow = running || kind() === 'shadow',
      isBall = kind() === 'ball';
    close3d();
    show('wait');
    enough = false;
    $('enough').hidden = true;
    $('live').width = 1;
    prog('Chargement du modèle', 0, '');
    const lock = awake();
    try {
      const model = await loadModel(dead);
      if (dead()) return;
      prog('Écoute des impacts', 0);
      const on = await sounds(start, dur).then(o => (shadow ? [] : o));
      if (dead()) return;
      /* small grey copy for the camera shake, tilt and bag; 256 x 256 crop for the network */
      const k = 640 / Math.max(W, H),
        sw = Math.round(W * k),
        sh = Math.round(H * k),
        sc = new OffscreenCanvasOr(sw, sh),
        sg = sc.getContext('2d', { willReadFrequently: true }),
        c5 = new OffscreenCanvasOr(512, 512),
        g5 = c5.getContext('2d'),
        c2 = new OffscreenCanvasOr(256, 256),
        g2 = c2.getContext('2d', { willReadFrequently: true }),
        lv = $('live'),
        lg = lv.getContext('2d');
      g5.imageSmoothingQuality = g2.imageSmoothingQuality = sg.imageSmoothingQuality = 'high';
      lv.width = sw;
      lv.height = sh;
      const grey = () => {
        sg.drawImage(v, 0, 0, sw, sh);
        const d = sg.getImageData(0, 0, sw, sh).data,
          o = new Uint8Array(sw * sh);
        for (let i = 0; i < o.length; i++)
          o[i] = (d[4 * i] * 77 + d[4 * i + 1] * 150 + d[4 * i + 2] * 29) >> 8;
        return { w: sw, h: sh, d: o, rgb: d };
      };
      const crop = (x, y, s) => {
        g5.fillStyle = '#000';
        g5.fillRect(0, 0, 512, 512);
        const q = 512 / s,
          a = Math.max(0, x - s / 2),
          b = Math.max(0, y - s / 2),
          a2 = Math.min(W, x + s / 2),
          b2 = Math.min(H, y + s / 2);
        g5.drawImage(
          v,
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
        for (let i = 0; i < 65536; i++) {
          o[i] = d[4 * i] / 255;
          o[65536 + i] = d[4 * i + 1] / 255;
          o[131072 + i] = d[4 * i + 2] / 255;
        }
        return o;
      };
      const track = Track.Tracker(model.run, W, H, f, true, running),
        near = (Q, r) => {
          const p = Q.map(a => [a[0] * k, a[1] * k]);
          let m = 0;
          for (const a of p) m = Math.max(m, a[1]);
          const h = (m - Math.min(...p.map(a => a[1]))) * r;
          return (x, y) => {
            for (const [a, b] of LIMBS) {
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
      const hw = isBall || shadow ? 0 : (half() * W) / cv.width,
        N = isBall
          ? {
              ball: true,
              center: [P.center[0] * W, P.center[1] * H],
              pole: [P.pole[0] * W, P.pole[1] * H],
              radius: Math.hypot((P.edge[0] - P.center[0]) * W, (P.edge[1] - P.center[1]) * H),
            }
          : null,
        B =
          shadow || isBall
            ? null
            : {
                hook: [P.hook[0] * W, P.hook[1] * H],
                top: [P.top[0] * W, P.top[1] * H],
                bottom: [P.bottom[0] * W, P.bottom[1] * H],
                width: 2 * hw,
              },
        obs = [],
        none = [], // images without anybody
        swing = [],
        tint = [];
      let shake = null,
        level = null,
        lost = 0,
        away = 0,
        cut = '',
        tb = null;
      let last = [0, 0, 0];
      const follow = im => {
        const c = Math.cos(last[2]),
          q = Math.sin(last[2]);
        tb.step(im, p => {
          const X = p[0] - (W * k) / 2,
            Y = p[1] - (H * k) / 2;
          return [c * X - q * Y + (W * k) / 2 + last[0] * k, q * X + c * Y + (H * k) / 2 + last[1] * k];
        });
      };
      const K = isBall && looks_ && looks_.key === $('t0').value && looks_.model < T ? looks_ : null;
      let model0 = null;
      if (K) {
        await frameAt(start + (K.model + 0.5) / fps);
        if (dead()) return;
        model0 = grey();
        N.radius = K.radius;
      }
      for (let t = 0; t < T; t++) {
        if (enough) {
          cut = `Calcul arrêté à ta demande après ${fr(t / fps)} s de vidéo. `;
          break;
        }
        if (t === 60 && T > 150) $('enough').hidden = false;
        await frameAt(start + (t + 0.5) / fps);
        if (dead()) return;
        const im = grey(),
          r = await track(crop);
        if (dead()) return;
        if (!r || r.u > 0.09) {
          lost++;
          away++;
          if (!obs.length)
            throw Error(
              'Je ne trouve personne sur la première image. Choisis un passage où tu es visible en entier.',
            );
          none[obs.length] = true;
          obs.push(obs[obs.length - 1]);
          swing.push(swing[swing.length - 1]);
          if (tb) follow(im);
          if (away >= 45 && obs.length - away >= 60) break;
          /* gone for good is not lost now and then: that end is cut off below */
          if (lost - away > Math.min(T, Math.max(60, obs.length)) / 4)
            throw Error(
              'Je te perds trop souvent sur ce passage. Essaie avec le corps entier et plus de lumière.',
            );
          continue;
        }
        away = 0;
        const body = near(r.P, 0.075);
        if (!shake) {
          const wide = near(r.P, 0.16),
            b = N
              ? [N.center[0] - 4 * N.radius, N.center[1] - 1.5 * N.radius, N.center[0] + 4 * N.radius, H].map(
                  q => q * k,
                )
              : B &&
                [
                  B.top[0] - 1.6 * B.width,
                  B.hook[1] - 0.02 * H,
                  B.top[0] + 1.6 * B.width,
                  B.bottom[1] + 0.05 * H,
                ].map(q => q * k);
          level = Scene.level(im, f * k, wide);
          shake = Track.Shake(
            im,
            (x, y) => wide(x, y) || (b && x > b[0] && x < b[2] && y > b[1] && y < b[3]),
          );
        }
        const s = running ? [0, 0, 0] : shake(im),
          S = [s[0] / k, s[1] / k, s[2]];
        obs.push(Track.steady(r, S, W, H, f));
        if (N) {
          if (!tb) {
            const good = level && level.support > 0.08,
              cam = {
                f: f * k,
                cx: sw / 2,
                cy: sh / 2,
                R: Scene.camera(good ? level.tilt : 0, good ? level.roll : 0),
              };
            tb = model0
              ? Scene.Ball(model0, {
                  cam,
                  center: K.center.map(q => q * k),
                  radius: K.radius * k,
                  looks: K.looks.map(q => ({ ...q, center: q.center.map(x => x * k), radius: q.radius * k })),
                })
              : Scene.Ball(im, {
                  cam,
                  center: N.center.map(q => q * k),
                  radius: N.radius * k,
                  pole: N.pole.map(q => q * k),
                });
          }
          last = S;
          follow(im);
        }
        if (B) {
          const mv = p => {
            const X = p[0] - W / 2,
              Y = p[1] - H / 2,
              c = Math.cos(S[2]),
              q = Math.sin(S[2]);
            return [(c * X - q * Y + W / 2 + S[0]) * k, (q * X + c * Y + H / 2 + S[1]) * k];
          };
          swing.push(
            Scene.swing(
              im,
              { hook: mv(B.hook), top: mv(B.top), bottom: mv(B.bottom), width: B.width * k },
              body,
            ) -
              S[2] * -1,
          );
        }
        if (t % 12 === 0)
          tint.push(
            colours(
              im,
              r.P.map(p => [p[0] * k, p[1] * k]),
            ),
          );
        if (t % 3 === 0) {
          lg.drawImage(sc, 0, 0);
          lg.lineWidth = 4;
          lg.lineCap = 'round';
          for (const [a, b, c] of LIMBS) {
            lg.strokeStyle = ['#40e0ff', '#ff9628', '#fff'][c];
            lg.beginPath();
            lg.moveTo(r.P[a][0] * k, r.P[a][1] * k);
            lg.lineTo(r.P[b][0] * k, r.P[b][1] * k);
            lg.stroke();
          }
          if (tb) {
            const q = tb.now();
            lg.strokeStyle = '#ff4fd8';
            lg.beginPath();
            lg.arc(...q.center, q.radius, 0, 7);
            lg.stroke();
          }
          const e = (performance.now() - tick1()) / 1000;
          prog(
            'Reconstruction du corps',
            (t + 1) / T,
            `Image ${t + 1} sur ${T} · encore ${left((e / (t + 1)) * (T - t - 1))}`,
          );
        }
      }
      $('enough').hidden = true;
      const kept = Presence.keep(obs, none, W, H, fps),
        n = kept.n;
      if (n < Math.min(fps, T))
        throw Error('Tu sors trop vite de l’image. Choisis un passage où tu restes visible.');
      if (n < obs.length) cut = `Tu sors de l’image après ${fr(n / fps)} s : le résultat s’arrête là. `;
      obs.splice(0, obs.length, ...kept.obs);
      swing.length = Math.min(swing.length, n);
      lost = kept.out.filter(Boolean).length;
      prog('Mannequin et conseils', 1);
      await new Promise(r => setTimeout(r, 30));
      if (B) {
        const m = M3.median(swing),
          c = swing.map(a => (Math.abs(a - m) > 0.26 ? m : a));
        B.swing = M3.smooth(
          c.map(a => [a]),
          c.map(() => 1),
          1.3,
        ).map(a => a[0]);
      }
      if (N) {
        const e = tb.end();
        N.track = {
          X: e.X.slice(0, n),
          px: e.px.slice(0, n).map(p => p.map(q => q / k)),
          size: e.size.slice(0, n).map(q => q / k),
          seen: e.seen.slice(0, n),
          p: e.p.slice(0, n),
          q: e.q.slice(0, n),
          kick: e.kick.map(a => a.slice(0, n)),
          rest: e.rest,
          period: e.period,
          F: e.F,
          L: e.L,
        };
      }
      const ok = level && level.support > 0.08;
      input = {
        run: running,
        W,
        H,
        f,
        fps,
        start,
        height: +$('cm').value / 100,
        sex: $('sex').value,
        bare: $('hd').value === 'auto' ? kind() !== 'bag' : $('hd').value === 'bare',
        shape: athlete() ? athlete().shape : null,
        obs,
        tilt: ok ? level.tilt : 0,
        roll: ok ? level.roll : 0,
        bag: N || B,
        onsets: on.filter(x => x < n / fps),
        impacts: null,
        look: look(tint),
        cut,
      };
      if (running) {
        input.look.shoes = input.look.socks;
        input.look.socks = '#e8e8e4';
      }
      input.info = {
        ms: Math.round(performance.now() - tick0),
        ep: model.ep,
        net: Math.round(model.ms),
        lost,
        level: ok,
        on: on.length,
        mute,
      };
      finish();
    } catch (e) {
      if (!dead()) {
        show('home');
        console.error(e);
        fail(/[àéèêç]| te | ne /.test(e.message) ? e.message : 'Le calcul s’est arrêté : ' + e.message);
      }
    } finally {
      if (lock) lock.release();
    }
    function tick1() {
      return compute.t1 && compute.me === me
        ? compute.t1
        : ((compute.me = me), (compute.t1 = performance.now()));
    }
  }
  /* clothing colours, read on the picture */
  function colours(im, p) {
    const L = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t],
      mid = (a, b) => L(p[a], p[b], 0.5),
      px = q => {
        const x = Math.round(q[0]),
          y = Math.round(q[1]),
          o = [[], [], []];
        for (let j = -2; j <= 2; j++)
          for (let i = -2; i <= 2; i++) {
            if (x + i < 0 || y + j < 0 || x + i >= im.w || y + j >= im.h) continue;
            const n = 4 * ((y + j) * im.w + x + i);
            for (let c = 0; c < 3; c++) o[c].push(im.rgb[n + c]);
          }
        return o[0].length ? o.map(M3.median) : null;
      };
    const s = mid(16, 17),
      h = mid(1, 2);
    return {
      top: px(L(s, h, 0.45)),
      shorts: px(L(p[1], p[4], 0.3)),
      socks: px(L(p[7], p[27], 0.35)),
      skin: px(L(p[4], p[7], 0.4)),
    };
  }
  function look(L) {
    const base = { top: '#1d1e21', shorts: '#141518', socks: '#17181a', hair: '#33261d', skin: '#c7987b' },
      hex = a => '#' + a.map(x => Math.round(x).toString(16).padStart(2, '0')).join('');
    for (const k of ['top', 'shorts', 'socks', 'skin']) {
      const A = L.map(o => o[k]).filter(Boolean);
      if (A.length < 3) continue;
      const c = [0, 1, 2].map(i => M3.median(A.map(a => a[i])));
      if (k === 'skin' && !(c[0] > c[1] && c[1] > c[2] * 0.95 && c[0] - c[2] > 18 && c[0] > 70)) continue;
      base[k] = hex(c);
    }
    return base;
  }

  /* ---- result ---- */
  function close3d() {
    if (view) {
      view.dispose();
      view = null;
    }
    $('again').before($('fix'), $('hits'));
    $('viewer').innerHTML = '';
    v.pause();
  }
  function finish(frame) {
    out = (input.run ? Run : Pipeline).run(input);
    close3d();
    show('res');
    const i = input.info;
    out.D.onframe = sync;
    out.D.oncue = cue;
    out.D.late = late;
    out.D.sound = track;
    const note = [
      `Calculé sur ce téléphone en ${Math.round(i.ms / 1000)} s (${i.ep === 'webgpu' ? 'puce graphique' : 'processeur'}, ${i.net} ms par image).`,
      'Une seule caméra : la profondeur est estimée.',
      !i.level && 'Inclinaison du téléphone non trouvée : elle est supposée nulle.',
      i.lost && i.lost + ' image(s) sans personne.',
      input.bag &&
        !i.on &&
        (i.mute ? 'Le son de la vidéo n’a pas pu être lu' : 'Aucun impact entendu') +
          ' : coups repérés par le mouvement seul.',
      input.cut,
      !out.legs && 'Jambes hors champ : leur position est devinée, aucun conseil n’est donné dessus.',
      input.bag && 'Le poing est posé à plat sur la cible : l’angle réel du poignet n’est pas mesuré.',
      input.bag &&
        !input.bag.ball &&
        'Sac : son balancement suit la loi du pendule. Vers la caméra ou à l’opposé, il est déduit de la direction des coups.',
      input.bag &&
        input.bag.ball &&
        'Punching-ball : seuls les coups qui touchent la boule sont comptés. Son mouvement vers la caméra est estimé d’après sa taille à l’image.',
      'Les coups « à vérifier » sont probables, pas certains.',
    ].filter(Boolean);
    const runNote = [
      'Tout est mesuré par rapport au corps : la caméra peut bouger, tapis ou extérieur.',
      'Verticale déduite de l’équilibre du corps au-dessus de ses appuis : buste et bassin sont justes à 3° près environ.',
      'Vitesse calculée d’après ta taille et le recul du pied au sol : compare-la à celle du tapis.',
      'Pose du pied : angle entre la semelle et le sol au contact. Talon au-delà de 8°, avant du pied en dessous de −1,6°, à plat entre les deux.',
      'Temps au sol et en l’air : tirés du cycle moyen de chaque pied, à 20 ms près environ. Hauteur du saut : chute libre pendant ce temps.',
      'Taille : celle sans chaussures. La semelle, comptée à 3 cm, s’ajoute sous le pied.',
      'Vitesse instantanée : médiane de cinq pas, lissée sur une demi-seconde.',
      out.o && out.o.hidden && out.o.hidden + ' appui(s) avec le pied hors de l’image : ni pose ni vitesse.',
      'Les seuils des conseils sont des repères courants chez les coureurs, pas un avis médical.',
    ];
    if (input.run)
      note.splice(
        2,
        note.length,
        ...runNote.filter(Boolean),
        ...(input.info.lost ? [input.info.lost + ' image(s) sans personne.'] : []),
        ...(input.cut ? [input.cut] : []),
      );
    $('fix').hidden = !!input.run;
    view = startViewer(out.D, note);
    $('fixslot').append($('fix'), $('hits'));
    pip();
    $('hits').hidden = true;
    if (frame) view.goto(frame);
    else sync(20, false, 1);
  }
  /* ---- the real video, in the corner of the 3D ----
     A phone needs a moment to jump in a video, and a new jump cancels the one under way: only one at a
     time. The 3D waits for the video at the start, then small gaps are caught up with the speed */
  let real = store.get('video', true),
    want = 0,
    since = 0,
    jumped = 0,
    stuck = 0,
    seenAt = 0,
    refused = false;
  const timeOf = q => Math.min(input.start + (q + 0.5) / input.fps, ($('pip').duration || 1e9) - 0.03),
    hop = (p, t) => {
      jumped = performance.now();
      p.currentTime = t;
    };
  function pip() {
    const w = document.createElement('div'),
      p = document.createElement('video'),
      b = document.createElement('button');
    w.id = 'pw';
    p.id = 'pip';
    b.id = 'px';
    p.muted = true;
    p.playsInline = true;
    p.preload = 'auto';
    p.src = url;
    p.setAttribute('aria-label', 'Vidéo d’origine');
    w.append(p, b);
    $('stage').append(w);
    const set = () => {
      p.hidden = !real;
      b.innerHTML = real ? '<span>×</span>' : '<span>Vidéo</span>';
      b.setAttribute('aria-label', real ? 'Masquer la vidéo réelle' : 'Afficher la vidéo réelle');
      if (!real) p.pause();
    };
    b.onclick = () => {
      real = !real;
      store.set('video', real);
      set();
      if (real) {
        if (p.readyState < 1) p.load();
        refused = false;
        since = performance.now();
        if (view) view.again();
      }
    };
    set();
  }
  /* called in the tap itself: later, a phone may refuse to start a video */
  function cue(q) {
    const p = $('pip');
    if (!p || !real) return;
    refused = false;
    stuck = 0;
    since = performance.now();
    if (p.readyState < 1) {
      p.load();
      return;
    }
    const t = timeOf(q);
    if (Math.abs(p.currentTime - t) > 0.05) hop(p, t);
    const r = p.play();
    if (r)
      r.catch(e => {
        if (e.name === 'NotAllowedError') refused = true;
      });
  }
  /* true while the video is still on its way to the first picture, 1.2 s at most */
  const late = () => {
    const p = $('pip');
    return !!p && real && !refused && p.readyState >= 1 && p.seeking && performance.now() - since < 1200;
  };
  function sync(q, playing, rate) {
    const p = $('pip');
    if (!p || !real || p.readyState < 1) return;
    const t = timeOf(q),
      now = performance.now(),
      gap = t - p.currentTime;
    want = t;
    if (playing && rate >= 0.25 && !refused) {
      if (p.seeking) return;
      if (p.paused) {
        const r = p.play();
        if (r)
          r.catch(e => {
            if (e.name === 'NotAllowedError') refused = true;
          });
      }
      /* the picture does not move although it is asked to play: go picture by picture */
      if (Math.abs(p.currentTime - seenAt) > 1e-4) {
        seenAt = p.currentTime;
        stuck = now;
      } else if (!stuck) stuck = now;
      else if (now - stuck > 1500) {
        refused = true;
        return;
      }
      if (Math.abs(gap) > 0.4 && now - jumped > 900) return hop(p, t + Math.min(0.3, 0.25 * rate));
      p.playbackRate =
        rate * (Math.abs(gap) < 0.04 ? 1 : Math.max(0.75, Math.min(1.3, 1 + (gap / rate) * 1.2)));
    } else {
      if (!p.paused) p.pause();
      if (!p.seeking && Math.abs(gap) > 0.012) {
        hop(p, t);
        if (!playing)
          p.addEventListener(
            'seeked',
            () => {
              if (p.paused && real && Math.abs(p.currentTime - want) > 0.012) hop(p, want);
            },
            { once: true },
          );
      }
    }
  }
  function hit(p) {
    const r = document.createElement('div');
    r.className = 'hit';
    const sel = (o, x, l) => {
        const s = document.createElement('select');
        s.setAttribute('aria-label', l);
        for (const [k, t] of o) s.add(new Option(t, k, false, k === x));
        return s;
      },
      t = document.createElement('input');
    t.type = 'number';
    t.step = '.01';
    t.min = 0;
    t.value = p.t;
    t.setAttribute('aria-label', 'Instant');
    const b = document.createElement('button');
    b.textContent = '×';
    b.setAttribute('aria-label', 'Supprimer ce coup');
    b.onclick = () => r.remove();
    r.append(
      t,
      sel(
        [
          ['L', 'Gauche'],
          ['R', 'Droite'],
        ],
        p.hand,
        'Main',
      ),
      sel(
        [
          ['direct', 'Direct'],
          ['crochet', 'Crochet'],
          ['uppercut', 'Uppercut'],
        ],
        p.kind,
        'Type',
      ),
      b,
    );
    return r;
  }
  $('fix').onclick = () => {
    $('hits').hidden = !$('hits').hidden;
    if (!$('hits').hidden) $('hl').replaceChildren(...out.hits.map(hit));
  };
  $('ha').onclick = () => $('hl').append(hit({ t: '', hand: 'L', kind: 'direct' }));
  $('hs').onclick = () => {
    const max = input.obs.length / input.fps,
      L = [...$('hl').children].map(r => ({
        t: r.children[0].value === '' ? NaN : +r.children[0].value,
        hand: r.children[1].value,
        kind: r.children[2].value,
      }));
    if (L.some(e => !(e.t >= 0 && e.t <= max)))
      return fail(`Chaque instant doit être entre 0 et ${fr(max)} s.`);
    input.impacts = L.sort((a, b) => a.t - b.t);
    finish();
  };
  window.__boxe = {
    get out() {
      return out;
    },
    get input() {
      return input;
    },
  };
  home();
  /* the browser reloads the page when the camera is allowed: back to where we were */
  try {
    const k = JSON.parse(sessionStorage.getItem('boxe-form') || 'null');
    sessionStorage.removeItem('boxe-form');
    if (k) {
      form(profs.find(q => q.name === k[0]) || null);
      ['nm', 'pc', 'ps'].forEach((i, j) => {
        $(i).value = k[j];
      });
      hints();
      $('pmore').open = true;
      $('nocam').textContent = 'Si la caméra vient d’être autorisée, touche encore « Caméra en direct ».';
      $('nocam').hidden = false;
    }
  } catch (e) {}
  /* back from the lesson in the ring */
  if (location.hash === '#lecons') {
    history.replaceState(null, '', location.pathname);
    openLesson(Lecons.at(lessons(), LEARN).open);
  }
}
