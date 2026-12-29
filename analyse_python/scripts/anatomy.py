"""Joint limits. Rest frame of the body model: x = left, y = back, z = up; rotations Rl are parent-relative, in rest axes.
angles(Rl, J)   -> {name: tensor[T]} readable anatomical angles in degrees
penalty(angles, lim, fps) -> scalar, zero inside the ranges of anatomy.json, steep outside
excess(angles, lim) -> {name: worst overshoot in degrees}, used as a check"""
import json, os
import torch
LIM = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'anatomy.json'), encoding='utf-8'))
D = 180/torch.pi

def acos(x): return torch.acos(x.clamp(-1+1e-6, 1-1e-6))*D
def unit(v): return v/torch.sqrt((v*v).sum(-1, keepdim=True)+1e-12)
def ang(u, v): return acos((unit(u)*unit(v)).sum(-1))
def twist(R, ax):
    """signed rotation (deg) of R about the unit axis ax (swing-twist decomposition)"""
    w = torch.sqrt(torch.relu(1+R[:,0,0]+R[:,1,1]+R[:,2,2])+1e-9)/2
    v = torch.stack([R[:,2,1]-R[:,1,2], R[:,0,2]-R[:,2,0], R[:,1,0]-R[:,0,1]], -1)/(4*w[:,None])
    return 2*torch.atan2(v @ ax, w)*D

def angles(Rl, opt, J):
    """Rl[T,nB,3,3]; J: dict of rest joint positions LS LE LW LH LK LA (and R*) as tensors"""
    i = lambda n: opt.index(n); R = lambda n: Rl[:, i(n)]; out = {}
    X, Y, Z = torch.eye(3)
    sp = R('spine05') @ R('spine03') @ R('spine01')
    up = sp @ Z; out['spine_flexion'] = torch.atan2(-up[:,1], up[:,2])*D; out['spine_lateral'] = torch.asin(up[:,0].clamp(-.999,.999))*D
    out['spine_twist'] = twist(sp, Z)
    out['neck'] = ang((R('neck01') @ R('neck03') @ R('head')) @ Z, Z.expand(len(Rl), 3)); out['neck_twist'] = twist(R('neck01') @ R('neck03') @ R('head'), Z)
    for s, sg in (('L', 1.), ('R', -1.)):
        U = unit(J[s+'E']-J[s+'S']); F = unit(J[s+'W']-J[s+'E']); Th = unit(J[s+'K']-J[s+'H']); Sh = unit(J[s+'A']-J[s+'K'])
        cl, ua, fa = R('clavicle.'+s), R('upperarm01.'+s), R('lowerarm01.'+s)
        out['clavicle_'+s] = ang((cl @ (X*sg)), (X*sg).expand(len(Rl), 3))
        d = (cl @ ua) @ U                                           # upper arm in the frame of the chest
        out['shoulder_behind_'+s] = torch.asin(d[:,1].clamp(-.999,.999))*D
        out['shoulder_across_'+s] = torch.asin((-d[:,0]*sg).clamp(-.999,.999))*D
        out['shoulder_elevation_'+s] = ang(d, (-Z).expand(len(Rl), 3))
        out['shoulder_twist_'+s] = twist(ua, U)*sg
        out['elbow_'+s] = ang(U.expand(len(Rl), 3), fa @ F)
        ax = unit(torch.linalg.cross(F, -Y)); out['elbow_hyper_'+s] = -torch.atan2(((torch.linalg.cross(U.expand(len(Rl),3), fa @ F))*ax).sum(-1), (U*(fa @ F)).sum(-1))*D
        out['forearm_twist_'+s] = twist(fa, F)*sg
        out['wrist_'+s] = ang(R('wrist.'+s) @ F, F.expand(len(Rl), 3))
        t = R('upperleg01.'+s) @ Th
        out['hip_flexion_'+s] = torch.atan2(-t[:,1], -t[:,2])*D
        out['hip_abduction_'+s] = torch.asin((t[:,0]*sg).clamp(-.999,.999))*D
        out['hip_twist_'+s] = twist(R('upperleg01.'+s), Th)*sg
        k = R('lowerleg01.'+s) @ Sh
        kx = unit(torch.linalg.cross(Sh, Y)); out['knee_'+s] = torch.atan2((torch.linalg.cross(Th.expand(len(Rl),3), k)*kx).sum(-1), (Th*k).sum(-1))*D
        out['ankle_'+s] = ang(R('foot.'+s) @ (-Y), (-Y).expand(len(Rl), 3))
    return out

def over(a, L=LIM):
    """degrees outside the allowed range, per angle, per frame"""
    r = torch.relu; e = {}
    rng = lambda x, lo, hi: r(x-hi) + r(lo-x)
    e['spine_flexion'] = rng(a['spine_flexion'], *L['spine_total_flexion']); e['spine_lateral'] = r(a['spine_lateral'].abs()-L['spine_total_lateral'])
    e['spine_twist'] = r(a['spine_twist'].abs()-L['spine_total_twist']); e['neck'] = r(a['neck']-L['neck_total']); e['neck_twist'] = r(a['neck_twist'].abs()-80)
    for s in 'LR':
        e['clavicle_'+s] = r(a['clavicle_'+s]-L['clavicle'])
        raised = ((a['shoulder_elevation_'+s]-40)/40).clamp(0, 1)
        lim = L['shoulder_behind_arm_down']*(1-raised) + L['shoulder_behind_arm_raised']*raised
        e['shoulder_behind_'+s] = r(a['shoulder_behind_'+s]-lim)
        back = (a['shoulder_behind_'+s]/20).clamp(0, 1)                 # arm behind the back cannot also cross the body
        e['shoulder_across_'+s] = r(a['shoulder_across_'+s]-(L['shoulder_across']*(1-back) + 15*back))
        e['shoulder_elevation_'+s] = r(a['shoulder_elevation_'+s]-L['shoulder_elevation']); e['shoulder_twist_'+s] = rng(a['shoulder_twist_'+s], *L['shoulder_twist'])
        e['elbow_'+s] = r(a['elbow_'+s]-L['elbow_flexion'][1]) + r(a['elbow_hyper_'+s].clamp(max=90)-5)
        e['forearm_twist_'+s] = rng(a['forearm_twist_'+s], *L['forearm_twist']); e['wrist_'+s] = r(a['wrist_'+s]-L['wrist'])
        e['hip_flexion_'+s] = rng(a['hip_flexion_'+s], *L['hip_flexion']); e['hip_abduction_'+s] = rng(a['hip_abduction_'+s], *L['hip_abduction'])
        e['hip_twist_'+s] = r(a['hip_twist_'+s].abs()-L['hip_twist']); e['knee_'+s] = rng(a['knee_'+s], *L['knee_flexion']); e['ankle_'+s] = r(a['ankle_'+s]-L['ankle'])
    return e

def penalty(a, fps, L=LIM, soft=2.0):
    p = sum(((v/soft)**2).sum() for v in over(a, L).values())
    for s in 'LR':
        for k, m in (('elbow_', 'elbow_speed_deg_s'), ('shoulder_elevation_', 'shoulder_speed_deg_s'), ('knee_', 'knee_speed_deg_s')):
            p = p + ((torch.relu((a[k+s][1:]-a[k+s][:-1]).abs()*fps-L[m])/200)**2).sum()
    return p

def excess(a, L=LIM): return {k: float(v.max()) for k, v in over(a, L).items()}
