/* node outils/voix/phrases.js : ecrit phrases.json, tout ce que le coach peut dire : id (texte de l'app)
   et say (texte lu par la voix) */
require('../../site/lib/coach/session.js');
require('../../site/lib/coach/tournage.js');
require('../../site/lib/coach/lecons.js');
require('../../site/lib/jeu/arbitre.js');
require('../../site/lib/jeu/commentaire.js');
require('../../site/lib/jeu/sparring.js');
require('../../site/lib/jeu/etalon.js');
require('../../site/lib/jeu/conseil.js');
const L = [
  ...new Set([
    ...Session.phrases(),
    ...Shoot.phrases(),
    ...Lecons.phrases(),
    ...Object.values(Annonce.SAY),
    ...Object.values(Commentaire.SAY).flat(),
    ...Sparring.phrases(),
    ...Etalon.phrases(),
    ...Conseil.phrases(),
  ]),
];
const say = t => {
  let s = t
    .replace('%', 'pour cent')
    .replace(/Une-deux/g, 'Un, deux')
    .replace(/une-deux/g, 'un, deux')
    .replace(/\bUpper\b/g, 'Uppercut')
    .replace(/\bupper\b/g, 'uppercut')
    .replace(/ :/g, ',')
    .replace('K.-O.', 'K.O.');
  if (!/[.!?]$/.test(t)) {
    /* une annonce */
    s = s.toLowerCase().replace(/(^|, |double )(gauche|droite)/g, '$1la $2');
    s = s[0].toUpperCase() + s.slice(1) + ' !';
  }
  return s;
};
/* les courtes ensemble : la carte graphique lit par paquets de meme longueur */
const A = L.map(id => ({ id, say: say(id) })).sort((a, b) => a.say.length - b.say.length);
require('fs').writeFileSync(__dirname + '/phrases.json', JSON.stringify(A));
console.log(A.length, 'phrases');
