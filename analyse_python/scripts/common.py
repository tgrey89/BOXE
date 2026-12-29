"""Shared helpers. Every step reads config.json and exchanges files in <workdir>."""
import json, os, sys
import numpy as np

def load(path=None):
    path = path or sys.argv[1]
    c = json.load(open(path, encoding='utf-8'))
    base = os.path.dirname(os.path.abspath(path))
    rel = lambda p: p if os.path.isabs(p) else os.path.join(base, p)
    c['video'] = rel(c['video']); c['workdir'] = rel(c.get('workdir', 'work'))
    os.makedirs(c['workdir'], exist_ok=True)
    return c

def wp(c, name): return os.path.join(c['workdir'], name)
def meta(c): return json.load(open(wp(c, 'meta.json'), encoding='utf-8'))
def frames(c): return [wp(c, f'frames/{i:05d}.jpg') for i in range(meta(c)['n'])]
def stab_pts(H, p):
    """pixel points of one frame -> pixels of frame 0 (camera shake removed)"""
    import cv2
    return cv2.perspectiveTransform(np.asarray(p, np.float64)[None, :, :2], np.linalg.inv(H))[0]
def cam(c):
    z = np.load(wp(c, 'camera.npz')); m = meta(c)
    return float(z['f']), z['R'], np.array([m['w'] / 2, m['h'] / 2])
def project(p, f, R, cc):
    q = p @ R.T
    return f * q[..., :2] / q[..., 2:] + cc
