/* The referee of the fight: who may start, when to wait, when it ends. No camera, no screen, no clock.
   Arbitre({ round }) -> tick(t, see, hp) -> { phase, text, count, left, fresh }. see: null when nobody was read lately, else what whole() says. phase: place, count, fight, lost, end. fresh: a new start, the usual place of the boxer has to be learnt again */
(function (g) {
/* the network also places what is out of the picture. Head and knees must fall inside; the ankles may be a little below (a small room), then the feet are not judged: seen */
function whole(P, W, H) { const inside = i => P[i][0] > 0 && P[i][0] < W && P[i][1] > .01*H && P[i][1] < .99*H; const near = i => inside(i-3) && P[i][1] < 1.1*H; return { feet: near(7) && near(8), seen: inside(7) && inside(8), head: [24, 25, 26].every(inside) }; }
function Arbitre({ round = 120 } = {}) { let phase = 'place', since = null, gone = null, from = 0, used = 0, last = null, S = { tick, get phase() { return phase; } };
  function tick(t, see, hp = [100, 100]) { const dt = last === null ? 0 : Math.max(0, Math.min(.5, t-last)); last = t; let fresh = false; const ok = see && see.feet && see.head, out = (text, count = null) => ({ phase, text, count, left: Math.max(0, round-used), fresh });
    if (phase === 'end') return out('Fin du combat');
    gone = see ? null : gone === null ? t : gone;
    if (phase === 'fight') { used += dt; if (hp[0] <= 0 || hp[1] <= 0 || used >= round) { phase = 'end'; return out('Fin du combat'); } if (gone !== null && t-gone > .8) { phase = 'lost'; since = null; } else return out(''); }
    if (phase === 'count') { if (gone !== null && t-gone > .6) { phase = used ? 'lost' : 'place'; since = null; } else { const n = 3-(t-from); if (n <= 0) { phase = 'fight'; return out('Boxe !'); } return out(see && !see.seen ? 'Recule un peu si tu peux' : 'En garde', Math.ceil(n)); } }
    /* place, lost: a second in full view, then the count */
    if (!ok) since = null; else if (since === null) since = t; if (since !== null && t-since >= .8) { phase = 'count'; from = t; fresh = true; return out('En garde', 3); }
    return out(!see ? phase === 'lost' ? 'Je ne te vois plus' : 'Place-toi devant la caméra' : !see.feet ? 'Recule : je ne vois pas tes pieds' : !see.head ? 'Recule : je ne vois pas ta tête' : 'Ne bouge plus'); }
  return S; }
/* what is said while he takes his place, far from the screen: Annonce()(t, v, busy) -> sentence or ''. v: what tick() gives. All of it is in outils/voix/phrases.js */
const SAY = { place: 'Place-toi face au téléphone, à trois mètres, le corps entier dans l’image.', aim: 'Frappe toujours vers le téléphone.', feet: 'Recule un peu : je ne vois pas tes pieds.', back: 'Reviens dans l’image, face au téléphone.' }, AGAIN = 8 /* s */;
function Annonce() { let was = null, aimed = false, last = -99; return (t, v, busy) => { const say = k => { last = t; return SAY[k]; }, p = v.phase, fresh = p !== was; was = p; if (p === 'place') return fresh ? say('place') : !busy && t-last > AGAIN && /pieds/.test(v.text) ? say('feet') : ''; if (p === 'count' && !aimed) { aimed = true; return say('aim'); } return p === 'lost' && fresh ? say('back') : ''; }; }
Annonce.SAY = SAY; g.Annonce = Annonce; Arbitre.whole = whole; g.Arbitre = Arbitre;
})(typeof window !== 'undefined' ? window : globalThis);
