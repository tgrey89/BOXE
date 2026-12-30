// in: out/index.html   usage: node s11_coach_video.js <workdir> [std|plus ...]
// out: coach3d/<style>/pip/%05d.jpg (small orbiting 3D), coach3d/<style>/r<i>/%04d.jpg (one full-width shot
// per remark:
//      slow replay of the fault, then the marks), coach3d/manifest.json {remarks:[{index,frame,frames}]}
const { chromium } = require('playwright'),
  fs = require('fs'),
  path = require('path');
(async () => {
  const W = path.resolve(process.argv[2]),
    styles = process.argv.length > 3 ? process.argv.slice(3) : ['plus', 'std'],
    O = W + '/coach3d';
  const lib = require.resolve('three/build/three.min.js');
  fs.writeFileSync(
    W + '/out/_local.html',
    fs
      .readFileSync(W + '/out/index.html', 'utf8')
      .replace('https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js', 'file://' + lib),
  );
  const b = await chromium.launch({
    args: [
      '--use-gl=swiftshader',
      '--enable-unsafe-swiftshader',
      '--ignore-gpu-blocklist',
      '--allow-file-access-from-files',
    ],
  });
  const p = await b.newPage({ viewport: { width: 1200, height: 1600 } }),
    E = [];
  p.on('pageerror', e => E.push(e.message));
  await p.goto('file://' + W + '/out/_local.html');
  await p.waitForTimeout(1500);
  const sized = (w, h) =>
    p.evaluate(
      ([w, h]) => {
        document.querySelector('main').style.maxWidth = 'none';
        const c = document.getElementById('v');
        c.style.width = w + 'px';
        c.style.height = h + 'px';
        c.style.border = '0';
      },
      [w, h],
    );
  const save = async (f, fn, a) => {
    const u = await p.evaluate(fn, a);
    fs.writeFileSync(f, Buffer.from(u.split(',')[1], 'base64'));
  };
  const info = await p.evaluate(() => {
    stop();
    return { n: D.n, fps: D.fps, r: OBS.map(o => ({ index: o.i, frame: o.f, from: o.from })) };
  });
  const HOLD = Math.round(2.9 * info.fps);
  info.r.forEach(r => {
    r.slow = Math.max(24, (r.frame - r.from) * 4);
    r.frames = r.slow + HOLD;
  });
  for (const s of styles) {
    fs.rmSync(`${O}/${s}`, { recursive: true, force: true });
    fs.mkdirSync(`${O}/${s}/pip`, { recursive: true });
    await sized(384, 420);
    await p.evaluate(s => {
      closeCard();
      setStyle(s);
      setMode('real');
      camView = false;
      tg.copy(tg0);
    }, s);
    for (let i = 0; i < info.n; i++)
      await save(
        `${O}/${s}/pip/${String(i).padStart(5, '0')}.jpg`,
        ([i, n]) => {
          az = views['34'][0] + 1.9 * Math.sin((Math.PI * i) / (n - 1)) - 0.5;
          el = 0.3;
          dist = 3.5;
          setFrame(i);
          render();
          return document.getElementById('v').toDataURL('image/jpeg', 0.92);
        },
        [i, info.n],
      );
    await sized(1080, 1400);
    for (const [k, r] of info.r.entries()) {
      const d = `${O}/${s}/r${k}`;
      fs.mkdirSync(d, { recursive: true });
      for (let i = 0; i < r.frames; i++)
        await save(
          `${d}/${String(i).padStart(4, '0')}.jpg`,
          ([k, i, r]) => {
            const o = OBS[k],
              S = shot(o),
              V = views['34'],
              u = Math.min(1, i / r.slow),
              e = u * u * (3 - 2 * u);
            let da = S[0] - V[0];
            da -= 2 * Math.PI * Math.round(da / 2 / Math.PI);
            const w = Math.max(0, i - r.slow) / (r.frames - r.slow);
            az = V[0] + da * (0.35 + 0.65 * e) + 0.22 * Math.sin(w * Math.PI);
            el = V[1] + (S[1] - V[1]) * e;
            dist = 3.4 + (S[2] - 3.4) * e;
            dist *= 1 + (o.name == 'other_drop' || o.name.startsWith('guard') ? 0.14 : 0.34) * e;
            tg.lerpVectors(tg0, S[3], e);
            tg.addScaledVector(
              V3([Math.cos(az), 0, -Math.sin(az)]),
              (o.name == 'other_drop' || o.name.startsWith('guard') ? 0.04 : -0.2) * e,
            );
            if (i == 0) ((bad = badParts(o)), paint());
            const q = o.from + (o.f - o.from) * u;
            if (i <= r.slow) {
              setFrame(q);
              tintBody();
            }
            if (i == r.slow) markOn(o);
            render();
            return document.getElementById('v').toDataURL('image/jpeg', 0.9);
          },
          [k, i, r],
        );
      await p.evaluate(() => {
        markOff();
        tg.copy(tg0);
      });
    }
  }
  fs.writeFileSync(O + '/manifest.json', JSON.stringify({ remarks: info.r }));
  fs.unlinkSync(W + '/out/_local.html');
  await b.close();
  if (E.length) {
    console.error(E);
    process.exit(1);
  }
})();
