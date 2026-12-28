"""Arm-through-body check on the real mesh surface.
The trunk and head are described by ellipses measured every 3 cm on the rest mesh; arm skin vertices are brought
back into the frame of the bone carrying each slice and tested against it."""
import numpy as np, torch

def build(body, opt, n_arm=260, seed=0):
    V, arm, headw, Wd = body['V'], body['arm'], body['headw'], body['Wd']; bh = body['bh']
    z = lambda b: float(bh[opt.index(b), 2])
    core = (arm < .05) & (Wd[:, [opt.index(b) for b in ('clavicle.L', 'clavicle.R')]].sum(1) < .6)
    slices = []                                   # (bone index, z0, centre xy, radii xy)
    step = .03
    for bone, z0, z1 in (('root', z('root') - .02 if 'root' in opt else 0, z('spine05')), ('spine05', z('spine05'), z('spine03')),
                         ('spine03', z('spine03'), z('spine01')), ('spine01', z('spine01'), z('neck01')),
                         ('head', z('head'), V[:, 2].max())):
        lo_z = min(z0, z1); hi_z = max(z0, z1)
        for a in np.arange(lo_z, hi_z - 1e-6, step):
            p = V[core & (V[:, 2] >= a - .01) & (V[:, 2] < a + step + .01)]
            p = p[np.abs(p[:, 0]) < (.11 if bone == 'head' else .20)]
            if len(p) < 12: continue
            lo, hi = np.percentile(p[:, :2], 3, 0), np.percentile(p[:, :2], 97, 0)
            slices.append((opt.index(bone), a + step/2, (lo+hi)/2, (hi-lo)/2))
    # arm surface: everything past the upper third of the upper arm (the root of the arm is naturally inside the shoulder)
    idx = []
    rng = np.random.default_rng(seed)
    for s in (0, 1):
        sh, el = body['shoulder_rest'][s], body['elbow_rest'][s]
        side = (np.sign(V[:, 0]) == (1 if s == 0 else -1)) & (arm > .6)
        along = (V - sh) @ (el - sh) / ((el - sh) @ (el - sh))
        cand = np.where(side & (along > .4) & (body['fore'] < .99))[0]
        cand2 = np.where(side & (body['fore'] > .5))[0]
        pool = np.union1d(cand, cand2)
        idx.append(rng.choice(pool, min(n_arm//2, len(pool)), replace=False))
    return slices, np.concatenate(idx)

def depth(slices, pts, GR, Gt, extra=0.0):
    """penetration depth [m] of pts[T,N,3] inside the trunk/head, shape [T,N]; extra = thickness added round a point"""
    out = torch.zeros(pts.shape[:2])
    for b in sorted({s[0] for s in slices}):
        sl = [s for s in slices if s[0] == b]
        zc = torch.tensor([s[1] for s in sl], dtype=pts.dtype); ce = torch.tensor(np.array([s[2] for s in sl]), dtype=pts.dtype)
        rad = torch.tensor(np.array([s[3] for s in sl]), dtype=pts.dtype) + extra
        q = torch.einsum('tij,tni->tnj', GR[:, b], pts - Gt[:, b][:, None])
        rr = torch.sqrt((((q[..., None, :2] - ce)/rad)**2).sum(-1) + 1e-9)          # [T,N,slices]
        d = torch.relu(1 - rr) * rad.min(-1).values
        d = torch.where((q[..., 2:] - zc).abs() < .025, d, torch.zeros_like(d))
        out = torch.maximum(out, d.amax(-1))
    return out
