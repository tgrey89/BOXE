"""Validation with a known truth.    python tests/synthetic.py [--build 0.70] [--noise 4]
A boxing motion stored in donnees/motion.npz (a real one: never published) is replayed on a body whose build differs from the one the fit assumes,
seen by a known camera; the 2D points are noised and the hidden hand is dropped; silhouettes are drawn from the mesh.
The fit only gets those 2D data. The errors against the truth are printed and written to synthetic_result.json."""
import argparse, json, os, subprocess, sys, tempfile
import cv2, numpy as np
here = os.path.dirname(os.path.abspath(__file__)); S = os.path.join(here, '..', 'scripts'); sys.path.insert(0, S)
import fitcore
from geom import gloves, velocity
ap = argparse.ArgumentParser(); ap.add_argument('--build', type=float, default=.70); ap.add_argument('--noise', type=float, default=4.)
ap.add_argument('--noise3', type=float, default=.14, help='noise of the direct 3D estimate, per bone direction (0.14 = 8 degrees)')
ap.add_argument('--out', default='synthetic_result.json'); a = ap.parse_args()
mo = dict(np.load(os.path.join(here, '..', '..', 'donnees', 'motion.npz')))
W, H, fps, f, R = int(mo['w']), int(mo['h']), float(mo['fps']), float(mo['f']), mo['R']; cc = np.array([W/2, H/2])
def body(build):
    d = tempfile.mkdtemp(); cfg = os.path.join(d, 'config.json')
    json.dump(dict(video='none', workdir=d, athlete=dict(height_m=float(mo['height']), sex='male', build=build)), open(cfg, 'w', encoding='utf-8'))
    subprocess.run([sys.executable, os.path.join(S, 's5_body.py'), cfg], check=True, capture_output=True)
    return dict(np.load(os.path.join(d, 'body.npz')))
gt, est = body(a.build), body(.58)
opt = [str(x) for x in gt['opt']]; bpar = gt['bpar']; bh = gt['bh']; V, Wd, Kw = gt['V'], gt['Wd'], gt['Kw']
GR = mo['GR']; T = len(GR); KV = Kw @ V; pr = (KV[11]+KV[12])/2
Gt = np.zeros((T, len(opt), 3)); Gt[:,0] = mo['pelvis'] - np.einsum('tij,j->ti', GR[:,0], pr)
for i in range(1, len(opt)):
    p = bpar[i]; Gt[:,i] = Gt[:,p] + np.einsum('tij,j->ti', GR[:,p], bh[i]) - np.einsum('tij,j->ti', GR[:,i], bh[i])
kv = np.nonzero(Kw.sum(0))[0]
def posed(n, idx=slice(None)):
    return sum(Wd[idx,b:b+1]*(V[idx]@GR[n,b].T + Gt[n,b]) for b in range(len(opt)) if Wd[idx,b].max() > 0)
kp = np.stack([Kw[:,kv] @ posed(n, kv) for n in range(T)])
proj = lambda p: f*(p@R.T)[...,:2]/(p@R.T)[...,2:] + cc
rng = np.random.default_rng(0); xy = proj(kp) + rng.normal(0, a.noise, (T,24,2)); w = np.ones((T,24)); w[:,17:23] = .3; w[:,:5] = 1.8
w[:,[8,10]] *= (mo['vis_right'] > .35)[:,None]          # hidden right arm, as in the real footage
masks = []
for n in range(T):
    uv = (proj(posed(n))/2).astype(np.int32); im = np.zeros((H//2, W//2), np.uint8)
    for tri in uv[gt['F']]: cv2.fillConvexPoly(im, tri, 1)
    masks.append(im)
bag = {k: mo['bag_'+k] for k in ('hook','u','s0','s1','r')}
punches = [(int(n), str(s), str(k)) for n, s, k in zip(mo['punch_frame'], mo['punch_hand'], mo['punch_kind'])]
scene = dict(f=f, R=R, cc=cc, fps=fps, size=(W,H), occluders=[])
dirs = np.stack([kp[:,list(q)].mean(1)-kp[:,list(p)].mean(1) for p, q in fitcore.BONES3], 1); dirs /= np.linalg.norm(dirs, axis=2, keepdims=True)
slow = np.repeat(rng.normal(0, a.noise3, (T//12+1,)+dirs.shape[1:]), 12, 0)[:T]          # errors that last 12 frames, not only jitter
dirs = dirs + slow + rng.normal(0, a.noise3/2, dirs.shape); dirs /= np.linalg.norm(dirs, axis=2, keepdims=True)
res = fitcore.fit(est, dict(xy=xy, w=w, masks=np.array(masks), dir3=dirs, sig3=np.tile([.14,.14,.17,.17,.11,.11,.12,.12,.14,.12,.09], (T,1))), scene, bag, punches)
e = res['kp'] - kp
rel = lambda k: k - (k[:,[11]] + k[:,[12]])/2
def cm(x): return [round(float(np.median(x))*100,1), round(float(np.percentile(x,95))*100,1)]
out = dict(build_truth=a.build, noise_px=a.noise, note='[median, p95] in cm unless stated',
    absolute={n: cm(np.linalg.norm(e[:,j],axis=2).mean(1)) for n, j in (('head',[0,3,4]),('shoulders',[5,6]),('hips',[11,12]),('knees',[13,14]),('wrist_L',[9]),('wrist_R',[10]))},
    relative_to_pelvis=cm(np.linalg.norm(rel(res['kp'])-rel(kp), axis=2)[:,:17]),
    depth_vs_lateral_cm=[round(float(np.median(np.abs((e@R.T)[...,2])))*100,1), round(float(np.median(np.abs((e@R.T)[...,0])))*100,1)])
sp = lambda k: np.linalg.norm(velocity(gloves(k), fps), axis=2)
s1, s0 = sp(res['kp']), sp(kp); peaks = []
for n, h, _ in punches:
    j = 'LR'.index(h); sl = slice(max(0,n-5), n+2); peaks.append((float(s0[sl,j].max()), float(s1[sl,j].max())))
out['worst_joint_overshoot_deg'] = round(float(res['excess'].max()), 2)
out['peak_speed_truth_vs_fit'] = [[round(x,1), round(y,1)] for x, y in peaks]
out['peak_speed_error_ms'] = [round(float(np.median([abs(x-y) for x, y in peaks])),2), round(float(max(abs(x-y) for x, y in peaks)),2)]
from s7_coach import measures
vis = np.stack([np.ones(T), mo['vis_right']], 1)
pl = [dict(frame=n, hand=s, kind=k) for n, s, k in punches]; tgt = mo['bag_hook'] + mo['bag_u']*float(mo['bag_s0']+mo['bag_s1'])/2
A, B = (measures(k, res['cam_height'], pl, vis, fps, tgt) for k in (kp, res['kp']))
err = {}
for key in A:
    if key in B and not isinstance(A[key][0], str):
        err.setdefault(key.split('@')[0], []).append(abs(A[key][0]-B[key][0]))
out['coach_metric_error_median_max'] = {k: [round(float(np.median(v)), 2), round(float(max(v)), 2)] for k, v in err.items()}
np.savez_compressed(a.out + '.npz', truth=kp, fit=res['kp'])
json.dump(out, open(a.out, 'w', encoding='utf-8'), indent=1); print(json.dumps(out, indent=1))
