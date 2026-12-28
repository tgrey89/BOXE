/* node tests/tout.js : every test without a browser */
const cp=require('child_process'),path=require('path');let bad=0;for(const t of ['ball','arm','run','session']){const r=cp.spawnSync(process.execPath,[path.join(__dirname,'test_'+t+'.js')],{encoding:'utf8'});console.log(r.status?'ECHEC':'ok',t);if(r.status){bad++;console.log(r.stdout,r.stderr)}}process.exit(bad);
