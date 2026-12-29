/* node outils/voix/phrases.js : writes phrases.json, everything the coach can say */
require('../../site/lib/session.js');require('../../site/lib/tournage.js');const L=[...new Set([...Session.phrases(),...Shoot.phrases()])];require('fs').writeFileSync(__dirname+'/phrases.json',JSON.stringify(L));console.log(L.length,'phrases');
