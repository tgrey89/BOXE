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
  cp
    .execFileSync('git', a, {
      cwd: ROOT,
      encoding: 'utf8',
      maxBuffer: 1e8,
      stdio: ['ignore', 'pipe', 'ignore'],
    })
    .split('\0')
    .filter(Boolean);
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
    !/^site\/(ort|rendu\/three|lib\/commun\/body)/.test(f) &&
    f !== 'tests/test_rangement.js',
);
no(
  'pas de chemin de ce PC',
  text.filter(f => /[A-Z]:[\\/]+Users[\\/]/i.test(fs.readFileSync(path.join(ROOT, f), 'utf8'))),
);
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8'),
  PAGES = ['index.html', 'combat.html'];
no(
  'site/ ne charge rien d’ailleurs',
  PAGES.flatMap(p => [...read('site/' + p).matchAll(/(?:src|href)="(https?:[^"]+)"/g)].map(m => m[1])),
);
/* what each page and the reader load, in order */
const loads = Object.fromEntries([
  ...PAGES.map(p => [p, [...read('site/' + p).matchAll(/<script src="([^"]+)"/g)].map(m => m[1])]),
  [
    'lecteur.js',
    [
      ...read('site/lecteur.js')
        .match(/importScripts\(([^)]*)\)/)[1]
        .matchAll(/'([^']+)'/g),
    ].map(m => m[1]),
  ],
]);
const each = f => Object.entries(loads).flatMap(([page, L]) => f(L).map(x => page + ' > ' + x));
no(
  'chaque script chargé existe, une seule fois',
  each(L => L.filter((s, i) => !fs.existsSync(path.join(ROOT, 'site', s)) || L.indexOf(s) !== i)),
);
/* where things go in site/: pages and what a browser wants at the top, the rest by theme */
const SITE = ['index.html', 'combat.html', 'menu.css', 'sw.js', 'lecteur.js'],
  DIRS = ['pages', 'camera', 'rendu', 'lib', 'model', 'ort', 'combat', 'voice', 'img'],
  THEMES = ['reglages', 'reseau', 'lecture', 'jeu', 'coach', 'commun'],
  LEARN = ['gestes', 'squelette', 'modeles'];
no(
  'site/ rangé par thème (docs/RANGEMENT.md)',
  F.filter(f => f.startsWith('site/')).filter(f => {
    const p = f.split('/');
    if (p.length === 2) return !SITE.includes(p[1]);
    if (!DIRS.includes(p[1])) return true;
    return p[1] === 'lib' && (p.length !== 4 || !THEMES.includes(p[2]));
  }),
);
no(
  'outils/apprentissage/ : un dossier par réseau',
  F.filter(f => f.startsWith('outils/apprentissage/')).filter(f => !LEARN.includes(f.split('/')[2])),
);
const code = F.filter(
    f => /^site\/(lib\/\w+\/|pages\/|camera\/|rendu\/)?\w+\.js$/.test(f) && f !== 'site/lib/commun/body.js',
  ),
  used = new Set([...Object.values(loads).flat(), 'sw.js', 'lecteur.js']);
no(
  'chaque script de site/ sert à une page',
  code.map(f => f.slice(5)).filter(f => !used.has(f)),
);
/* a brick says what it needs: './x.js' required for the tests, g.X in its code */
const home = {};
for (const f of [...code.filter(f => f.startsWith('site/lib/')), 'site/lib/commun/body.js'])
  for (const m of read(f).matchAll(/(?:\bg\.|^var |^const |\()([A-Z]\w*) ?= ?/gm))
    home[m[1]] = home[m[1]] || f.slice(5);
const bricks = L => L.filter(s => s.startsWith('lib/') && s !== 'lib/commun/body.js');
no(
  'une brique est chargée après celles dont elle a besoin',
  each(L =>
    bricks(L).flatMap(s =>
      [...read('site/' + s).matchAll(/'\.(\.\/\w+)?\/(\w+\.js)'/g)]
        .map(m => 'lib/' + (m[1] ? m[1].slice(2) : s.split('/')[1]) + '/' + m[2])
        .filter(n => !L.slice(0, L.indexOf(s)).includes(n))
        .map(n => s + ' avant ' + n),
    ),
  ),
);
no(
  'une page charge toutes les briques utilisées',
  each(L =>
    bricks(L).flatMap(s =>
      [...new Set([...read('site/' + s).matchAll(/\bg\.([A-Z]\w*)/g)].map(m => home[m[1]]))]
        .filter(h => h && !L.includes(h))
        .map(h => s + ' sans ' + h),
    ),
  ),
);
/* readable: 110 columns, long texts left aside */
const bare = l =>
  l
    .replace(/'(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*"|`[^`]*`/g, "''")
    .replace(/`.*$/, '')
    .replace(/\/(?:[^/\\]|\\.)+\/\w*/g, '');
no(
  'lignes de 110 colonnes au plus, longs textes à part',
  F.filter(f => /\.js$/.test(f) && !/^site\/(ort|rendu\/three|lib\/commun\/body)/.test(f)).flatMap(f =>
    read(f)
      .split(/\r?\n/)
      .map((l, i) => (l.length > 110 && bare(l).length > 110 ? f + ':' + (i + 1) : ''))
      .filter(Boolean),
  ),
);
/* one place for what everybody uses. viewer.js is copied as a whole into the page that is given away: it
   keeps its own */
const ONCE = [
    [/=\s*\(\w+, \w+, \w+\) =>\s*Math\.max\(\w+, Math\.min\(/, 'M3.clamp', ['site/lib/commun/m3.js']],
    [/\* \(3 - 2 \* \w+\)/, 'M3.ease', ['site/lib/commun/m3.js']],
    [/Math\.atan2\(Math\.sin\(/, 'M3.wrap', ['site/lib/commun/m3.js']],
    [/\.getUserMedia\(/, 'askCamera', ['site/camera/image.js']],
    [/localStorage/, 'Page.Store', ['site/lib/commun/page.js', 'site/lib/reseau/model.js']],
  ],
  ours = code.filter(f => f !== 'site/rendu/viewer.js');
no(
  'pas de fonction commune recopiée',
  ONCE.flatMap(([re, name, ok]) =>
    ours.filter(f => !ok.includes(f) && re.test(read(f))).map(f => f + ' (prendre ' + name + ')'),
  ),
);
/* a setting has one home: reglages.js for the fight, reglages_coach.js for the session */
require('../site/lib/reglages/reglages.js');
require('../site/lib/reglages/reglages_coach.js');
no(
  'un réglage ne s’écrit que dans son fichier de réglages',
  ours
    .filter(f => !/reglages/.test(f))
    .flatMap(f => {
      const s = read(f),
        names = [];
      for (const [R, sets] of [
        ['REGLAGES', REGLAGES],
        ['REGLAGES_COACH', REGLAGES_COACH],
      ])
        for (const k in sets)
          if (new RegExp('\\b' + R + '\\.' + k + '\\b').test(s))
            names.push(...Object.keys(sets[k]).filter(n => /^[A-Z]/.test(n)));
      return names
        .filter(n => new RegExp('(?:const|let|,)\\s+' + n + ' = [-\\d\\[{]').test(s))
        .map(n => f + ' ' + n);
    }),
);
/* against what is online: a changed site/ needs a new number, or nobody can tell which version a phone
   runs. Only on main, which is what gets published: a working branch keeps the old number */
const number = s => (s.match(/n: '([\d.]+)'/) || [])[1];
let old = null,
  moved = [];
try {
  if (git(['rev-parse', '--abbrev-ref', 'HEAD']).join('').trim() !== 'main') throw Error('autre branche');
  moved = git(['diff', '-z', '--name-only', 'origin/main', '--', 'site']);
  /* before version 3.10 the bricks were not sorted by theme */
  for (const at of ['commun/', ''])
    try {
      old = old || number(git(['show', 'origin/main:site/lib/' + at + 'version.js']).join(''));
    } catch (e) {}
} catch (e) {}
no(
  'nouveau numéro dans site/lib/commun/version.js quand site/ change',
  old && old === number(fs.readFileSync(path.join(ROOT, 'site/lib/commun/version.js'), 'utf8')) ? moved : [],
);
no(
  'chaque test est lancé par npm test',
  F.filter(f => /^tests\/test_.*\.js$/.test(f))
    .map(f => f.slice(11, -3))
    .filter(t => !fs.readFileSync(path.join(__dirname, 'tout.js'), 'utf8').includes(`'${t}'`)),
);
process.exit(bad ? 1 : 0);
