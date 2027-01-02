/* The page of the fight: camera -> reader (lecteur.js) -> Joueur -> Combat -> ring.js. Two beats: the
   reading goes as fast as it can, the drawing never waits for it */
{
  const { ecran: SET, sons: LOUD, depart: START, ralenti: SLOWLY } = REGLAGES;
  const { $, put, Store } = Page;
  /* colours of the words of the ring: his punches, what he suffers, what he avoids, an advice */
  const TONES = { mine: '#fff', bad: '#ff8a8a', good: '#7ee2a8', warn: '#ffd27a' };
  const NAMES = [
    ...Array.from({ length: 6 }, (_, i) => 'bloc' + i),
    ...Array.from({ length: 5 }, (_, i) => 'corps' + i),
    ...Array.from({ length: 7 }, (_, i) => 'tete' + i),
    'foule0',
    'hourra0',
    'hourra1',
    'oh0',
    'ovation0',
  ];
  const get = async (u, how) => {
      const r = await fetch(u);
      if (!r.ok) throw Error('fichier absent : ' + u);
      return r[how]();
    },
    show = id => {
      for (const s of ['start', 'wait', 'ring']) $(s).hidden = s !== id;
      $('err').hidden = true;
    },
    sorry = m => {
      show('start');
      $('err').textContent = m;
      $('err').hidden = false;
      scrollTo(0, 0);
    };
  $('ver').textContent = `Version ${VERSION.n} du ${VERSION.date}`;
  const files = Object.fromEntries(
      NAMES.map(n => {
        const p = get('combat/' + n + '.mp3', 'arrayBuffer');
        p.catch(() => {});
        return [n, p];
      }),
    ),
    son = Son(files);
  /* where he strikes, deg from the camera: kept from one fight to the next, corrected by his straight
     punches */
  const { WAY } = REGLAGES.axe;
  let axis = M3.clamp(+Store.read('axe') || 0, -WAY, WAY);
  const keepAxis = a => {
    axis = a;
    Store.write('axe', Math.round(a));
  };
  const snd = Sounds(),
    voice = Coach(snd, Voice(), 'voice/coach');
  /* colours of the person */
  const wear = Tenue();
  /* the opponent that suits him, from what the phone kept: null without a lesson or a fight */
  const fights = () => Store.get('combats', []).filter(f => f && f.in >= 0),
    advised = () =>
      $('sty').value === 'conseil'
        ? Conseil(Store.get('sessions', []).filter(Boolean), fights(), Store.get('coach', {}).csty)
        : null;
  let stream = null,
    lock = null,
    ring = null,
    data = null,
    entered = false, // he walks in once; the next fights only show the ring
    live = 0,
    stopAll = () => {};
  const cam = $('cam'),
    lecture = Lecture(cam),
    close = () => {
      live++;
      voice.stop();
      stopAll();
      stopAll = () => {};
      if (stream) stream.getTracks().forEach(t => t.stop());
      stream = null;
      cam.srcObject = null;
      if (lock) lock.release();
      lock = null;
    };
  async function openCam(id) {
    const s = await askCamera('user', SET.CAMERA);
    if (id !== live) {
      s.getTracks().forEach(t => t.stop());
      throw Error('fini');
    }
    if (stream) stream.getTracks().forEach(t => t.stop());
    stream = s;
    cam.srcObject = s;
    cam.classList.add('flip');
    await cam.play();
    return s.getVideoTracks()[0];
  }

  /* combat.html?lecon=style : the last lesson of this style, asked from the page of the coach */
  const LESSON = Lecons.styles().find(k => k === new URLSearchParams(location.search).get('lecon')) || null,
    LAST = LESSON ? Lecons.list(LESSON).length - 1 : -1,
    practice = o =>
      Meneur.Sparring({
        ...o,
        lesson: {
          style: LESSON,
          rival: Lecons.rival(LESSON),
          judge: r => Lecons.judge(LESSON, LAST, r),
        },
      });

  async function start(lead = Meneur.Match) {
    close();
    const id = live;
    son.open();
    snd.unlock();
    voice.unlock();
    voice.load();
    show('wait');
    lecture.step(0);
    try {
      if (!navigator.mediaDevices) throw Object.assign(Error(), { name: 'NotAllowedError' });
      await openCam(id);
    } catch (e) {
      if (id !== live) return;
      close();
      return sorry(
        e.name === 'NotFoundError'
          ? 'Aucune caméra trouvée.'
          : 'La caméra est bloquée ici. Ouvre cette page dans Safari et accepte la caméra.',
      );
    }
    try {
      lock = awake();
      const [r, d] = await Promise.all([
        lecture.find(),
        data ||
          Promise.all([
            get('combat/clips.json', 'json'),
            get('combat/clips.bin', 'arrayBuffer').then(b => Combat.unpack(b, BODY.male.bones.length)),
            get('combat/coups.json', 'json'),
            /* the walk of the entrance and the letters of the robe: the fight does without */
            Promise.all([
              get('combat/marche.json', 'json'),
              get('combat/marche.bin', 'arrayBuffer').then(b => Combat.unpack(b, BODY.male.bones.length)),
              document.fonts.load('60px Anton').catch(() => {}),
            ]).catch(() => null),
            get('combat/corps.json', 'json'),
          ]),
      ]);
      if (id !== live) return;
      data = d;
      show('ring');
      fight(id, r, lead({ level: +$('lv').value, front: $('av').value }));
    } catch (e) {
      if (id !== live) return;
      console.error(e);
      close();
      sorry('Le combat n’a pas pu démarrer : ' + e.message);
    }
  }

  /* the video and the notebook: they stay here until the person takes them. film, book: may be missing */
  async function offer(stream, film, book, dead) {
    const off = () => {
      if (stream)
        stream.getTracks().forEach(t => {
          t.onended = null;
          t.stop();
        });
    };
    if (!book || !book.size) return off();
    $('ek').hidden = false;
    put('ek', 'Préparation de l’enregistrement…');
    const { files: F, text } = await packed('boxe_combat', film, book);
    off();
    if (dead()) return;
    put('ek', text + ' Garde-les avant de recommencer.');
    $('re').classList.remove('go');
    $('send').hidden = false;
    $('send').onclick = async () => {
      if (await keepFiles(F)) put('ek', 'Enregistrement remis à ton téléphone.');
    };
  }

  /* one fight, or whatever the leader makes of it (meneur.js) */
  function fight(id, eye, leader) {
    let loud = false;
    const plan = leader.real && leader.public !== false ? advised() : null,
      chosen = plan ? plan.style : Adversaire.STYLES[$('sty').value] ? $('sty').value : '';
    let order = plan ? plan.order : ''; // told once, before he takes his place
    const dead = () => id !== live,
      opt = {
        calm: true,
        level: +$('lv').value,
        style: leader.style || chosen || Adversaire.any(),
        ...leader.blows,
        /* his punch is heard as soon as the fist is there */
        thud: LOUD.SOON
          ? s =>
              loud &&
              son.play(
                s.block ? 'bloc' : s.body ? 'corps' : 'tete',
                s.block ? 0.35 + 1.6 * s.pw : s.pw,
                -LOUD.PLACE,
              )
          : null,
      },
      C = Combat(BODY.male, data[0], data[1], Math.random, { ...opt, human: Joueur(data[2], { axis }) }),
      me = C.F[0];
    if (!ring) ring = Ring($('c'), { ...BODY.male, mesh: data[4] }, data[0], C.ZONE);
    ring.clean();
    $('ring').classList.toggle('led', leader.public === false);
    const book = $('ck').checked
        ? Carnet({
            app: VERSION.n,
            level: opt.level,
            style: opt.style,
            screen: [innerWidth, innerHeight, devicePixelRatio],
            apart: eye.apart,
            cores: eye.cores,
          })
        : null,
      note = (k, d) => {
        if (book) book.note(now(), k, d);
      },
      calmMove = matchMedia('(prefers-reduced-motion: reduce)').matches;
    /* the entrance (entree.js), while the camera looks for him: it never delays the fight */
    let entry =
        leader.real && leader.public !== false && data[3] && !calmMove
          ? Entree({
              asset: BODY.male,
              meta: data[3][0],
              X: data[3][1],
              lib: C.lib,
              short: entered,
            })
          : null,
      met = !entry; // told that the camera sees him
    const title = opt.style === leader.style || chosen ? Adversaire.STYLES[opt.style].name : 'Surprise';
    put('entn', title);
    /* the ring as during the fight */
    const arrived = () => {
      ring.stage(null);
      ring.lens();
      ring.wear(false);
      $('ring').classList.remove('entree', 'attente');
      $('ent').style.opacity = 0;
    };
    arrived();
    if (entry) entered = true;
    let film = null,
      dizzy = 0,
      dark = 0;
    const real = leader.real,
      crowd = real && leader.public !== false,
      ref = Arbitre({ round: leader.round }),
      tell = Annonce(),
      again = Ralenti();
    let clock = 0,
      heat = entry && entry.walking ? 0.9 : 0,
      cheered = -9,
      low = false;
    /* the punches the leader wants to hear of also lead the mannequin */
    const listen = j => {
      if (leader.punches) {
        const take = j.punches;
        j.punches = () => {
          const L = take();
          leader.punches(L);
          return L;
        };
      }
      return j;
    };
    listen(me.human);
    let see = null,
      seenAt = -9,
      paused = false,
      was = '',
      reads = 0,
      time = 0,
      all = 0,
      v = { phase: 'place' },
      view = 0,
      az = 0,
      drag = null,
      lev = 1,
      bad = 0,
      frames = 0,
      t0 = performance.now(),
      last = t0,
      over = false;
    /* he rests: nobody has to be in the picture */
    const AWAY = { feet: true, head: true, seen: true };
    const VIEWS = ['Vue 3/4', 'Vue de dos', 'Vue de côté'],
      cadre = Cadre(),
      now = () => performance.now() / 1000,
      PR = SET.SHARP.map(x => Math.min(x, devicePixelRatio));
    $('end').hidden = $('send').hidden = $('ek').hidden = true;
    $('btns').hidden = false;
    $('rev').hidden = true;
    $('rev').onclick = () => {
      if (ko.show(true)) $('end').hidden = true;
    };
    $('re').classList.add('go');
    put('rec', '');
    $('force').style.width = 0;
    $('vu').textContent = 'Force';
    $('mot').style.opacity = 0;
    put('info', '');
    ring.ghost(0, false);
    ring.light(true);
    const hold = on => {
      if (over) return;
      if (on !== paused) note(on ? 'pause' : 'reprise');
      paused = on;
      put('pause', on ? 'Reprendre' : 'Pause');
    };
    const names = () => {
      put('vis', VIEWS[(view + 1) % 3]);
      put('son', son.on ? 'Couper le son' : 'Mettre le son');
    };
    names();
    $('pause').onclick = async () => {
      if (!paused) return hold(true);
      try {
        if (!stream || stream.getVideoTracks()[0].readyState !== 'live') watch(await openCam(id));
        else await cam.play();
      } catch (e) {
        return;
      }
      if (!dead()) hold(false);
    };
    $('son').onclick = () => {
      if (son.on) {
        son.on = false;
        voice.stop();
      } else son.open();
      names();
    };
    $('vis').onclick = () => {
      view = (view + 1) % 3;
      az = 0;
      ring.ghost(0, view === 1);
      names();
    };
    $('quit').onclick = () => {
      if (ko.on && !over) return ko.close();
      if (film) return finish(true);
      remember();
      close();
      show('start');
    };
    $('re').onclick = () => start(leader.next);
    $('c').onpointerdown = e => {
      if (ko.playing) return ko.close();
      if (entry && entry.walking) return entry.skip();
      drag = e.clientX;
    };
    const drags = e => {
        if (drag !== null) {
          az -= (e.clientX - drag) * 0.008;
          drag = e.clientX;
        }
      },
      drop = () => {
        drag = null;
      },
      hide = () => {
        if (document.hidden) hold(true);
      };
    addEventListener('pointermove', drags);
    addEventListener('pointerup', drop);
    addEventListener('pointercancel', drop);
    document.addEventListener('visibilitychange', hide);
    stopAll = () => {
      removeEventListener('pointermove', drags);
      removeEventListener('pointerup', drop);
      removeEventListener('pointercancel', drop);
      document.removeEventListener('visibilitychange', hide);
    };
    const watch = track => {
      track.onended = () => {
        if (!dead()) hold(true);
      };
    };
    watch(stream.getVideoTracks()[0]);

    /* first beat: the reading */
    (async () => {
      const fresh = freshOf(cam);
      let readAt = 0,
        light = null;
      while (!dead() && !over) {
        await fresh();
        if (dead() || over) return;
        if (paused || !cam.videoWidth) {
          await new Promise(y => setTimeout(y, 80));
          continue;
        }
        const idle = v.phase === 'place' || leader.resting;
        if (idle) {
          /* nothing at stake: the phone keeps cool for the fight */
          const rest = 1000 / REGLAGES.cadrage.PACE - (performance.now() - readAt);
          if (rest > 0) await new Promise(y => setTimeout(y, rest));
          if (dead() || over) return;
          if (v.phase === 'place' && all % 8 === 0) light = lightOf(cam);
        }
        readAt = performance.now();
        const t = now(),
          W = cam.videoWidth,
          H = cam.videoHeight,
          q = await eye.read(t);
        if (dead() || over) return;
        reads++;
        all++;
        if (q && q.C) wear.add(q.C);
        if (!q) {
          if (book && v.phase !== 'place') book.read(t, now() - t, null, W, H);
          continue;
        }
        see = { ...Arbitre.whole(q.P, W, H, light), ...Arbitre.guard(q.J, q.R) };
        seenAt = now();
        if (book && v.phase !== 'place') book.read(t, now() - t, q, W, H, !see.seen);
        if (!q.wait) {
          me.human.push(t, { ...q, cut: !see.seen, size: [W, H] }, q.R);
          /* a hand that hangs, well seen */
          const o = me.human.out,
            m = q.U ? M3.median(q.U.slice(1, 22)) : 0;
          low = !!o && o.arm.some((a, j) => a.v[1] < -0.2 && (!q.U || q.U[20 + j] < 3 * m));
        }
      }
    })().catch(e => {
      if (dead()) return;
      console.error(e);
      lecture.forget();
      close();
      sorry('La lecture de la caméra s’est arrêtée. Appuie sur Commencer pour reprendre.');
    });

    const word = (t, color, ms = SET.WORD) => {
      const m = $('mot');
      m.textContent = t;
      m.style.color = color;
      m.style.opacity = 1;
      clearTimeout(m.t);
      m.t = setTimeout(() => {
        m.style.opacity = 0;
      }, ms);
    };
    const showSign = s => {
      if (s && s.text) word(s.text, TONES[s.tone]);
    };
    /* what a punch gives: words, sounds, marks */
    function news(e) {
      const mine = e.by === 0;
      const sign = leader.saw(time, e, me.wind);
      if (real && e.force)
        $('force').style.width = Math.round(100 * Math.min(1, (e.force.pow * me.wind.power()) / 1.3)) + '%';
      /* what was read: he can check it */
      if (real && mine && e.k && e.type !== 'far') $('vu').textContent = Cible.text(e);
      if (real && (e.type === 'hit' || e.type === 'block')) {
        heat = Math.min(1, heat + (e.type === 'hit' ? 0.16 * e.pw + (e.open ? 0.2 : 0) : 0.03));
        if (e.type === 'hit' && crowd && (e.pw > 1 || e.open) && time - cheered > LOUD.CHEER.every) {
          cheered = time;
          son.play(mine ? 'hourra' : 'oh', mine ? LOUD.CHEER.mine : LOUD.CHEER.his);
          ring.warm(1);
        }
      }
      if (e.type === 'warn') {
        if (real && opt.level < SET.ARROWS) {
          const a = $('arr');
          a.className = e.to;
          clearTimeout(a.t);
          void a.offsetWidth;
          a.classList.add('on');
          a.t = setTimeout(() => a.classList.remove('on'), SET.ARROW);
        }
        return;
      }
      if (!real) {
        if (mine && e.p && (e.type === 'hit' || e.type === 'block'))
          son.play(e.type === 'block' ? 'bloc' : 'tete', 0.4, -LOUD.PLACE);
        return;
      }
      if (e.type === 'tired' || e.type === 'back') {
        note(e.type === 'tired' ? 'à bout' : 'souffle revenu', { by: e.by });
        showSign(sign);
        return;
      }
      note('coup', {
        type: e.type,
        by: e.by,
        k: e.k,
        h: e.h,
        body: e.body,
        dodged: e.dodged,
        pw: +(e.pw || 0).toFixed(2),
        force: e.force,
        spot: e.spot,
        to: e.to && [+e.to.y.toFixed(2), +e.to.x.toFixed(2)],
        aim: e.aim === undefined ? undefined : Math.round(e.aim),
        speed: e.speed && +e.speed.toFixed(1),
        hp: C.F.map(f => Math.round(f.hp)),
        wind: C.F.map(f => Math.round(100 * f.wind.v)),
        dark: +me.wind.dark.toFixed(2),
      });
      showSign(sign);
      if (e.type === 'far' || e.type === 'miss') return;
      if (e.p) ring.hit(e, C.F[1 - e.by], time);
      /* his own punch was heard when the fist arrived */
      if (e.heard) return;
      son.play(
        e.type === 'block' ? 'bloc' : e.body ? 'corps' : 'tete',
        e.type === 'block' ? 0.35 + 1.6 * e.pw : e.pw,
        mine ? -LOUD.PLACE : LOUD.PLACE,
      );
    }
    /* both boxers dressed: him as the person, the other one as different as possible; nothing changes once
       the fight is on */
    let worn = '';
    function dress() {
      const c = $('cou').value === 'moi' && wear.colors(),
        k = JSON.stringify(c);
      if (k === worn) return;
      worn = k;
      const L = c ? [c.me, c.him] : ring.looks;
      L.forEach((x, i) => {
        ring.dress(i, x);
        $('h' + i).style.background = c ? (i ? x.short : '#e8edf5') : '';
      });
      if (entry && entry.walking) ring.wear(true, title.toUpperCase());
    }
    dress();
    /* knocked out: slowly to the floor, then again from other places */
    const ko = Reprise({
      film: again,
      C,
      ring,
      son,
      onEnd(asked) {
        if (asked) {
          $('end').hidden = false;
          return;
        }
        finish();
        $('rev').hidden = !again.blow;
      },
    });
    function knocked() {
      ko.fall();
      note('ko', { by: again.blow ? again.blow.e.by : null });
      $('ring').classList.remove('dizzy');
      snd.play('end');
      son.play('ovation', LOUD.CHEER.ko);
      heat = 1;
      ring.warm(1.4);
      if (C.F[1].hp <= 0) speak(Commentaire.SAY.ko[0]);
    }
    const speak = s => {
      voice.on = son.on;
      voice.say(s);
    };
    /* kept on the phone for the next advice, once -> what became of the theme he works on, or '' */
    let kept = false;
    function remember() {
      if (kept || !leader.count) return '';
      kept = true;
      const past = fights(),
        level = opt.level,
        N = leader.count,
        same = past.filter(f => f.level === level);
      Store.set('combats', [...past, { at: Date.now(), level, style: opt.style, ...N }].slice(-30));
      styled();
      return plan ? Conseil.after(plan.theme, N, same) : '';
    }
    function finish(left) {
      over = true;
      const r = leader.end({
        left: !!left,
        hp: C.F.map(f => f.hp),
        level: $('lv').selectedOptions[0].textContent,
        style: opt.style,
      });
      if (r.note) note(...r.note);
      if (r.axis === undefined && v.phase !== 'place') keepAxis(me.human.axis());
      else if (typeof r.axis === 'number') keepAxis(r.axis);
      note('fin', { axe: Math.round(axis) });
      $('ring').classList.remove('dizzy');
      $('veil').style.opacity = $('night').style.opacity = 0;
      $('arr').className = '';
      put('rec', '');
      $('btns').hidden = true;
      put('big', '');
      put('et', r.title);
      if (r.points) {
        snd.play('end');
        son.play('ovation', LOUD.CHEER.points);
      }
      if (r.say) speak(r.say);
      if (r.ok && LESSON) Store.set('lecons', Lecons.after(Store.get('lecons', {}), LESSON, LAST, true));
      const more = remember();
      put('es', r.text + (more && ' ' + more));
      put('re', leader.again);
      $('end').hidden = false;
      offer(stream, film, book, dead);
    }

    /* what the leader says and shows now */
    function led(dt, seen) {
      if (!real)
        for (const f of C.F) {
          f.hp = 100;
          f.wind.v = 1;
        }
      const r = leader.tick(time, {
        dt,
        busy: voice.busy(),
        hp: [me.hp, C.F[1].hp],
        me: me.wind,
        him: C.F[1].wind,
        left: v.left,
        low: low && seen,
      });
      if (!r) return;
      if (r.say) speak(r.say);
      if (r.note) note(...r.note);
      if (r.foe) C.strikeNow(1, 'tete', r.foe);
      if (r.fresh) for (const f of C.F) f.hp = 100;
      if (r.word) word(r.word, TONES.warn, SET.ADVICE);
      if (r.cue && son.on) snd.play('beep');
      if (r.done) finish();
      else if (r.text !== undefined) v = { ...v, text: r.text, small: r.small };
    }

    /* second beat: the drawing */
    function tick(dt) {
      const t = now(),
        seen = t - seenAt < SET.SEEN;
      if (!paused && !over) {
        v = ref.tick(t, leader.resting ? AWAY : seen ? see : null, [me.hp, C.F[1].hp]);
        if (v.phase !== was) {
          if (v.phase === 'fight' && real) {
            snd.play('bell');
            heat = 0.7;
            if (crowd) son.play('hourra', LOUD.CHEER.start);
          }
          note((was = v.phase));
        }
        {
          const s = tell(t, v, voice.busy());
          if (s) {
            speak(order ? order + ' ' + s : s);
            order = '';
          }
        }
        if ((v.phase === 'place' || v.phase === 'count') && !frames) dress();
        if (book && !film && all > SET.FILM) {
          /* as soon as he is read, not at the count: on an iPhone it stops the pictures for 2 to 4 s (two
             fights, 30/12/2026) */
          film = Film(stream) || { from: null, stop: async () => null };
          put('rec', '● Enregistre');
        }
        if (v.fresh) {
          if (real) axis = me.human.axis();
          me.human = listen(Joueur(data[2], { axis: real ? axis : 0 }));
          me.see = null;
          note('axe', Math.round(me.human.axis()));
        }
        C.calm(leader.calm || v.phase !== 'fight');
        if (v.phase !== 'fight') me.human.punches();
        if (v.phase === 'end' && !ko.on) {
          if (real && (me.hp <= 0 || C.F[1].hp <= 0)) knocked();
          else finish();
        }
        if (v.phase === 'fight' && !over) led(dt, seen);
      }
      $('cam').classList.toggle('ok', !!(seen && see && see.feet && see.head));
      if (!over) {
        const b = $('big'),
          k = paused
            ? 'Pause'
            : ko.on
              ? ko.playing
                ? ''
                : 'K.-O. !'
              : v.text + '|' + (v.count || '') + (v.small || '');
        if (b.dataset.k !== k) {
          b.dataset.k = k;
          b.textContent = paused ? 'Pause' : ko.on ? (ko.playing ? '' : 'K.-O. !') : v.text;
          if (!paused && v.small) {
            const n = document.createElement('small');
            n.textContent = v.small;
            b.append(n);
          }
          if (!paused && v.count) {
            const n = document.createElement('b');
            n.textContent = v.count;
            b.append(n);
          }
        }
        const own = leader.left,
          l = Math.ceil(own !== undefined ? own : v.left === undefined ? START.ROUND : v.left);
        put('time', !real ? '' : Math.floor(l / 60) + ':' + String(l % 60).padStart(2, '0'));
      }
      const runs = paused || over || v.phase === 'lost' || ko.playing ? 0 : ko.on ? SLOWLY.FALLING * dt : dt;
      if (runs) {
        loud = v.phase === 'fight';
        for (const e of C.step(runs)) {
          if (!again.blow && /hit|block/.test(e.type) && C.F[1 - e.by].hp <= 0) again.hit(clock + runs, e);
          if (v.phase === 'fight') news(e);
        }
        time += runs;
        clock += runs;
        if (real && (v.phase === 'fight' || ko.on))
          again.keep(clock, {
            bones: C.F.map(C.bones),
            pos: C.F.map(f => f.pos.slice()),
            heart: C.F.map(f => M3.lerp(f.root, C.headOf(f), 0.35)),
          });
      }
      /* the public */
      heat +=
        ((v.phase === 'fight' && v.left < 12 ? 0.6 : ko.on ? 0.7 : 0.18) - heat) * Math.min(1, dt * 0.5);
      if (crowd) {
        son.crowd(!over || ko.on);
        son.mood(heat, voice.busy());
        ring.warm(0.35 * heat);
      }
      const tall = innerHeight > innerWidth;
      if (ko.on && !ko.playing && !paused && !over) {
        const f = C.F.find(f => f.fall);
        if ((!f || f.fall.a > 1.7) && !ko.show(false)) ko.close();
      }
      if (ko.playing && !paused && ko.tick({ dt, time, tall, sharp: PR[lev] })) return;
      const cam3 = ring.cam;
      let q = cadre.at({ me: me.pos, him: C.F[1].pos, view, turn: az, tall, dt });
      /* the entrance, then down to the view of the fight during the count */
      let walker = null;
      if (entry && (entry.done || v.phase === 'fight' || over)) {
        entry = null;
        arrived();
      }
      if (entry) {
        const e = entry.at({
          dt: paused ? 0 : dt,
          ready: v.phase === 'count',
          tall,
          home: q,
          mid: M3.lerp(me.pos, C.F[1].pos, 0.5),
        });
        walker = e.walker;
        q = e;
        ring.stage(e.pos || 'ring', e.behind);
        ring.lens(e.fov);
        if (!walker) ring.wear(false);
        $('ring').classList.toggle('entree', !!walker);
        $('ring').classList.toggle('attente', !walker && v.phase === 'place');
        $('ent').style.opacity = e.title;
      }
      if (!met && (seen || v.phase === 'fight')) {
        met = true;
        if (v.phase === 'place') word('Je te vois', TONES.good);
      }
      cam3.position.set(...q.from);
      cam3.lookAt(...q.to);
      /* no breath left: the sight sways, slowly */
      dizzy += ((me.wind.dazed && !over ? 1 : 0) - dizzy) * Math.min(1, dt * 2.5);
      $('ring').classList.toggle('dizzy', me.wind.dazed && !over);
      dark += ((over ? 0 : me.wind.dark) - dark) * Math.min(1, dt * 3);
      $('veil').style.opacity = (0.8 * dizzy + 0.2 * dizzy * dark).toFixed(2);
      $('night').style.opacity = (0.97 * dark).toFixed(2);
      if (dizzy > 0.01 && !calmMove) {
        cam3.rotateZ(dizzy * (0.1 * Math.sin(time * 1.9) + 0.04 * Math.sin(time * 3.1)));
        cam3.rotateY(dizzy * 0.05 * Math.sin(time * 1.4));
        cam3.rotateX(dizzy * 0.03 * Math.sin(time * 2.3));
      }
      C.F.forEach((f, i) => {
        const g = $('w' + i),
          b = g.parentNode.classList;
        g.style.width = Math.round(100 * f.wind.v) + '%';
        b.toggle('low', f.wind.v < 0.4 && !f.wind.dazed);
        b.toggle('out', f.wind.dazed);
        ring.pose(i, (i && walker) || C.bones(f));
        ring.state(i, f, time);
        $('h' + i).style.width = f.hp + '%';
      });
      ring.draw(innerWidth, innerHeight, runs, PR[lev]);
    }
    /* under 42 pictures a second for three seconds: the picture is made lighter */
    const loop = n => {
      if (dead()) return;
      const dt = Math.min(0.05, (n - last) / 1000);
      last = n;
      tick(Math.max(0, dt));
      if (++frames && n - t0 > 1000) {
        const f = (1000 * frames) / (n - t0),
          r = (1000 * reads) / (n - t0);
        /* the first pictures of the entrance prepare its colours: they do not count */
        bad = f < SET.SLOW && !entry ? bad + 1 : 0;
        if (bad > 2 && lev < 4) {
          lev++;
          bad = 0;
          ring.light(lev < 4);
        }
        note('speed', { draw: Math.round(f), read: +r.toFixed(1), lev });
        if (!over)
          put(
            'info',
            `Gestes lus ${Math.round(r)}/s · image ${Math.round(f)}/s${eye.apart ? '' : ' · lecture simple'}`,
          );
        else put('info', '');
        frames = reads = 0;
        t0 = n;
      }
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }
  /* the choices of the form, as last time */
  const recall = (id, name, ok) => {
    const x = Store.read(name);
    if (x !== null && ok(x)) $(id).value = x;
  };
  recall(
    'lv',
    'adversaire',
    x => /^\d$/.test(x) && Combat.LEVELS[x] && $('lv').selectedOptions[0].defaultSelected,
  );
  $('lv').onchange = () => Store.write('adversaire', $('lv').value);
  /* ticked while the page was still loading: it stays ticked */
  if (Store.read('garder') === '1') $('ck').checked = true;
  $('ck').onchange = () => Store.write('garder', $('ck').checked ? '1' : '0');
  /* the style of the other one */
  for (const [k, s] of Object.entries(Adversaire.STYLES)) {
    const o = document.createElement('option');
    o.value = k;
    o.textContent = s.name;
    $('sty').append(o);
  }
  const styled = () => {
    const s = Adversaire.STYLES[$('sty').value],
      c = advised();
    put(
      'styd',
      s
        ? s.say + ' ' + s.tip
        : c
          ? `${Adversaire.STYLES[c.style].name}. ${c.why}`
          : $('sty').value
            ? 'Fais une séance ou un combat : je choisirai d’après ce que j’ai vu. En attendant, surprise.'
            : 'Tu le découvres en combattant.',
    );
  };
  recall('sty', 'style', x => !x || Adversaire.STYLES[x]);
  styled();
  $('sty').onchange = () => {
    styled();
    Store.write('style', $('sty').value);
  };
  recall('av', 'avant', x => x === 'R');
  $('av').onchange = () => Store.write('avant', $('av').value);
  recall('cou', 'couleurs', x => x === '');
  $('cou').onchange = () => Store.write('couleurs', $('cou').value);
  $('go').onclick = () => start();
  $('cal').onclick = () => start(Meneur.Calibrage);
  $('spa').onclick = () => start(Meneur.Sparring);
  if (LESSON) {
    const { name, say, goal } = Lecons.list(LESSON)[LAST];
    $('lec').hidden = false;
    put('lect', `Leçon ${LAST + 1} : ${name.toLowerCase()}`);
    put('lecs', `${say} Objectif : ${goal}.`);
    $('lecg').onclick = () => start(practice);
    $('bye').href = './#lecons';
    put('bye', 'Retour aux leçons');
  }
  if (early) {
    /* replayed by the page: a phone may refuse the sound until the next real touch */
    addEventListener(
      'pointerdown',
      () => {
        if (son.on) son.open();
        snd.unlock();
        voice.unlock();
      },
      { once: true },
    );
    early.click();
  }
  addEventListener('pagehide', close);
}
