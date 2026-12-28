/* ---- the eye of the live coach ----
   Eye({ height }) -> { push(t, obs, R, W, H), state(), reset }
   push: one reading of the network at instant t (s, any rate). obs {P, J, U} from Track; R: camera matrix (Scene.camera). Returns the punches just completed [{t, hand, kind, drop, back, turn, sp}].
   state(): what can be judged now { seen, feet, low: [L,R] cm of the fist under the chin or null when the hand is not visible, out: [L,R] cm of the elbow away from the shoulder, faint: probable punches [{t, hand}], width, knee: [L,R], lead, busy, head }.
   Nothing here looks ahead more than AHEAD seconds: it is the delay of the coach. */
(function (g) {
const M = g.M3, { add, sub, mul, dot, len, unit, median } = M, DEG = 180/Math.PI, FPS = 30, AHEAD = .14, KEEP = 1.6, REACH = .11 /* m */, clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const bend = (a, b, c) => Math.acos(clamp(dot(unit(sub(b, a)), unit(sub(c, b))), -1, 1))*DEG;
function Eye(opt = {}) { let L = [], last = [-9, -9], med = null, meds = [], open = [], leads = [], faint = [], zig = [0, 1].map(() => ({ lo: 9, hi: -9, t: 0, up: true })); const scale = (opt.height || 1.75)/1.70, now = () => L.length ? L[L.length-1] : null;
  /* readings at a regular rate: the punch finder was tuned at 30 images a second */
  const even = () => { const T = L[L.length-1].t, t0 = Math.max(L[0].t, T-KEEP), n = Math.floor((T-t0)*FPS)+1, J = [], U = []; let k = 0; for (let i = 0; i < n; i++) { const t = T-(n-1-i)/FPS; while (k < L.length-2 && L[k+1].t < t) k++; const a = L[k], b = L[Math.min(k+1, L.length-1)], w = b.t > a.t ? clamp((t-a.t)/(b.t-a.t), 0, 1) : 0; J.push(a.J.map((p, j) => M.lerp(p, b.J[j], w))); U.push(a.U.map((u, j) => u*(1-w)+b.U[j]*w)); } return { J, U, med, T, n }; };
  const fist = (J, j) => add(J[20+j], mul(unit(sub(J[20+j], J[18+j])), .09)), yaw = (J, a, b) => { const v = sub(J[b], J[a]); return Math.atan2(v[2], v[0])*DEG; };
  /* the network draws the same body for everybody; chin: under the head joint, checked on the solved figure */
  function push(t, o, R, W, H) { const J = o.J.map(p => mul(M.tapp(R, p), scale)); meds.push(median(o.U.slice(1, 9))); if (meds.length > 90) meds.shift(); med = median(meds); const inside = j => o.P[j][0] > 2 && o.P[j][1] > 2 && o.P[j][0] < W-2 && o.P[j][1] < H-2;
    const chin = J[Eye.NOSE][1]+.07, mid = mul(add(J[1], J[2]), .5), sh = mul(add(J[16], J[17]), .5), S = { t, J, U: o.U, chin, mid }; S.seen = [16, 17, 1, 2].every(inside); S.feet = [7, 8].every(i => inside(i) && o.U[i]/med < 3); S.hand = [0, 1].map(j => inside(20+j) && o.U[20+j]/med < 3.2); S.low = [0, 1].map(j => S.hand[j] ? 100*(fist(J, j)[1]-chin) : null);
    /* any clear go and return of the fist, even short or badly seen: never announced as a punch, only believed where one was expected */
    for (const j of [0, 1]) { const z = zig[j], d = len(sub(J[20+j], J[16+j])); if (z.up) { if (d > z.hi) { z.hi = d; z.t = t; } if (d < z.hi-REACH) { if (z.hi-z.lo > REACH) { faint.push({ t: z.t, hand: 'LR'[j] }); if (faint.length > 16) faint.shift(); } z.up = false; z.lo = d; } } else { if (d < z.lo) z.lo = d; if (d > z.lo+REACH) { z.up = true; z.hi = d; z.t = t; } } }
    const flat = v => [v[0], 0, v[2]], f = flat(sub(J[7], J[8])), x = unit(flat(sub(J[17], J[16]))), fw = [x[2], 0, -x[0]]; S.width = S.feet ? len(f)/len(sub(J[16], J[17])) : null; S.knee = [0, 1].map(j => S.feet ? bend(J[1+j], J[4+j], J[7+j]) : null); S.ahead = S.feet ? dot(f, unit(flat(add(mul(sub(J[1], J[2]), 0), [0, 0, -1])))) : 0; S.out = [0, 1].map(j => S.hand[j] ? (j ? 100 : -100)*dot(sub(J[18+j], J[16+j]), unit(sub(J[17], J[16]))) : null); S.head = [100*(J[Eye.NOSE][0]-mid[0]), 100*(J[Eye.NOSE][1]-mid[1])];
    if (L.length && t-L[L.length-1].t > .6) { L = []; open = []; } L.push(S); while (L.length > 2 && t-L[0].t > KEEP+.4) L.shift(); if (S.feet) { leads.push(S.ahead); if (leads.length > 300) leads.shift(); }
    const out = []; if (L.length < 5 || t-L[0].t < .5) return out; const e = even();
    for (const p of g.Boxing.armPeaks(e, FPS)) { const tp = e.T-(e.n-1-p.frame)/FPS, j = 'LR'.indexOf(p.hand); if (!p.strong || e.T-tp < AHEAD || tp-last[j] < .22) continue; last[j] = tp; const q = { t: tp, hand: p.hand, kind: p.el > 125 ? 'direct' : 'crochet', el: p.el };
      const near = L.filter(s => s.t > tp-.15 && s.t < tp+.2 && s.low[1-j] !== null && tp-last[1-j] > .3).map(s => s.low[1-j]); q.drop = near.length > 1 ? median(near) : null; const Y = L.filter(s => s.t >= tp-.35 && s.t <= tp+.05).map(s => yaw(s.J, 1, 2)); q.turn = Y.length > 2 ? Math.max(...Y)-Math.min(...Y) : null; if (q.turn > 180) q.turn = 360-q.turn; out.push(q); open.push(q); }
    /* way back of the fist: known later, written on the same punch */
    open = open.filter(q => { const j = 'LR'.indexOf(q.hand), d = len(sub(fist(J, j), [J[Eye.NOSE][0], chin, J[Eye.NOSE][2]])); if (last[j] > q.t+.05) return false; if (d < .35) { q.back = t-q.t; return false; } if (t-q.t > 1) { q.back = S.hand[j] ? 1 : null; return false; } return true; });
    return out.sort((a, b) => a.t-b.t); }
  const state = () => { const s = now(); return s && { ...s, busy: [0, 1].map(j => s.t-last[j] < .45), faint, lead: leads.length > 10 ? (median(leads) > 0 ? 'L' : 'R') : null, lag: AHEAD }; };
  return { push, state, reset() { L = []; open = []; last = [-9, -9]; leads = []; faint = []; } }; }
g.Eye = Eye;
})(typeof window !== 'undefined' ? window : globalThis);
