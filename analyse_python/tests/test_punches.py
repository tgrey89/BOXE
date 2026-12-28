"""Punch detection on an ideal boxer: 4 straight punches at known times, two frame rates, two orientations, with and without a slow hand movement."""
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'scripts'))
import numpy as np, punches as pun
bad = 0
for fps in (30, 60):
    for yaw in (0, 1.2):
        for slow in (False, True):
            T = int(5*fps); t = np.arange(T)/fps; b = lambda t0, d=.36: np.where((t >= t0) & (t < t0+d), np.sin(np.pi*(t-t0)/d)**2, 0)
            K = np.zeros((T,24,3))
            for i, v in {0:(0,-1.6,-.1), 3:(.07,-1.6,0), 4:(-.07,-1.6,0), 5:(.2,-1.45,0), 6:(-.2,-1.45,0), 11:(.1,-.95,0), 12:(-.1,-.95,0)}.items(): K[:,i] = v
            for j, (sg, ts) in enumerate(((1, (1,2.5)), (-1, (1.7,3.6)))):
                e = sum(b(x) for x in ts) + (b(4.1, .85) if slow and j == 0 else 0); e = e[:,None]           # slow reach, 0.85 s: not a punch
                K[:,7+j] = np.array([.22*sg,-1.2,-.1])*(1-e)+np.array([.14*sg,-1.45,-.35])*e; K[:,9+j] = np.array([.1*sg,-1.45,-.2])*(1-e)+np.array([.08*sg,-1.48,-.62])*e
            c, s = np.cos(yaw), np.sin(yaw); K = K @ np.array([[c,0,s],[0,1,0],[-s,0,c]]).T
            r = pun.detect(K, fps, None, 1, [], np.ones((T,2))); want = [(1.18,'L'), (1.88,'R'), (2.68,'L'), (3.78,'R')]
            ok = len(r) == 4 and all(p['hand'] == h and abs(p['t']-x) < .07 and p['kind'] == 'direct' for p, (x, h) in zip(r, want)); bad += not ok
            print('ok  ' if ok else 'FAUX', fps, 'img/s, orientation', yaw, 'geste lent' if slow else '', [(p['t'], p['hand'], p['kind']) for p in r])
sys.exit(bad)
