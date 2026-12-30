/* the live session reads on the processor: isolate the page once, so that several cores can work (sw.js) */
let touched = false,
  early = null; /* button of the fight touched before the page could answer: arene.js does it when ready */
addEventListener(
  'click',
  e => {
    const b = e.target.closest('#go,#cal,#spa');
    if (b && !b.onclick) early = b;
  },
  true,
);
addEventListener(
  'pointerdown',
  () => {
    touched = true;
  },
  { once: true },
); /* never under the finger: then the next visit will do */
if (!window.crossOriginIsolated && window.isSecureContext && 'serviceWorker' in navigator)
  navigator.serviceWorker
    .register('sw.js')
    .then(() => navigator.serviceWorker.ready)
    .then(() => {
      let k = 'boxe-isole';
      if (!touched && performance.now() < 2500 && !sessionStorage.getItem(k)) {
        sessionStorage.setItem(k, '1');
        addEventListener(
          'click',
          e => {
            const b = e.target.closest('#cb,#me');
            if (b) sessionStorage.setItem('boxe-clic', b.id);
          },
          true,
        );
        location.reload();
      }
    })
    .catch(() => {});
/* a tap while the old page was going away: done again on the new one */
addEventListener('load', () => {
  const b = sessionStorage.getItem('boxe-clic');
  if (b) {
    sessionStorage.removeItem('boxe-clic');
    document.getElementById(b).click();
  }
});
