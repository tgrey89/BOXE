/* no graphics chip for the calculation: isolate the page once, so that several cores can work (sw.js) */
let touched=false;addEventListener('pointerdown',()=>{touched=true},{once:true});/* never under the finger: then the next visit will do */
if(!navigator.gpu&&!window.crossOriginIsolated&&window.isSecureContext&&'serviceWorker'in navigator)navigator.serviceWorker.register('sw.js').then(()=>navigator.serviceWorker.ready).then(()=>{let k='boxe-isole';if(!touched&&!sessionStorage.getItem(k)){sessionStorage.setItem(k,'1');location.reload()}}).catch(()=>{})
