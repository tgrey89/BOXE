/* the filming mode without a camera: every move asked for is marked, one beep each, never while the coach
   speaks. node tests/test_tournage.js */
require('../site/lib/coach/tournage.js');
let bad = 0;
const ok = (n, x, d = '') => {
  bad += !x;
  console.log(x ? 'ok  ' : 'FAUX', n, d);
};
for (const [part, steps] of Object.entries(Shoot.PARTS)) {
  let t = 0,
    until = 0,
    talk = 0,
    beeps = 0,
    v;
  const s = Shoot(
    {
      busy: () => t < until,
      say(x) {
        if (t < until) talk++;
        until = t + 0.4 + 0.065 * x.length;
      },
    },
    () => {
      if (t < until) talk++;
      beeps++;
    },
    part,
  );
  do {
    v = s.tick(t);
    t += 0.08;
  } while (!v.done && t < 400);
  const n = k => s.marks.filter(m => m.k === k).length;
  ok(part + ' : va au bout en moins de 4 min 30', v.done && t < 270, t.toFixed(0) + ' s');
  ok(
    'chaque geste est noté',
    steps.every(q => !q.k || n(q.k) === (q.n || 1)),
  );
  ok('un bip par geste', beeps === s.marks.filter(m => !m.d).length, beeps);
  ok('le coach ne se coupe pas', !talk);
  ok(
    'instants dans l’ordre, espacés',
    s.marks.every((m, i, A) => !i || m.t - A[i - 1].t > 1.5),
  );
}
const V = JSON.parse(require('fs').readFileSync(__dirname + '/../site/voice/coach.json', 'utf8')),
  no = Shoot.phrases().filter(p => !V[p]);
ok('chaque phrase est enregistrée', !no.length, no.join(' | '));
process.exit(bad ? 1 : 0);
