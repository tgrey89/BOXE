/* The profile of a boxer: name, height, body, and what he measured. No screen, no storage.
   Profil.ok(p): can it be used. text(p, app) / read(text): the file to keep, and the profile found in it or
   null. shape(asset, cm, { span, shoulder, inseam }): cm measured, 0 or nothing = average -> { shape, wrong:
   [name, usual cm] or null }. usual(asset, cm): the average lengths in cm */
(function (g) {
  const KIND = 'boxe-profil',
    AVERAGE = { reach: 1, shoulder: 1, legs: 1 },
    /* a length further from the average than this share is a typing error */
    FAR = 0.15,
    OF = { span: 'reach', shoulder: 'shoulder', inseam: 'legs' };
  const ok = p =>
    !!p &&
    typeof p.name === 'string' &&
    p.cm >= 120 &&
    p.cm <= 220 &&
    ['male', 'female'].includes(p.sex) &&
    !!p.shape &&
    Object.keys(AVERAGE).every(k => p.shape[k] > 0.5 && p.shape[k] < 2);
  const tape = (asset, cm, shape) => {
      const t = g.Shape.tape(asset, cm / 100, shape);
      return { span: 100 * t.span, shoulder: 100 * t.shoulder, inseam: 100 * t.inseam };
    },
    usual = (asset, cm) => tape(asset, cm, AVERAGE);
  function shape(asset, cm, got) {
    const U = usual(asset, cm),
      t = {};
    for (const k in OF) {
      t[k] = (got[k] || U[k]) / 100;
      if (!(Math.abs((100 * t[k]) / U[k] - 1) < FAR)) return { shape: null, wrong: [k, Math.round(U[k])] };
    }
    const s = g.Shape.untape(asset, cm / 100, t);
    for (const k in OF) if (!got[k]) s[OF[k]] = 1;
    return { shape: s, wrong: null };
  }
  const clean = p => ({
    id: Number.isFinite(p.id) ? p.id : null,
    name: p.name.trim().slice(0, 20),
    cm: +p.cm,
    sex: p.sex,
    shape: { reach: +p.shape.reach, shoulder: +p.shape.shoulder, legs: +p.shape.legs },
    how: ['video', 'ruban'].includes(p.how) ? p.how : 'moyen',
  });
  const text = (p, app) => JSON.stringify({ kind: KIND, app, profil: clean(p) }, null, 1);
  function read(s) {
    try {
      const o = JSON.parse(s);
      return o.kind === KIND && ok(o.profil) && o.profil.name.trim() ? clean(o.profil) : null;
    } catch (e) {
      return null;
    }
  }
  g.Profil = { ok, tape, usual, shape, text, read, OF };
})(typeof window !== 'undefined' ? window : globalThis);
