"""python outils/combat/corps.py site/combat/corps.json [brouillon.npz] : le corps des boxeurs du combat.

Anny (MakeHuman) muscle, sur le meme squelette que body.js ; relief accentue, abdominaux, creux peints, short et
pantalon cousus, tee-shirt rentre dedans. Meme format que BODY.male.mesh, avec d'autres groupes : 0 peau, 1 tee-shirt,
2 short, 3 ceinture et bande du short, 4 cheveux, 5 yeux, 6 peau sous le tee-shirt (a montrer sans lui), 7 tige des
chaussures, 8 pantalon (a la place de 2, 3 et 9), 9 peau des jambes, 10 chaussettes.
Il faut torch, scipy, et anny (pip install anny ; code Apache 2.0, donnees MakeHuman CC0). brouillon.npz garde le
corps nu d'une fois sur l'autre : Anny n'est alors plus necessaire."""
import base64, json, math, os, re, sys, tempfile, types
import numpy as np
from scipy.spatial import cKDTree

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, '..', '..')
SCRIPTS = os.path.join(ROOT, 'analyse_python', 'scripts')
read = lambda p: open(p, encoding='utf-8').read()

BOTH = lambda d: {f'{x}-{n}': v for x in 'lr' for n, v in d.items()}
PHENOTYPE = dict(muscle=1., weight=.42)
SHAPE = {
    'torso-muscle-pectoral-incr': 1., 'torso-muscle-dorsi-incr': 1., 'torso-vshape-incr': .5,
    'stomach-tone-incr': 1.,
    **BOTH({'upperarm-shoulder-muscle-incr': 1., 'upperarm-muscle-incr': 1., 'lowerarm-muscle-incr': .6,
            'upperleg-muscle-incr': .5, 'lowerleg-muscle-incr': .6})}
BAND = .055              # m, hauteur de la ceinture
LEG = (.106, .118)       # m, demi-largeurs du bas de jambe du short
AIR = .035               # m, aisance du short a la hanche
FOLD = .007              # m, profondeur des fronces
NO, NI, RU, RL = 56, 20, 20, 44   # short : colonnes dehors, dedans ; rangs au-dessus, au-dessous de la fourche
PANTS = dict(leg=(.078, .088), rows=84, fold=.004)   # pantalon : bas de jambe, rangs sous la fourche, fronces
BOOT, SOCK = -.50, -.468  # hauteur du haut de la chaussure, et de la chaussette
ABS = dict(z=(.300, .505), rows=(.340, .392, .446), wide=.066, deep=.0042)   # abdominaux, m


def naked(out):
    """corps nu de s5_body.py, avec les muscles d'un boxeur"""
    sys.path.insert(0, SCRIPTS)
    import anny  # noqa: F401 (s5_body.py s'en sert)
    c = types.ModuleType('common')
    c.load = lambda: {'athlete': {'height_m': 1.76, 'sex': 'male'}}
    c.wp = lambda c, n: out
    sys.modules['common'] = c
    s = read(os.path.join(SCRIPTS, 's5_body.py'))
    a = 'o = m(phenotype'
    assert s.count(a) == 1
    exec(s.replace(a, 'ph.update(PH); shape.update(SH)\n' + a), {'PH': PHENOTYPE, 'SH': SHAPE})


def patched():
    """figure.py, avec le short cousu, le tee-shirt rentre dedans, et la peau dessous gardee a part"""
    s = read(os.path.join(SCRIPTS, 'figure.py'))

    def rep(a, b):
        nonlocal s
        assert s.count(a) == 1, (s.count(a), a)
        s = s.replace(a, b)
    rep('band, leg = .74, hip-.02*k, hip+.012*k, hip-.80*(hip-knee)',
        'band, leg = .74, hip+.072*k, hip+.105*k, knee+.085*k')
    rep('tee, sho = garment(top, shirt, 24), garment(short, shorts, 14)',
        'tee, sho, pan = garment(top, shirt, 60), SHORT(A, nB, bodyN), PANTS(A, nB, bodyN); '
        'boot = garment((c[:,2] < BOOT) & (arm < .5), lambda S, Q, N: S+N*.005, 8)')
    rep('lambda A: A[:,2]-sock, ', 'lambda A: A[:,2]-sock, lambda A: A[:,2]-BOOT, ')
    rep('sock = knee-.72*(knee-ank)', 'sock = SOCK')
    rep('return (S+N*loose[:,None])*(1-body_[:,None]) + D*body_[:,None]',
        'tuck = smooth(S[:,2]-hem, .01*k, .07*k)[:,None]; '
        'return (S+N*.004*k)*(1-tuck) + ((S+N*loose[:,None])*(1-body_[:,None]) + D*body_[:,None])*tuck')
    # tee-shirt ample : il descend droit de la poitrine, manches larges
    rep('lambda p: (.012+.010*smooth(hip+.06*k-p[:,2], 0, .06*k))*k, .62 if man', 'lambda p: .016*k, .8 if man')
    rep('.007+.016*smooth(s, .15, sleeve), .008)*k', '.011+.018*smooth(s, .15, sleeve), .013)*k')
    a = s.index('    inside = (top & (collar(c)')
    b = s.index('socks = c[:,2] < sock', a)
    s = s[:a] + ('    gone = short & (c[:,2] > leg+.07*k) & (c[:,2] < band-.035*k); '
                 'under = top & ~gone & (collar(c) < -.035*k) & ((arm < .5) | (al < sleeve-.06)); '
                 'inside = gone | under; low = (c[:,2] < hip) & (arm < .5); ') + s[b:]
    rep('(A, F[~inside & ~socks], 0)', '(A, F[~inside & ~low], 0)')
    rep('(*sho, 2), (A, F[socks], 3)', '(sho[0], sho[1][~WHITE], 2), (sho[0], sho[1][WHITE], 3)')
    rep('(A[:0], None, 5)]', '(A[:0], None, 5), (A, F[under], 6), (*boot, 7), (*pan, 8), '
        '(A, F[low & ~gone & ~socks], 9), (A, F[socks & (c[:,2] > BOOT-.03)], 10)]')
    rep('q[:,3+nB+1], g, KV', 'q[:,3+nB+1], g if g < 6 else 2, KV')
    m = types.ModuleType('figure')
    m.BOOT, m.SOCK = BOOT, SOCK
    exec(compile(s, 'figure.py', 'exec'), m.__dict__)
    return m


def sewn(V, F, arm, hip, hem, normals, leg=LEG, rows=RL, fold=FOLD):
    """patron du short ou du pantalon : deux jambes cousues jusqu'a hem. -> points, triangles, blanc ?, rang, cote, patron voisin"""
    top, crotch, RL = hip+.105, hip-.115, rows
    trunk = V[np.abs(V[:, 0]) < .24]
    pts, idx = [], {}

    def outline(z, ease):
        """demi-tour du corps a la hauteur z, du milieu devant au milieu dos"""
        P = trunk[np.abs(trunk[:, 2]-z) < .014]
        cy = (P[:, 1].min()+P[:, 1].max())/2
        a = np.linspace(0, math.pi, NO+1)
        d = np.stack([np.sin(a), -np.cos(a)], 1)
        Q = np.concatenate([np.abs(P[:, :1]), P[:, 1:2]-cy], 1)
        r = np.max(Q @ d.T, 0)+ease
        p = d*r[:, None]+np.stack([np.cos(a), np.sin(a)], 1)*np.gradient(r, a)[:, None]
        p[:, 0] = np.maximum(p[:, 0], 0)
        p[0, 0] = p[-1, 0] = 0
        return p, cy

    def thigh(z, side):
        q, d = V[(V[:, 0]*side > .004) & (np.abs(V[:, 0]) < .26)], .012
        while (near := np.abs(q[:, 2]-z) < d).sum() < 12:     # le mollet a peu de points
            d += .004
        q = q[near]
        return (q.min(0)+q.max(0))/2, (q.max(0)-q.min(0))/2

    def put(k, p):
        idx[k] = len(pts)
        pts.append(p)
    N = NO+NI
    for side in (1, -1):
        for r in range(RU+1):
            z = top+(crotch-top)*r/RU
            low = top-z-BAND
            o, cy = outline(max(z, hip-.06), .010+(AIR-.010)*min(1, max(0, low)/.09))
            for i in range(NO+1):
                if i in (0, NO) and side < 0:
                    idx[(side, r, i)] = idx[(1, r, i)]
                    continue
                f = fold*min(1, max(0, low)/.05)*math.cos(i*math.pi/7)*min(1, i/4, (NO-i)/4)
                f = 1+f/math.hypot(*o[i])
                put((side, r, i), [side*o[i, 0]*f, cy+o[i, 1]*f, z])
        f, b = pts[idx[(1, RU, 0)]], pts[idx[(1, RU, NO)]]
        for j in range(1, NI):                       # fourche, du dos vers le devant
            if side < 0:
                idx[(side, RU, NO+j)] = idx[(1, RU, NO+j)]
                continue
            put((side, RU, NO+j), [0, b[1]+(f[1]-b[1])*j/NI, crotch-.03*math.sin(math.pi*j/NI)])
        ring = np.array([pts[idx[(side, RU, i)]] for i in range(N)])
        A0 = .5
        aa = np.r_[np.linspace(-A0, math.pi+A0, NO+1), np.linspace(math.pi+A0, 2*math.pi-A0, NI+1)[1:-1]]
        for r in range(1, RL+1):
            t = r/RL
            w = min(1, t/.45)
            w = w*w*(3-2*w)
            c, h = thigh(min(crotch+(hem-crotch)*t, crotch-.03), side)
            rx, ry = [max(h[q]+.014, h[q]*(1-t)+t*leg[q]) for q in (0, 1)]
            cx = c[0]+side*max(0, rx-h[0]-.006)*.75
            for i in range(N):
                e = 1+(fold/.11*math.cos(i*math.pi/7) if i <= NO else .05*math.cos((i-NO)*math.pi/5))
                q = np.array([cx+side*rx*e*math.sin(aa[i]), c[1]-ry*e*math.cos(aa[i])])
                p = ring[i, :2]*(1-w)+q*w
                p[0] = side*max(side*p[0], .005+.010*t)
                put((side, RU+r, i), [p[0], p[1], ring[i, 2]+(hem-ring[i, 2])*t])
    X = np.array(pts)
    row, sd = np.zeros(len(X), int), np.zeros(len(X), int)
    for (side, r, i), k in reversed(list(idx.items())):
        row[k], sd[k] = r, side
    pairs = set()
    for (side, r, i), k in idx.items():
        for q in ((side, r, (i+1) % N if r >= RU else i+1), (side, r+1, i)):
            if q in idx and idx[q] != k:
                pairs.add((min(k, idx[q]), max(k, idx[q])))
    i, j = np.array(sorted(pairs)).T
    deg = np.bincount(np.r_[i, j], minlength=len(X))

    def even(M):
        R = np.zeros_like(M)
        np.add.at(R, i, M[j])
        np.add.at(R, j, M[i])
        return R/deg[:, None]
    # lisse, ceinture et ourlet tenus, jamais dans la peau
    near = np.where((V[:, 2] < top+.12) & (V[:, 2] > hem-.08) & (arm < .3))[0]
    tree, n_ = cKDTree(V[near]), normals(V, F)[near]
    held, edge, P = row <= int(BAND/(top-crotch)*RU), row == RU+RL, X.copy()
    for _ in range(24):
        Z = .5*P+.5*even(P)
        Z[held | edge] = P[held | edge]
        d, q = tree.query(Z)
        o = ((Z-V[near][q])*n_[q]).sum(1)
        m = (o < .012) & (d < .06) & ~held
        Z[m] += n_[q][m]*(.012-o[m])[:, None]
        P = Z
    # un point sur deux suffit a l'ecran
    keep, T, white = {}, [], []
    for side in (1, -1):
        for r in range(0, RU+RL, 2):
            for c in range(0, NO if r < RU else N, 2):
                e = (c+2) % N if r >= RU else c+2
                q = [idx[x] for x in ((side, r, c), (side, r+2, c), (side, r+2, e), (side, r, e))]
                q = [keep.setdefault(x, len(keep)) for x in (q if side > 0 else q[::-1])]
                T += [[q[0], q[1], q[2]], [q[0], q[2], q[3]]]
                belt = r < RU and (top-crotch)*(r+1)/RU < BAND
                white += [belt or abs(c+1-NO/2) < 4]*2
    return P, np.array(T), np.array(white), np.array(list(keep)), row, sd, even, near


def weights(P, V, W, near, row, sd, even, opt, long=False):
    """le short suit le bassin en haut, puis chaque jambe sa cuisse seule : le genou ne le dechire pas. long : un
    pantalon, qui plie au genou"""
    d, q = cKDTree(V[near]).query(P, 8)
    w = 1/(d+.006)
    R = (W[near][q]*(w/w.sum(1, keepdims=True))[:, :, None]).sum(1)
    for S in '' if long else 'LR':
        k = opt.index('lowerleg01.'+S)
        R[:, opt.index('upperleg01.'+S)] += R[:, k]
        R[:, k] = 0
    belt = R.copy()
    for _ in range(3):
        belt = .5*belt+.5*even(belt)
    for _ in range(8 if long else 25):
        R = .4*R+.6*even(R)
    u = np.clip((row-int(BAND/.22*RU))/8, 0, 1)[:, None]
    R = belt*(1-u)+R*u
    g = np.clip((row-RU)/10, 0, 1)
    g = (g*g*(3-2*g))[:, None]
    for S, side in (('L', 1), ('R', -1)):
        e = np.zeros(len(opt))
        e[opt.index('upperleg01.'+S)] = 1
        m = sd == side
        if not long:
            R[m] = R[m]*(1-g[m])+e*g[m]
            continue
        # jamais l'autre jambe
        for n in ('upperleg01.', 'lowerleg01.', 'foot.'):
            a, c = opt.index(n+S), opt.index(n+'RL'['RL'.index(S)-1])
            x = R[m][:, c]*g[m][:, 0]
            R[np.where(m)[0], a] += x
            R[np.where(m)[0], c] -= x
    for _ in range(6):
        R = .5*R+.5*even(R)
    return R/R.sum(1, keepdims=True)


def belly(V, N, arm):
    """sillons des abdominaux, 0 a 1, et bosses entre eux"""
    x, z = np.abs(V[:, 0]), V[:, 2]
    lo, hi = ABS['z']
    bell = lambda d, w: np.exp(-(d/w)**2)
    wide = ABS['wide']*(.86+.14*np.clip((z-lo)/(hi-lo), 0, 1))
    front = np.clip(-N[:, 1]*1.6-.3, 0, 1)*(arm < .3)
    tall = np.clip((z-lo+.02)/.025, 0, 1)*np.clip((hi+.02-z)/.03, 0, 1)
    inner = np.clip((wide-x)/.012, 0, 1)
    rows = np.max([bell(z-r-.10*(x-.03)*(r > .36), .0075) for r in ABS['rows']], 0)*inner
    g = np.maximum.reduce([bell(x, .0075), .85*rows, .8*bell(x-wide, .011)])*front*tall
    return g, np.clip(inner*front*tall-g, 0, 1)


def finer(b, fig, opt):
    """deux fois plus de points sur le ventre"""
    V, F, nV = b['V'], b['F'], len(b['V'])
    c = V[F].mean(1)
    pick = ((np.abs(c[:, 0]) < .095) & (c[:, 1] < -.02) & (c[:, 2] > ABS['z'][0]-.01) & (c[:, 2] < ABS['z'][1]+.015)
            & (b['arm'][F].mean(1) < .3))
    one = ['arm', 'fore', 'headw', 'toe']
    A, b['F'] = fig.refine(np.c_[V, b['Wd'], np.stack([b[k] for k in one], 1)], F, pick)
    b['V'], b['Wd'] = A[:, :3], A[:, 3:3+len(opt)]
    for i, k in enumerate(one):
        b[k] = A[:, 3+len(opt)+i]
    b['Kw'] = np.c_[b['Kw'], np.zeros((len(b['Kw']), len(A)-nV))]


def relief(b, fig, opt):
    """muscles plus dessines, torse et bras seulement"""
    V, F, L = b['V'], b['F'], fig.average(len(b['V']), b['F'])
    S = V.copy()
    for _ in range(10):
        S = L@S
    d = V-S
    for _ in range(2):
        d = .35*d+.65*(L@d)
    z = lambda n: b['bh'][opt.index(n), 2]
    part = (fig.smooth(z('neck01')+.02-V[:, 2], 0, .05)*fig.smooth(V[:, 2]-z('upperleg01.L'), 0, .06)
            * (1-fig.smooth(b['fore'], .3, .7)))
    k = 1.35*part*np.minimum(1, .006/np.maximum(np.linalg.norm(d, axis=1), 1e-9))
    g, up = belly(V, N := fig.normals(V, F), b['arm'])
    return V+d*k[:, None]+N*(ABS['deep']*(.45*up-g))[:, None]


def hollows(V, F, fig):
    """creux (+) et bosses (-) de la peau, a deux echelles"""
    L, N, cav = fig.average(len(V), F), fig.normals(V, F), np.zeros(len(V))
    for n, w in ((6, 1.), (22, .55)):
        S = V.copy()
        for _ in range(n):
            S = L@S
        d = ((S-V)*N).sum(1)
        cav += w*d/np.quantile(np.abs(d), .93)
    for _ in range(2):
        cav = .5*cav+.5*(L@cav)
    return cav


def main(out, draft=None):
    draft = draft or os.path.join(tempfile.mkdtemp(), 'corps.npz')
    if not os.path.exists(draft):
        naked(draft)
    b, fig = dict(np.load(draft)), patched()
    opt, bh = [str(x) for x in b['opt']], b['bh']
    z = lambda n: float(bh[opt.index(n), 2])
    finer(b, fig, opt)
    V = b['V'] = relief(b, fig, opt)
    F = b['F']
    # coudes et epaules : la peau passe d'un os a l'autre en douceur, sinon elle casse quand le bras tourne
    L, near = fig.average(len(V), F), np.zeros(len(V))
    for e, r in [(x, .085) for x in b['elbow_rest']]+[(x, .07) for x in b['shoulder_rest']]:
        near = np.maximum(near, np.exp(-(((V-e)**2).sum(1)/r**2)**2))
    S = b['Wd'].copy()
    for _ in range(40):
        S = S+near[:, None]*.7*(L@S-S)
    b['Wd'] = S/S.sum(1, keepdims=True)

    def cloth(hem, long=False, **how):
        P, T, white, keep, row, sd, even, near = sewn(V, F, b['arm'], z('upperleg01.L'), hem, fig.normals, **how)
        W = weights(P, V, b['Wd'], near, row, sd, even, opt, long)[keep]
        P = P[keep]

        def put(A, nB, bodyN):
            ok = np.where(A[:, 3+nB] < .3)[0]
            d, i = cKDTree(A[ok, :3]).query(P)
            o = ((P-A[ok][i, :3])*bodyN[ok][i]).sum(1)
            low = P[:, 2].max()-P[:, 2]
            up = np.where(d < .03, np.maximum(0, .007+.006*(low < .06)-o), 0)
            # la ceinture serre la taille, surtout son bord
            up = np.where(low < BAND, (.0105+.0025*np.clip(low/.03, 0, 1)-o), up)
            Q = np.zeros((len(P), A.shape[1]))
            Q[:, :3] = P+bodyN[ok][i]*up[:, None]
            Q[:, 3:3+nB] = W
            return Q, T
        return put, white
    fig.SHORT, fig.WHITE = cloth(z('lowerleg01.L')+.085)
    fig.PANTS, _ = cloth(z('foot.L')+.05, True, **PANTS)
    g = fig.build(b, float(np.ptp(V[:, 2])), 'male')
    # la peau sous le tee-shirt reprend les points de la peau voisine : pas de couture
    cut = np.cumsum(g['groups'])
    a, u = np.unique(g['F'][:cut[0]]), np.unique(g['F'][cut[5]:cut[6]])
    d, i = cKDTree(g['V'][a]).query(g['V'][u])
    to = np.arange(len(g['V']))
    to[u] = np.where(d < 1e-6, a[i], u)
    f = to[g['F']]
    use = np.unique(f)
    new = np.zeros(len(to), int)
    new[use] = np.arange(len(use))
    f, V1, W1, paint = new[f], g['V'][use], g['W'][use], g['paint'][use]
    skin = np.unique(np.r_[f[:cut[0]], f[cut[5]:cut[6]], f[cut[8]:cut[9]]])
    d, i = cKDTree(V).query(V1[skin], 4)
    w = 1/(d+1e-4)
    # le pli du coude reste clair : bras plie ou tendu, l'ombre n'est pas la meme
    bend = np.max([np.exp(-(((V-e)**2).sum(1)/.07**2)**2) for e in b['elbow_rest']], 0)
    dark = hollows(V, F, fig)*(1-bend)+1.1*belly(V, fig.normals(V, F), b['arm'])[0]
    c = (dark[i]*(w/w.sum(1, keepdims=True))).sum(1)
    body = fig.smooth(z('neck03')-V1[skin, 2], -.01, .05)     # pas le visage
    k = 1-body*np.clip(c, 0, 1.8)*.32+body*np.clip(-c, 0, 1.5)*.07
    paint[skin] = np.clip(paint[skin]*k[:, None]**np.array([.8, 1.1, 1.2]), 0, 1)
    t = np.argsort(-W1, 1)[:, :4]
    w = np.take_along_axis(W1, t, 1)
    w = np.round(w/w.sum(1, keepdims=True)*255).astype(int)
    w[:, 0] += 255-w.sum(1)
    b64 = lambda x, k: base64.b64encode(np.ascontiguousarray(x.astype(k)).tobytes()).decode()
    m = dict(nv=len(V1), nb=W1.shape[1], groups=g['groups'], v=b64(np.round(V1*8000), 'i2'), f=b64(f, 'u2'),
             wi=b64(t, 'u1'), ww=b64(w, 'u1'), p=b64(np.round(paint*255), 'u1'), gl=g['gl'], feet=g['feet'])
    with open(out, 'w', encoding='utf-8', newline='\n') as h:
        json.dump(m, h, separators=(',', ':'))
    print(m['nv'], 'points', m['groups'], 'triangles', round(os.path.getsize(out)/1024), 'Ko')


if __name__ == '__main__':
    main(*sys.argv[1:3])
