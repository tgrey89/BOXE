/* The page of the fight: camera -> reader (lecteur.js) -> Joueur -> Combat -> ring.js. Two beats: the
   reading goes as fast as it can, the drawing never waits for it */
{
  const { ecran: SET, sons: LOUD, depart: START, ralenti: SLOWLY } = REGLAGES;
  const $ = i => document.getElementById(i),
    put = (i, t) => {
      if ($(i).textContent !== t) $(i).textContent = t;
    },
    NAMES = [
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
  let axis = 0;
  try {
    axis = Math.max(-80, Math.min(80, +localStorage.getItem('boxe-axe') || 0));
  } catch (e) {}
  const keepAxis = a => {
    axis = a;
    try {
      localStorage.setItem('boxe-axe', Math.round(a));
    } catch (e) {}
  };
  const snd = Sounds(),
    voice = Coach(snd, Voice(), 'voice/coach');
  const wear = Tenue();
  /* colours of the person */
  let stream = null,
    lock = null,
    reader = null,
    ring = null,
    data = null,
    live = 0,
    stopAll = () => {};
  const cam = $('cam'),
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
    const s = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: {
        facingMode: 'user',
        width: { ideal: SET.CAMERA.width },
        height: { ideal: SET.CAMERA.height },
        frameRate: { ideal: SET.CAMERA.rate },
      },
    });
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

  /* the reader: beside the page if the phone accepts it, else inside. -> { read(t), apart } */
  const step = p => {
    $('bi').style.width = Math.round(100 * p) + '%';
    put('wt', p < 1 ? 'Téléchargement du modèle 3D' : 'Préparation du modèle 3D');
  };
  function beside() {
    return new Promise((yes, no) => {
      if (!window.Worker || !window.createImageBitmap || !window.OffscreenCanvas)
        return no(Error('non géré'));
      const w = new Worker('lecteur.js');
      let wait = null,
        slow = null;
      const fail = e => {
        clearTimeout(slow);
        w.terminate();
        no(e);
        if (wait) {
          wait.no(e);
          wait = null;
        }
      };
      w.onerror = e => fail(Error(e.message || 'lecteur arrêté'));
      w.onmessage = e => {
        const m = e.data;
        if (m.error) return fail(Error(m.error));
        if (m.part !== undefined) {
          step(m.part);
          /* everything is there and it does not start: not here */
          if (m.part >= 1 && !slow) slow = setTimeout(() => fail(Error('trop long')), 40000);
          return;
        }
        if (m.ready) {
          clearTimeout(slow);
          return yes({
            apart: true,
            cores: m.cores,
            read: async t => {
              const W = cam.videoWidth,
                H = cam.videoHeight,
                pic = await createImageBitmap(cam);
              return new Promise((yes, no) => {
                wait = { yes, no };
                w.postMessage({ t, W, H, pic }, [pic]);
              });
            },
          });
        }
        if (wait) {
          const k = wait;
          wait = null;
          k.yes(m.seen);
        }
      };
      w.postMessage({ load: true });
    });
  }
  async function inside() {
    const tk = setInterval(() => step(Model.progress('w', 'l', 'z').part), 300);
    try {
      const model = await Model.light(),
        read = Reader(model);
      return { apart: false, cores: model.cores, read: t => read(cam, cam.videoWidth, cam.videoHeight, t) };
    } finally {
      clearInterval(tk);
    }
  }
  const findReader = () =>
    reader ||
    (reader = beside()
      .catch(e => {
        console.warn('lecteur à part', e.message);
        return inside();
      })
      .catch(e => {
        reader = null;
        throw e;
      }));

  async function start(cal = false) {
    close();
    const id = live;
    son.open();
    snd.unlock();
    voice.unlock();
    voice.load();
    show('wait');
    step(0);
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
        findReader(),
        data ||
          Promise.all([
            get('combat/clips.json', 'json'),
            get('combat/clips.bin', 'arrayBuffer').then(b => Combat.unpack(b, BODY.male.bones.length)),
            get('combat/coups.json', 'json'),
          ]),
      ]);
      if (id !== live) return;
      data = d;
      show('ring');
      fight(id, r, cal);
    } catch (e) {
      if (id !== live) return;
      console.error(e);
      close();
      sorry('Le combat n’a pas pu démarrer : ' + e.message);
    }
  }

  function fight(id, eye, cal) {
    const dead = () => id !== live,
      opt = {
        calm: true,
        level: +$('lv').value,
        style: cal ? 'complet' : $('sty').value || Adversaire.any(),
      },
      C = Combat(BODY.male, data[0], data[1], Math.random, { ...opt, human: Joueur(data[2], { axis }) }),
      me = C.F[0],
      N = { hit: 0, got: 0, block: 0, dodge: 0 };
    if (!ring) ring = Ring($('c'), BODY.male, data[0], C.ZONE);
    ring.clean();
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
    let film = null,
      dizzy = 0,
      dark = 0;
    const ref = Arbitre(cal ? { round: 600 } : {}),
      et = cal ? Etalon() : null,
      tell = Annonce(),
      coach = et ? null : Commentaire(),
      again = Ralenti();
    let ko = null,
      clock = 0,
      heat = 0,
      cheered = -9,
      low = false;
    let calT = 0,
      asked = [];
    /* the punches of the calibration also lead the mannequin */
    const listen = j => {
      if (et) {
        const take = j.punches;
        j.punches = () => {
          const L = take();
          asked.push(...L);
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
      a = 0,
      first = true,
      view = 0,
      az = 0,
      drag = null,
      cw,
      lev = 1,
      bad = 0,
      frames = 0,
      t0 = performance.now(),
      last = t0,
      over = false;
    const VIEWS = ['Vue 3/4', 'Vue de dos', 'Vue de côté'],
      mid = [0, 0, 0],
      now = () => performance.now() / 1000,
      PR = SET.SHARP.map(x => Math.min(x, devicePixelRatio));
    $('end').hidden = $('send').hidden = $('ek').hidden = true;
    $('btns').hidden = false;
    $('rev').hidden = true;
    board('', false);
    $('rev').onclick = () => review(true);
    $('re').classList.add('go');
    put('rec', '');
    $('force').style.width = 0;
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
      if (ko && !over) return closeKo();
      if (film) return finish(true);
      close();
      show('start');
    };
    $('re').onclick = () => start();
    $('c').onpointerdown = e => {
      if (ko && ko.views) return closeKo();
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
      while (!dead() && !over) {
        await fresh();
        if (dead() || over) return;
        if (paused || !cam.videoWidth) {
          await new Promise(y => setTimeout(y, 80));
          continue;
        }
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
        see = { ...Arbitre.whole(q.P, W, H), ...Arbitre.guard(q.J, q.R) };
        seenAt = now();
        if (book && v.phase !== 'place') book.read(t, now() - t, q, W, H, !see.seen);
        if (!q.wait) {
          me.human.push(t, { ...q, cut: !see.seen }, q.R);
          /* a hand that hangs, well seen */
          const o = me.human.out,
            m = q.U ? M3.median(q.U.slice(1, 22)) : 0;
          low = !!o && o.arm.some((a, j) => a.v[1] < -0.2 && (!q.U || q.U[20 + j] < 3 * m));
        }
      }
    })().catch(e => {
      if (dead()) return;
      console.error(e);
      reader = null;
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
    /* what the punch did; the advices come from the coach (commentaire.js) */
    const told = e => {
      const q = e.force;
      if (!q) return '';
      $('force').style.width = Math.round(100 * Math.min(1, (q.pow * me.wind.power()) / 1.3)) + '%';
      if (me.wind.dazed) return 'Sans force : souffle !';
      if (e.open) return 'En contre !';
      if (e.type === 'hit' && q.pow * me.wind.power() > 0.8) return e.body ? 'Au corps !' : 'Beau coup !';
      if (e.type === 'hit' && e.body) return 'Au corps !';
      return '';
    };
    function news(e) {
      const mine = e.by === 0;
      if (coach) coach.saw(time, e, e.force ? e.force.pow * me.wind.power() : 1);
      if (!et && (e.type === 'hit' || e.type === 'block')) {
        heat = Math.min(1, heat + (e.type === 'hit' ? 0.16 * e.pw + (e.open ? 0.2 : 0) : 0.03));
        if (e.type === 'hit' && (e.pw > 1 || e.open) && time - cheered > LOUD.CHEER.every) {
          cheered = time;
          son.play(mine ? 'hourra' : 'oh', mine ? LOUD.CHEER.mine : LOUD.CHEER.his);
          ring.warm(1);
        }
      }
      if (e.type === 'warn') {
        if (!et && opt.level < SET.ARROWS) {
          const a = $('arr');
          a.className = e.to;
          clearTimeout(a.t);
          void a.offsetWidth;
          a.classList.add('on');
          a.t = setTimeout(() => a.classList.remove('on'), SET.ARROW);
        }
        return;
      }
      if (et) {
        if (mine && e.p && (e.type === 'hit' || e.type === 'block'))
          son.play(e.type === 'block' ? 'bloc' : 'tete', 0.4, -LOUD.PLACE);
        return;
      }
      if (e.type === 'tired' || e.type === 'back') {
        note(e.type === 'tired' ? 'à bout' : 'souffle revenu', { by: e.by });
        if (e.type === 'tired') word(mine ? 'Souffle !' : 'Il est à bout !', mine ? '#ffd27a' : '#7ee2a8');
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
        aim: e.aim === undefined ? undefined : Math.round(e.aim),
        speed: e.speed && +e.speed.toFixed(1),
        hp: C.F.map(f => Math.round(f.hp)),
        wind: C.F.map(f => Math.round(100 * f.wind.v)),
        dark: +me.wind.dark.toFixed(2),
      });
      if (mine && e.type === 'hit') N.hit++;
      if (!mine) {
        if (e.type === 'hit') N.got++;
        else if (e.type === 'block') N.block++;
        else if (e.dodged) N.dodge++;
      }
      const w =
        e.type === 'far'
          ? 'Trop loin : avance'
          : mine
            ? told(e)
            : e.type === 'hit'
              ? e.body
                ? 'Touché au corps'
                : 'Touché'
              : e.type === 'block'
                ? 'Bloqué'
                : e.dodged
                  ? e.side === 'recul'
                    ? 'Esquivé en reculant !'
                    : e.side === 'dessous'
                      ? 'Esquivé dessous !'
                      : `Esquivé à ${e.side} !`
                  : '';
      if (w) word(w, e.type === 'far' ? '#ffd27a' : mine ? '#fff' : e.type === 'hit' ? '#ff8a8a' : '#7ee2a8');
      if (e.type === 'far' || e.type === 'miss') return;
      son.play(
        e.type === 'block' ? 'bloc' : e.body ? 'corps' : 'tete',
        e.type === 'block' ? 0.35 + 1.6 * e.pw : e.pw,
        mine ? -LOUD.PLACE : LOUD.PLACE,
      );
      if (e.p) ring.hit(e, C.F[1 - e.by], time);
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
        $('h' + i).style.background = c ? (i ? x.top : '#e8edf5') : '';
      });
    }
    dress();
    /* knocked out: slowly to the floor, then again from other places, as on television; a touch skips it */
    function board(name, on) {
      $('ring').classList.toggle('tv', on);
      put('tvn', name);
      if (on) {
        const w = $('wipe');
        w.className = '';
        void w.offsetWidth;
        w.className = 'on';
      }
    }
    function knocked() {
      ko = { views: null, i: 0, u: 0 };
      note('ko', { by: again.blow ? again.blow.e.by : null });
      $('ring').classList.remove('dizzy');
      snd.play('end');
      son.play('ovation', LOUD.CHEER.ko);
      heat = 1;
      ring.warm(1.4);
      if (C.F[1].hp <= 0) speak(Commentaire.SAY.ko[0]);
    }
    function review(more) {
      const L = again.plan();
      if (!L.length) return over ? (ko = null) : closeKo();
      ko = { views: L, i: 0, u: 0, more, on: false };
      $('end').hidden = true;
      board(L[0].name, true);
    }
    function closeKo() {
      const more = ko && ko.more;
      ko = null;
      board('', false);
      if (more) {
        $('end').hidden = false;
        return;
      }
      finish();
      $('rev').hidden = !again.blow;
    }
    const speak = s => {
      voice.on = son.on;
      voice.say(s);
    };
    function finish(left) {
      over = true;
      const cr = et && !left ? et.result() : null;
      if (cr) {
        note('étalonnage', cr);
        if (cr.axis !== null) keepAxis(cr.axis);
      } else if (!et && v.phase !== 'place') keepAxis(me.human.axis());
      note('fin', { axe: Math.round(axis) });
      $('ring').classList.remove('dizzy');
      $('veil').style.opacity = $('night').style.opacity = 0;
      $('arr').className = '';
      put('rec', '');
      const s = n => (n > 1 ? 's' : ''),
        won = C.F[1].hp <= 0,
        lost = me.hp <= 0;
      $('btns').hidden = true;
      put('big', '');
      const gap = me.hp - C.F[1].hp;
      put(
        'et',
        et
          ? left
            ? 'Étalonnage arrêté'
            : 'Étalonnage fini'
          : left
            ? 'Combat arrêté'
            : won
              ? 'Victoire par K.-O. !'
              : lost
                ? 'Il gagne par K.-O.'
                : gap > START.POINTS
                  ? 'Victoire aux points !'
                  : gap < -START.POINTS
                    ? 'Il gagne aux points'
                    : 'Match nul',
      );
      if (!et && !left) {
        if (!won && !lost) {
          snd.play('end');
          son.play('ovation', LOUD.CHEER.points);
        }
        const k = won ? '' : gap > START.POINTS ? 'won' : gap < -START.POINTS || lost ? 'lost' : '';
        if (k) speak(Commentaire.SAY[k][0]);
      }
      put(
        'es',
        cr
          ? Object.values(Etalon.sum(cr)).join(' ')
          : et
            ? 'Rien n’est changé.'
            : `${$('lv').selectedOptions[0].textContent}, style ${Adversaire.STYLES[opt.style].name.toLowerCase()}. Tu l’as touché ${N.hit} fois. Tu as bloqué ${N.block} coup${s(N.block)}, esquivé ${N.dodge}, reçu ${N.got}. Contre lui : ${Adversaire.STYLES[opt.style].tip}`,
      );
      put('re', et ? 'Commencer le combat' : 'Recommencer');
      $('end').hidden = false;
      const s_ = stream,
        off = () => {
          if (s_)
            s_.getTracks().forEach(t => {
              t.onended = null;
              t.stop();
            });
        };
      if (!book || !book.size)
        return off(); /* the video and the notebook: they stay here until the person takes them */
      $('ek').hidden = false;
      put('ek', 'Préparation de l’enregistrement…');
      (film ? film.stop() : Promise.resolve(null)).then(b => {
        off();
        if (dead()) return;
        const n = fileName('boxe_combat'),
          F = [
            ...(b ? [new File([b], n + (/webm/.test(b.type) ? '.webm' : '.mp4'), { type: b.type })] : []),
            new File([book.text(b ? film.from : null)], n + '.txt', { type: 'text/plain' }),
          ],
          size = Math.max(1, Math.round(F.reduce((a, f) => a + f.size, 0) / 1e6));
        put(
          'ek',
          (b
            ? `Vidéo et gestes lus (${size} Mo).`
            : 'La vidéo n’a pas pu être filmée ici. Les gestes lus sont gardés.') +
            ' Garde-les avant de recommencer.',
        );
        $('re').classList.remove('go');
        $('send').hidden = false;
        $('send').onclick = async () => {
          if (await keepFiles(F)) put('ek', 'Enregistrement remis à ton téléphone.');
        };
      });
    }

    /* second beat: the drawing */
    function tick(dt) {
      const t = now(),
        seen = t - seenAt < SET.SEEN;
      if (!paused && !over) {
        v = ref.tick(t, seen ? see : null, [me.hp, C.F[1].hp]);
        if (v.phase !== was) {
          if (v.phase === 'fight' && !et) {
            snd.play('bell');
            heat = 0.7;
            son.play('hourra', LOUD.CHEER.start);
          }
          note((was = v.phase));
        }
        {
          const s = tell(t, v, voice.busy());
          if (s) speak(s);
        }
        if ((v.phase === 'place' || v.phase === 'count') && !frames) dress();
        if (coach && v.phase === 'fight') {
          const r = coach.tick(time, {
            busy: voice.busy(),
            hp: [me.hp, C.F[1].hp],
            me: me.wind,
            him: C.F[1].wind,
            left: v.left,
            round: START.ROUND,
            low: low && seen,
          });
          if (r) {
            speak(r.say);
            note('coach', r.k);
            if (r.kind === 'advice') word(r.say, '#ffd27a', SET.ADVICE);
          }
        }
        if (book && !film && all > SET.FILM) {
          /* as soon as he is read, not at the count: on an iPhone it stops the pictures for 2 to 4 s (two
             fights, 30/12/2026) */
          film = Film(stream) || { from: null, stop: async () => null };
          put('rec', '● Enregistre');
        }
        if (v.fresh) {
          if (!et) axis = me.human.axis();
          me.human = listen(Joueur(data[2], { axis: et ? 0 : axis }));
          me.see = null;
          note('axe', Math.round(me.human.axis()));
        }
        C.calm(!!et || v.phase !== 'fight');
        if (v.phase !== 'fight') me.human.punches();
        if (v.phase === 'end' && !ko) {
          if (!et && (me.hp <= 0 || C.F[1].hp <= 0)) knocked();
          else finish();
        }
        if (et && v.phase === 'fight' && !over) {
          for (const f of C.F) {
            f.hp = 100;
            f.wind.v = 1;
          }
          calT += dt;
          const L = asked;
          asked = [];
          const q = et.tick(calT, L);
          if (q.say) {
            voice.on = son.on;
            voice.say(q.say);
          }
          if (q.cue) {
            note('demande', q.ask);
            if (son.on) snd.play('beep');
          }
          if (q.done) finish();
          else v = { ...v, text: q.go ? q.text + ' !' : q.text, small: q.n + ' sur ' + q.of };
        }
      }
      $('cam').classList.toggle('ok', !!(seen && see && see.feet && see.head));
      if (!over) {
        const b = $('big'),
          k = paused
            ? 'Pause'
            : ko
              ? ko.views
                ? ''
                : 'K.-O. !'
              : v.text + '|' + (v.count || '') + (v.small || '');
        if (b.dataset.k !== k) {
          b.dataset.k = k;
          b.textContent = paused ? 'Pause' : ko ? (ko.views ? '' : 'K.-O. !') : v.text;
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
        const l = Math.ceil(v.left === undefined ? START.ROUND : v.left);
        put('time', et ? '' : Math.floor(l / 60) + ':' + String(l % 60).padStart(2, '0'));
      }
      const runs =
        paused || over || v.phase === 'lost' || (ko && ko.views) ? 0 : ko ? SLOWLY.FALLING * dt : dt;
      if (runs) {
        for (const e of C.step(runs)) {
          if (!again.blow && /hit|block/.test(e.type) && C.F[1 - e.by].hp <= 0) again.hit(clock + runs, e);
          if (v.phase === 'fight') news(e);
        }
        time += runs;
        clock += runs;
        if (!et && (v.phase === 'fight' || ko))
          again.keep(clock, {
            bones: C.F.map(C.bones),
            pos: C.F.map(f => f.pos.slice()),
            heart: C.F.map(f => M3.lerp(f.root, C.headOf(f), 0.35)),
          });
      }
      /* the public */
      heat += ((v.phase === 'fight' && v.left < 12 ? 0.6 : ko ? 0.7 : 0.18) - heat) * Math.min(1, dt * 0.5);
      if (!et) {
        son.crowd(!over || !!ko);
        son.mood(heat, voice.busy());
        ring.warm(0.35 * heat);
      }
      if (ko && !ko.views && !paused && !over) {
        const f = C.F.find(f => f.fall);
        if (!f || f.fall.a > 1.7) review(false);
      }
      if (ko && ko.views && !paused) {
        const L = ko.views,
          S = L[ko.i];
        ko.u += dt;
        if (ko.u > S.long + 0.35) {
          ko.i++;
          ko.u = 0;
          ko.on = false;
          if (ko.i >= L.length) closeKo();
          else board(L[ko.i].name, true);
        } else {
          const q = again.at(S, ko.u, innerHeight > innerWidth ? 1.5 : 1);
          if (q.on && !ko.on) {
            ko.on = true;
            ring.hit(again.blow.e, C.F[1 - again.blow.e.by], time);
            son.play('corps', 1, 0, 0.5);
          }
          q.bones.forEach((b, i) => {
            ring.pose(i, b);
            ring.state(i, C.F[i], time);
          });
          ring.cam.position.set(...q.cam);
          ring.cam.lookAt(...q.look);
          return ring.draw(innerWidth, innerHeight, dt * 0.25, PR[lev]);
        }
      }
      const [A, B] = C.F,
        port = innerHeight > innerWidth;
      for (const i of [0, 2])
        mid[i] += ((A.pos[i] + B.pos[i]) / 2 - mid[i]) * (first ? 1 : Math.min(1, dt * 4));
      const w = Math.atan2(B.pos[0] - A.pos[0], B.pos[2] - A.pos[2]);
      cw = cw === undefined ? w : cw + Math.atan2(Math.sin(w - cw), Math.cos(w - cw)) * Math.min(1, dt * 4);
      first = false;
      const s = Math.sin(cw),
        k = Math.cos(cw),
        cam3 = ring.cam;
      if (view === 1) {
        const wide = port ? 0 : 1,
          back = SET.BACK.back[wide],
          off = SET.BACK.off[wide],
          ahead = SET.BACK.ahead;
        cam3.position.set(mid[0] - s * back - k * off, SET.BACK.h, mid[2] - k * back + s * off);
        cam3.lookAt(mid[0] + s * ahead, SET.BACK.look, mid[2] + k * ahead);
      } else {
        /* three quarters: from the side, a little behind the person, who stays on the left */
        const wide = port ? 0 : 1,
          place = view ? SET.SIDE : SET.QUARTER,
          q = cw + (view ? -Math.PI / 2 : Math.PI + SET.QUARTER.turn[wide]) + az,
          far = Math.max(0, C.dist() - 1) * 0.8,
          d = place.far[wide] + far;
        cam3.position.set(mid[0] + d * Math.sin(q), place.h, mid[2] + d * Math.cos(q));
        cam3.lookAt(mid[0], SET.LOOK, mid[2]);
      }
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
        ring.pose(i, C.bones(f));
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
        bad = f < SET.SLOW ? bad + 1 : 0;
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
  try {
    const l = localStorage.getItem('boxe-adversaire');
    if (/^[0-3]$/.test(l) && $('lv').selectedOptions[0].defaultSelected) $('lv').value = l;
  } catch (e) {}
  $('lv').onchange = () => {
    try {
      localStorage.setItem('boxe-adversaire', $('lv').value);
    } catch (e) {}
  };
  /* ticked while the page was still loading: it stays ticked */
  try {
    if (localStorage.getItem('boxe-garder') === '1') $('ck').checked = true;
  } catch (e) {}
  $('ck').onchange = () => {
    try {
      localStorage.setItem('boxe-garder', $('ck').checked ? '1' : '0');
    } catch (e) {}
  };
  /* the style of the other one */
  for (const [k, s] of Object.entries(Adversaire.STYLES)) {
    const o = document.createElement('option');
    o.value = k;
    o.textContent = s.name;
    $('sty').append(o);
  }
  const styled = () => {
    const s = Adversaire.STYLES[$('sty').value];
    put('styd', s ? s.say + ' ' + s.tip : 'Tu le découvres en combattant.');
  };
  try {
    const l = localStorage.getItem('boxe-style');
    if (l && Adversaire.STYLES[l]) $('sty').value = l;
  } catch (e) {}
  styled();
  $('sty').onchange = () => {
    styled();
    try {
      localStorage.setItem('boxe-style', $('sty').value);
    } catch (e) {}
  };
  try {
    const c = localStorage.getItem('boxe-couleurs');
    if (c === '') $('cou').value = '';
  } catch (e) {}
  $('cou').onchange = () => {
    try {
      localStorage.setItem('boxe-couleurs', $('cou').value);
    } catch (e) {}
  };
  $('go').onclick = () => start();
  $('cal').onclick = () => start(true);
  addEventListener('pagehide', close);
}
