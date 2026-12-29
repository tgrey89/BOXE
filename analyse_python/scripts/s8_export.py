"""in: fit.npz, fit_alt.npz, body.npz, obs.npz, bag.npz, punches.json, coach.json
out: out/index.html (self-contained viewer), out/positions_3D.csv, out/quality.json"""
import base64, csv, json, os
import cv2, numpy as np
from common import load, wp, meta, cam
from geom import gloves, velocity
import figure
c = load(); m = meta(c); f, R, cc = cam(c); W_, H_, T, fps = m['w'], m['h'], m['n'], m['fps']
here = os.path.dirname(os.path.abspath(__file__)); os.makedirs(wp(c, 'out'), exist_ok=True)
body = dict(np.load(wp(c, 'body.npz'))); fit = np.load(wp(c, 'fit.npz')); two = os.path.exists(wp(c, 'fit_alt.npz')); alt = np.load(wp(c, 'fit_alt.npz')) if two else fit
o = np.load(wp(c, 'obs.npz')); punches = json.load(open(wp(c, 'punches.json'), encoding='utf-8')); coach = json.load(open(wp(c, 'coach.json'), encoding='utf-8'))
V0, F, Wd, opt = body['V'], body['F'], body['Wd'], [str(x) for x in body['opt']]; Kw = body['Kw']; bh = body['bh']
GR, Gt, kp, HC = fit['GR'], fit['Gt'], fit['kp'], float(fit['cam_height']); nB = len(opt); height = c['athlete']['height_m']
def conv(p): return np.stack([p[...,0], HC-p[...,1], -p[...,2]], -1)       # viewer: y up, floor at 0
# ---- dressed figure: skin, clothes, hair, eyes; closed gloves and socks
fig = figure.build(body, height, c['athlete'].get('sex', 'male'), c['athlete'].get('gloves', True)); V, F2, Wm, groups, gl, feet = (fig[n] for n in ('V','F','W','groups','gl','feet'))
top = np.argsort(-Wm, 1)[:,:4]; tw = np.take_along_axis(Wm, top, 1); tw /= tw.sum(1, keepdims=True)
tw8 = np.round(tw*255).astype(int); tw8[:,0] += 255 - tw8.sum(1)
S = np.diag([1,-1,-1.]); bones = np.concatenate([np.einsum('ij,tbjk->tbik', S, GR).reshape(T,nB,9), conv(Gt)], 2).astype(np.float32)
# ---- wire joints, gloves, bag
def joint(name): i = opt.index(name); return np.einsum('tij,j->ti', GR[:,i], bh[i]) + Gt[:,i]
J = conv(np.concatenate([kp[:,:23], np.stack([joint(n) for n in ('spine05','spine03','spine01','neck01','head')], 1)], 1))
g = gloves(kp); speed = np.linalg.norm(velocity(g, fps), axis=2); speed[:3] = speed[3]; speed[-2:] = speed[-3]; vis = np.clip(o['w'][:,[9,10]], 0, 1)
bag = dict(np.load(wp(c, 'bag.npz'))) if c.get('bag') else None
if bag:
    k_ = float(fit['bag_scale'])
    for key in ('hook','s0','s1','r'): bag[key] = bag[key]*k_
# ---- silhouette agreement per frame
def posed(n): return sum(Wm[:,b:b+1]*(V@GR[n,b].T + Gt[n,b]) for b in range(nB) if Wm[:,b].max() > 0)
def proj(p): q = p @ R.T; return f*q[...,:2]/q[...,2:] + cc
iou, err = [], []
for n in range(T):
    uv = (proj(posed(n))/2).astype(np.int32); im = np.zeros((H_//2, W_//2), np.uint8)
    for tri in uv[F2]: cv2.fillConvexPoly(im, tri, 1)
    for ft in feet:
        p = np.array(ft['v']).reshape(-1,3) @ GR[n,ft['b']].T + Gt[n,ft['b']]; cv2.fillConvexPoly(im, cv2.convexHull((proj(p)/2).astype(np.int32)), 1)
    for s in range(len(gl)):
        q = proj(g[n,s]); cv2.circle(im, tuple((q/2).astype(int)), int(.07*f/(g[n,s]@R.T)[2]/2), 1, -1)
    occ = np.zeros_like(im)
    if bag:
        ax = np.stack([bag['hook']+q*bag['u'][n] for q in (bag['s0'], bag['s1'])]); pp = (proj(ax)/2).astype(int)
        cv2.line(occ, tuple(pp[0]), tuple(pp[1]), 1, int(bag['r']*f/(ax@R.T)[:,2].mean()))
    for x0,y0,x1,y1 in c.get('occluders_px', []): occ[y0//2:y1//2, x0//2:x1//2] = 1
    a, b = im > 0, o['masks'][n] > 0; keep = (occ == 0) | b
    iou.append((a&b&keep).sum()/max(((a|b)&keep).sum(), 1))
    d = np.linalg.norm(proj(kp[n]) - o['xy'][n], axis=1); err.append(float(np.median(d[o['w'][n] > .5])))
# ---- clothing colours: from the config, otherwise sampled on the video
def sampled():
    k = np.load(wp(c, 'pose.npz'))['k'][:,0]; T_ = len(k); S = {n: [] for n in ('top','shorts','socks','skin','hair')}
    lerp = lambda a, b, t: a+(b-a)*t
    for n in np.linspace(0, T_-1, 12).astype(int):
        im = cv2.imread(wp(c, f'frames/{n:05d}.jpg')); q = k[n][:,:2]; ok = k[n][:,2] > .5; H_, W_ = im.shape[:2]; h = np.ptp(q[ok][:,1]) if ok.any() else H_/2
        def take(name, p, need):
            if not all(ok[j] for j in need): return
            r = max(2, int(h*.012)); x, y = int(p[0]), int(p[1]); a = im[max(0,y-r):y+r+1, max(0,x-r):x+r+1]
            if a.size: S[name].append(np.median(a.reshape(-1,3), 0))
        sh, hp = (q[5]+q[6])/2, (q[11]+q[12])/2
        for t in (.35, .6): take('top', lerp(sh, hp, t), (5,6,11,12))
        for a_, b_ in ((11,13), (12,14)): take('shorts', lerp(q[a_], q[b_], .22), (a_, b_)); take('skin', lerp(q[a_+2], q[b_+2], .4), (a_+2, b_+2)) if a_ == 11 else None
        for a_ in (15,16): take('socks', q[a_]+[0, h*.02], (a_,))
        e = (q[3]+q[4])/2; take('hair', e-[0, h*.075], (3,) if ok[3] else (4,))
    base = dict(top='#1d1e21', shorts='#141518', socks='#17181a', hair='#33261d', skin='#c7987b')
    for n, v in S.items():
        if len(v) >= 4 and n != 'hair': b_, g_, r_ = np.median(v, 0); base[n] = '#%02x%02x%02x' % (int(r_), int(g_), int(b_))
    r_, g_, b_ = (int(base['skin'][i:i+2], 16) for i in (1,3,5))                # bare leg not visible (long trousers): keep the neutral skin
    if not (r_ > g_ > b_*.95 and r_-b_ > 12): base['skin'] = '#c7987b'
    return base
if not c.get('look'): c['look'] = sampled()
# ---- quality
diff = np.linalg.norm(fit['kp'] - alt['kp'], axis=2)*100
quality = dict(reproj_px=round(float(np.median(err)),1), silhouette_iou=round(float(np.median(iou)),3),
    repeat_cm={n: [round(float(np.median(diff[:,j].mean(1))),1), round(float(np.percentile(diff[:,j].mean(1),95)),1)] for n, j in
        (('tete',[0,3,4]), ('epaules',[5,6]), ('bassin',[11,12]), ('genoux',[13,14]), ('poignet_g',[9]), ('poignet_d',[10]))},
    arm_in_body_cm=dict(p95=round(float(np.percentile(fit['penetration'],95))*100,1), max=round(float(fit['penetration'].max())*100,1),
                        frames_over_3cm=[int(i) for i in np.where(fit['penetration'] > .03)[0]]))
if 'excess' in fit: quality['joint_overshoot_deg'] = dict(max=round(float(fit['excess'].max()),1), joint=str(fit['excess_names'][int(fit['excess'].argmax())]))
if not two: quality.pop('repeat_cm')
json.dump(quality, open(wp(c, 'out/quality.json'), 'w', encoding='utf-8'), indent=1)
note = (f"Corps complet (modèle Anny, {height:.2f} m) ajusté aux {T} images, une seule caméra. Écart médian à la vidéo : {quality['reproj_px']:.0f} px ; "
        f"recouvrement de silhouette : {100*quality['silhouette_iou']:.0f} %. "
        + ("" if not two else "Écart médian entre deux calculs indépendants : " + ', '.join(f"{n.replace('_g',' gauche').replace('_d',' droit').replace('tete','tête').replace('epaules','épaules')} {v[0]:.0f} cm" for n, v in quality['repeat_cm'].items()) + '. ')
        + f"Bras dans le corps : {quality['arm_in_body_cm']['max']:.0f} cm au pire. " + (f"Dépassement des limites articulaires : {quality['joint_overshoot_deg']['max']:.0f}° au pire. " if 'joint_overshoot_deg' in quality else '') + "La profondeur reste estimée ; l'équilibre et les contacts avec le sac sont imposés par le calcul ; la flexion des poignets n'est pas mesurée.")
# ---- page
b64 = lambda a: base64.b64encode(np.ascontiguousarray(a).tobytes()).decode()
r3 = lambda a: np.round(a, 3).tolist()
kinds = dict(direct='direct', crochet='crochet', uppercut='uppercut')
imp = []
for p in punches:
    n, h = p['frame'], p['hand']
    peak = round(float(speed[max(0,n-int(.17*fps)):n+2, 'LR'.index(h)].max()), 1) if h else 0
    imp.append([p['t'], {'L':'G','R':'D'}.get(h, '?'), kinds.get(p['kind'], 'son sans frappe visible') + ('' if p['sure'] or not h else ' (probable)'), int(p['sure']), peak])
center = conv(bag['hook']) if bag else conv(kp[:,[11,12]].mean((0,1)))
data = dict(n=T, fps=fps, nv=len(V), nb=nB, groups=groups, v=b64(np.round(V*8000).astype(np.int16)), f=b64(F2.astype(np.uint16)),
    wi=b64(top.astype(np.uint8)), ww=b64(tw8.astype(np.uint8)), p=b64(np.round(fig['paint']*255).astype(np.uint8)), bones=b64(bones), gl=gl, feet=feet, J=r3(J), G=r3(conv(g)),
    bt=r3(conv(bag['hook']+bag['s0']*bag['u'])) if bag else None, bb=r3(conv(bag['hook']+bag['s1']*bag['u'])) if bag else None,
    br=float(bag['r']) if bag else 0, hook=r3(conv(bag['hook'])) if bag else None, center=r3(center), S=r3(speed), vis=r3(vis), iou=r3(iou), imp=imp,
    coach=coach, look=c['look'], cam=dict(pos=[0,HC,0], right=r3(conv(R[0])-conv(0*R[0])), up=r3(-(conv(R[1])-conv(0*R[1]))),
    fwd=r3(conv(R[2])-conv(0*R[2])), fov=float(2*np.degrees(np.arctan(H_/2/f))), aspect=W_/H_))
t = open(os.path.join(here, '..', 'viewer', 'template.html'), encoding='utf-8').read()
t = t.replace('__DATA__', json.dumps(data, separators=(',',':'))).replace('__NOTE__', json.dumps(note, ensure_ascii=False))
open(wp(c, 'out/index.html'), 'w', encoding='utf-8').write(t)
with open(wp(c, 'out/positions_3D.csv'), 'w', newline='', encoding='utf-8') as fh:
    wr = csv.writer(fh, delimiter=';')
    names = ['nez','oeil_g','oeil_d','oreille_g','oreille_d','epaule_g','epaule_d','coude_g','coude_d','poignet_g','poignet_d','hanche_g','hanche_d','genou_g','genou_d','cheville_g','cheville_d','orteil_g','orteil_d','petit_orteil_g','petit_orteil_d','talon_g','talon_d','gant_g','gant_d']
    origin = bag['hook'] if bag else kp[0,[11,12]].mean(0)
    d = kp[:,[11,12]].mean((0,1))[[0,2]] - origin[[0,2]]; d = d/np.linalg.norm(d) if np.linalg.norm(d) > .1 else np.array([0,-1.])
    allp = np.concatenate([kp[:,:23], g], 1) - [origin[0], 0, origin[2]]
    Wc = np.stack([allp[...,0]*d[0]+allp[...,2]*d[1], -d[1]*allp[...,0]+d[0]*allp[...,2], HC-allp[...,1]], -1)
    wr.writerow(['image','temps_s'] + [f'{n}_{a}_m' for n in names for a in 'xyz'] + ['vitesse_gant_g_m_s','vitesse_gant_d_m_s','visibilite_poignet_g','visibilite_poignet_d','recouvrement_silhouette'])
    for i in range(T):
        wr.writerow([i, round(i/fps,3)] + np.round(Wc[i],3).ravel().tolist() + np.round(speed[i],2).tolist() + np.round(vis[i],2).tolist() + [round(float(iou[i]),3)])
print(json.dumps(quality))
