/* The menus: a <select data-choice="columns"> becomes a row of buttons, every answer in sight. The select
   stays the one that knows: the pages read and write its value as before. Loaded last */
(function () {
  const VALUE = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value');

  function choice(s) {
    const box = document.createElement('div');
    box.className = 'choice';
    box.style.setProperty('--n', s.dataset.choice);
    box.setAttribute('role', 'group');
    box.setAttribute('aria-label', s.parentElement.firstChild.textContent.trim());
    const all = [...s.options].map(o => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = o.textContent.trim();
      b.onclick = () => {
        if (s.value === o.value) return;
        s.value = o.value;
        s.dispatchEvent(new Event('change'));
      };
      return [o, b];
    });
    const paint = () => all.forEach(([o, b]) => b.setAttribute('aria-pressed', o.selected));
    /* a value written by the page does not send any event */
    Object.defineProperty(s, 'value', {
      get: () => VALUE.get.call(s),
      set(x) {
        VALUE.set.call(s, x);
        paint();
      },
    });
    s.addEventListener('change', paint);
    s.classList.add('chosen');
    s.tabIndex = -1;
    s.setAttribute('aria-hidden', 'true');
    box.append(...all.map(x => x[1]));
    s.after(box);
    paint();
  }
  document.querySelectorAll('select[data-choice]').forEach(choice);
})();
