"""Punch detection from the 3D movement, cross-checked with the sound of the bag.
detect(kp, fps, bag, scale, onsets, vis) -> [{t, frame, hand, kind, source, sure}]
A punch: the glove comes at least RISE m closer to the bag (shadow boxing: further ahead of the pelvis), fast, then goes back.
With a sound track an impact must be heard near that moment; the instant is then taken from the sound."""
import numpy as np
from geom import gloves, velocity
SPEED, STRONG, RISE, BEFORE, AFTER = 3.0, 4.0, .20, .20, .08          # m/s, m/s, m, s, s

def facing(kp, fps):
    """horizontal direction the trunk faces, averaged over one second"""
    u = lambda v: v/np.linalg.norm(v, axis=1, keepdims=True)
    a = u(kp[:,11]-kp[:,12])+u(kp[:,5]-kp[:,6]); fw = np.stack([a[:,2], 0*a[:,0], -a[:,0]], 1)
    fw *= np.sign((fw*(kp[:,0]-kp[:,3:5].mean(1))).sum()) or 1; h = max(1, int(fps/2)); k = np.ones(2*h+1)/(2*h+1)
    return u(np.stack([np.convolve(np.pad(fw[:,i], h, 'edge'), k, 'valid') for i in range(3)], 1))

def approach(kp, bag, scale, j, fps=30):
    g = gloves(kp)[:,j]
    if bag is None: return -((g-(kp[:,11]+kp[:,12])/2)*facing(kp, fps)).sum(1)          # glove ahead of the pelvis
    q = g - bag['hook']*scale; s = np.clip((q*bag['u']).sum(1), bag['s0']*scale, bag['s1']*scale)
    return np.linalg.norm(q-s[:,None]*bag['u'], axis=1)

def shape(kp, n, j, fps):
    """elbow angle at contact, share of sideways and of upward travel before it"""
    g = gloves(kp)[:,j]; a = max(0, n-int(round(.15*fps))); d = g[n]-g[a]
    e = kp[n,7+j]; u, v = kp[n,5+j]-e, kp[n,9+j]-e; elb = np.degrees(np.arccos(np.clip(u@v/np.linalg.norm(u)/np.linalg.norm(v), -1, 1)))
    fore = kp[n,9+j]-e; L = np.linalg.norm(d)+1e-9; along = d@fore/L/np.linalg.norm(fore)       # a straight punch travels along the forearm
    return elb, along, -d[1]/L, -d[1]
def classify(kp, n, j, fps):
    elb, along, up, rise = shape(kp, n, j, fps)
    low = gloves(kp)[max(0, n-int(round(.15*fps))),j,1] > kp[max(0, n-int(round(.15*fps))),5+j,1]+.15      # an uppercut starts below the shoulder
    if up > .8 and rise > .15 and elb < 115 and low: return 'uppercut'
    return 'crochet' if elb < 125 and along < .8 else 'direct'

# --- punches read on the arm itself, on the direct 3D estimate: the wrist goes away from the shoulder, fast, then comes back.
# Lengths in arm lengths. Strong: straight arm. Weak: short punches (hook, uppercut), only probable.
ARM = dict(rise=.33, speed=4., weak_rise=.18, weak_speed=3.2, hidden=4.5)
def arm_peaks(J, un, fps):
    """J[T,17,3] direct 3D estimate (COCO order), un[T,2] uncertainty of the wrists relative to the trunk and legs"""
    from scipy.ndimage import gaussian_filter1d
    T, s = len(J), fps/30; q = lambda n: max(1, int(round(n*s))); out = []
    for j in (0,1):
        a, b, c = J[:,5+j], J[:,7+j], J[:,9+j]; n_ = lambda v: np.linalg.norm(v, axis=-1); Lm = np.median(n_(b-a)+n_(c-b)); w = 1/(.5+un[:,j])
        X = gaussian_filter1d((c-a)/Lm*w[:,None], .6*s, axis=0)/gaussian_filter1d(w, .6*s)[:,None]; e = n_(X); i = np.arange(T); v = n_(X[np.minimum(i+1, T-1)]-X[np.maximum(i-1, 0)])*fps/2
        el = 180-np.degrees(np.arccos(np.clip(((b-a)*(c-b)).sum(1)/n_(b-a)/n_(c-b), -1, 1)))
        for t in range(1, T-1):
            if e[t] < e[max(0, t-q(4)):t+q(4)+1].max() or un[t,j] > ARM['hidden']: continue
            rise = e[t]-e[max(0, t-q(9)):t+1].min(); sp = v[max(0, t-q(6)):t+1].max()
            if rise < ARM['weak_rise'] or sp < ARM['weak_speed']: continue
            out.append(dict(t=round(t/fps, 3), frame=t, hand='LR'[j], el=float(el[t]), force=float(rise*sp), strong=bool(rise > ARM['rise'] and sp > ARM['speed'])))
    S = [p for p in out if p['strong']]
    keep = lambda p: not any(o is not p and abs(o['frame']-p['frame']) < q(4) and o['force'] > p['force'] for o in S) if p['strong'] else \
        not any(o is not p and abs(o['frame']-p['frame']) < q(9 if o['hand'] == p['hand'] else 5) and (o['strong'] or o['force'] > p['force']) for o in out)
    return sorted((p for p in out if keep(p)), key=lambda p: p['frame'])

def detect_shadow(kp, fps, J, un):
    """no bag: nothing to hear or to touch, the arm decides"""
    r = []
    for p in arm_peaks(J, un, fps):
        k = classify(kp, p['frame'], 'LR'.index(p['hand']), fps); kind = 'direct' if p['el'] > 125 else ('crochet' if k == 'direct' else k)
        r.append(dict(t=p['t'], frame=p['frame'], hand=p['hand'], kind=kind, source='allonge du bras', sure=p['strong']))
    return r

def detect(kp, fps, bag, scale, onsets, vis):
    speed = np.linalg.norm(velocity(gloves(kp), fps), axis=2); speed[:2] = speed[2]; speed[-2:] = speed[-3]; T = len(kp); k = lambda s: max(1, int(round(s*fps))); out = []
    for j in (0,1):
        d = approach(kp, bag, scale, j, fps)
        for n in range(k(.06), T-k(.03)):
            a, b = max(0, n-k(.13)), min(T, n+k(.13)+1)
            if d[n] > d[a:b].min() or (n and d[n] == d[n-1]): continue
            rise = d[max(0, n-k(.27)):n].max()-d[n]; sp = speed[max(0, n-k(.17)):n+1,j].max()
            if sp < SPEED or rise < RISE: continue
            near = [t for t in onsets if -AFTER <= n/fps-t <= BEFORE]
            if onsets and not near and sp < STRONG: continue          # not heard: only a clearly fast punch is kept, marked uncertain
            t = min(near, key=lambda t: abs(n/fps-t-.03)) if near else (n-1)/fps
            m = min(T-1, int(round(t*fps)))
            out.append(dict(t=round(float(t),3), frame=m, hand='LR'[j], kind=classify(kp, min(n, m+k(.07)), j, fps), source='mouvement+son' if near else 'mouvement',
                            sure=bool(near and vis[n,j] > .08), force=float(sp*rise)))
    best = {}                                              # one hand per impact
    for p in out:
        q = best.get(p['frame'])
        if q is None or p['force'] > q['force']: best[p['frame']] = p
    res = [best[f] for f in sorted(best)]
    for p in res: p.pop('force')
    return res
