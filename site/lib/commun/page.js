/* What every page needs: its elements, and what the phone remembers. Not in the worker.
   $(id); put(id, text): writes only what changes. Store: get / set any value, read / write a plain text;
   a phone that refuses the storage gives the default and forgets */
(function (g) {
  const $ = i => document.getElementById(i),
    put = (i, t) => {
      if ($(i).textContent !== t) $(i).textContent = t;
    },
    KEY = 'boxe-';
  const Store = {
    read(k) {
      try {
        return localStorage.getItem(KEY + k);
      } catch (e) {
        return null;
      }
    },
    write(k, x) {
      try {
        localStorage.setItem(KEY + k, x);
      } catch (e) {}
    },
    get(k, d) {
      try {
        return JSON.parse(Store.read(k)) ?? d;
      } catch (e) {
        return d;
      }
    },
    set(k, x) {
      Store.write(k, JSON.stringify(x));
    },
  };
  g.Page = { $, put, Store };
})(window);
