/* the live session reads on the processor: isolate the page once, so that several cores can work (sw.js) */
let touched=false;addEventListener('pointerdown',()=>{touched=true},{once:true});/* never under the finger: then the next visit will do */
if(!window.crossOriginIsolated&&window.isSecureContext&&'serviceWorker'in navigator)navigator.serviceWorker.register('sw.js').then(()=>navigator.serviceWorker.ready).then(()=>{let k='boxe-isole';if(!touched&&performance.now()<2500&&!sessionStorage.getItem(k)){sessionStorage.setItem(k,'1');location.reload()}}).catch(()=>{})
