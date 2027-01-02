/* node tests/tout.js : every test without a browser, all at the same time */
const cp = require('child_process'),
  path = require('path');
Promise.all(
  [
    'ball',
    'ecart',
    'presence',
    'posture',
    'arm',
    'coups',
    'esquive',
    'tournage',
    'leger',
    'run',
    'profil',
    'session',
    'lecons',
    'combat',
    'briques',
    'sparring',
    'entree',
    'appuis',
    'esquives',
    'serveur',
    'rangement',
  ].map(
    t =>
      new Promise(y =>
        cp.execFile(
          process.execPath,
          [path.join(__dirname, 'test_' + t + '.js')],
          { encoding: 'utf8', maxBuffer: 1e8 },
          (e, out, err) => {
            console.log(e ? 'ECHEC' : 'ok', t);
            if (e) console.log(out, err);
            y(!e);
          },
        ),
      ),
  ),
).then(r => process.exit(r.every(Boolean) ? 0 : 1));
