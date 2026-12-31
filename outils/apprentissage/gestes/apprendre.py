"""python apprendre.py dossier sortie.json [pas] : apprend, sur les exemples de simuler.js, quel coup part (x_, y_)
et où le poing arrive (ox_, oy_) -> poids lus par site/lib/reseau/gestes.js. Le dernier morceau sert de contrôle"""
import glob
import json
import os
import sys

import numpy as np
import torch

torch.set_num_threads(12)
D, OUT = sys.argv[1:3]
STEPS = int(sys.argv[3]) if len(sys.argv) > 3 else 12000
NI = 93
SEED = int(sys.argv[4]) if len(sys.argv) > 4 else 3
REEL = sys.argv[5] if len(sys.argv) > 5 else ''
SAUF = sys.argv[6].split(',') if len(sys.argv) > 6 else []
FOIS = int(sys.argv[7]) if len(sys.argv) > 7 else 200


def load(x, y, ni, ny):
    files = sorted(glob.glob(os.path.join(D, x + '*.f32')))
    X = [np.fromfile(f, 'f4').reshape(-1, ni) for f in files]
    Y = [np.fromfile(os.path.join(D, y + os.path.basename(f)[len(x):]), 'f4').reshape(-1, ny) for f in files]
    return np.concatenate(X[:-1]), np.concatenate(Y[:-1]), X[-1], Y[-1]


def learn(x, y, ni, ny, sizes, steps, seed, loss):
    torch.manual_seed(seed)
    X, Y, xv, yv = load(x, y, ni, ny)
    if x == 'x_' and REEL:
        # de vrais coups relevés à l'oeil (mêmes fichiers x_, y_) : chaque ligne de coup répétée FOIS fois
        for f in sorted(glob.glob(os.path.join(REEL, 'x_*.f32'))):
            n = os.path.basename(f)[2:-4]
            if n in SAUF:
                continue
            rx = np.fromfile(f, 'f4').reshape(-1, ni)
            ry = np.fromfile(os.path.join(REEL, 'y_' + n + '.f32'), 'f4').reshape(-1, ny)
            hit = ry[:, 0] > 0
            X = np.concatenate([X] + [rx[hit]] * FOIS + [rx[~hit]] * (FOIS // 4))
            Y = np.concatenate([Y] + [ry[hit]] * FOIS + [ry[~hit]] * (FOIS // 4))
            print('vrais coups', n, int(hit.sum()), len(rx), flush=True)
    mu, sd = X.mean(0), X.std(0) + 1e-3
    norm = lambda a: ((torch.tensor(a) - torch.tensor(mu)) / torch.tensor(sd)).clamp(-6, 6)
    X, Y, xv, yv = norm(X), torch.tensor(Y), norm(xv), torch.tensor(yv)
    print(x, tuple(X.shape), flush=True)
    sizes, L = [ni, *sizes], []
    for a, b in zip(sizes, sizes[1:]):
        L += [torch.nn.Linear(a, b), torch.nn.ReLU()]
    m = torch.nn.Sequential(*L[:-1])
    opt = torch.optim.AdamW(m.parameters(), 3e-3, weight_decay=1e-3)
    sc = torch.optim.lr_scheduler.CosineAnnealingLR(opt, steps)
    for _ in range(steps):
        q = torch.randint(0, len(X), (4096,))
        v = loss(m(X[q] + 0.06 * torch.randn(4096, ni)), Y[q])
        opt.zero_grad()
        v.backward()
        opt.step()
        sc.step()
    r = lambda t: [round(float(v), 4) for v in t.flatten()]
    W = [[l.in_features, l.out_features, r(l.weight.detach().T), r(l.bias.detach())]
         for l in m if isinstance(l, torch.nn.Linear)]
    with torch.no_grad():
        return {'mu': r(torch.tensor(mu)), 'sd': r(torch.tensor(sd)), 'W': W}, m(xv), yv


ce = torch.nn.CrossEntropyLoss(reduction='none')
kind, p, y = learn('x_', 'y_', NI, 2, [160, 64, 4], STEPS, SEED, lambda p, y: (ce(p, y[:, 0].long()) * y[:, 1]).mean())
p, w = p.argmax(1), y[:, 1] == 1
for a, n in enumerate(['rien', 'direct', 'crochet', 'uppercut']):
    q = w & (y[:, 0] == a)
    print(n, 'lu', [round((p[q] == b).float().mean().item(), 3) for b in range(4)])
# le poing arrive à y (haut) et x (dehors), appris cinq fois plus grands
l1 = lambda p, y: torch.nn.functional.smooth_l1_loss(p, y * 5, beta=0.3)
kind['ou'], p, y = learn('ox_', 'oy_', NI + 1, 2, [48, 24, 2], STEPS * 2 // 3, SEED + 7, l1)
print('écart médian haut, côté (m) :', (p / 5 - y).abs().median(0).values.numpy().round(3))
json.dump(kind, open(OUT, 'w', encoding='utf-8'), separators=(',', ':'))
