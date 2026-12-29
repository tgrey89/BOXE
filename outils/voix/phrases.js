/* node outils/voix/phrases.js : writes phrases.json, everything the coach can say */
require('../../site/lib/session.js');require('fs').writeFileSync(__dirname+'/phrases.json',JSON.stringify(Session.phrases()));console.log(Session.phrases().length,'phrases');
