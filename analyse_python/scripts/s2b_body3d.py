"""in: frames, pose.npz (person mask), config.camera   out: body3d.npz  j3d[T,24,3] SMPL joints in metres in the axes of the raw camera, unc[T,24], j2d[T,24,2], rot[T,24,3] SMPL pose
Direct 3D body estimate (NLF, Sarandi & Pons-Moll 2024, weights for non-commercial use), one frame at a time.
Needs its own interpreter with torch 2.6 (torch.jit.load was removed later): see setup.sh. The person box comes from our mask."""
import os, sys, time
import cv2, numpy as np, torch, torchvision
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import load, wp, meta, frames
torch.set_num_threads(os.cpu_count()); dev = 'cuda' if torch.cuda.is_available() else 'cpu'
c = load(); m = meta(c); F = frames(c); W, H, T = m['w'], m['h'], m['n']
f = c['camera']['focal_35mm']/36*max(W, H)*float(c['camera'].get('focal_scale', 1))
try: f = float(np.load(wp(c, 'camera.npz'))['f'])
except Exception: pass
d_ = os.environ.get('BOXE_NLF', '/root/models/nlf')
net = torch.jit.load(os.path.join(d_, 'l.pt'), map_location='cuda').eval() if dev == 'cuda' else torch.jit.load(os.path.join(d_, 'l32.pt'), map_location='cpu').eval().float()
aug = 1 if c.get('mode', 'fast') == 'fast' else 2; bs = 8 if dev == 'cuda' else 2
z = np.load(wp(c, 'pose.npz')); K = torch.tensor([[[f,0,W/2],[0,f,H/2],[0,0,1]]], dtype=torch.float32)
boxes = []
for n in range(T):
    mk = np.unpackbits(z['masks'][n])[:W*H].reshape(H, W); med = np.median(z['k'][n][...,:2], 0)
    ys, xs = np.nonzero(mk); xs = np.r_[np.percentile(xs, [.2, 99.8]) if len(xs) else [], med[:,0]]; ys = np.r_[np.percentile(ys, [.1, 99.9]) if len(ys) else [], med[:,1]]
    pad = .04*(ys.max()-ys.min()); boxes.append([xs.min()-pad, ys.min()-pad, np.ptp(xs)+2*pad, np.ptp(ys)+2*pad])
J, U, P2, R = [], [], [], []; t0 = time.time()
for a in range(0, T, bs):
    ims = np.stack([cv2.cvtColor(cv2.imread(F[n]), cv2.COLOR_BGR2RGB) for n in range(a, min(T, a+bs))])
    with torch.inference_mode():
        r = net.estimate_smpl_batched(torch.from_numpy(ims).permute(0,3,1,2).to(dev), [torch.tensor([boxes[a+i]], dtype=torch.float32, device=dev) for i in range(len(ims))],
                                      intrinsic_matrix=K.to(dev).expand(len(ims),3,3), num_aug=aug, internal_batch_size=bs*aug)
    for i in range(len(ims)):
        q = lambda k: r[k][i][0].float().cpu().numpy()
        J.append(q('joints3d')/1000); P2.append(q('joints2d')); U.append(q('joint_uncertainties')); R.append(q('pose').reshape(24,3))
    if a % 24 == 0: print('body3d', a, '/', T, flush=True)
np.savez(wp(c, 'body3d.npz'), j3d=np.array(J), unc=np.array(U), j2d=np.array(P2), rot=np.array(R), f=f)
print('body3d ok', dev, f'{time.time()-t0:.0f}s')
