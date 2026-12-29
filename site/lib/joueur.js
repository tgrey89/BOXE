/* The boxer in front of the camera -> what his mannequin has to do. Joueur() -> { push(t, obs, R), out, punches() }. No screen, no camera.
   obs: { P px, J m (camera), U } as Light gives, cut: the feet are out of the picture. Everything goes out seen from the boxer: [to his left, up, forward], forward = towards the camera = towards the other boxer.
   Copied: trunk, arms, head to the side, knees. A punch is told as soon as the arm leaves, the end of its way is left to the fight. */
(function (g) {
const M = g.M3, { sub, add, mul, dot, cross, len, unit, median } = M, clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const GO = .57, SAFE = .52, BACK = .11 /* arm: 1 = straight; guard .35 to .45, dodges under .55, punches .7 to .9 (film of one boxer, 29/12/2026) */;
/* turn of the shoulders a good punch has one reading after it left, deg; feet: in widths of shoulders (first film: guard 1, punches 1 to 1.7) */
const FULL = { d: 40, c: 45, u: 24 }, WIDE = [.65, .95, 1.8, 2.3];
/* strength of a punch in the game: speed x turn x feet. A foot that is not seen is not judged */
function force(p) { const v = clamp(.4+p.speed*.22, .5, 1.3) /* 1 arm a second: a push, 3 and more: a real punch */, turn = clamp((p.rot || 0)/FULL[p.kind], 0, 1), w = p.wide, [a, b, c, d] = WIDE, feet = w === null ? 1 : w < b ? clamp((w-a)/(b-a), 0, 1) : w > c ? clamp((d-w)/(d-c), 0, 1) : 1; return { pow: clamp(v*(.6+.6*turn)*(.65+.35*feet), .25, 1.55), turn, feet, narrow: w !== null && w < b, seen: w !== null }; }
function Joueur() { let base = [], arms = [0, 1].map(() => ({ up: false, hi: 0, lo: 1, last: null })), told = [], S = { out: null, push, punches }, ks = [], trail = [], live = [], turns = [];
  const loc = (R, v) => { const w = M.tapp(R, v); return [w[0], -w[1], -w[2]]; };
  function push(t, o, R) { const J = o.J.map(p => loc(R, p)), P = o.P, mid = (A, a, b) => mul(add(A[a], A[b]), .5), sh = mid(J, 16, 17), hip = mid(J, 1, 2), up = unit(sub(sh, hip)), l = sub(J[16], J[17]), left = unit(sub(l, mul(up, dot(l, up))));
    /* size on the picture: cm for one pixel */
    const m2 = (a, b) => [(P[a][0]+P[b][0])/2, (P[a][1]+P[b][1])/2], s2 = m2(16, 17), h2 = m2(1, 2), f2 = m2(7, 8), tall = Math.hypot(s2[0]-h2[0], s2[1]-h2[1])/Math.max(.2, len(sub(sh, hip))); ks.push(tall); if (ks.length > 12) ks.shift(); const k = median(ks); 
    base.push({ t, hip: (f2[1]-h2[1])/k, x: (h2[0]-f2[0])/k, head: ((P[24][0]+P[25][0]+P[26][0])/3-f2[0])/k, high: (f2[1]-(P[24][1]+P[25][1]+P[26][1])/3)/k, k, fx: f2[0]/k }); while (t-base[0].t > 7) base.shift(); const b = n => median(base.map(q => q[n])), q = base[base.length-1], arm = [0, 1].map(j => { const a = J[16+j], e = J[18+j], w = J[20+j], L = len(sub(e, a))+len(sub(w, e)); return { d1: unit(sub(e, a)), d2: unit(sub(w, e)), ext: len(sub(w, a))/L, v: sub(w, a), L }; });
    /* way of each fist on the picture, cm from the shoulder: [outwards, up]. It tells the punch as soon as it leaves */
    trail.push([0, 1].map(j => [(j ? -1 : 1)*(P[20+j][0]-P[16+j][0])/k*100, -(P[20+j][1]-P[16+j][1])/k*100, t])); if (trail.length > 24) trail.shift();
    const yaw = Math.atan2(l[2], l[0])*180/Math.PI, sees = !o.cut && (!o.U || [7, 8].every(i => o.U[i] < 3*median(o.U.slice(1, 9)))), wide = sees ? Math.hypot(J[7][0]-J[8][0], J[7][2]-J[8][2])/Math.max(.2, len(l)) : null; turns.push([t, -yaw]); if (turns.length > 24) turns.shift();
    live = live.filter(p => t-p.t < .16); for (const p of live) { const z = arms[p.h].last; if (z) p.speed = Math.max(p.speed, len(sub(arm[p.h].v, z.v))/arm[p.h].L/Math.max(.02, t-z.t)); p.rot = Math.max(p.rot, (p.h ? 1 : -1)*-yaw-p.from); }
    arm.forEach((a, j) => { const z = arms[j], p = z.last, dt = p ? Math.max(.02, t-p.t) : 1; if (z.up) { z.hi = Math.max(z.hi, a.ext); if (a.ext < SAFE || a.ext < z.hi-BACK) { z.up = false; z.lo = a.ext; } } else { z.lo = Math.min(z.lo, a.ext); const speed = p ? (a.ext-p.ext)/dt : 0; if (a.ext > GO && a.ext > z.lo+.13 && speed > .7) { z.up = true; z.hi = a.ext; const rise = p ? (a.v[1]-p.v[1])/dt : 0; const w = trail.filter(q => t-q[j][2] < .23), kind = Math.min(...w.map(q => q[j][1])) < -18.5 ? 'u' : Math.max(...w.map(q => q[j][0])) > 10 ? 'c' : 'd'; const g = j ? 1 : -1, from = Math.min(...turns.filter(q => t-q[0] < .45).map(q => g*q[1])); /* way of the fist from the shoulder, in arms a second: a bent punch is as fast as a straight one */ const p_ = { t, h: j, kind, wide, from, rot: g*-yaw-from, low: b('high')-q.high > .1, speed: p ? len(sub(a.v, p.v))/a.L/dt : 1, d2: a.d2, y: a.v[1], rise }; told.push(p_); live.push(p_); } } z.last = { t, ext: a.ext, v: a.v }; });
    /* nearer or farther than usual, m: his size on the picture, the camera being some 3 m away */
    S.out = { t, left, up, arm, crouch: clamp(b('hip')-q.hip, -.04, .35), side: clamp(q.x-b('x'), -.3, .3), /* the head, m, against its usual place: read on the picture, no depth */ hx: clamp(q.head-b('head'), -.45, .45), hy: clamp(b('high')-q.high, -.05, .5), near: clamp(3*(1-b('k')/k), -.6, .6), step: clamp(q.fx-b('fx'), -.8, .8) }; return S.out; }
  function punches() { const r = told; told = []; return r; }
  return S; }
Joueur.force = force; g.Joueur = Joueur;
})(typeof window !== 'undefined' ? window : globalThis);
