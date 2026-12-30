/* mouvements de Carnegie Mellon (fichiers .bvh, usage libre) -> 33 points du projet, y vers le haut,
   taille 1 = 1,70 m */
const fs = require('fs');
require('../../site/lib/m3.js');
const M = M3,
  { add, sub, mul, unit, len } = M;
module.exports = f => {
  const L = fs.readFileSync(f, 'latin1').split(/\r?\n/),
    N = [],
    st = [];
  let i = 0,
    ch = 0;
  for (; !/^MOTION/.test(L[i]); i++) {
    const w = L[i].trim().split(/\s+/);
    if (w[0] === 'ROOT' || w[0] === 'JOINT' || w[0] === 'End') {
      N.push({
        n: w[0] === 'End' ? N[st[st.length - 1]].n + '_' : w[1],
        p: st.length ? st[st.length - 1] : -1,
        c: 0,
      });
      st.push(N.length - 1);
    } else if (w[0] === '}') st.pop();
    else if (w[0] === 'OFFSET') N[st[st.length - 1]].o = w.slice(1).map(Number);
    else if (w[0] === 'CHANNELS') {
      const q = N[st[st.length - 1]];
      q.c = +w[1];
      q.at = ch;
      ch += q.c;
    }
  }
  const n = +L[i + 1].split(':')[1],
    dt = +L[i + 2].split(':')[1],
    F = L.slice(i + 3, i + 3 + n)
      .filter(l => l.trim())
      .map(l => l.trim().split(/\s+/).map(Number)),
    I = k => N.findIndex(q => q.n === k),
    r = Math.PI / 180;
  const fk = v => {
    const R = [],
      P = [];
    N.forEach((q, k) => {
      let o = q.o,
        m = [1, 0, 0, 0, 1, 0, 0, 0, 1];
      if (q.c) {
        const a = q.at + q.c - 3,
          [z, y, x] = [v[a] * r, v[a + 1] * r, v[a + 2] * r],
          c = Math.cos,
          s = Math.sin;
        m = M.mm(
          [c(z), -s(z), 0, s(z), c(z), 0, 0, 0, 1],
          M.mm([c(y), 0, s(y), 0, 1, 0, -s(y), 0, c(y)], [1, 0, 0, 0, c(x), -s(x), 0, s(x), c(x)]),
        );
        if (q.c === 6) o = v.slice(q.at, q.at + 3);
      }
      if (q.p < 0) {
        R[k] = m;
        P[k] = o;
      } else {
        R[k] = M.mm(R[q.p], m);
        P[k] = add(P[q.p], M.app(R[q.p], o));
      }
    });
    return { P, R };
  };
  const ol = k => len(N[I(k)].o),
    H =
      ol('LeftLeg') +
      ol('LeftFoot') +
      ['Spine', 'Spine1', 'Neck', 'Neck1', 'Head', 'Head_'].reduce((s, k) => s + (I(k) < 0 ? 0 : ol(k)), 0),
    S = 1.52 / H;
  const G = {
      16: 'LeftArm',
      17: 'RightArm',
      18: 'LeftForeArm',
      19: 'RightForeArm',
      20: 'LeftHand',
      21: 'RightHand',
      1: 'LeftUpLeg',
      2: 'RightUpLeg',
      4: 'LeftLeg',
      5: 'RightLeg',
      7: 'LeftFoot',
      8: 'RightFoot',
      10: 'LeftToeBase',
      11: 'RightToeBase',
    },
    id = Object.entries(G).map(([k, v]) => [k, I(v)]),
    h = I('Head'),
    e = I('Head_');
  const pose = F.slice(2).map(v => {
    const { P, R } = fk(v),
      J = Array.from({ length: 33 }, () => [0, 0, 0]);
    for (const [k, q] of id) J[k] = mul(P[q], S);
    const a = mul(P[h], S),
      up = unit(sub(P[e], P[h])),
      f = unit(M.app(R[h], [0, 0, 1])),
      x = unit(M.cross(up, f)),
      c = add(a, mul(up, 0.06));
    J[24] = add(c, mul(f, 0.1));
    J[25] = add(c, mul(x, 0.075));
    J[26] = add(c, mul(x, -0.075));
    return J;
  });
  return { pose, dt };
};
/* memes directions, longueurs du corps de l'app (k : variation par personne) */
const LONG = [
  [1, 0.12],
  [4, 0.436],
  [5, 0.436],
  [7, 0.47],
  [8, 0.47],
  [18, 0.262],
  [19, 0.262],
  [20, 0.262],
  [21, 0.262],
];
module.exports.recale = (J, k) => {
  const m = (a, b) => mul(add(J[a], J[b]), 0.5),
    Q = J.map(p => p.slice()),
    h = m(1, 2),
    s = m(16, 17),
    dir = (a, b) => unit(sub(J[b], J[a])),
    put = (a, b, l) => {
      Q[b] = add(Q[a], mul(dir(a, b), l));
    },
    S = add(h, mul(unit(sub(s, h)), 0.545 * k[0])),
    x = dir(2, 1),
    y = dir(17, 16);
  Q[1] = add(h, mul(x, 0.06 * k[1]));
  Q[2] = add(h, mul(x, -0.06 * k[1]));
  Q[16] = add(S, mul(y, 0.184 * k[1]));
  Q[17] = add(S, mul(y, -0.184 * k[1]));
  for (const j of [0, 1]) {
    put(16 + j, 18 + j, 0.262 * k[2]);
    put(18 + j, 20 + j, 0.262 * k[3]);
    put(1 + j, 4 + j, 0.436 * k[4]);
    put(4 + j, 7 + j, 0.47 * k[4]);
  }
  for (const j of [24, 25, 26]) Q[j] = add(S, sub(J[j], s));
  return Q;
};
if (require.main === module)
  for (const f of process.argv.slice(2)) {
    const { pose, dt } = module.exports(f),
      J = pose[Math.floor(pose.length / 2)],
      d = (a, b) => len(sub(J[a], J[b])).toFixed(3);
    console.log(
      f.slice(-9),
      pose.length,
      dt,
      'epaules',
      d(16, 17),
      'bras',
      d(16, 18),
      d(18, 20),
      'cuisse',
      d(1, 4),
      'tibia',
      d(4, 7),
      'nez-sol',
      (J[24][1] - Math.min(J[7][1], J[8][1])).toFixed(2),
      'tronc',
      d(0, 0),
      len(sub(mul(add(J[16], J[17]), 0.5), mul(add(J[1], J[2]), 0.5))).toFixed(3),
    );
  }
