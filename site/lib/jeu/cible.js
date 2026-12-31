/* Where a punch of the person lands on the other boxer: there where his fist arrives, never at random. No
   screen, no camera.
   Cible() -> of({ kind, h, low, to: { y, x } }) -> { zone: place on the face (combat.js), left, up: m from
   the middle of the belly, seen by him, name }. to: lib/reseau/gestes.js. saw(p): a punch that is over; his usual
   side is learnt, only what differs from it counts */
(function (g) {
  if (typeof require === 'function') ['../reglages/reglages.js', '../commun/m3.js'].forEach(f => require(f));
  const { MOUTH, EYES, SIDE, USUAL, KEEP, BELLY, FLANK, WIDE } = g.REGLAGES.cible,
    { clamp, median } = g.M3;
  function Cible() {
    const seen = {},
      key = p => p.kind + p.h + (p.low ? 'b' : '');
    return {
      saw(p) {
        if (!p.to) return;
        const L = (seen[key(p)] = seen[key(p)] || []);
        L.push(p.to.x);
        if (L.length > KEEP) L.shift();
      },
      of(p) {
        const L = seen[key(p)] || [],
          /* few punches seen: between the usual side of all and his own */
          usual = median([...L, ...Array(Math.max(1, 3 - L.length)).fill(USUAL[p.kind])]),
          off = p.to.x - usual,
          out = p.h ? -1 : 1,
          /* his right side is the left side of the other one: the first of each pair of the face */
          near = p.h ? 0 : 1,
          { y } = p.to;
        if (p.low) {
          const left = p.kind === 'c' ? out * FLANK : out * clamp(off, -WIDE, WIDE);
          return {
            left,
            up: clamp(y - BELLY.at, -BELLY.down, BELLY.up),
            name: p.kind === 'c' ? (p.h ? 'flanc' : 'foie') : y > BELLY.at + 0.08 ? 'plexus' : 'ventre',
          };
        }
        const high = y > EYES[p.kind],
          under = y < MOUTH[p.kind];
        let zone;
        if (p.kind === 'c') zone = high ? near : 4 + near;
        else if (p.kind === 'u') zone = high ? 2 : 3;
        else if (Math.abs(off) > SIDE) {
          const s = off > 0 ? near : 1 - near;
          zone = under ? 4 + s : s;
        } else zone = under ? 3 : 2;
        return { zone, name: ['œil', 'œil', 'nez', 'menton', 'joue', 'joue'][zone] };
      },
    };
  }
  /* e: event of combat.js -> « Crochet gauche, foie » */
  Cible.text = e =>
    `${{ d: 'Direct', c: 'Crochet', u: 'Uppercut' }[e.k]} ${e.h ? 'droit' : 'gauche'}, ${e.spot || (e.body ? 'corps' : 'tête')}`;
  g.Cible = Cible;
})(typeof window !== 'undefined' ? window : globalThis);
