/* node tests/test_profil.js : the profile, its measures and its file */
const S = __dirname + '/../site/';
(0, eval)(
  require('fs')
    .readFileSync(S + 'lib/commun/body.js', 'utf8')
    .replace('var BODY', 'globalThis.BODY'),
);
['commun/m3', 'lecture/shape', 'commun/profil'].forEach(f => require(`../site/lib/${f}.js`));
let bad = 0;
const ok = (n, x, d = '') => {
  bad += !x;
  console.log(x ? 'ok  ' : 'FAUX', n, d);
};
for (const sex of ['male', 'female']) {
  const A = BODY[sex],
    U = Profil.usual(A, 175),
    none = Profil.shape(A, 175, {}).shape;
  ok(sex + ' : rien de mesuré, proportions moyennes', Object.values(none).join() === '1,1,1');
  const s = Profil.shape(A, 175, { span: U.span + 6 }).shape,
    t = Profil.tape(A, 175, s);
  ok('envergure seule : retrouvée', Math.abs(t.span - U.span - 6) < 0.01, t.span.toFixed(1));
  ok('le reste ne bouge pas', s.shoulder === 1 && s.legs === 1);
  const all = { span: U.span - 4, shoulder: U.shoulder + 2, inseam: U.inseam + 3 },
    b = Profil.tape(A, 175, Profil.shape(A, 175, all).shape);
  ok(
    'trois mesures : retrouvées',
    Object.keys(all).every(k => Math.abs(b[k] - all[k]) < 0.01),
  );
  const w = Profil.shape(A, 175, { span: 17.8 });
  ok('faute de frappe refusée', !w.shape && w.wrong[0] === 'span', w.wrong.join());
}
const P = {
  id: 5,
  name: 'Léa',
  cm: 168,
  sex: 'female',
  shape: { reach: 1.03, shoulder: 1, legs: 1 },
  how: 'ruban',
};
ok('fichier relu à l’identique', JSON.stringify(Profil.read(Profil.text(P, '3.28'))) === JSON.stringify(P));
const spoil = f => {
  const o = JSON.parse(Profil.text(P, '3.28'));
  f(o);
  return Profil.read(JSON.stringify(o));
};
ok(
  'fichiers abîmés refusés',
  [
    Profil.read(''),
    Profil.read('null'),
    Profil.read('{"marks":[]}'),
    spoil(o => (o.kind = 'x')),
    spoil(o => (o.profil.cm = 900)),
    spoil(o => delete o.profil.shape.legs),
    spoil(o => (o.profil.name = ' ')),
  ].every(x => x === null),
);
process.exit(bad ? 1 : 0);
