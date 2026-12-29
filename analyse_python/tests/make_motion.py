"""Freeze a fitted motion as the ground truth of the synthetic test.    python tests/make_motion.py <workdir> <height_m>"""
import json, os, sys
import numpy as np
work, height = sys.argv[1], float(sys.argv[2])
load = lambda n: np.load(os.path.join(work, n))
fit, cam, bag, obs = load('fit.npz'), load('camera.npz'), load('bag.npz'), load('obs.npz')
punches = [p for p in json.load(open(os.path.join(work, 'punches.json'), encoding='utf-8')) if p['hand']]
k = float(fit['bag_scale']); meta = json.load(open(os.path.join(work, 'meta.json'), encoding='utf-8'))
np.savez_compressed(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'donnees', 'motion.npz'),
    w=meta['w'], h=meta['h'], fps=meta['fps'], f=cam['f'], R=cam['R'], height=height, GR=fit['GR'].astype(np.float32),
    pelvis=(fit['kp'][:, 11] + fit['kp'][:, 12]) / 2, vis_right=obs['w'][:, 10],
    bag_hook=bag['hook'] * k, bag_u=bag['u'], bag_s0=bag['s0'] * k, bag_s1=bag['s1'] * k, bag_r=bag['r'] * k,
    punch_frame=[p['frame'] for p in punches], punch_hand=[p['hand'] for p in punches],
    punch_kind=[p['kind'] for p in punches])
print('motion.npz written')
