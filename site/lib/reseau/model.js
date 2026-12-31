/* Downloads and runs the networks: the finder of the bag or ball (small, first), the 3D body (large, only
   needed for the calculation) and the light one of the live session */
var Model = (() => {
  const V = 'boxe-3d-1',
    PROBE = [
      185.2749, 107.5608, 0.2821, 0.1751, 1.1188, 0.5667, 104.5241, 195.8713, 0.2621, 0.2056, 1.1183, 0.5974,
      143.3983, 194.0164, 0.2738, 0.2019, 1.1224, 0.5988, 216.1737, 57.2958, 0.283, 0.1511, 1.1381, 0.4769,
      94.8469, 235.9642, 0.2488, 0.2233, 1.2389, 0.5406, 161.6477, 239.6413, 0.2485, 0.2585, 1.2949, 0.561,
      222.8934, 39.5824, 0.2871, 0.1425, 1.186, 0.4509, 145.433, 239.9197, 0.2276, 0.2734, 1.4169, 0.5966,
      158.9952, 239.9278, 0.2197, 0.2922, 1.4755, 0.6319, 226.4675, 31.4575, 0.2849, 0.1411, 1.183, 0.4767,
      144.334, 239.8591, 0.2052, 0.3563, 1.5161, 0.5646, 167.4421, 239.907, 0.2027, 0.351, 1.5734, 0.5744,
      228.8098, 19.4336, 0.2946, 0.138, 1.181, 0.4843, 223.0843, 26.7711, 0.2892, 0.1389, 1.1854, 0.4609,
      233.7185, 22.9957, 0.3067, 0.139, 1.1818, 0.4598, 229.1791, 18.3758, 0.2974, 0.1379, 1.1691, 0.5497,
      223.0291, 27.2058, 0.2745, 0.1387, 1.2049, 0.4686, 237.4192, 21.6683, 0.3085, 0.1386, 1.2192, 0.499,
      216.6602, 57.3663, 0.2517, 0.145, 1.1121, 0.4966, 235.334, 42.7767, 0.263, 0.1439, 1.2807, 0.5097,
      173.6823, 123.5733, 0.215, 0.1593, 1.109, 0.6152, 218.7899, 76.1169, 0.2355, 0.1541, 1.2948, 0.6012,
      164.6931, 132.6789, 0.2075, 0.1696, 1.1703, 0.6101, 193.327, 128.5879, 0.227, 0.1641, 1.2838, 0.6199,
      224.2044, 19.261, 0.2823, 0.1378, 1.2491, 0.4717, 224.3733, 16.5536, 0.2918, 0.1377, 1.1344, 0.5383,
      233.5684, 17.7264, 0.3263, 0.1378, 1.1658, 0.5085, 162.4323, 239.7223, 0.197, 0.3909, 1.3713, 0.6063,
      140.6778, 239.7825, 0.2016, 0.4295, 1.4362, 0.6109, 152.3478, 239.9531, 0.2391, 0.3056, 1.3892, 0.6805,
      136.2303, 238.6734, 0.1919, 0.3778, 1.3915, 0.5862, 180.725, 239.8859, 0.2077, 0.3603, 1.4767, 0.623,
      159.5266, 239.9466, 0.2307, 0.2862, 1.3949, 0.6645,
    ];
  /* pieces of 4 MB: w = runtime (gzip), d = finder, n = body, sizes written by outils/apprentissage/modeles/pack.py; l =
     light body, z = its depth, by outils/apprentissage/squelette/reseau.py */
  const SIZES = {
    'w': [4194304, 901265],
    'd': [4194304, 4194304, 3616139],
    'n': [4194304, 4194304, 4194304, 4194304, 4194304, 4194304, 4194304, 4194304, 4194304, 4194304, 82164],
    'l': [4194304, 2094839],
    'z': [751245],
  };
  const names = k => SIZES[k].map((n, i) => `model/${k}${i}.wasm`),
    sum = a => a.reduce((x, y) => x + y, 0),
    got = {},
    wait = ms => new Promise(r => setTimeout(r, ms));
  /* one piece: kept on the phone when it allows it, tried again when the connection stalls or drops */
  async function piece(url, size) {
    let store = null;
    try {
      store = await caches.open(V);
      const c = await store.match(url);
      if (c) {
        const b = new Uint8Array(await c.arrayBuffer());
        if (b.length === size) {
          got[url] = size;
          return b;
        }
      }
    } catch (e) {
      store = null;
    }
    for (let k = 0; ; k++) {
      const A = new AbortController();
      let timer;
      const alive = () => {
        clearTimeout(timer);
        timer = setTimeout(() => A.abort(), 20000);
      };
      got[url] = 0;
      try {
        alive();
        const r = await fetch(url, { signal: A.signal });
        if (!r.ok) throw Error('code ' + r.status);
        const o = new Uint8Array(size);
        let n = 0;
        if (r.body && r.body.getReader) {
          const R = r.body.getReader();
          for (;;) {
            const { done, value } = await R.read();
            if (done) break;
            alive();
            o.set(value, n);
            n += value.length;
            got[url] = n;
          }
        } else {
          const b = new Uint8Array(await r.arrayBuffer());
          o.set(b);
          n = b.length;
        }
        if (n !== size) throw Error('fichier incomplet');
        got[url] = size;
        if (store) store.put(url, new Response(o)).catch(() => {});
        return o;
      } catch (e) {
        if (k >= 5) {
          got[url] = 0;
          throw Error(
            'Le téléchargement n’a pas abouti : la connexion est trop faible. Réessaie, ce qui est déjà reçu est gardé.',
          );
        }
        await wait(500 * 2 ** k);
      } finally {
        clearTimeout(timer);
      }
    }
  }
  /* one set of pieces, two at a time */
  const sets = {};
  function fetchSet(k) {
    return (
      sets[k] ||
      (sets[k] = (async () => {
        const u = names(k),
          L = [];
        let i = 0;
        const one = async () => {
          while (i < u.length) {
            const j = i++;
            L[j] = await piece(u[j], SIZES[k][j]);
          }
        };
        await Promise.all([one(), one()]);
        const o = new Uint8Array(sum(SIZES[k]));
        let p = 0;
        for (const c of L) {
          o.set(c, p);
          p += c.length;
        }
        return o;
      })().catch(e => {
        delete sets[k];
        throw e;
      }))
    );
  }
  const progress = (...K) => {
    const total = sum(K.map(k => sum(SIZES[k]))),
      n = sum(K.flatMap(names).map(u => got[u] || 0));
    return { got: n, total, part: n / total };
  };
  /* several cores: only on an isolated page (site/sw.js), one core again on a device where it failed to
     start twice */
  const KEY = 'boxe-coeurs',
    mark = v => {
      try {
        localStorage.setItem(KEY, v);
      } catch (e) {}
    },
    tries = () => {
      try {
        return +localStorage.getItem(KEY) || 0;
      } catch (e) {
        return 0;
      }
    },
    cores = () => {
      try {
        const n = navigator.hardwareConcurrency || 2;
        if (!globalThis.crossOriginIsolated || n < 3 || tries() > 1) return 1;
        return Math.min(4, n - 1);
      } catch (e) {
        return 1;
      }
    };
  /* the runtime does one thing at a time */
  let last = Promise.resolve();
  const alone = f => {
    const r = last.then(f, f);
    last = r.catch(() => {});
    return r;
  };
  let rt = null;
  const runtime = () =>
    rt ||
    (rt = (async () => {
      let w;
      if (typeof DecompressionStream !== 'undefined')
        w = await new Response(
          new Blob([await fetchSet('w')]).stream().pipeThrough(new DecompressionStream('gzip')),
        ).arrayBuffer();
      else w = await (await fetch('ort/jsep.wasm')).arrayBuffer();
      const n = cores();
      if (n > 1) mark(tries() + 1);
      ort.env.wasm.numThreads = n;
      ort.env.wasm.wasmBinary = w;
      ort.env.wasm.wasmPaths = { mjs: new URL('ort/jsep.js', location.href).href };
      ort.env.logLevel = 'error';
      delete sets.w;
    })().catch(e => {
      rt = null;
      throw e;
    }));
  function probe() {
    const x = new Float32Array(3 * 65536);
    for (let c = 0; c < 3; c++)
      for (let i = 0; i < 256; i++)
        for (let j = 0; j < 256; j++)
          x[c * 65536 + i * 256 + j] = (Math.sin(j / 17 + c) + Math.cos(i / 23 - c)) * 0.2 + 0.5;
    return x;
  }
  let noGpu = false,
    ready = null;
  async function load() {
    const [bytes] = await Promise.all([fetchSet('n'), runtime()]);
    await free();
    const make = async ep => {
      const s = await ort.InferenceSession.create(bytes, {
          executionProviders: [ep],
          graphOptimizationLevel: 'all',
        }),
        run = async x => {
          const r = await s.run({ image: new ort.Tensor('float32', x, [1, 3, 256, 256]) }),
            d = (await r.p.getData()).slice();
          r.p.dispose && r.p.dispose();
          return d;
        };
      const p = await run(probe());
      let e = 0;
      for (let i = 0; i < PROBE.length; i++)
        e = Math.max(e, Math.abs(p[i] - PROBE[i]) / (i % 6 < 2 ? 40 : 1));
      if (!(e < 0.03)) {
        try {
          await s.release();
        } catch (x) {}
        throw Error('écart ' + e);
      }
      mark(0);
      let ms = 1e9;
      for (let i = 0; i < 3; i++) {
        const t = performance.now();
        await run(probe());
        ms = Math.min(ms, performance.now() - t);
      }
      return {
        run: x =>
          alone(() => run(x)).catch(e => {
            /* the chip was taken back, or no memory left: the next call starts afresh, on the processor */
            if (ep === 'webgpu') noGpu = true;
            ready = null;
            try {
              Promise.resolve(s.release()).catch(() => {});
            } catch (x) {}
            throw e;
          }),
        ep,
        ms,
        cores: ep === 'wasm' ? ort.env.wasm.numThreads : 0,
      };
    };
    return alone(async () => {
      if (navigator.gpu && !noGpu) {
        try {
          return await make('webgpu');
        } catch (e) {
          console.warn('webgpu', e);
        }
      }
      return await make('wasm');
    }).finally(() => {
      delete sets.n;
    });
  }
  /* light network, lib/reseau/leger.js: on the processor, the same answer on every phone */
  let small = null;
  const light = () =>
    small ||
    (small = (async () => {
      const [b, z] = await Promise.all([fetchSet('l'), fetchSet('z'), runtime()]);
      return alone(async () => {
        const s = await ort.InferenceSession.create(b, {
            executionProviders: ['wasm'],
            graphOptimizationLevel: 'all',
          }),
          run = async x => {
            const r = await s.run({ input_1: new ort.Tensor('float32', x, [1, 256, 256, 3]) });
            return { points: r.Identity.data, three: r.Identity_4.data, there: r.Identity_1.data[0] };
          };
        let ms = 1e9;
        for (let i = 0; i < 4; i++) {
          const t = performance.now(),
            r = await run(new Float32Array(196608).fill(0.5));
          if (!r.points.every(Number.isFinite)) throw Error('lecture illisible');
          ms = Math.min(ms, performance.now() - t);
        }
        mark(0);
        delete sets.l;
        return {
          run: x => alone(() => run(x)),
          depth: Light.unpack(z.buffer),
          ep: 'wasm',
          ms,
          cores: ort.env.wasm.numThreads,
          light: true,
        };
      });
    })().catch(e => {
      small = null;
      throw e;
    }));
  /* finder: on the processor, a few pictures are enough. Given back before the body network starts, to
     save memory */
  let seek = null;
  const finder = () =>
    seek ||
    (seek = (async () => {
      const [b] = await Promise.all([fetchSet('d'), runtime()]);
      return alone(() =>
        ort.InferenceSession.create(b, { executionProviders: ['wasm'], graphOptimizationLevel: 'all' }).then(
          s => {
            mark(0);
            return s;
          },
        ),
      );
    })().catch(e => {
      seek = null;
      throw e;
    }));
  async function free() {
    const s = seek;
    if (!s) return;
    seek = null;
    try {
      const q = await s;
      await alone(() => q.release());
    } catch (e) {}
  }
  async function find(x) {
    const s = await finder();
    return alone(async () => {
      const r = await s.run({ images: new ort.Tensor('float32', x, [1, 3, 640, 640]) });
      return [(await r.output0.getData()).slice(), (await r.output1.getData()).slice()];
    });
  }
  return {
    find,
    finder,
    light,
    progress,
    ahead: () => fetchSet('n'),
    load: async () => {
      await free();
      return (
        ready ||
        (ready = load().catch(e => {
          ready = null;
          throw e;
        }))
      );
    },
  };
})();
