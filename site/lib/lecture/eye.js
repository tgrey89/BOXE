/* ---- the eye of the live coach ----
   Eye({ height }) -> { push(t, obs, R, W, H, told), state(), reset }
   told: the punches the network of gestures has just seen leaving (lib/lecture/joueur.js: { t, h, kind:
   d | c | u, no }), if it runs. A punch it saw is believed even when the arm stays bent, and it names it.
   push: one reading of the network at instant t (s, any rate). obs {P, J, U} from Track; R: camera matrix
   (Scene.camera). Returns the punches just completed [{t, hand, kind, el, rise, lift, shift, drop, back,
   turn}].
   kind: direct | crochet | uppercut. el: elbow, 180 = straight; rise, lift: slope of the forearm (deg, 90
   = fist above the elbow) and elbow above the shoulder (cm) when the arm is the longest; up, at, slope,
   low, top: whole path, see path; shift: weight carried towards the left foot during the punch (cm), null
   when the feet are not seen; go: [least, most] travel of the weight to where it is at the punch since the
   series began, towards the left foot (cm).
   state(): what can be judged now { seen, feet, low: [L,R] cm of the fist under the chin or null when the
   hand is not visible, out: [L,R] cm of the elbow outside the shoulder on the picture, lean: [L,R] deg of
   the forearm, 0 = upright, + = elbow outwards (tight elbow 0 to 30, loose 45 and more), faint: probable
   punches [{t, hand}], load: share of the weight on the left foot, width, knee: [L,R], lead, busy, head }.
   dodges(): the last ones [{ t, side, out, dip }], side: 'L' | 'R' of the boxer, who faces the camera;
   out: way of the head to that side (cm); dip: how far it went down on the way (cm); under: out is then
   the way made while the head was low, for a roll. A head carried by a punch is left out: real boxers move
   it by 15 to 30 cm each time they hit. Never announced, only believed when one was asked for.
   Nothing here looks ahead more than AHEAD seconds: it is the delay of the coach. */
(function (g) {
  if (typeof require === 'function') require('../reglages/reglages_coach.js');
  const M = g.M3,
    { add, sub, mul, dot, len, unit, median, clamp } = M,
    DEG = 180 / Math.PI,
    FPS = 30,
    KEEP = 1.6,
    { AHEAD, REACH, SLIP, DEEP, TOLD, MOVE } = g.REGLAGES_COACH.oeil,
    NAMES = { d: 'direct', c: 'crochet', u: 'uppercut' };
  const bend = (a, b, c) => Math.acos(clamp(dot(unit(sub(b, a)), unit(sub(c, b))), -1, 1)) * DEG;
  function Eye(opt = {}) {
    let L = [],
      last = [-9, -9],
      soon = [-9, -9] /* a punch seen, not judged yet */,
      med = null,
      meds = [],
      open = [],
      hints = [],
      taken = new Set(),
      led = false,
      leads = [],
      faint = [],
      zig = [0, 1].map(() => ({ lo: 9, hi: -9, t: 0, up: true }));
    const scale = (opt.height || 1.75) / 1.7,
      now = () => (L.length ? L[L.length - 1] : null);
    /* the head on the picture, in cm, against where it was these last seconds: no depth needed, the surest
       thing the network gives. The feet are taken off, so that a step is not a slip */
    let head = [],
      feetX = null,
      ppm = [],
      away = null,
      under = null,
      dodges = [],
      maybe = [],
      thrown = [];
    function sway(t, P, J, feet) {
      const m = (A, a, b, k) => (A[a][k] + A[b][k]) / 2,
        tall = A => Math.hypot(m(A, 16, 17, 0) - m(A, 1, 2, 0), m(A, 16, 17, 1) - m(A, 1, 2, 1)),
        T = tall(J);
      if (T > 0.2) {
        ppm.push(tall(P) / (T * scale));
        if (ppm.length > 90) ppm.shift();
      }
      const k = ppm.length ? median(ppm) / 100 : 0;
      if (!(k > 0.2)) return;
      if (feet) feetX = m(P, 7, 8, 0);
      if (head.length && t - head[head.length - 1].t > 0.6) {
        head = [];
        away = under = null;
      }
      const mean = i => (P[24][i] + P[25][i] + P[26][i]) / 3;
      head.push({ t, x: (mean(0) - (feetX ?? 0)) / k, y: mean(1) / k });
      while (t - head[0].t > 2.6) head.shift();
      if (t - head[0].t < 0.8) return;
      const bx = median(head.map(h => h.x)),
        by = median(head.map(h => h.y)),
        x = head[head.length - 1].x - bx,
        y = head[head.length - 1].y - by;
      pass(t, y);
      if (!away) {
        if (Math.abs(x) > SLIP) away = { s: Math.sign(x), out: 0, t };
        else return;
      }
      const a = away,
        d = a.s * x;
      if (a.told) {
        if (d < SLIP / 2) away = null;
        return;
      }
      if (d > a.out) {
        a.out = d;
        a.t = t;
      }
      if (d > a.out - 4 && t - a.t < 0.2) return;
      a.told = true;
      maybe.push({
        t: a.t,
        side: a.s > 0 ? 'L' : 'R',
        out: a.out,
        dip: Math.max(...head.filter(h => h.t > a.t - 0.6 && h.t <= a.t).map(h => h.y - by)),
      });
      if (d < SLIP / 2) away = null;
    }
    /* a roll goes under the punch: many boxers first lean to one side, go down, and come up on the other.
       The side is the way the head goes while it is low */
    function pass(t, y) {
      if (!under) {
        if (y > DEEP) under = { t0: t, t, dip: y };
        return;
      }
      const u = under;
      if (y > u.dip) {
        u.dip = y;
        u.t = t;
      }
      if (y > 0.4 * u.dip) return;
      under = null;
      if (t - u.t0 > 1.5) return;
      const by = y - head[head.length - 1].y,
        L = head.filter(h => h.t > u.t0 - 0.3 && h.y + by > 0.4 * u.dip);
      if (L.length < 2) return;
      const go = L[L.length - 1].x - L[0].x;
      if (Math.abs(go) > SLIP)
        maybe.push({ t: u.t, side: go > 0 ? 'L' : 'R', out: Math.abs(go), dip: u.dip, under: true });
    }
    /* told once the punches around it are known */
    const settle = t => {
      thrown = thrown.filter(q => t - q < 2);
      maybe = maybe.filter(d => {
        if (t - d.t < 0.43) return true;
        if (![...thrown, ...faint.map(q => q.t)].some(q => q > d.t - 0.3 && q < d.t + 0.15)) {
          dodges.push(d);
          if (dodges.length > 8) dodges.shift();
        }
        return false;
      });
    };
    /* readings at a regular rate: the punch finder was tuned at 30 images a second */
    const even = () => {
      const T = L[L.length - 1].t,
        t0 = Math.max(L[0].t, T - KEEP),
        n = Math.floor((T - t0) * FPS) + 1,
        J = [],
        U = [];
      let k = 0;
      for (let i = 0; i < n; i++) {
        const t = T - (n - 1 - i) / FPS;
        while (k < L.length - 2 && L[k + 1].t < t) k++;
        const a = L[k],
          b = L[Math.min(k + 1, L.length - 1)],
          w = b.t > a.t ? clamp((t - a.t) / (b.t - a.t), 0, 1) : 0;
        J.push(a.J.map((p, j) => M.lerp(p, b.J[j], w)));
        U.push(a.U.map((u, j) => u * (1 - w) + b.U[j] * w));
      }
      return { J, U, med, T, n, soft: L[L.length - 1].soft };
    };
    /* how the arm stands: it tells a hook (forearm level) from an uppercut (forearm upright, elbow under
       the shoulder) */
    const arm = (J, j) => {
        const a = J[16 + j],
          b = J[18 + j],
          c = J[20 + j],
          v = unit(sub(c, b));
        return {
          el: 180 - bend(a, b, c),
          rise: Math.asin(clamp(-v[1], -1, 1)) * DEG,
          lift: 100 * (a[1] - b[1]),
        };
      },
      kindOf = q => (q.el > 125 ? 'direct' : q.up > 17 && q.low < -10 ? 'uppercut' : 'crochet');
    /* a bent punch is judged on its whole path: the arm is the longest when the fist of an uppercut is at
       its lowest, just before it goes up. up: fastest climb of the fist (cm in a tenth of a second), at:
       elbow at that instant, low: fist under the shoulder (cm, below 0), top: elbow at its highest (cm),
       slope: of the forearm while the fist is far out in front (deg, 90 = upright) */
    const around = (tp, h) => tp - h.t > TOLD[0] && tp - h.t < TOLD[1],
      LATE = 0.27,
      HANG = -34 /* cm: a hand that hangs is not a punch */,
      high = (J, j) => (100 * (J[16 + j][1] - J[20 + j][1])) / scale,
      path = (e, k, j) => {
        const F = [];
        for (let i = Math.max(0, k - 5); i <= Math.min(e.n - 1, k + 8); i++)
          F.push({
            h: high(e.J[i], j),
            out: Math.hypot(e.J[i][20 + j][0] - e.J[i][16 + j][0], e.J[i][20 + j][2] - e.J[i][16 + j][2]),
            ...arm(e.J[i], j),
          });
        let up = -99,
          at = 180;
        for (let i = 0; i + 3 < F.length; i++)
          if (F[i + 3].h - F[i].h > up) {
            up = F[i + 3].h - F[i].h;
            at = F[i + 2].el;
          }
        const far = 0.8 * Math.max(...F.map(q => q.out));
        return {
          up,
          at,
          slope: Math.max(...F.filter(q => q.out > far).map(q => q.rise)),
          low: Math.min(...F.map(q => q.h)),
          top: Math.max(...F.slice(0, 12).map(q => q.lift)) / scale,
        };
      };
    const fist = (J, j) => add(J[20 + j], mul(unit(sub(J[20 + j], J[18 + j])), 0.09)),
      yaw = (J, a, b) => {
        const v = sub(J[b], J[a]);
        return Math.atan2(v[2], v[0]) * DEG;
      };
    /* the network draws the same body for everybody; chin: under the head joint, checked on the solved
       figure */
    function push(t, o, R, W, H, told) {
      led = !!told;
      if (told) hints.push(...told);
      hints = hints.filter(h => t - h.t < KEEP + 1 || (taken.delete(h), false));
      const J = o.J.map(p => mul(M.tapp(R, p), scale));
      meds.push(median(o.U.slice(1, 9)));
      if (meds.length > 90) meds.shift();
      med = median(meds);
      const inside = j => o.P[j][0] > 2 && o.P[j][1] > 2 && o.P[j][0] < W - 2 && o.P[j][1] < H - 2;
      const chin = J[Eye.NOSE][1] + 0.07,
        mid = mul(add(J[1], J[2]), 0.5),
        sh = mul(add(J[16], J[17]), 0.5),
        S = { t, J, U: o.U, chin, mid, soft: o.soft };
      S.seen = [16, 17, 1, 2].every(inside);
      S.feet = [7, 8].every(i => inside(i) && o.U[i] / med < 3);
      S.hand = [0, 1].map(j => inside(20 + j) && o.U[20 + j] / med < 3.2);
      S.low = [0, 1].map(j => (S.hand[j] ? 100 * (fist(J, j)[1] - chin) : null));
      sway(t, o.P, o.J, S.feet);
      /* any clear go and return of the fist, even short or badly seen: never announced as a punch, only
         believed where one was expected */
      for (const j of [0, 1]) {
        const z = zig[j],
          d = len(sub(J[20 + j], J[16 + j]));
        if (z.up) {
          if (d > z.hi) {
            z.hi = d;
            z.t = t;
          }
          if (d < z.hi - REACH) {
            if (z.hi - z.lo > REACH) {
              faint.push({ t: z.t, hand: 'LR'[j] });
              if (faint.length > 16) faint.shift();
            }
            z.up = false;
            z.lo = d;
          }
        } else {
          if (d < z.lo) z.lo = d;
          if (d > z.lo + REACH) {
            z.up = true;
            z.hi = d;
            z.t = t;
          }
        }
      }
      const flat = v => [v[0], 0, v[2]],
        f = flat(sub(J[7], J[8]));
      S.width = S.feet ? len(f) / len(sub(J[16], J[17])) : null;
      S.knee = [0, 1].map(j => (S.feet ? bend(J[1 + j], J[4 + j], J[7 + j]) : null));
      S.ahead = S.feet ? dot(f, unit(flat(add(mul(sub(J[1], J[2]), 0), [0, 0, -1])))) : 0;
      {
        /* elbows on the picture: the depth network flattens an elbow that leaves the body, the picture
           does not */
        const K =
            Math.hypot(
              (o.P[16][0] + o.P[17][0] - o.P[1][0] - o.P[2][0]) / 2,
              (o.P[16][1] + o.P[17][1] - o.P[1][1] - o.P[2][1]) / 2,
            ) /
            (50 * scale),
          g = Math.sign(o.P[16][0] - o.P[17][0]) || 1,
          seen = j => S.hand[j] && K > 0.2 && inside(18 + j) && o.U[18 + j] / med < 3.2,
          side = j => (j ? -g : g);
        S.out = [0, 1].map(j => (seen(j) ? (side(j) * (o.P[18 + j][0] - o.P[16 + j][0])) / K : null));
        S.lean = [0, 1].map(j =>
          seen(j)
            ? Math.atan2(
                side(j) * (o.P[18 + j][0] - o.P[20 + j][0]),
                Math.max(1, o.P[18 + j][1] - o.P[20 + j][1]),
              ) * DEG
            : null,
        );
      }
      {
        /* where the weight falls between the feet: middle of hips and shoulders, along the line of the
           feet */
        const a = flat(sub(J[7], J[8])),
          D = len(a),
          c = flat(sub(mul(add(mid, sh), 0.5), J[8]));
        S.load = S.feet && D > 0.2 ? dot(c, a) / (D * D) : null;
        S.along = S.load === null ? null : 100 * S.load * D;
      }
      S.head = [100 * (J[Eye.NOSE][0] - mid[0]), 100 * (J[Eye.NOSE][1] - mid[1])];
      if (L.length && t - L[L.length - 1].t > 0.6) {
        L = [];
        open = [];
      }
      L.push(S);
      while (L.length > 2 && t - L[0].t > KEEP + 0.4) L.shift();
      if (S.feet) {
        leads.push(S.ahead);
        if (leads.length > 300) leads.shift();
      }
      const out = [];
      if (L.length < 5 || t - L[0].t < 0.5) return out;
      const e = even();
      const peaks = g.Boxing.armPeaks(e, FPS),
        at = f => e.T - (e.n - 1 - f) / FPS;
      /* a punch the network saw and that no peak of the arm showed in time (bent arm, fist coming to the
         camera): it is measured where the fist is the farthest from the shoulder */
      for (const h of hints) {
        if (h.no || taken.has(h) || e.T - h.t < TOLD[1] + LATE || at(0) > h.t + TOLD[0]) continue;
        if (peaks.some(p => 'LR'.indexOf(p.hand) === h.h && around(at(p.frame), h))) continue;
        let frame = -1,
          far = 0,
          least = 9;
        for (let f = 0; f < e.n; f++) {
          const d = len(sub(e.J[f][20 + h.h], e.J[f][16 + h.h]));
          if (!around(at(f), h)) continue;
          least = Math.min(least, d);
          if (d > far) {
            far = d;
            frame = f;
          }
        }
        /* the fist has to go somewhere, as for any punch */
        if (frame < 0 || far - least < MOVE) {
          taken.add(h);
          continue;
        }
        const J = e.J[frame];
        peaks.push({
          frame,
          hand: 'LR'[h.h],
          el: 180 - bend(J[16 + h.h], J[18 + h.h], J[20 + h.h]),
          only: h,
        });
      }
      for (const p of peaks) {
        const tp = at(p.frame),
          j = 'LR'.indexOf(p.hand);
        /* the network tells a punch when it leaves, the arm is the longest a little later */
        const seen = p.only || hints.find(h => !h.no && !taken.has(h) && h.h === j && around(tp, h));
        if (p.only && tp - last[j] < 0.22) taken.add(p.only);
        /* when the network looks, it alone says that a punch left: the arm only says where to measure */
        if (!seen && (led || !p.strong || high(e.J[p.frame], j) < HANG)) continue;
        if (tp - last[j] < 0.22) continue;
        if (!p.only && e.T - tp < (p.el < 125 || high(e.J[p.frame], j) < -8 ? LATE : AHEAD)) {
          soon[j] = tp;
          break;
        }
        last[j] = tp;
        thrown.push(tp);
        const q = { t: tp, hand: p.hand, ...arm(e.J[p.frame], j), el: p.el, ...path(e, p.frame, j) };
        q.kind = seen ? NAMES[seen.kind] : kindOf(q);
        /* to the body? only the network knows; null: not read */
        q.body = seen && seen.low !== undefined ? !!seen.low : null;
        if (seen) taken.add(seen);
        {
          const m = (a, b) => {
              const V = L.filter(s => s.along !== null && s.t >= tp + a && s.t <= tp + b).map(s => s.along);
              return V.length ? median(V) : null;
            },
            a = m(-0.5, -0.22),
            b = m(-0.08, 0.12);
          q.shift = a === null || b === null ? null : b - a;
          const V = L.filter(s => s.along !== null && s.t >= tp - 0.9 && s.t <= tp - 0.1).map(s => s.along);
          q.go = V.length < 3 || b === null ? null : [b - Math.max(...V), b - Math.min(...V)];
        }
        const near = L.filter(
          s => s.t > tp - 0.15 && s.t < tp + 0.2 && s.low[1 - j] !== null && tp - last[1 - j] > 0.3,
        ).map(s => s.low[1 - j]);
        q.drop = near.length > 1 ? median(near) : null;
        const Y = L.filter(s => s.t >= tp - 0.35 && s.t <= tp + 0.05)
          .map(s => yaw(s.J, 1, 2))
          .map(
            (y, _, A) => ((y - A[0] + 540) % 360) - 180,
          ); /* facing the camera the angle jumps from 180 to -180 */
        q.turn = Y.length > 2 ? Math.max(...Y) - Math.min(...Y) : null;
        out.push(q);
        open.push(q);
      }
      /* way back of the fist: known later, written on the same punch */
      open = open.filter(q => {
        const j = 'LR'.indexOf(q.hand),
          d = len(sub(fist(J, j), [J[Eye.NOSE][0], chin, J[Eye.NOSE][2]]));
        if (last[j] > q.t + 0.05) return false;
        if (d < 0.35) {
          q.back = t - q.t;
          return false;
        }
        if (t - q.t > 1) {
          q.back = S.hand[j] ? 1 : null;
          return false;
        }
        return true;
      });
      settle(t);
      return out.sort((a, b) => a.t - b.t);
    }
    const state = () => {
      const s = now();
      return (
        s && {
          ...s,
          busy: [0, 1].map(j => s.t - Math.max(last[j], soon[j]) < 0.45),
          faint,
          dodges,
          lead: leads.length > 10 ? (median(leads) > 0 ? 'L' : 'R') : null,
          lag: AHEAD,
        }
      );
    };
    return {
      push,
      state,
      reset() {
        L = [];
        open = [];
        last = [-9, -9];
        soon = [-9, -9];
        leads = [];
        faint = [];
        head = [];
        feetX = away = under = null;
        ppm = [];
        dodges = [];
        maybe = [];
        thrown = [];
      },
    };
  }
  g.Eye = Eye;
})(typeof window !== 'undefined' ? window : globalThis);
