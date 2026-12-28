"""in: frames, pose.npz, config.camera
out: camera.npz {f, R (columns: world right, down, forward in camera axes), H[T] shake homographies}
Focal from the 35 mm equivalent in the config; orientation from the lines of the room."""
import cv2, numpy as np
from common import load, wp, frames, meta
c = load(); m = meta(c); F = frames(c); W, Hh = m['w'], m['h']
f = c.get('camera', {}).get('focal_35mm', 30) * np.hypot(W, Hh) / 43.27
cc = np.array([W/2, Hh/2])
z = np.load(wp(c, 'pose.npz')); k = z['k'][:, 0]
g0 = cv2.imread(F[0], 0)
mask = np.full(g0.shape, 255, np.uint8)
ok = k[..., 2] > .3
x0, x1 = np.percentile(k[..., 0][ok], [0, 100]); y0, y1 = np.percentile(k[..., 1][ok], [0, 100])
mask[max(0, int(y0)-60):int(y1)+60, max(0, int(x0)-60):int(x1)+60] = 0
b = c.get('bag')
if b:                                        # the swinging bag is not part of the room
    pts = np.array([b['top_px'], b['bottom_px'], b.get('hook_px', b['top_px'])]); hw = int(1.3*b['width_px'])
    mask[max(0, int(pts[:,1].min())-30):int(pts[:,1].max())+80, max(0, int(pts[:,0].min())-hw):int(pts[:,0].max())+hw] = 0
p0 = cv2.goodFeaturesToTrack(g0, 600, .01, 12, mask=mask)
Hs = []
for fn in F:
    p1, st, _ = cv2.calcOpticalFlowPyrLK(g0, cv2.imread(fn, 0), p0, None, winSize=(41,41), maxLevel=4)
    H, _ = cv2.findHomography(p0[st[:,0]==1], p1[st[:,0]==1], cv2.RANSAC, 1.5)
    Hs.append(H if H is not None else np.eye(3))
# gravity: every edge of the room that should be vertical votes for a tilt and a roll. Without enough agreement the phone is taken as upright.
def rot(tilt, roll):
    ct, st, cr, sr = np.cos(tilt), np.sin(tilt), np.cos(roll), np.sin(roll); return np.array([[cr,-sr,0],[sr,cr,0],[0,0,1.]]) @ np.array([[1,0,0],[0,ct,-st],[0,st,ct]])
def level(g, f, cx, cy, hide):
    """-> tilt, roll (rad), support = share of the vertical edges that agree"""
    g = g.astype(np.float32); gx = cv2.Sobel(g, cv2.CV_32F, 1, 0, ksize=3)/2; gy = cv2.Sobel(g, cv2.CV_32F, 0, 1, ksize=3)/2; mg = np.hypot(gx, gy)
    y, x = np.nonzero((mg >= 50) & (np.abs(gy) <= .35*np.abs(gx)) & ~hide); k = max(1, int(np.ceil(len(x)/6000))); x, y = x[::k], y[::k]
    if len(x) < 50: return 0., 0., 0.
    X, Y = (x-cx)/f, (y-cy)/f; gx, gy = gx[y,x], gy[y,x]; an = np.arctan2(np.where(gx < 0, gy, -gy), np.abs(gx)); w = np.minimum(mg[y,x], 160)
    def score(t, r):
        v = rot(t, r)[:,1]; e = (np.arctan2(v[0]-X*v[2], v[1]-Y*v[2])-an)/.012; return (w*np.exp(-.5*e*e)*(np.abs(e) < 3)).sum()*(1-.9*t*t-1.5*r*r)
    d = np.pi/180; s, t, r = max((score(t*d, r*d), t, r) for t in range(-24, 25) for r in np.arange(-8, 8.1, .5))
    s, t, r = max((score(a*d, q*d), a, q) for a in np.arange(t-1, t+1.01, .2) for q in np.arange(r-.5, r+.51, .1)); return t*d, r*d, s/w.sum()
k_ = 640/max(W, Hh); small = cv2.resize(g0, None, fx=k_, fy=k_, interpolation=cv2.INTER_AREA)
person = np.unpackbits(z['masks'][0])[:W*Hh].reshape(Hh, W) if 'masks' in z.files else (mask == 0).astype(np.uint8)
hide = cv2.dilate(cv2.resize(person, small.shape[::-1], interpolation=cv2.INTER_NEAREST), np.ones((25,25), np.uint8)) > 0
hide[[0,1,-1,-2]] = True; hide[:,[0,1,-1,-2]] = True
tilt, roll, support = level(small, f*k_, small.shape[1]/2, small.shape[0]/2, hide); sure = support > .08
if not sure: tilt = roll = 0.
down = rot(tilt, roll)[:,1]
# Manhattan refinement: walls, shelves and beams give two more directions; fit the orientation on all segments
# (the focal length stays at the configured value: it is poorly constrained by a few lines)
from scipy.optimize import least_squares
from scipy.spatial.transform import Rotation
L = cv2.createLineSegmentDetector(0).detect(g0)[0].reshape(-1, 4)
L = L[(np.hypot(*(L[:,2:]-L[:,:2]).T) > .035*W) & (mask[((L[:,1]+L[:,3])//2).astype(int).clip(0,Hh-1), ((L[:,0]+L[:,2])//2).astype(int).clip(0,W-1)] > 0)]
A = np.c_[L[:,:2], np.ones(len(L))]; B = np.c_[L[:,2:], np.ones(len(L))]; mid = (A+B)/2; wt = np.sqrt(np.hypot(*(L[:,2:]-L[:,:2]).T)/100)
def res(q):
    K = np.array([[f,0,cc[0]], [0,f,cc[1]], [0,0,1]]); Rm = Rotation.from_rotvec(q).as_matrix()
    r = []
    for ax in range(3):
        l = np.cross(mid, K @ Rm[:,ax]); l /= np.hypot(l[:,0], l[:,1])[:,None]
        r.append(np.abs((l*A).sum(1)))
    r = np.min(r, 0)*wt
    return np.minimum(r, 6.)
right0 = np.array([1.,0,0]) - down*down[0]; right0 /= np.linalg.norm(right0)
R0 = np.stack([right0, down, np.cross(right0, down)], 1)
sol = None
for yaw in np.radians(np.arange(-40, 41, 10)):
    q0 = Rotation.from_matrix(R0 @ Rotation.from_euler('y', yaw).as_matrix()).as_rotvec()
    s = least_squares(res, q0, loss='cauchy', f_scale=1.5)
    if sol is None or s.cost < sol.cost: sol = s
R = Rotation.from_rotvec(sol.x).as_matrix()
# kept only when it agrees with the vertical edges: in a room full of patterns it can settle 20 degrees away
if sure and len(L) > 20 and np.degrees(np.arccos(np.clip(R[:,1] @ down, -1, 1))) < 2.5: down = R[:,1]
else: R = R0
if not sure: print(f'ATTENTION : inclinaison du téléphone non reconnue (accord {support:.2f}), supposée nulle : hauteurs et profondeurs moins sûres')
np.savez(wp(c, 'camera.npz'), f=f, R=R, H=np.array(Hs), level_support=support)
print(f'camera f={f:.0f}px tilt={np.degrees(np.arcsin(-R[2,1])):.1f}deg roll={np.degrees(np.arctan2(down[0],down[1])):.1f}deg segments={len(L)} accord={support:.2f}')
