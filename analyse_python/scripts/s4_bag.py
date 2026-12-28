"""in: config.bag (pixels in frame 0), camera.npz, pose.npz   out: bag.npz {hook,u[T,3],s0,s1,r,init} (camera coords, m)
The bag depth is initialised at the athlete's depth; the fit then refines it with the punch contacts.
Swing angle per frame: the direction in which the two side edges are strongest."""
import cv2, numpy as np
from common import load, wp, frames, meta, cam
c = load(); b = c.get('bag')
if not b:
    print('no bag in config: shadow boxing mode'); raise SystemExit
m = meta(c); F = frames(c); f, R, cc = cam(c); H = np.load(wp(c, 'camera.npz'))['H']
z = np.load(wp(c, 'pose.npz')); MK = z['masks']
top, bot = np.array(b['top_px'], float), np.array(b['bottom_px'], float); hookpx = np.array(b.get('hook_px', top), float)
wd = float(b['width_px']); r0, r1 = np.linalg.norm(top-hookpx), np.linalg.norm(bot-hookpx)
a0 = np.arctan2(bot[0]-hookpx[0], bot[1]-hookpx[1])
angles = a0 + np.radians(np.arange(-30, 30.01, .25)); rs = np.linspace(r0 + .08*(r1-r0), r1 - .08*(r1-r0), 80)
phi = []
for n, fn in enumerate(F):
    g = cv2.imread(fn, 0).astype(np.float32)
    free = 1 - cv2.dilate(np.unpackbits(MK[n])[:m['w']*m['h']].reshape(m['h'], m['w']), np.ones((9,9), np.uint8))
    Wi = np.linalg.inv(H[n])
    g = cv2.warpPerspective(g, Wi, (m['w'], m['h'])); free = cv2.warpPerspective(free.astype(np.float32), Wi, (m['w'], m['h']))
    gx, gy = cv2.Sobel(g, cv2.CV_32F, 1, 0), cv2.Sobel(g, cv2.CV_32F, 0, 1)
    sc = []
    for p in angles:
        ax = np.array([np.sin(p), np.cos(p)]); nx = np.array([np.cos(p), -np.sin(p)]); tot = 0
        for off in (-wd/2, wd/2):
            q = (hookpx + rs[:,None]*ax + off*nx).astype(np.float32)[None]
            s = lambda img: cv2.remap(img, q[...,0], q[...,1], cv2.INTER_LINEAR)[0]
            e = np.abs(s(gx)*nx[0] + s(gy)*nx[1]); v = s(free) > .99
            tot += np.minimum(e[v], 150).mean() if v.sum() > 10 else 0
        sc.append(tot)
    sc = np.array(sc); i = int(np.argmax(sc)); off = 0
    if 0 < i < len(sc)-1:
        x, y, w_ = sc[i-1:i+2]; off = .5*(x-w_)/(x-2*y+w_-1e-12)
    phi.append(angles[i] + off*np.radians(.25))
phi = np.array(phi)
k = np.median(phi); phi = np.where(np.abs(phi-k) > np.radians(15), k, phi)
phi = np.convolve(np.pad(phi, 2, 'edge'), np.ones(5)/5, 'valid')
# depth: where an athlete of the declared height would stand
kp = z['k'][:,0]; hpx = np.median(kp[:,[15,16],1].max(1) - kp[:,0,1]) / .88
depth = f * c['athlete']['height_m'] / hpx
def ray(p): d = R.T @ np.r_[(p-cc)/f, 1]; return d * (depth/d[2])
hook = ray(hookpx); pxm = f / (R @ hook)[2]
u = (R.T @ np.stack([np.sin(phi), np.cos(phi), 0*phi])).T; u /= np.linalg.norm(u, axis=1)[:,None]
np.savez(wp(c, 'bag.npz'), hook=hook, u=u, s0=r0/pxm, s1=r1/pxm, r=wd/2/pxm)
print(f'bag depth~{depth:.2f}m len={(r1-r0)/pxm:.2f} diam={wd/pxm:.2f} swing {np.degrees(phi.min()-a0):.1f}..{np.degrees(phi.max()-a0):.1f} deg')
