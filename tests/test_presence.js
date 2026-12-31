/* leaving the picture: cut off at the end, filled in the middle, and a head that goes out during a punch
   changes nothing. node tests/test_presence.js */
const BRIQUE = require('../outils/briques.js');
for (const f of ['m3', 'presence']) require(BRIQUE(f));
let bad = 0;
const ok = (n, x, d = '') => {
  bad += !x;
  console.log(x ? 'ok  ' : 'FAUX', n, d);
};
const W = 720,
  H = 1280,
  /* x: middle of the body on the picture; u: doubt */
  read = (x, u = 0.03, size = 300) => ({
    P: Array.from({ length: 33 }, (_, i) => [x + 10 * (i % 5) - 20, 600 + (i === 1 || i === 2 ? size : 0)]),
    J: Array.from({ length: 33 }, () => [x / 400, 0, 0]),
    U: Array(33).fill(u),
  }),
  jump = L => Math.max(...L.slice(1).map((o, t) => Math.abs(o.P[15][0] - L[t].P[15][0])));
{
  const L = Array.from({ length: 60 }, (_, t) => read(300 - 5 * t));
  const wrong = [read(-60, 0.06), read(-150, 0.07)];
  const all = [...L, ...wrong, ...Array(12).fill(wrong[1])],
    none = all.map((_, t) => t >= 62),
    k = Presence.keep(all, none, W, H, 30);
  ok('parti pour de bon : la fin est coupée', k.n === 60, k.n + ' images gardées sur ' + all.length);
  ok('parti pour de bon : rien d’inventé', !k.out.some(Boolean) && jump(k.obs) <= 5);
}
{
  const L = Array.from({ length: 40 }, () => read(-40)),
    k = Presence.keep([...Array.from({ length: 40 }, () => read(200)), ...L], [], W, H, 30);
  ok('hors cadre mais bien lu : tout est gardé', k.n === 80 && !k.out.some(Boolean));
}
{
  const L = Array.from({ length: 80 }, (_, t) => (t > 30 && t < 41 ? read(100) : read(t < 35 ? 100 : 210))),
    none = L.map((_, t) => t > 30 && t < 41),
    k = Presence.keep(L, none, W, H, 30);
  ok('sorti puis revenu : passage en douceur', k.n === 80 && jump(k.obs) < 12, jump(k.obs) + ' px par image');
  ok(
    'sorti puis revenu : marqué comme douteux',
    k.out.filter(Boolean).length === 10 && k.obs[35].U[20] > 0.1,
  );
}
{
  const L = Array.from({ length: 120 }, (_, t) => read(t < 70 ? 200 : 100)),
    k = Presence.keep(
      L,
      L.map((_, t) => t >= 70 && t < 105),
      W,
      H,
      30,
    );
  ok('parti, puis une main devant la caméra : coupé au départ', k.n === 70, k.n + '');
}
{
  /* what was really read once he had left: clothes on a hook, small and doubtful, now and then */
  const L = Array.from({ length: 110 }, (_, t) => (t < 70 ? read(200) : read(170, 0.08, 120))),
    k = Presence.keep(
      L,
      L.map((_, t) => t >= 70 && t % 7 > 3),
      W,
      H,
      30,
    );
  ok('parti, un vêtement pris pour lui : coupé au départ', k.n === 70, k.n + '');
}
{
  const L = Array.from({ length: 80 }, (_, t) => read(-40, t === 40 ? 0.06 : 0.03));
  ok('une image floue dans un coup : laissée', !Presence.keep(L, [], W, H, 30).out.some(Boolean));
}
process.exit(bad ? 1 : 0);
