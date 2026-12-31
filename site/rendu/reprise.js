/* The knock-out on the screen: the fall at low speed, then the same punch from other places, as on
   television (ralenti.js chooses the views). A touch skips it.
   Reprise({ film: Ralenti(), C: Combat(), ring, son, onEnd(asked) }) -> { fall(), show(asked) -> false when
   there is nothing to see, close(), tick(s) -> true when it drew the picture, on, playing }
   asked: seen again from the page of the end */
function Reprise({ film, C, ring, son, onEnd }) {
  const { $, put } = Page;
  let ko = null;
  function board(name, on) {
    $('ring').classList.toggle('tv', on);
    put('tvn', name);
    if (on) {
      const w = $('wipe');
      w.className = '';
      void w.offsetWidth;
      w.className = 'on';
    }
  }
  const S = {
    get on() {
      return !!ko;
    },
    get playing() {
      return !!(ko && ko.views);
    },
    fall() {
      ko = { views: null };
    },
    show(asked) {
      const L = film.plan();
      if (!L.length) return false;
      ko = { views: L, i: 0, u: 0, asked, on: false };
      board(L[0].name, true);
      return true;
    },
    close() {
      const asked = !!(ko && ko.asked);
      ko = null;
      board('', false);
      onEnd(asked);
    },
    /* s: { dt, time, tall, sharp } */
    tick({ dt, time, tall, sharp }) {
      const L = ko.views;
      ko.u += dt;
      if (ko.u > L[ko.i].long + 0.35) {
        ko.i++;
        ko.u = 0;
        ko.on = false;
        if (ko.i >= L.length) S.close();
        else board(L[ko.i].name, true);
        return false;
      }
      const q = film.at(L[ko.i], ko.u, tall ? 1.5 : 1);
      if (q.on && !ko.on) {
        ko.on = true;
        ring.hit(film.blow.e, C.F[1 - film.blow.e.by], time);
        son.play('corps', 1, 0, 0.5);
      }
      q.bones.forEach((b, i) => {
        ring.pose(i, b);
        ring.state(i, C.F[i], time);
      });
      ring.cam.position.set(...q.cam);
      ring.cam.lookAt(...q.look);
      ring.draw(innerWidth, innerHeight, dt * 0.25, sharp);
      return true;
    },
  };
  board('', false);
  return S;
}
