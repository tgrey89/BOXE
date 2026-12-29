"""in: pose.npz, body3d.npz (optional), camera.npz, bag.npz, body.npz, audio.wav, config.impacts
out: obs.npz, punches.json, fit.npz, and fit_alt.npz when config.mode is 'full'
Punches: punches.py on a first fit, unless config.impacts lists them."""
import json, os, time
import cv2, numpy as np
from scipy.io import wavfile
from scipy.signal import butter, sosfiltfilt, find_peaks
from common import load, wp, meta, cam, stab_pts
import fitcore, punches as pun
c = load(); m = meta(c); f, R, cc = cam(c); H = np.load(wp(c, 'camera.npz'))['H']; z = np.load(wp(c, 'pose.npz'))
T, W_, H_, fps = m['n'], m['w'], m['h'], m['fps']
kt = z['k'].astype(float); med = np.median(kt[...,:2], 1)
spread = np.median(np.linalg.norm(kt[...,:2]-med[:,None], axis=3), 1); conf = np.median(kt[...,2], 1)
px = H_/1920
w17 = np.clip((conf-.3)/.6, 0, 1)/(1+(spread/(15*px))**2)
xy = np.zeros((T,24,2)); w = np.zeros((T,24)); masks = []
for n in range(T):
    xy[n,:17] = stab_pts(H[n], med[n])
    feet = z['mp2d'][n][[31,32,31,32,29,30]]; xy[n,17:23] = stab_pts(H[n], feet)
    w[n,17:23] = np.array([.3,.3,.15,.15,.3,.3])*feet[:,2]
    mk = np.unpackbits(z['masks'][n])[:W_*H_].reshape(H_, W_)
    head = med[n,:5].mean(0); half = 60*px; up = 130*px
    x0, x1, y0 = int(max(head[0]-half,0)), int(head[0]+half), int(max(head[1]-up,0))
    ys, xs = np.nonzero(mk[y0:int(head[1]), x0:x1])
    if len(ys) and ys.min() > 2:                                  # top of the head from the silhouette
        sel = ys < ys.min()+35*px
        xy[n,23] = stab_pts(H[n], [[xs[sel].mean()+x0, ys.min()+y0+16*px]])[0]; w[n,23] = 1.6
    masks.append(cv2.resize(cv2.warpPerspective(mk, np.linalg.inv(H[n]), (W_,H_), flags=cv2.INTER_NEAREST), (W_//2,H_//2), interpolation=cv2.INTER_NEAREST))
w[:,:17] = w17; w[:,:5] *= 1.8
masks = np.array(masks)
extra = {}
if os.path.exists(wp(c, 'body3d.npz')):
    b3 = np.load(wp(c, 'body3d.npz')); K = np.array([[f,0,cc[0]],[0,f,cc[1]],[0,0,1.]])
    S = {5:16,6:17,7:18,8:19,9:20,10:21,11:1,12:2,13:4,14:5,15:7,16:8}                      # COCO <- SMPL
    J = np.zeros((T,17,3)); P2 = np.zeros((T,17,2))
    for n in range(T):
        u, _, vt = np.linalg.svd(np.linalg.inv(K) @ np.linalg.inv(H[n]) @ K); Q = u @ vt; Q *= np.sign(np.linalg.det(Q))      # camera shake
        for k, q in S.items(): J[n,k] = R.T @ (Q @ b3['j3d'][n,q]); P2[n,k] = stab_pts(H[n], b3['j2d'][n,q][None])[0]
    dirs = np.stack([J[:,list(b)].mean(1)-J[:,list(a)].mean(1) for a, b in fitcore.BONES3], 1); dirs /= np.linalg.norm(dirs, axis=2, keepdims=True)
    un = b3['unc']/np.median(b3['unc'][:,1:9]); tip = [18,19,20,21,4,5,7,8,1,16,12]          # uncertainty of the far end of each bone
    sig = np.array([.14,.14,.17,.17,.11,.11,.12,.12,.14,.12,.09])*np.clip(un[:,tip], .8, 3)
    extra = dict(dir3=dirs, sig3=sig)
    # the two detectors must agree on elbows and wrists: otherwise the 2D point is taken on the 3D estimate, with less weight
    for k in (7,8,9,10):
        far = np.linalg.norm(xy[:,k]-P2[:,k], axis=1)/px; a = 1/(1+(far/45)**4); w[:,k] *= a
        q = S[k]; w3 = .45*np.clip(1.6-un[:,q]/2, .15, 1)*(1-a)
        xy[:,k] = (xy[:,k]*w[:,[k]] + P2[:,k]*w3[:,None])/(w[:,[k]]+w3[:,None]+1e-9); w[:,k] = w[:,k]+w3
        print('keypoint', k, 'replaced on frames', np.where(far > 60)[0].tolist())
np.savez_compressed(wp(c, 'obs.npz'), xy=xy, w=w, masks=masks, **extra)
obs = dict(xy=xy, w=w, masks=masks, **extra)
scene = dict(f=f, R=R, cc=cc, fps=fps, size=(W_,H_), occluders=c.get('occluders_px', []))
body = dict(np.load(wp(c, 'body.npz')))
bag = dict(np.load(wp(c, 'bag.npz'))) if c.get('bag') else None

def audio_onsets():
    if not os.path.exists(wp(c, 'audio.wav')): return []
    sr, x = wavfile.read(wp(c, 'audio.wav')); x = x/32768.
    times = []
    for lo, hi in ((60,600), (1000,6000)):
        y = sosfiltfilt(butter(4, [lo,hi], 'bandpass', fs=sr, output='sos'), x); k = int(sr*.008)
        e = np.sqrt(np.convolve(y*y, np.ones(k)/k, 'same'))
        p, _ = find_peaks(e, height=np.median(e)*5, distance=int(.14*sr), prominence=np.median(e)*4)
        times += [(i/sr, e[i]/np.median(e)) for i in p]
    out = []
    for t, s in sorted(times):
        if out and t-out[-1][0] < .12: out[-1] = max(out[-1], (t,s), key=lambda a: a[1])
        else: out.append((t,s))
    return [round(float(t),3) for t,_ in out]

fast = c.get('mode', 'fast') == 'fast'
quiet = lambda *a: None
punches = []; need = None
if c.get('impacts') is not None:
    for e in c['impacts']:
        punches.append(dict(t=e['t'], frame=min(T-1, int(round(e['t']*fps))), hand=e.get('hand'), kind=e.get('kind'), source='config', sure=e.get('sure', True)))
    need = [p for p in punches if p['hand'] and not p['kind']]
start = None
if c.get('impacts') is None or need:
    first = fitcore.fit(body, obs, scene, bag, [], iters=(100,150), density=.35, log=quiet); start = first['params']
    if need:
        for p in need: p['kind'] = pun.classify(first['kp'], p['frame'], 'LR'.index(p['hand']), fps)
    elif bag is None and extra: punches = pun.detect_shadow(first['kp'], fps, J, un[:,[20,21]])
    else: punches = pun.detect(first['kp'], fps, bag, first['bag_scale'], audio_onsets() if bag is not None else [], w[:,[9,10]])
json.dump(punches, open(wp(c, 'punches.json'), 'w', encoding='utf-8'), indent=1)
P = [(p['frame'], p['hand'], p['kind']) for p in punches if p['hand']]
print('punches', [(p['t'], p['hand'], p['kind']) for p in punches], flush=True)
if os.path.exists(wp(c, 'fit_alt.npz')): os.remove(wp(c, 'fit_alt.npz'))
for name, alt in ((('fit.npz', False),) if fast else (('fit.npz', False), ('fit_alt.npz', True))):
    t0 = time.time()
    kw = dict(iters=(100,250), density=.35, log=quiet) if fast else dict(alt=alt, seed=1 if alt else 0)
    if fast and start is not None: kw.update(start=start, iters=(40,220))
    r = fitcore.fit(body, obs, scene, bag, P, **kw); r.pop('params')
    np.savez(wp(c, name), **r)
    q = r['kp'] @ R.T; err = np.linalg.norm(f*q[...,:2]/q[...,2:]+cc - xy, axis=2)[w > .5]
    print(name, f'reproj median {np.median(err):.1f}px cam height {r["cam_height"]:.2f}m bag scale {r["bag_scale"]:.3f} arm-in-body p95 {np.percentile(r["penetration"],95)*100:.1f}cm max {r["penetration"].max()*100:.1f}cm ({time.time()-t0:.0f}s)', flush=True)
