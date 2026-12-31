/* Les vrais coups relevés à l'oeil sur des combats enregistrés (carnets de site/lib/commun/carnet.js).
   Releve(fichier.json) -> [{ nom, carnet: lu, debut: s, axe: degrés, plages: [[de, à]] s du film, coups:
   [{ t: s du film, h: 0 gauche 1 droite, k: d c u, b: au corps, q: type incertain }] }].
   Le fichier, à côté des carnets, n'est jamais publié : [{ nom, carnet: "x.txt", coups: "102.1Ld 110.2Rdb
   60.9Rcb?", plages: [[99, 114]] (sinon du premier au dernier coup), axe: degrés (sinon celui du
   carnet) }] */
const fs = require('fs'),
  path = require('path'),
  BRIQUE = require('../../briques.js');
require(BRIQUE('carnet'));
module.exports = file =>
  JSON.parse(fs.readFileSync(file, 'utf8')).map(f => {
    const carnet = Carnet.open(fs.readFileSync(path.join(path.dirname(file), f.carnet), 'utf8')),
      last = k => carnet.notes.filter(n => n[1] === k).pop(),
      coups = f.coups
        .trim()
        .split(/\s+/)
        .map(x => {
          const m = x.match(/^([\d.]+)([LR])([dcu])(b?)(\??)$/);
          if (!m) throw Error(f.nom + ' : coup illisible ' + x);
          return { t: +m[1], h: 'LR'.indexOf(m[2]), k: m[3], b: !!m[4], q: !!m[5] };
        });
    const debut = last('fight')[0];
    return {
      nom: f.nom,
      carnet,
      debut,
      axe: f.axe ?? (last('axe') || [0, 0, 0])[2],
      plages: f.plages || [[Math.max(debut - carnet.film, coups[0].t - 2), coups[coups.length - 1].t + 1.5]],
      coups,
    };
  });
