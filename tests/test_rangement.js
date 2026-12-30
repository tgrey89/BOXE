/* node tests/test_rangement.js : the rules of the folder (docs/RANGEMENT.md), checked on what git would
   publish */
const cp = require('child_process'),
  fs = require('fs'),
  path = require('path'),
  ROOT = path.join(__dirname, '..');
let bad = 0;
const no = (rule, L) => {
  if (L.length) {
    bad++;
    console.log('FAUX', rule + ' :', L.slice(0, 8).join(', '));
  } else console.log('ok  ', rule);
};
const git = a =>
  cp.execFileSync('git', a, { cwd: ROOT, encoding: 'utf8', maxBuffer: 1e8 }).split('\0').filter(Boolean);
let F;
try {
  F = git(['ls-files', '-z', '--cached', '--others', '--exclude-standard']).filter(f =>
    fs.existsSync(path.join(ROOT, f)),
  );
} catch (e) {
  console.log('ok   pas de dépôt git ici : rien à contrôler');
  process.exit(0);
}
const TOP = [
  '.gitattributes',
  '.gitignore',
  '.nojekyll',
  '.vscode',
  'CLAUDE.md',
  'README.md',
  'analyse_python',
  'demarrer.bat',
  'docs',
  'index.html',
  'outils',
  'package-lock.json',
  'package.json',
  'serveur.js',
  'site',
  'tests',
];
no(
  'rien de nouveau à la racine',
  [...new Set(F.map(f => f.split('/')[0]))].filter(x => !TOP.includes(x)),
);
no(
  'rien de personnel publié',
  F.filter(
    f =>
      /^(donnees|local|captures)\//.test(f) ||
      /\.(mov|mp4|m4v|avi|heic|jpe?g|png|npz|npy|skill|zip|pt|onnx|torchscript|env|key|pem)$/i.test(f),
  ),
);
no(
  'gros fichiers seulement dans site/ort, model et voice',
  F.filter(f => !/^site\/(ort|model|voice)\//.test(f) && fs.statSync(path.join(ROOT, f)).size > 1.5e6),
);
no(
  'noms simples (sans espace ni accent)',
  F.filter(f => !/^[\w.\/-]+$/.test(f)),
);
no(
  'pas de copie ni de brouillon',
  F.filter(f => /(copie|copy|backup|brouillon|\.bak|\.orig|\.tmp|~$|_old|[-_]v\d+\.)/i.test(f)),
);
const text = F.filter(
  f =>
    /\.(js|py|sh|md|json|html|bat|yml)$/.test(f) &&
    !/^site\/(ort|three|lib\/body)/.test(f) &&
    f !== 'tests/test_rangement.js',
);
no(
  'pas de chemin de ce PC',
  text.filter(f => /[A-Z]:[\\/]+Users[\\/]/i.test(fs.readFileSync(path.join(ROOT, f), 'utf8'))),
);
const html = fs.readFileSync(path.join(ROOT, 'site/index.html'), 'utf8');
no(
  'site/ ne charge rien d’ailleurs',
  [...html.matchAll(/(?:src|href)="(https?:[^"]+)"/g)].map(m => m[1]),
);
no(
  'chaque script de la page existe',
  [...html.matchAll(/<script src="([^"]+)"/g)]
    .map(m => m[1])
    .filter(s => !fs.existsSync(path.join(ROOT, 'site', s))),
);
/* against what is online: a changed site/ needs a new number, or nobody can tell which version a phone
   runs. Only on main, which is what gets published: a working branch keeps the old number */
const number = s => (s.match(/n: '([\d.]+)'/) || [])[1];
let old = null,
  moved = [];
try {
  if (git(['rev-parse', '--abbrev-ref', 'HEAD']).join('').trim() !== 'main') throw Error('autre branche');
  moved = git(['diff', '-z', '--name-only', 'origin/main', '--', 'site']);
  old = number(git(['show', 'origin/main:site/lib/version.js']).join(''));
} catch (e) {}
no(
  'nouveau numéro dans site/lib/version.js quand site/ change',
  old && old === number(fs.readFileSync(path.join(ROOT, 'site/lib/version.js'), 'utf8')) ? moved : [],
);
no(
  'chaque test est lancé par npm test',
  F.filter(f => /^tests\/test_.*\.js$/.test(f))
    .map(f => f.slice(11, -3))
    .filter(t => !fs.readFileSync(path.join(__dirname, 'tout.js'), 'utf8').includes(`'${t}'`)),
);
process.exit(bad ? 1 : 0);
