"""Fit of the articulated body to 2D observations. Pure function of its inputs (used by the real run and by the synthetic test).
obs dict (all in the stabilised frame 0):  xy[T,24,2], w[T,24] (24 = COCO17 + 6 feet + head top), masks[T,h/2,w/2] or None
                       optional dir3[T,11,3], sig3[T,11]: directions of BONES3 in the levelled world, from a direct 3D estimate
scene dict: f, R, cc, fps, size(w,h), occluders[list of x0,y0,x1,y1]
bag dict or None: hook[3], u[T,3], s0, s1, r        punches: [(frame, 'L'|'R', 'direct'|'crochet'|'uppercut')]
returns dict: GR[T,nB,3,3], Gt[T,nB,3], kp[T,24,3] (camera-levelled world, y down, origin = camera), cam_height, bag_scale"""
import cv2, numpy as np, torch
import os
import anatomy, collide
torch.set_num_threads(int(os.environ.get('BOXE_THREADS', min(8, os.cpu_count() or 2)))); dt = torch.float32
LS, RS, LE, RE, LW, RW, LH, RH, LK, RK, LA, RA = 5,6,7,8,9,10,11,12,13,14,15,16

# from -> to, each end the mean of the listed keypoints
BONES3 = [((LS,),(LE,)), ((RS,),(RE,)), ((LE,),(LW,)), ((RE,),(RW,)), ((LH,),(LK,)), ((RH,),(RK,)), ((LK,),(LA,)), ((RK,),(RA,)),
          ((RH,),(LH,)), ((RS,),(LS,)), ((LH,RH),(LS,RS))]

def rod(r):
    th = torch.sqrt((r*r).sum(-1, keepdim=True)+1e-12); k = r/th; th = th[...,None]; O = torch.zeros_like(k[...,0])
    K = torch.stack([O,-k[...,2],k[...,1], k[...,2],O,-k[...,0], -k[...,1],k[...,0],O], -1).reshape(*k.shape[:-1],3,3)
    return torch.eye(3) + torch.sin(th)*K + (1-torch.cos(th))*(K@K)
def hub(x, s=1.): return s*s*2*(torch.sqrt(1+(x/s)**2)-1)
def unit(v): return v/np.linalg.norm(v)

def fit(body, obs, scene, bag=None, punches=(), seed=0, alt=False, iters=(500,900), density=1.0, start=None, log=print):
    """density: share of the skin points used by the silhouette and collision terms (their weight is kept)"""
    torch.manual_seed(seed)
    V, Wd, Kw = body['V'], body['Wd'], body['Kw']; opt = [str(x) for x in body['opt']]; nB = len(opt); bpar = list(body['bpar'])
    bh = torch.tensor(body['bh'], dtype=dt); f = scene['f']; R = torch.tensor(scene['R'], dtype=dt); cc = torch.tensor(scene['cc'], dtype=dt)
    W_, H_ = scene['size']; T = len(obs['xy'])
    xy = torch.tensor(obs['xy'], dtype=dt); w = torch.tensor(obs['w'], dtype=dt); stature = float(np.ptp(V[:,2]))
    # ---- silhouette fields
    DT = None
    if obs.get('masks') is not None:
        DT = np.zeros((T, H_//2, W_//2), np.float32); nbd = int(140*max(density, .4)); bnd = np.zeros((T,nbd,2)); bwt = np.ones((T,nbd))
        for n in range(T):
            m = cv2.resize(obs['masks'][n].astype(np.uint8), (W_, H_), interpolation=cv2.INTER_NEAREST); occ = np.zeros_like(m)
            if bag is not None:
                ax = np.stack([bag['hook']+s*bag['u'][n] for s in (bag['s0'], bag['s1'])]); q = ax @ scene['R'].T
                pp = (f*q[:,:2]/q[:,2:] + scene['cc']).astype(int)
                cv2.line(occ, tuple(pp[0]), tuple(pp[1]), 1, int(2*bag['r']*f/q[:,2].mean()))
            for x0,y0,x1,y1 in scene.get('occluders', []): occ[y0:y1, x0:x1] = 1
            occ &= 1-m
            DT[n] = cv2.resize(cv2.distanceTransform(1-(m|occ), cv2.DIST_L2, 3), (W_//2, H_//2), interpolation=cv2.INTER_AREA)
            cs = cv2.findContours(m, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)[0]; cs = max(cs, key=len)[:,0]
            p = cs[np.linspace(0, len(cs)-1, nbd).astype(int)]; bnd[n] = p
            bwt[n] = 1 - cv2.dilate(occ, np.ones((15,15), np.uint8))[p[:,1], p[:,0]]
        DT = torch.tensor(DT)[:,None]; bnd = torch.tensor(bnd, dtype=dt); bwt = torch.tensor(bwt, dtype=dt)
    # ---- vertices used
    rng = np.random.default_rng(0)
    samp = rng.choice(np.where(np.abs(V[:,0]) < .34*stature)[0], int(1100*density), replace=False)
    kv = np.unique(np.nonzero(Kw)[1]); Kc = torch.tensor(Kw[:,kv], dtype=dt); ns = len(samp)
    use = np.concatenate([samp, kv]); Vt = torch.tensor(V[use], dtype=dt); Wt = torch.tensor(Wd[use], dtype=dt)
    KV = Kw @ V
    slices, arm_idx = collide.build(body, opt, n_arm=max(80, int(260*density))); na = len(arm_idx)
    Va = torch.tensor(V[arm_idx], dtype=dt); Wa = torch.tensor(Wd[arm_idx], dtype=dt)
    def skin(Vr, Wr, GR, Gt):
        return torch.einsum('tvij,vj->tvi', torch.einsum('vb,tbij->tvij', Wr, GR), Vr) + torch.einsum('vb,tbi->tvi', Wr, Gt)
    # ---- body frame initially facing the bag (or away from the camera)
    f_, R_ = scene['f'], scene['R']
    hipx = obs['xy'][:,[LH,RH]].mean(1); hpx = np.median(obs['xy'][:,[LA,RA],1].max(1) - obs['xy'][:,0,1])/.88
    depth = f_*stature/hpx
    rays = np.c_[(hipx - scene['cc'])/f_, np.ones(T)] @ R_          # R_.T applied to each ray
    pel0 = rays * (depth/rays[:,2:])
    if bag is not None:
        d0 = bag['hook'][[0,2]] - pel0[:,[0,2]].mean(0); fwd = unit(np.array([d0[0], 0, d0[1]]))
    else: fwd = np.array([0,0,1.])
    up = np.array([0,-1.,0]); back = -fwd; left = np.cross(back, up)
    B = torch.tensor(np.stack([left, back, up], 1), dtype=dt)
    pelvis_rest = torch.tensor((KV[LH]+KV[RH])/2, dtype=dt)
    def fk(rot, trans):
        Rl = rod(rot); GR = [None]*nB; Gt = [None]*nB
        GR[0] = B @ Rl[:,0]; Gt[0] = trans - GR[0] @ pelvis_rest
        for i in range(1, nB):
            p = bpar[i]; h = bh[i]; GR[i] = GR[p] @ Rl[:,i]; Gt[i] = Gt[p] + GR[p] @ h - GR[i] @ h
        fk.local = Rl
        return torch.stack(GR,1), torch.stack(Gt,1)
    JR = {k: torch.tensor(KV[i], dtype=dt) for k, i in dict(LS=LS,RS=RS,LE=LE,RE=RE,LW=LW,RW=RW,LH=LH,RH=RH,LK=LK,RK=RK,LA=LA,RA=RA).items()}
    has3 = obs.get('dir3') is not None
    if has3: d3 = torch.tensor(obs['dir3'], dtype=dt); s3 = torch.tensor(obs['sig3'], dtype=dt)
    def forward(rot, trans):
        GR, Gt = fk(rot, trans)
        X = torch.einsum('tvij,vj->tvi', torch.einsum('vb,tbij->tvij', Wt, GR), Vt) + torch.einsum('vb,tbi->tvi', Wt, Gt)
        return GR, Gt, X[:,:ns], torch.einsum('kv,tvi->tki', Kc, X[:,ns:])
    # ---- priors
    rs = torch.tensor([.4 if o.startswith(('upperarm','lowerarm')) else .13 for o in opt])
    sig = torch.full((nB,), 1.0)
    base = dict(root=20.0, spine05=.22, spine03=.22, spine01=.22, neck01=.2, neck03=.2, head=.25, clavicle=.14, upperarm01=1.6,
                wrist=.2, upperleg01=.8, foot=.35, lowerarm01=9, lowerleg01=9)
    for i, n in enumerate(opt): sig[i] = base[n.split('.')[0]]
    hinge = []
    for x, (a,b,d_), (e,g,h) in (('.L',(LS,LE,LW),(LH,LK,LA)), ('.R',(RS,RE,RW),(RH,RK,RA))):
        for name, j1, j2, toward, lo, hi, tw in (('lowerarm01',b,d_,[0,-1,0],-.7,1.9,.8), ('lowerleg01',g,h,[0,1,0],-.2,2.3,.25)):
            dd = unit(KV[j2]-KV[j1]); ax = unit(np.cross(dd, toward)); o_ = unit(np.cross(ax, dd))
            hinge.append((opt.index(name+x), *[torch.tensor(q, dtype=dt) for q in (ax, dd, o_)], lo, hi, tw))
    uparm = [opt.index('upperarm01.L'), opt.index('upperarm01.R')]
    uparm_axis = [torch.tensor(unit(KV[b]-KV[a]), dtype=dt) for a, b in ((LS,LE), (RS,RE))]
    ank = obs['xy'][:,[LA,RA]]; vel = np.zeros((T,2))
    for n in range(T):
        a, b = max(0,n-2), min(T-1,n+2); vel[n] = np.linalg.norm(ank[b]-ank[a], axis=1)/max(b-a,1)
    still = torch.tensor(np.clip((5*H_/1920-vel)/(3*H_/1920), 0, 1), dtype=dt)
    ankle_rest = float(KV[LA,2] - V[:,2].min())
    if bag is not None:
        hk = torch.tensor(bag['hook'], dtype=dt); U = torch.tensor(bag['u'], dtype=dt); s0, s1, br = float(bag['s0']), float(bag['s1']), float(bag['r'])
    def uv(p): q = p @ R.T; return f*q[...,:2]/q[...,2:] + cc
    px = H_/1920

    def losses(P, stage):
        rot, trans, lh, lb = P; GR, Gt, X, kp = forward(rot, trans); HC = 1.5*torch.exp(lh)   # camera height, from the known stature
        e = {}
        e['kp2d'] = (w*hub(torch.linalg.norm(uv(kp)-xy, dim=2)/(8*px), 1.5)).sum()
        pr = ((rot/sig[None,:,None])**2).sum()
        for i, ax, dd, o_, lo, hi, tw in hinge:
            r = rot[:,i]; th = r @ ax
            pr = pr + ((torch.relu(th-hi)+torch.relu(lo-th))/.1).pow(2).sum() + ((r@dd)/tw).pow(2).sum() + ((r@o_)/.15).pow(2).sum()
        for j, i in enumerate(uparm):                       # no free twist of the upper arm (it wrings the shoulder)
            pr = pr + ((rot[:,i] @ uparm_axis[j])/.6).pow(2).sum()
        e['limits'] = pr*(.25 if has3 else .6)
        e['anatomy'] = anatomy.penalty(anatomy.angles(fk.local, opt, JR), scene['fps'])*(1. if stage else .2)
        if has3:
            dv3 = torch.stack([kp[:,list(b)].mean(1)-kp[:,list(a)].mean(1) for a, b in BONES3], 1)
            e['dir3'] = hub(torch.linalg.norm(dv3/torch.linalg.norm(dv3, dim=2, keepdim=True)-d3, dim=2)/s3, 2.).sum()
        k30 = (scene['fps']/30.)**2
        ac = (kp[2:]-2*kp[1:-1]+kp[:-2]) @ R.T * k30; ac = torch.stack([ac[...,0], ac[...,1], (1.5 if has3 else 3.0)*ac[...,2]], -1)
        sj = torch.full((24,), .02); sj[[LE,RE]] = .055; sj[[LW,RW]] = .09; sj[[LS,RS,LH,RH]] = .012; sj[:5] = .016; sj[23] = .016
        e['smooth'] = hub(torch.linalg.norm(ac, dim=2)/sj, 2.).sum()*.4 + (((rot[2:]-2*rot[1:-1]+rot[:-2])*k30/rs[None,:,None])**2).sum()*.15
        hgt = HC - kp[...,1]
        fl = ((torch.relu(.05-hgt[:,[LA,RA]])/.02)**2).sum() + ((torch.relu(-hgt[:,17:23])/.02)**2).sum()
        fl = fl + (still*((hgt[:,[LA,RA]]-ankle_rest)/.035)**2).sum()
        e['floor'] = fl + (still[1:]*(torch.linalg.norm(kp[1:,[LA,RA]]-kp[:-1,[LA,RA]], dim=2)/.015)**2).sum()*.5
        hz = [0,2]
        sh = kp[:,[LS,RS]].mean(1); pe = kp[:,[LH,RH]].mean(1)
        com = (.08*kp[:,0] + .45*(sh+pe)/2 + .15*pe + .16*kp[:,[LK,RK]].mean(1) + .16*sh)[:,hz]
        La = kp[:,LA][:,hz]; ab = kp[:,RA][:,hz]-La; t = (((com-La)*ab).sum(1)/((ab*ab).sum(1)+1e-6)).clamp(.15,.85)
        near = La + t[:,None]*ab
        tolb = .08 if has3 else .04                     # centre of mass above the feet; looser when the lean is measured
        e['balance'] = ((torch.relu(torch.linalg.norm(com-near, dim=1)-tolb)/.04)**2).sum() + ((torch.relu(torch.linalg.norm(pe[:,hz]-near, dim=1)-(.16 if has3 else .05))/.05)**2).sum()
        axis = kp[:,[LW,RW]]-kp[:,[LE,RE]]; gl = kp[:,[LW,RW]] + .09*axis/torch.linalg.norm(axis, dim=2, keepdim=True)
        fore = (kp[:,[LE,RE]]+kp[:,[LW,RW]])/2
        axu = axis/torch.linalg.norm(axis, dim=2, keepdim=True)
        ball = torch.cat([kp[:,[LW,RW]] + .05*axu, gl, kp[:,[LW,RW]] + .14*axu], 1)     # glove volume
        d_arm = collide.depth(slices, skin(Va, Wa, GR, Gt), GR, Gt)
        d_glv = collide.depth(slices, ball, GR, Gt, extra=.045)
        e['self'] = ((torch.relu(d_arm-.008)/.012)**2).sum()*(.15 if stage else .08)*260/na + ((torch.relu(d_glv-.01)/.015)**2).sum()*(1. if stage else .5)
        if bag is not None:
            k = torch.exp(lb)                   # bag scaled about the camera: its image does not change
            Hk = hk*k; lo_, hi_ = s0*k.item(), s1*k.item()
            fw = GR[:,opt.index('head')] @ torch.tensor([0,-1.,0]); tgt = Hk + U*((s0+.1)*k) - kp[:,0]
            e['gaze'] = (((fw - tgt/torch.linalg.norm(tgt, dim=1, keepdim=True))/.45)**2).sum()*(.12 if has3 else .3)
            q = gl - Hk; sA = (q*U[:,None]).sum(2).clamp(lo_, hi_); dist = torch.linalg.norm(q-sA[...,None]*U[:,None], dim=2)
            hd = kp[:,3:5].mean(1)-Hk; hs = (hd*U).sum(1).clamp(lo_, hi_); hdist = torch.linalg.norm(hd-hs[:,None]*U, dim=1)
            e['bag'] = ((torch.relu(br*k+.05-dist)/.03)**2).sum() + ((torch.relu(br*k+.12-hdist)/.03)**2).sum()
            tch = 0
            for fr, side, kind in punches:                      # every seen-and-heard punch touches the bag
                j = 0 if side == 'L' else 1; ks = list(range(max(0,fr-2), min(T,fr+2)))
                cg = gl[ks,j]; qq = cg - Hk; Us = U[ks]; s_ = (qq*Us).sum(1).clamp(lo_, hi_)
                gap = (torch.linalg.norm(qq-s_[:,None]*Us, dim=1) - br*k - .06)/.025
                wt = torch.softmax(-gap.detach().abs()*3, 0); tch = tch + (wt*hub(gap, 3.)).sum()
                if kind == 'direct':                            # a straight punch goes into the bag, not along its side
                    h = axis[ks,j][:,hz]; h = h/torch.linalg.norm(h, dim=1, keepdim=True)
                    tb = (Hk + s_[:,None]*Us - cg)[:,hz]; side_off = h[:,0]*tb[:,1]-h[:,1]*tb[:,0]
                    tch = tch + (wt*hub(torch.relu(side_off.abs()-.45*br*k)/.03, 3.)).sum()
            e['touch'] = tch*(6. if stage else 3.) + (lb/.25)**2*3
        if stage and DT is not None:
            p = uv(X); g = torch.stack([p[...,0]/W_*2-1, p[...,1]/H_*2-1], -1)[:,None]
            dv = torch.nn.functional.grid_sample(DT, g, align_corners=False)[:,0,0]
            e['sil_in'] = hub(torch.relu(dv-6*px)/(14*px), 1.5).sum()*.06*1100/ns
            dm = torch.cdist(bnd, p).min(2).values
            e['sil_cover'] = (bwt*hub(torch.relu(dm-10*px)/(22*px), 1.5)).sum()*.08*140/nbd
        e['camh'] = (lh/.25)**2
        return e

    rot = torch.zeros(T, nB, 3); trans = torch.tensor(pel0, dtype=dt)
    if has3:                                                   # trunk orientation known: no heading search needed
        from scipy.spatial.transform import Rotation as Ro
        x_ = obs['dir3'][:,8]; u_ = obs['dir3'][:,10]; u_ = u_ - (u_*x_).sum(1, keepdims=True)*x_; u_ /= np.linalg.norm(u_, axis=1, keepdims=True)
        M = np.einsum('ji,njk->nik', B.numpy(), np.stack([x_, np.cross(u_, x_), u_], 2)); q_ = Ro.from_matrix(M).as_quat()
        for n in range(1, T):
            if q_[n] @ q_[n-1] < 0: q_[n] = -q_[n]             # continuous branch
        an_ = 2*np.arccos(np.clip(q_[:,3:], -1, 1)); rot[:,0] = torch.tensor(q_[:,:3]/np.maximum(np.sin(an_/2), 1e-6)*an_, dtype=dt)
        # limbs too: closed-form pose from the bone directions, so that few iterations are needed
        d_ = obs['dir3']; G0 = B.numpy() @ Ro.from_quat(q_).as_matrix(); al = lambda a, b: np.stack([a, b, np.cross(a, b)], -1)
        for side, (iu, il, ju, jl, (j1, j2, j3), tw_) in enumerate((('upperarm01.L','lowerarm01.L',0,2,(LS,LE,LW),[0,-1,0]), ('upperarm01.R','lowerarm01.R',1,3,(RS,RE,RW),[0,-1,0]),
                                                 ('upperleg01.L','lowerleg01.L',4,6,(LH,LK,LA),[0,1,0]), ('upperleg01.R','lowerleg01.R',5,7,(RH,RK,RA),[0,1,0]))):
            a_, b_ = unit(KV[j2]-KV[j1]), unit(KV[j3]-KV[j2]); hx = unit(np.cross(b_, tw_)); hx_ = unit(hx - (hx@a_)*a_)
            u1, u2 = (np.einsum('nji,nj->ni', G0, d_[:,j]) for j in (ju, jl)); nn = np.cross(u1, u2)          # |nn| = sin(bend): straight limbs borrow it in time
            ker = np.exp(-.5*(np.arange(-12,13)/4.)**2); nn = np.stack([np.convolve(np.pad(nn[:,q], 12, 'edge'), ker, 'valid') for q in range(3)], 1) + 1e-3*hx_
            nn -= (nn*u1).sum(1, keepdims=True)*u1; nn /= np.linalg.norm(nn, axis=1, keepdims=True)
            Ru = al(u1, nn) @ al(a_, hx_).T; f2 = np.einsum('nji,nj->ni', Ru, u2)
            th = np.arctan2(np.cross(np.broadcast_to(b_, f2.shape), f2) @ hx, f2 @ b_)
            rot[:,opt.index(iu)] = torch.tensor(Ro.from_matrix(Ru).as_rotvec(), dtype=dt); rot[:,opt.index(il)] = torch.tensor(th[:,None]*hx, dtype=dt)
        # position: linear least squares on the reprojection of this pose, then smoothed in time
        with torch.no_grad(): q0 = (forward(rot, trans*0)[3] @ R.T).numpy()[:,:17]
        nrm = (obs['xy'][:,:17]-scene['cc'])/f; ww = np.sqrt(obs['w'][:,:17]); tc = np.zeros((T,3))
        for n in range(T):
            A = np.concatenate([np.stack([np.ones(17), np.zeros(17), -nrm[n,:,0]], 1), np.stack([np.zeros(17), np.ones(17), -nrm[n,:,1]], 1)])
            y = np.concatenate([nrm[n,:,0]*q0[n,:,2]-q0[n,:,0], nrm[n,:,1]*q0[n,:,2]-q0[n,:,1]]); s_ = np.r_[ww[n], ww[n]]
            tc[n] = np.linalg.lstsq(A*s_[:,None], y*s_, rcond=None)[0]
        k9 = np.exp(-.5*(np.arange(-8,9)/3.)**2); k9 /= k9.sum()
        zs = np.convolve(np.pad(np.array([np.median(tc[max(0,n-4):n+5,2]) for n in range(T)]), 8, 'edge'), k9, 'valid')
        tc = tc/tc[:,2:]*zs[:,None]; trans = torch.tensor(tc @ scene['R'], dtype=dt)
    if alt:                                                    # robustness run: other starting point
        rot += torch.randn_like(rot)*.15; trans += torch.tensor([.12, 0, .18])
    if start is not None: rot, trans = (torch.tensor(q, dtype=dt) for q in start[:2])
    # first place the rigid body: several headings, root orientation and position only, keep the best
    torso = [LS,RS,LH,RH,LK,RK,LA,RA,0,3,4]; best = None
    for heading in ([] if has3 else np.radians([-120,-60,0,60,120,180])):
        r0 = torch.zeros(T,3); r0[:,2] = float(heading); r0.requires_grad_(); t0 = trans.clone().requires_grad_()
        o0 = torch.optim.Adam([r0, t0], lr=.06)
        for i in range(120):
            o0.zero_grad(); rr = torch.cat([r0[:,None], torch.zeros(T,nB-1,3)], 1); kp0 = forward(rr, t0)[3]
            l = (w[:,torso]*hub(torch.linalg.norm(uv(kp0[:,torso])-xy[:,torso], dim=2)/(8*px), 1.5)).sum() + (((r0[1:]-r0[:-1])/.2)**2).sum() + (((t0[1:]-t0[:-1])/.08)**2).sum()
            l.backward(); o0.step()
        if best is None or l.item() < best[0]: best = (l.item(), r0.detach(), t0.detach(), heading)
    if best: rot[:,0] = best[1]; trans = best[2].clone(); log('init heading', int(np.degrees(best[3])), int(best[0]))
    P = [rot.requires_grad_(), trans.requires_grad_(), *(torch.tensor(float(q)).requires_grad_() for q in (start[2:] if start is not None else (0., 0.)))]
    for stage, (n_it, lr) in enumerate(((iters[0] + (400 if alt else 0), .04), (iters[1], .015))):
        o = torch.optim.Adam(P, lr=lr); sch = torch.optim.lr_scheduler.CosineAnnealingLR(o, n_it, lr/10)
        for i in range(n_it):
            o.zero_grad(); e = losses(P, stage); sum(e.values()).backward(); o.step(); sch.step()
            if i % 250 == 0 or i == n_it-1: log(stage, i, {k: int(v.detach()) for k, v in e.items()})
    with torch.no_grad():
        GR, Gt, X, kp = forward(P[0], P[1])
    HC = float(1.5*torch.exp(P[2].detach()))
    with torch.no_grad():
        exc = anatomy.excess(anatomy.angles(fk.local, opt, JR))
        pen = collide.depth(slices, skin(Va, Wa, GR, Gt), GR, Gt).numpy()
    pen = np.sort(pen, 1)[:,-4]                       # depth reached by at least 4 surface points
    return dict(params=[P[0].detach().numpy(), P[1].detach().numpy(), P[2].item(), P[3].item()], GR=GR.numpy(), Gt=Gt.numpy(), kp=kp.numpy(), cam_height=HC, penetration=pen, excess=np.array(list(exc.values())), excess_names=np.array(list(exc)),
                bag_scale=float(torch.exp(P[3].detach())) if bag is not None else 1.0)
