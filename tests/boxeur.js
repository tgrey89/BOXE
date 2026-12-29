/* A simulated boxer in front of the camera, for test_combat.js and essai_combat.js: boxer(pose) -> { P px, J m } as lib/leger.js gives. Needs M3 */
function boxeur(W, H, K) { const M = M3;
/* camera axes, m: x right of the picture (his left), y down, z away. o: { dx, down, turn, wide, fists: [left, right] from the shoulder } */
const HIGH = [[-.06, .02, -.27], [.06, .02, -.27]], LOW = [[.12, .5, .02], [-.12, .5, .02]];
function boxer({ x = 0, dx = 0, down = 0, turn = 0, wide = .4, fists = HIGH } = {}) { const c = Math.cos(turn), s = Math.sin(turn), rot = p => [p[0]*c-p[2]*s, p[1], p[0]*s+p[2]*c], J = Array.from({ length: 33 }, () => [0, 0, 0]), at = (i, p) => { J[i] = p; }; for (const j of [0, 1]) { const g = j ? -1 : 1, sh = M.add(rot([g*.18, 0, 0]), [dx, -.5+down, 0]), w = M.add(sh, rot(fists[j])), v = M.sub(w, sh), L = Math.min(.55, M.len(v)), h = Math.sqrt(Math.max(0, .28*.28-L*L/4)), m = M.mul(v, .5), q = M.unit(M.sub([g*.35, 1, 0], M.mul(v, M.dot([g*.35, 1, 0], v)/M.dot(v, v)))); at(16+j, sh); at(18+j, M.add(M.add(sh, m), M.mul(q, h))); at(20+j, w); at(1+j, [g*.1, down*.5, 0]); at(4+j, [g*wide*.45, .42+down*.3, -.05]); at(7+j, [g*wide/2, .85, 0]); } for (const i of [24, 25, 26]) at(i, [dx, -.75+down, -.05]); return { J, P: J.map(p => [W/2+K*(p[0]+x), H/2+K*p[1]]), U: null }; }
return { boxer, HIGH, LOW }; }
if (typeof module !== 'undefined') module.exports = boxeur;
