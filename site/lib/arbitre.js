/* The referee of the fight: who may start, when to wait, when it ends. No camera, no screen, no clock.
   Arbitre({ round }) -> tick(t, see, hp) -> { phase, text, count, left, fresh }. see: null when nobody was
   read lately, else what whole() says. phase: place, count, fight, lost, end. fresh: a new start, the
   usual place of the boxer has to be learnt again */
(function (g) {
  /* the network also places what is out of the picture. Head and knees must fall inside; the ankles may be
     a little below (a small room), then the feet are not judged: seen */
  function whole(P, W, H) {
    const inside = i => P[i][0] > 0 && P[i][0] < W && P[i][1] > 0.01 * H && P[i][1] < 0.99 * H;
    const near = i => inside(i - 3) && P[i][1] < 1.1 * H;
    return { feet: near(7) && near(8), seen: inside(7) && inside(8), head: [24, 25, 26].every(inside) };
  }
  /* ready to box: shoulders towards the camera (a boxer stands some 30 deg aside, 40 were seen), both
     fists up and arms bent. Five starts filmed: fists .0 to .07 m from the shoulder height and arm open at
     .32 to .59 in guard; -.48 and .95 when the arms hang */
  const SIDE = 58 /* deg */,
    HIGH = -0.17 /* m, against the shoulder */,
    BENT = 0.78;
  function guard(J, R) {
    const M = g.M3,
      at = i => {
        const w = M.tapp(R, J[i]);
        return [w[0], -w[1], -w[2]];
      },
      l = M.sub(at(16), at(17)),
      turn = (Math.atan2(l[2], l[0]) * 180) / Math.PI;
    return {
      front: Math.abs(turn) < SIDE,
      hands: [0, 1].every(j => {
        const s = at(16 + j),
          e = at(18 + j),
          w = at(20 + j);
        return w[1] - s[1] > HIGH && M.len(M.sub(w, s)) < BENT * (M.len(M.sub(e, s)) + M.len(M.sub(w, e)));
      }),
    };
  }
  function Arbitre({ round = 120 } = {}) {
    let phase = 'place',
      since = null,
      gone = null,
      drop = null,
      from = 0,
      used = 0,
      last = null,
      S = {
        tick,
        get phase() {
          return phase;
        },
      };
    function tick(t, see, hp = [100, 100]) {
      const dt = last === null ? 0 : Math.max(0, Math.min(0.5, t - last));
      last = t;
      let fresh = false;
      const set = see && see.front !== false && see.hands !== false,
        ok = see && see.feet && see.head && set,
        out = (text, count = null) => ({ phase, text, count, left: Math.max(0, round - used), fresh });
      if (phase === 'end') return out('Fin du combat');
      gone = see ? null : gone === null ? t : gone;
      if (phase === 'fight') {
        used += dt;
        if (hp[0] <= 0 || hp[1] <= 0 || used >= round) {
          phase = 'end';
          return out('Fin du combat');
        }
        if (gone !== null && t - gone > 0.8) {
          phase = 'lost';
          since = null;
        } else return out('');
      }
      if (phase === 'count') {
        /* guard down or turned away: the count stops */
        drop = see && !set ? (drop === null ? t : drop) : null;
        if ((gone !== null && t - gone > 0.6) || (drop !== null && t - drop > 0.5)) {
          phase = used ? 'lost' : 'place';
          since = null;
        } else {
          const n = 3 - (t - from);
          if (n <= 0) {
            phase = 'fight';
            return out('Boxe !');
          }
          return out(see && !see.seen ? 'Recule un peu si tu peux' : 'En garde', Math.ceil(n));
        }
      }
      /* place, lost: a second in full view, then the count */
      if (!ok) since = null;
      else if (since === null) since = t;
      if (since !== null && t - since >= 0.8) {
        phase = 'count';
        drop = null;
        from = t;
        fresh = true;
        return out('En garde', 3);
      }
      return out(
        !see
          ? phase === 'lost'
            ? 'Je ne te vois plus'
            : 'Place-toi devant la caméra'
          : !see.feet
            ? 'Recule : je ne vois pas tes pieds'
            : !see.head
              ? 'Recule : je ne vois pas ta tête'
              : !set && see.front === false
                ? 'Tourne-toi vers le téléphone'
                : !set
                  ? 'Mets-toi en garde'
                  : 'Ne bouge plus',
      );
    }
    return S;
  }
  /* what is said while he takes his place, far from the screen: Annonce()(t, v, busy) -> sentence or ''.
     v: what tick() gives. All of it is in outils/voix/phrases.js */
  const SAY = {
      place: 'Place-toi face au téléphone, à trois mètres, le corps entier dans l’image.',
      aim: 'Frappe toujours vers le téléphone.',
      feet: 'Recule un peu : je ne vois pas tes pieds.',
      back: 'Reviens dans l’image, face au téléphone.',
      front: 'Tourne-toi vers le téléphone.',
      hands: 'Mets-toi en garde et ne bouge plus.',
    },
    AGAIN = 8; /* s */
  function Annonce() {
    let was = null,
      aimed = false,
      last = -99;
    const told = {},
      wait = (k, re, v, t) => {
        /* said soon, then now and then */
        if (!re.test(v.text) || t - last < 2 || t - (told[k] === undefined ? -99 : told[k]) < AGAIN)
          return '';
        told[k] = last = t;
        return SAY[k];
      };
    return (t, v, busy) => {
      const say = k => {
          last = t;
          return SAY[k];
        },
        p = v.phase,
        fresh = p !== was;
      was = p;
      if (p === 'place')
        return fresh
          ? say('place')
          : busy
            ? ''
            : /pieds/.test(v.text) && t - last > AGAIN
              ? say('feet')
              : wait('front', /Tourne/, v, t) || wait('hands', /garde/, v, t);
      if (p === 'count' && !aimed) {
        aimed = true;
        return say('aim');
      }
      return p !== 'lost'
        ? ''
        : fresh
          ? say('back')
          : busy
            ? ''
            : wait('front', /Tourne/, v, t) || wait('hands', /garde/, v, t);
    };
  }
  Annonce.SAY = SAY;
  g.Annonce = Annonce;
  Arbitre.whole = whole;
  Arbitre.guard = guard;
  g.Arbitre = Arbitre;
})(typeof window !== 'undefined' ? window : globalThis);
