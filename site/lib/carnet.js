/* The notebook of a recorded fight: what was read, what was understood, what it did. No camera, no screen,
   no clock. Read again by outils/combat/relire.js.
   Carnet(head) -> { read(t, q, W, H), note(t, kind, data), text(film) }. t: s; film: instant at which the
   video starts */
(function (g) {
  const r3 = x => Math.round(x * 1000) / 1000,
    r1 = x => Math.round(x * 10) / 10;
  function Carnet(head = {}) {
    const reads = [],
      notes = [];
    let R = '',
      size = '';
    /* one reading: [t, delay of the reading, points px, joints m, doubt, feet cut] or [t, delay, null]
       when nobody was seen */
    function read(t, late, q, W, H, cut) {
      const s = W + 'x' + H;
      if (s !== size) {
        size = s;
        note(t, 'image', { W, H });
      }
      if (!q) return reads.push([r3(t), r3(late), null]);
      const k = JSON.stringify(q.R.map(r3));
      if (k !== R) {
        R = k;
        note(t, 'R', q.R.map(r3));
      }
      reads.push([
        r3(t),
        r3(late),
        q.P.flatMap(p => [r1(p[0]), r1(p[1])]),
        q.J.flatMap(p => p.map(r3)),
        q.U ? Array.from(q.U, r3) : null,
        cut ? 1 : 0,
        q.wait ? 1 : 0,
      ]);
    }
    function note(t, kind, data) {
      notes.push([r3(t), kind, data]);
    }
    return {
      read,
      note,
      get size() {
        return reads.length;
      },
      text: film =>
        JSON.stringify({ kind: 'combat', ...head, film: film === null ? null : r3(film), notes, reads }),
    };
  }
  /* the other way: readings as Joueur wants them */
  Carnet.open = text => {
    const c = JSON.parse(text),
      three = (L, n) => Array.from({ length: L.length / n }, (_, i) => L.slice(n * i, n * i + n)),
      Rs = c.notes.filter(n => n[1] === 'R'),
      image = (c.notes.find(n => n[1] === 'image') || [])[2];
    return {
      ...c,
      reads: c.reads.map(([t, late, P, J, U, cut, wait]) => ({
        t,
        late,
        q: P
          ? { P: three(P, 2), J: three(J, 3), U, cut: !!cut, wait: !!wait, size: image && [image.W, image.H] }
          : null,
        R: (Rs.filter(n => n[0] <= t).pop() || Rs[0] || [0, 0, [1, 0, 0, 0, 1, 0, 0, 0, 1]])[2],
      })),
    };
  };
  g.Carnet = Carnet;
})(typeof window !== 'undefined' ? window : globalThis);
