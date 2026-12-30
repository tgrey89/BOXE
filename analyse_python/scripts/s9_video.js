// in: out/index.html out: render/%05d.jpg (reconstruction seen from the camera) usage: node s9_video.js
// <workdir>
const { chromium } = require('playwright'),
  fs = require('fs'),
  path = require('path');
(async () => {
  const W = path.resolve(process.argv[2]);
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
  const p = await b.newPage({ viewport: { width: 600, height: 1100 }, deviceScaleFactor: 1 }),
    E = [];
  p.on('pageerror', e => E.push(e.message));
  await p.goto('file://' + W + '/out/_local.html');
  await p.waitForTimeout(1500);
  const n = await p.evaluate(() => {
    const c = document.getElementById('v'),
      h = Math.round(540 / D.cam.aspect);
    c.style.width = '540px';
    c.style.height = h + 'px';
    c.style.border = '0';
    camView = true;
    setMode('real');
    return D.n;
  });
  fs.rmSync(W + '/render', { recursive: true, force: true });
  fs.mkdirSync(W + '/render');
  for (let i = 0; i < n; i++) {
    const u = await p.evaluate(i => {
      setFrame(i);
      render();
      return document.getElementById('v').toDataURL('image/jpeg', 0.92);
    }, i);
    fs.writeFileSync(`${W}/render/${String(i).padStart(5, '0')}.jpg`, Buffer.from(u.split(',')[1], 'base64'));
  }
  fs.unlinkSync(W + '/out/_local.html');
  if (E.length) {
    console.error(E);
    process.exit(1);
  }
  await b.close();
})();
