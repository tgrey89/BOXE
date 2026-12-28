"""Analytic poses with known joint angles: the measured angle must match, and only the impossible ones may be flagged."""
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'scripts'))
import numpy as np, torch, anatomy
opt = ['root','spine05','spine03','spine01','neck01','neck03','head'] + [b+x for x in ('.L','.R') for b in ('clavicle','upperarm01','lowerarm01','wrist','upperleg01','lowerleg01','foot')]
t = lambda *v: torch.tensor(v, dtype=torch.float32)
# straight reference body: arms and legs hanging
J = {}
for s, g in (('L', 1), ('R', -1)):
    J.update({s+'S': t(.2*g,0,1.4), s+'E': t(.2*g,0,1.1), s+'W': t(.2*g,0,.85), s+'H': t(.1*g,0,.9), s+'K': t(.1*g,0,.5), s+'A': t(.1*g,0,.1)})
def rot(ax, deg):
    a = np.radians(deg); ax = np.array(ax, float)/np.linalg.norm(ax); K = np.array([[0,-ax[2],ax[1]],[ax[2],0,-ax[0]],[-ax[1],ax[0],0]])
    return torch.tensor(np.eye(3)+np.sin(a)*K+(1-np.cos(a))*K@K, dtype=torch.float32)
def pose(**k):
    R = torch.eye(3).repeat(1, len(opt), 1, 1)
    for n, m in k.items(): R[0, opt.index(n.replace('_', '.'))] = m
    a = anatomy.angles(R, opt, J); return {q: float(v[0]) for q, v in a.items()}, {q for q, v in anatomy.over(a).items() if float(v[0]) > 1}
X = [1,0,0]; Y = [0,1,0]; Z = [0,0,1]
cases = [  # pose, angle to read, expected value, joints expected to be refused
 ('repos', {}, 'elbow_L', 0, set()),
 ('coude fléchi 90°', dict(lowerarm01_L=rot(X,-90)), 'elbow_L', 90, set()),
 ('coude à l\'envers 40°', dict(lowerarm01_L=rot(X,40)), 'elbow_hyper_L', 40, {'elbow_L'}),
 ('bras levé devant 90°', dict(upperarm01_L=rot(X,-90)), 'shoulder_elevation_L', 90, set()),
 ('bras derrière 45°', dict(upperarm01_L=rot(X,45)), 'shoulder_behind_L', 45, {'shoulder_behind_L'} if 45 > anatomy.LIM['shoulder_behind_arm_down'] else set()),
 ('bras derrière 80°', dict(upperarm01_R=rot(X,80)), 'shoulder_behind_R', 80, {'shoulder_behind_R'}),
 ('genou fléchi 60°', dict(lowerleg01_L=rot(X,60)), 'knee_L', 60, set()),
 ('genou à l\'envers 30°', dict(lowerleg01_R=rot(X,-30)), 'knee_R', -30, {'knee_R'}),
 ('hanche fléchie 80°', dict(upperleg01_L=rot(X,-80)), 'hip_flexion_L', 80, set()),
 ('hanche écartée 40°', dict(upperleg01_L=rot(Y,-40)), 'hip_abduction_L', 40, set()),
 ('grand écart 75°', dict(upperleg01_R=rot(Y,75)), 'hip_abduction_R', 75, {'hip_abduction_R'}),
 ('dos fléchi 45°', dict(spine03=rot(X,45)), 'spine_flexion', 45, set()),
 ('dos cambré 40°', dict(spine03=rot(X,-40)), 'spine_flexion', -40, {'spine_flexion'}),
 ('tronc vrillé 80°', dict(spine01=rot(Z,80)), 'spine_twist', 80, {'spine_twist'}),
]
bad = 0
for name, p, key, want, refused in cases:
    a, o = pose(**p); ok = abs(a[key]-want) < .6 and o == refused; bad += not ok
    print(('ok  ' if ok else 'FAUX'), f'{name:24s} {key} = {a[key]:.1f}° (attendu {want}) hors limites : {sorted(o) or "-"}')
sys.exit(bad)
