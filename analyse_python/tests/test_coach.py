"""Analytic cases for the coach measures.   python tests/test_coach.py"""
import os, sys
import numpy as np
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'scripts'))
from s7_coach import measures
fps = 30; T = 60
kp = np.zeros((T,24,3))                       # y points down, floor at y = 0 ; athlete faces +z
def put(j, x, y, z): kp[:,j] = [x, -y, z]
put(0, 0, 1.62, 0); put(5, .2, 1.45, 0); put(6, -.2, 1.45, 0); put(11, .1, 1.0, 0); put(12, -.1, 1.0, 0)
put(13, .2, .52, 0); put(14, -.2, .52, 0); put(15, .3, .1, .2); put(16, -.3, .1, -.2)
put(7, .25, 1.2, .05); put(8, -.25, 1.2, .05)
put(9, .12, 1.45, .15); put(10, -.12, 1.0, .0)          # left hand up, right hand at the hip
vis = np.ones((T,2))
m = measures(kp, 1.5, [], vis, fps, np.array([0, -1.2, 2.0]))
assert abs(m['stance_width'][0] - np.hypot(.6, .4)/.4) < .01, m['stance_width']
assert abs(m['stance_stagger'][0] - 40) < .5 and m['lead_foot'][0] == 'L', (m['stance_stagger'], m['lead_foot'])
assert m['guard_low_L'][0] == 0 and m['guard_low_R'][0] == 100
# a left glove moving at exactly 3 m/s along z
kp2 = kp.copy(); z = .3*(1-np.cos(np.pi*np.clip((np.arange(T)-17)/fps/.3, 0, 1))); kp2[:,9,2] += z; kp2[:,7,2] += z   # peak = 0.3*pi/0.3
m = measures(kp2, 1.5, [dict(frame=26, hand='L', t=26/30)], vis, fps)
assert abs(m['speed@0'][0] - np.pi) < .2, m['speed@0']
assert m['other_drop@0'][0] > 40
print('coach measures: ok')
