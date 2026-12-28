"""in: config.athlete   out: body.npz (rest mesh, skinning, reduced skeleton, keypoint regressor), scaled to the athlete height.
Uses rest_vertices: model.vertices is recentred and does not share the frame of the bones."""
import warnings; warnings.filterwarnings('ignore')
import numpy as np, torch, anny
from common import load, wp
c = load(); a = c['athlete']
m = anny.create_fullbody_model(rig='default', topology='default', triangulate_faces=True, skinning_method='lbs', local_changes='default')
man = a.get('sex', 'male') == 'male'
ph = dict(gender=0.0 if man else 1.0,          # Anny: 0 = man, 1 = woman
          age=.62, muscle=.86 if man else .8, weight=a.get('build', .58), height=.55, proportions=.6)
# a neutral face and a narrow waist read as a woman at the size of a phone: athletic build for the man
shape = {'measure-shoulder-dist-incr': .55, 'torso-vshape-incr': .35, 'torso-muscle-dorsi-incr': .4, 'torso-muscle-pectoral-incr': .2, 'measure-neck-circ-incr': .75, 'measure-waist-circ-incr': .3, 'hip-scale-horiz-incr': -.35, 'buttocks-volume-incr': -.5,
         'chin-width-incr': .6, 'chin-bones-incr': .6, 'chin-prominent-incr': .35, 'chin-height-incr': .25, 'eyebrows-trans-forward': .6, 'eyebrows-trans-up': -.35, 'nose-scale-horiz-incr': .25, 'nose-scale-depth-incr': .3, 'mouth-upperlip-volume-incr': -.6, 'mouth-lowerlip-volume-incr': -.5,
         **{f'{x}-{n}': v for x in 'lr' for n, v in (('upperarm-shoulder-muscle-incr', .5), ('upperarm-muscle-incr', .35), ('lowerarm-muscle-incr', .4), ('eye-scale-incr', -.35), ('cheek-volume-incr', -.4), ('lowerleg-muscle-incr', .4))}} if man else {}
o = m(phenotype_kwargs=ph, local_changes_kwargs={n: torch.tensor([v]) for n, v in shape.items()})
V = o['rest_vertices'][0].numpy().astype(np.float64); T = o['rest_bone_poses'][0].numpy().astype(np.float64)
N = [str(x) for x in m.bone_labels]; par = list(m.bone_parents)
W = m.vertex_bone_weights.numpy(); I = m.vertex_bone_indices.numpy(); F = np.asarray(m.faces)
s = a['height_m'] / np.ptp(V[:,2]); V *= s; heads = T[:,:3,3] * s
d = torch.load(anny.__path__[0] + '/data/keypoints/coco.pth', weights_only=False)
base = np.asarray(m.base_mesh_vertex_indices); inv = -np.ones(int(base.max())+20000, int); inv[base] = np.arange(len(base))
kn = list(d.keys()); Kw = np.zeros((len(kn)+1, len(V)))
for i, n in enumerate(kn):
    w = d[n].numpy().ravel(); nz = np.nonzero(w)[0]; ok = inv[nz] >= 0
    Kw[i, inv[nz[ok]]] = w[nz[ok]]; Kw[i] /= Kw[i].sum()
topv = V[:,2] > V[:,2].max() - .035; Kw[-1, topv] = 1/topv.sum()          # top of the head
opt = ['root','spine05','spine03','spine01','neck01','neck03','head'] + [b+x for x in ('.L','.R') for b in
       ('clavicle','upperarm01','lowerarm01','wrist','upperleg01','lowerleg01','foot')]
def eff(i):
    while N[i] not in opt: i = par[i]
    return opt.index(N[i])
E = [eff(i) for i in range(len(N))]; Wd = np.zeros((len(V), len(opt)))
for k in range(W.shape[1]): np.add.at(Wd, (np.arange(len(V)), np.array(E)[I[:,k]]), W[:,k])
Wd /= Wd.sum(1, keepdims=True)
bpar = [-1] + [eff(par[N.index(b)]) for b in opt[1:]]
def weight(prefix): ids = [i for i, n in enumerate(N) if n.startswith(prefix)]; return (W*np.isin(I, ids)).sum(1)
np.savez_compressed(wp(c, 'body.npz'), V=V, F=F, Wd=Wd, bpar=bpar, bh=heads[[N.index(b) for b in opt]], opt=opt, Kw=Kw,
    arm=weight(('upperarm','lowerarm','wrist','finger','metacarpal')), fore=weight(('lowerarm','wrist','finger','metacarpal')),
    headw=weight(('head','jaw','eye','oris','levator','orbicularis','special','temporalis','risorius','oculi','tongue')),
    toe=weight(('toe',)), elbow_rest=heads[[N.index('lowerarm01.L'), N.index('lowerarm01.R')]],
    wrist_rest=heads[[N.index('wrist.L'), N.index('wrist.R')]], shoulder_rest=heads[[N.index('upperarm01.L'), N.index('upperarm01.R')]])
print('body ok', len(V), 'vertices')
