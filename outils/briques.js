/* require('../outils/briques.js')('m3') -> le chemin de la brique site/lib/<thème>/m3.js, où qu'elle soit
   rangée. Les essais et les outils chargent les briques par leur nom : un changement de dossier ne les
   touche pas */
const fs = require('fs'),
  path = require('path'),
  LIB = path.join(__dirname, '..', 'site', 'lib'),
  at = {};
for (const d of fs.readdirSync(LIB))
  if (fs.statSync(path.join(LIB, d)).isDirectory())
    for (const f of fs.readdirSync(path.join(LIB, d))) at[f.replace(/\.js$/, '')] = path.join(LIB, d, f);
module.exports = name => {
  if (!at[name]) throw Error('brique inconnue : ' + name);
  return at[name];
};
