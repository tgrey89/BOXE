/* Who reads the body on the pictures: lecteur.js beside the page if the phone accepts it, else inside.
   Lecture(cam) -> { find() -> Promise of { read(t), apart, cores }, kept from one fight to the next;
   forget(): after a failure }. Shows how much of the model is there */
function Lecture(cam) {
  const { $, put } = Page;
  let reader = null;
  const step = p => {
    $('bi').style.width = Math.round(100 * p) + '%';
    put('wt', p < 1 ? 'Téléchargement du modèle 3D' : 'Préparation du modèle 3D');
  };
  /* beside the page */
  function beside() {
    return new Promise((yes, no) => {
      if (!window.Worker || !window.createImageBitmap || !window.OffscreenCanvas)
        return no(Error('non géré'));
      const w = new Worker('lecteur.js');
      let wait = null,
        slow = null;
      const fail = e => {
        clearTimeout(slow);
        w.terminate();
        no(e);
        if (wait) {
          wait.no(e);
          wait = null;
        }
      };
      w.onerror = e => fail(Error(e.message || 'lecteur arrêté'));
      w.onmessage = e => {
        const m = e.data;
        if (m.error) return fail(Error(m.error));
        if (m.part !== undefined) {
          step(m.part);
          /* everything is there and it does not start: not here */
          if (m.part >= 1 && !slow) slow = setTimeout(() => fail(Error('trop long')), 40000);
          return;
        }
        if (m.ready) {
          clearTimeout(slow);
          return yes({
            apart: true,
            cores: m.cores,
            read: async t => {
              const W = cam.videoWidth,
                H = cam.videoHeight,
                pic = await createImageBitmap(cam);
              return new Promise((yes, no) => {
                wait = { yes, no };
                w.postMessage({ t, W, H, pic }, [pic]);
              });
            },
          });
        }
        if (wait) {
          const k = wait;
          wait = null;
          k.yes(m.seen);
        }
      };
      w.postMessage({ load: true });
    });
  }
  /* in the page: slower, for a phone that refuses the worker */
  async function inside() {
    const tk = setInterval(() => step(Model.progress('w', 'l', 'z').part), 300);
    try {
      const model = await Model.light(),
        read = Reader(model);
      return { apart: false, cores: model.cores, read: t => read(cam, cam.videoWidth, cam.videoHeight, t) };
    } finally {
      clearInterval(tk);
    }
  }
  const find = () =>
    reader ||
    (reader = beside()
      .catch(e => {
        console.warn('lecteur à part', e.message);
        return inside();
      })
      .catch(e => {
        reader = null;
        throw e;
      }));
  return {
    find,
    step,
    forget() {
      reader = null;
    },
  };
}
