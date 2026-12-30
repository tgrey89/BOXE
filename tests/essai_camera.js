/* node tests/essai_camera.js : what goes wrong with a real phone. Camera switched while leaving, page
   hidden, camera cut, Back during the preparation, engine lost, damaged storage. In Chromium with a fake
   camera and a fake network */
const { chromium } = require('playwright'),
  { serve } = require('../serveur.js');
let bad = 0;
const ok = (n, v, x = '') => {
  if (!v) bad++;
  console.log(v ? 'ok  ' : 'FAUX', n, x);
};
const FAKE = s =>
  s +
  ';Model.load=async()=>({ep:"wasm",cores:1,ms:50,run:async()=>{if(window.BREAK)throw Error("moteur perdu");await new Promise(y=>setTimeout(y,50));const o=new Float32Array(198);for(let i=0;i<33;i++){o[6*i]=128+(i%3)*20;o[6*i+1]=40+i*5;o[6*i+4]=1;o[6*i+5]=.01}return o}});Model.light=Model.load;';
const srv = serve({ change: { 'model.js': FAKE } }).listen(0, '127.0.0.1', async () => {
  const url = 'http://localhost:' + srv.address().port + '/',
    b = await chromium.launch({
      args: [
        '--use-fake-ui-for-media-stream',
        '--use-fake-device-for-media-stream',
        '--autoplay-policy=no-user-gesture-required',
      ],
    });
  const open = async init => {
      const x = await b.newContext({ viewport: { width: 390, height: 760 } }),
        p = await x.newPage();
      p.E = [];
      p.on('pageerror', e => p.E.push(e.message));
      p.on('console', m => /Content Security Policy/.test(m.text()) && p.E.push(m.text().slice(0, 200)));
      await p.addInitScript(() => {
        window.TR = [];
        window.LOCKS = 0;
        const g = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
        navigator.mediaDevices.getUserMedia = async c => {
          if (window.SLOW) await new Promise(y => setTimeout(y, 1200));
          const s = await g(c);
          TR.push(...s.getTracks());
          return s;
        };
        Object.defineProperty(navigator, 'wakeLock', {
          value: {
            request: async () => {
              LOCKS++;
              return { release: async () => {} };
            },
          },
        });
      });
      if (init) await p.addInitScript(init);
      await p.goto(url);
      return p;
    },
    live = p => p.evaluate(() => TR.filter(t => t.readyState === 'live').length),
    ses = p => p.waitForFunction(() => !document.getElementById('ses').hidden, null, { timeout: 15000 });
  const T = [
    async () => {
      const p = await open();
      await p.click('#cb');
      await p.click('#cgo');
      await ses(p);
      await p.waitForTimeout(500);
      await p.evaluate(() => {
        window.SLOW = true;
      });
      await p.click('#sfl');
      await p.click('#sen');
      await p.waitForTimeout(3500);
      ok('caméra éteinte après la séance', (await live(p)) === 0 && !p.E.length, p.E.join());
    },
    async () => {
      const p = await open();
      await p.click('#cb');
      await p.click('#cgo');
      await ses(p);
      await p.waitForTimeout(500);
      const a = await p.evaluate(() => LOCKS);
      await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
      await p.waitForTimeout(200);
      ok('écran gardé allumé au retour', (await p.evaluate(() => LOCKS)) > a);
      await p.evaluate(() => {
        const t = TR[TR.length - 1];
        t.stop();
        t.dispatchEvent(new Event('ended'));
      });
      await p.waitForTimeout(300);
      ok(
        'caméra coupée : pause et message',
        /caméra s’est arrêtée/.test(await p.textContent('#snote')) &&
          (await p.textContent('#spa')) === 'Reprendre',
      );
      await p.click('#spa');
      await p.waitForTimeout(1500);
      ok(
        'reprise : caméra rouverte',
        (await live(p)) === 1 && (await p.textContent('#spa')) === 'Pause' && !p.E.length,
        p.E.join(),
      );
      await p.evaluate(() => {
        window.BREAK = true;
      });
      await p.waitForFunction(() => !document.getElementById('err').hidden, null, { timeout: 5000 });
      ok('moteur perdu : message, caméra éteinte', (await live(p)) === 0);
      await p.evaluate(() => {
        window.BREAK = false;
      });
      await p.click('#cgo');
      await ses(p);
      ok('nouvelle séance possible ensuite', true);
    },
    async () => {
      const p = await open();
      await p.route('**/coach.mp3', () => {});
      await p.click('#cb');
      await p.click('#cblind');
      await p.waitForTimeout(300);
      await p.evaluate(() => document.getElementById('cback').click());
      await p.waitForTimeout(6500);
      ok('Retour annule la préparation', await p.evaluate(() => document.getElementById('ses').hidden));
    },
    async () => {
      const p = await open(() => {
        localStorage.setItem(
          'boxe-profiles',
          '[null,{"name":"x"},{"id":1,"name":"Test","cm":176,"sex":"male","shape":{"reach":1,"shoulder":1,"legs":1}}]',
        );
        localStorage.setItem('boxe-profile', '1');
        localStorage.setItem('boxe-sessions', '{"a":1}');
      });
      await p.click('#me');
      ok(
        'profils abîmés écartés',
        (await p.evaluate(() => document.querySelectorAll('#pl0 .on').length)) === 1 && !p.E.length,
        p.E.join(),
      );
      await p.click('[data-h]').catch(() => {});
      await p.evaluate(() => document.getElementById('cb').click());
      ok(
        'historique abîmé écarté',
        (await p.evaluate(() => !document.getElementById('coa').hidden)) && !p.E.length,
        p.E.join(),
      );
    },
  ];
  await Promise.all(T.map(f => f().catch(e => ok('essai interrompu', false, e.message.slice(0, 200)))));
  await b.close();
  srv.close();
  process.exit(bad ? 1 : 0);
});
