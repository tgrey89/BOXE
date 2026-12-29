"""python apprendre.py dossier sortie.json [pas] : apprend quel coup part, sur x_*.f32 et y_*.f32 (simuler.js) -> poids lus par site/lib/gestes.js"""
import numpy as np, torch, glob, json, sys, os
torch.set_num_threads(12); torch.manual_seed(1); D = sys.argv[1]; NI = 91; steps = int(sys.argv[3]) if len(sys.argv) > 3 else 5000
xs = sorted(glob.glob(os.path.join(D, 'x_*.f32'))); X = [np.fromfile(f, 'f4').reshape(-1, NI) for f in xs]; Y = [np.fromfile(f.replace('x_', 'y_'), 'f4').reshape(-1, 2) for f in xs]
xv, yv = torch.tensor(X[-1]), torch.tensor(Y[-1]); X, Y = np.concatenate(X[:-1]), np.concatenate(Y[:-1]); mu, sd = X.mean(0), X.std(0)+1e-3; print(X.shape, 'parts', np.bincount(Y[:, 0].astype(int))/len(Y))
f = lambda x: ((x-torch.tensor(mu))/torch.tensor(sd)).clamp(-6, 6); X, Y = f(torch.tensor(X)), torch.tensor(Y); xv = f(xv)
sizes = [NI, 40, 24, 4]; m = torch.nn.Sequential(*[q for i in range(3) for q in ([torch.nn.Linear(sizes[i], sizes[i+1])]+([torch.nn.ReLU()] if i < 2 else []))]); opt = torch.optim.AdamW(m.parameters(), 3e-3, weight_decay=1e-3); sc = torch.optim.lr_scheduler.CosineAnnealingLR(opt, steps); ce = torch.nn.CrossEntropyLoss(reduction='none')
for i in range(steps):
    q = torch.randint(0, len(X), (4096,)); x = X[q]+.06*torch.randn(4096, NI); l = (ce(m(x), Y[q, 0].long())*Y[q, 1]).mean(); opt.zero_grad(); l.backward(); opt.step(); sc.step()
    if i % 1000 == 999:
        with torch.no_grad():
            p = m(xv).argmax(1); w = yv[:, 1] == 1; y = yv[:, 0].long(); print(i+1, round(l.item(), 4), 'vu sur boxeurs inconnus :', [[round(((p == b) & (y == a) & w).sum().item()/max(1, ((y == a) & w).sum().item()), 3) for b in range(4)] for a in range(4)], flush=True)
r = lambda t: [round(float(v), 4) for v in t.flatten()]
json.dump({'mu': r(torch.tensor(mu)), 'sd': r(torch.tensor(sd)), 'W': [[l.in_features, l.out_features, r(l.weight.detach().T), r(l.bias.detach())] for l in m if isinstance(l, torch.nn.Linear)]}, open(sys.argv[2], 'w'), separators=(',', ':'))
