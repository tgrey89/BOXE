"""Rest body (body.npz) -> dressed figure for the viewer: skin, loose T-shirt and shorts laid over the body, short hair, eyes, painted eyebrows and stubble.
build(body, height, sex, gloves) -> dict(V, F, W, groups, paint, gl, feet). groups: triangles of 0 skin 1 top 2 shorts 3 socks 4 hair 5 eyes. paint[n,3] multiplies the colour of the material.
Lengths in metres for a height of 1.765, scaled by k."""
import numpy as np
from scipy.sparse import coo_matrix, diags
from scipy.sparse.csgraph import connected_components
from scipy.spatial import ConvexHull, cKDTree
def smooth(x, a, b): t = np.clip((x-a)/(b-a), 0, 1); return t*t*(3-2*t)
def normals(V, F):
    n = np.cross(V[F[:,1]]-V[F[:,0]], V[F[:,2]]-V[F[:,0]]); N = np.zeros_like(V)
    for i in range(3): np.add.at(N, F[:,i], n)
    return N/np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12)
def average(n, F):
    i, j = F.ravel(), np.roll(F, -1, 1).ravel(); A = coo_matrix((np.ones(2*len(i)), (np.r_[i,j], np.r_[j,i])), (n, n)).tocsr(); A.data[:] = 1; return diags(1/np.maximum(np.asarray(A.sum(1)).ravel(), 1)) @ A
def rim(F):
    """vertices on an open edge"""
    e = np.sort(np.concatenate([F[:,[0,1]], F[:,[1,2]], F[:,[2,0]]]), 1); u, c = np.unique(e, axis=0, return_counts=True); return np.unique(u[c == 1])
def cut(A, F, val):
    """splits the triangles along val = 0. A[n,m]: everything attached to the vertices"""
    A, val, cache, out = list(A), list(val), {}, []
    def mid(i, j):
        a, b = key = (min(i,j), max(i,j))
        if key not in cache: t = val[a]/(val[a]-val[b]); cache[key] = len(A); A.append(A[a]*(1-t)+A[b]*t); val.append(0.)
        return cache[key]
    for t in F:
        s = [val[i] > 0 for i in t]
        if all(s) or not any(s): out.append(t); continue
        for r in range(3):
            a, b, d = t[r], t[(r+1)%3], t[(r+2)%3]
            if s[r] != s[(r+1)%3] and s[r] != s[(r+2)%3]: p, q = mid(a,b), mid(a,d); out += [[a,p,q], [p,b,d], [p,d,q]]; break
    return np.array(A), np.array(out)
def refine(A, F, pick):
    """splits the chosen triangles in four, their neighbours as needed"""
    A, cache, out = list(A), {}, []
    for t in F[pick]:
        for i, j in ((t[0],t[1]), (t[1],t[2]), (t[2],t[0])):
            key = (min(i,j), max(i,j))
            if key not in cache: cache[key] = len(A); A.append((A[i]+A[j])/2)
    for t in F:
        m = [cache.get((min(t[r],t[(r+1)%3]), max(t[r],t[(r+1)%3]))) for r in range(3)]; n = sum(x is not None for x in m)
        if n == 0: out.append(t)
        elif n == 3: out += [[t[0],m[0],m[2]], [m[0],t[1],m[1]], [m[2],m[1],t[2]], [m[0],m[1],m[2]]]
        elif n == 1: r = next(i for i in range(3) if m[i] is not None); a, b, d = t[r], t[(r+1)%3], t[(r+2)%3]; out += [[a,m[r],d], [m[r],b,d]]
        else: r = next(i for i in range(3) if m[i] is None); a, b, d = t[r], t[(r+1)%3], t[(r+2)%3]; p, q = m[(r+1)%3], m[(r+2)%3]; out += [[a,b,p], [a,p,q], [q,p,d]]
    return np.array(A), np.array(out)
def noise(P, step, seed=1):
    g = np.random.default_rng(seed).random((64,64,64)); q = P/step; i = np.floor(q).astype(int); u = q-i; u = u*u*(3-2*u); r = 0
    for a in (0,1):
        for b in (0,1):
            for c in (0,1): r = r + g[(i[:,0]+a)%64, (i[:,1]+b)%64, (i[:,2]+c)%64]*np.where(a, u[:,0], 1-u[:,0])*np.where(b, u[:,1], 1-u[:,1])*np.where(c, u[:,2], 1-u[:,2])
    return r
def extremities(body, gloves):
    """closed socks, frames of the gloves, and the vertices of the hands and feet they replace"""
    V, Wd, opt, bh = body['V'], body['Wd'], [str(x) for x in body['opt']], body['bh']; gl, feet, removed = [], [], np.zeros(len(V), bool)
    for j, side, sx in ((0,'L',1), (1,'R',-1)):
        wr, el = body['wrist_rest'][j], body['elbow_rest'][j]; a = (wr-el)/np.linalg.norm(wr-el); t = (V-wr) @ a; mine = (np.sign(V[:,0]) == sx) & (body['fore'] > .5)
        if gloves:
            ring = mine & (np.abs(t+.045) < .014); rad = np.linalg.norm((V[ring]-wr) - np.outer(t[ring], a), axis=1); removed |= mine & (t > -.045)
            th = np.array([-sx,0,0.]); th -= a*(th@a); th /= np.linalg.norm(th); wide = np.cross(th, a); wide = -wide if wide[1] > 0 else wide
            gl.append(dict(b=opt.index('lowerarm01.'+side), p=wr.tolist(), d=a.tolist(), palm=th.tolist(), thumb=wide.tolist(), r=float(rad.max())))
        bi = opt.index('foot.'+side); ankle = bh[bi]; P = V[(np.sign(V[:,0]) == sx) & (V[:,2] < ankle[2]+.01) & ((Wd[:,bi]+body['toe']) > .4)]
        h = ConvexHull(P); used = np.unique(h.simplices); remap = -np.ones(len(P), int); remap[used] = np.arange(len(used)); tri = h.simplices.copy(); ctr = P[used].mean(0)
        for i, s in enumerate(tri):
            if np.cross(P[s[1]]-P[s[0]], P[s[2]]-P[s[0]]) @ (P[s].mean(0)-ctr) < 0: tri[i] = s[::-1]
        feet.append(dict(b=bi, v=np.round(P[used], 4).ravel().tolist(), f=remap[tri].ravel().tolist())); removed |= (np.sign(V[:,0]) == sx) & (V[:,2] < ankle[2]-.02)
    return gl, feet, removed
def build(body, height, sex='male', gloves=True):
    V0, F0, Wd, opt, bh = body['V'], body['F'], body['Wd'], [str(x) for x in body['opt']], body['bh']; KV = body['Kw'] @ V0; k = height/1.765; man = sex == 'male'; nB = len(opt); z_ = lambda n: float(bh[opt.index(n),2])
    gl, feet, removed = extremities(body, gloves); F = F0[~removed[F0].any(1)]
    hip, knee, ank, neck, head = z_('upperleg01.L'), z_('lowerleg01.L'), z_('foot.L'), z_('neck01'), z_('head'); eyes = (KV[1]+KV[2])/2; ears = (KV[3]+KV[4])/2; sh, el = body['shoulder_rest'][0], body['elbow_rest'][0]; ny = float(bh[opt.index('neck01'),1])
    along = ((np.abs(V0[:,:1])*[1,0,0] + V0*[0,1,1] - sh) @ (el-sh))/((el-sh) @ (el-sh))
    lab = connected_components(coo_matrix((np.ones(F0.size), (F0.ravel(), np.roll(F0, 1, 1).ravel())), (len(V0),)*2))[1]; count = np.bincount(lab); part = np.where(count[lab] == count.max(), 0., np.where(count[lab] == 72, 1., 2.))
    A = np.concatenate([V0, Wd, body['arm'][:,None], body['headw'][:,None], along[:,None], part[:,None]], 1); X = lambda A: (A[:,:3], *A[:,3+nB:].T)
    eyeF = F[(part[F] == 1).all(1)]; F = F[(part[F] == 0).all(1)]
    def largest(A, F): e = [F[:,i] for i in range(3)]; return np.max([np.linalg.norm(A[e[i],:3]-A[e[i-1],:3], axis=1) for i in range(3)], 0)
    c = A[F].mean(1); face = (c[:,3+nB+1] > .5) & (c[:,1] < ears[1]+.02*k) & (c[:,2] > eyes[2]-.14*k)
    F = F[~((c[:,3+nB+1] > .5) & (normals(A[:,:3], F)[F].mean(1)*(c[:,:3]-[0, eyes[1]+.09*k, eyes[2]]) @ np.ones(3) < 0) & (c[:,1] > eyes[1]+.012*k) & (np.abs(c[:,0]) < .035*k) & (c[:,2] < eyes[2]-.03*k) & (c[:,2] > eyes[2]-.09*k))]                 # inside of the mouth
    c = A[F].mean(1); face = (c[:,3+nB+1] > .5) & (c[:,1] < ears[1]-.012*k) & (c[:,2] > eyes[2]-.14*k); A, F = refine(A, F, face & (largest(A, F) > .008*k))
    c = A[F].mean(1); A, F = refine(A, F, (c[:,3+nB+1] > .5) & (c[:,1] < eyes[1]+.03*k) & (np.abs(c[:,2]-eyes[2]-.019*k) < .010*k) & (largest(A, F) > .0035*k))        # eyebrows need a finer mesh
    # edges of the clothes and of the hair
    def collar(P): return P[:,2] - (neck + .24*(head-neck) + .42*(P[:,1]-ny))
    def line(P): x, y = np.abs(P[:,0])/k, (P[:,1]-eyes[1])/k; return (P[:,2]-eyes[2])/k - np.interp(y, [-.01,.03,.055,.07,.082,.097,.12,.15,.2,.3], [.068-0, .064, .052, .012, -.012, .012, -.004, -.03, -.052, -.055]) - .010*np.exp(-((x-.045)/.018)**2)*(y < .06) - .10*np.exp(-(((x-.082)/.020)**4+((P[:,1]-ears[1]-.004*k)/k/.024)**4+((P[:,2]-ears[2]+.004*k)/k/.036)**4))
    sleeve, hem, band, leg = .74, hip-.02*k, hip+.012*k, hip-.80*(hip-knee); sock = knee-.72*(knee-ank)
    for val in (lambda A: collar(A[:,:3]), lambda A: A[:,2]-hem, lambda A: A[:,2]-band, lambda A: A[:,2]-leg, lambda A: A[:,2]-sock, lambda A: A[:,3+nB+2]-sleeve): A, F = cut(A, F, val(A))
    A, F = cut(A, F, np.where(A[:,3+nB+1] > .5, line(A[:,:3]), -1.))
    P = A[F].mean(1); c, arm, hw, al, _ = X(P)
    top = ((collar(c) < 0) & (c[:,2] > hem) & (arm < .5) & (hw < .3)) | ((arm >= .5) & (al < sleeve)); short = (c[:,2] < band) & (c[:,2] > leg) & (arm < .5); hair = (hw > .5) & (line(c) > 0)
    parts, bodyT = [], cKDTree(A[:,:3]); bodyN = normals(A[:,:3], F)
    def garment(mask, shape, passes):
        G = F[mask]; use = np.unique(G); m = -np.ones(len(A), int); m[use] = np.arange(len(use)); G = m[G]; Q = A[use].copy(); L = average(len(Q), G); edge = np.zeros(len(Q), bool); edge[rim(G)] = True
        E = G[edge[G].sum(1) >= 2]; ring = average(len(Q), np.concatenate([E, E])) if len(E) else L; S = Q[:,:3].copy(); W = Q[:,3:3+nB].copy()
        for _ in range(passes): S = np.where(edge[:,None], S, .4*S+.6*(L@S)); W = np.where(edge[:,None], W, .5*W+.5*(L@W))
        S = shape(S, Q, normals(S, G))
        for _ in range(6): S = np.where(edge[:,None], S, .5*S+.5*(L@S))
        d, i = bodyT.query(S); out = ((S-A[i,:3])*bodyN[i]).sum(1); S += bodyN[i]*np.maximum(0, .006*k-out)[:,None]
        Q[:,:3] = S; Q[:,3:3+nB] = W/W.sum(1, keepdims=True); return Q, G
    def outward(p, ax, below, ease, keep):
        """horizontal cloth around the axis ax(z): never narrower than a share `keep` of what is above it, plus ease(z)"""
        q = p.copy(); r = p[:,:2]-ax; R = np.linalg.norm(r, axis=1); th = np.arctan2(r[:,1], r[:,0]); b = np.floor((th+np.pi)/(2*np.pi)*36).astype(int) % 36; tab = np.zeros(36); sel = below(p)
        for j in range(36): v = R[(b == j) & sel]; tab[j] = np.quantile(v, .9) if len(v) else 0
        tab = np.convolve(np.r_[tab[-3:], tab, tab[:3]], np.ones(5)/5, 'same')[3:-3]; u = (th+np.pi)/(2*np.pi)*36-.5; j = np.floor(u).astype(int); w = u-j; ref = tab[j%36]*(1-w)+tab[(j+1)%36]*w
        want = np.maximum(R, R+keep*(ref-R)) + ease(p); q[:,:2] = ax + r*(want/np.maximum(R, 1e-6))[:,None]; return q
    chest = hip+.66*(neck-hip)
    def shirt(S, Q, N):
        a = Q[:,3+nB]; body_ = smooth(chest-S[:,2], 0, .10*k)*(1-smooth(a, .1, .4)); yc = np.interp(S[:,2], *np.array([(z, S[(np.abs(S[:,2]-z) < .02*k) & (a < .1),1].mean()) for z in np.linspace(hem+.01, chest, 9)]).T)
        D = outward(S, np.stack([0*yc, yc], 1), lambda p: (np.abs(p[:,2]-chest) < .035*k) & (a < .1), lambda p: (.012+.010*smooth(hip+.06*k-p[:,2], 0, .06*k))*k, .62 if man else .35); s = Q[:,3+nB+2]; loose = np.where(a > .5, .007+.016*smooth(s, .15, sleeve), .008)*k
        return (S+N*loose[:,None])*(1-body_[:,None]) + D*body_[:,None]
    def shorts(S, Q, N):
        out = S+N*(.003+.006*smooth(hem-S[:,2], 0, .03*k))[:,None]*k; crotch = hip-.10*k
        for sx, side in ((1,'L'), (-1,'R')):
            h, kn = bh[opt.index('upperleg01.'+side)], bh[opt.index('lowerleg01.'+side)]; m = np.sign(S[:,0]) == sx; p = S[m]; t = np.clip((h[2]-p[:,2])/(h[2]-kn[2]), 0, 1)[:,None]; ax = (h+(kn-h)*t)[:,:2]
            D = outward(p, ax, lambda q: np.abs(q[:,2]-(crotch-.05*k)) < .03*k, lambda q: (.010+.016*smooth(crotch-q[:,2], 0, .2*k))*k, .8); D[:,0] = sx*np.maximum(sx*D[:,0], .004*k); w = smooth(crotch+.02*k-p[:,2], 0, .06*k)[:,None]; out[m] = out[m]*(1-w)+D*w
        return out
    def locks(S, Q, N):
        l = np.maximum(line(Q[:,:3]), 0); up = smooth((Q[:,2]-eyes[2])/k, .035, .085); n = noise(S, .011*k)*.6+noise(S*[1,.45,1], .006*k, 2)*.4; t = (.0012+smooth(l, 0, .03)*(.003+.013*up*(.55+.9*n)))*k if man else (.002+smooth(l, 0, .03)*.012*(.8+.4*n))*k
        return S+N*t[:,None]
    tee, sho = garment(top, shirt, 24), garment(short, shorts, 14)
    H = F[hair]; use = np.unique(H); m = -np.ones(len(A), int); m[use] = np.arange(len(use)); hq = A[use].copy(); hq, hF = refine(hq, m[H], largest(hq, m[H]) > .009*k); hq[:,:3] = locks(hq[:,:3], hq, normals(hq[:,:3], hF)); wig = (hq, hF)
    # skin hidden by the clothes is dropped, except a margin inside each opening
    inside = (top & (collar(c) < -.035*k) & (((arm < .5) & (c[:,2] > hem+.03*k)) | ((arm >= .5) & (al < sleeve-.16)))) | (short & (c[:,2] > leg+.05*k)); socks = c[:,2] < sock
    parts = [(A, F[~inside & ~socks], 0), (*tee, 1), (*sho, 2), (A, F[socks], 3), (*wig, 4), (A[:0], None, 5)]
    eA = np.concatenate([V0, Wd, np.zeros((len(V0),4))], 1); parts[5] = (eA, eyeF, 5)
    if not man:                                                                    # hair tied at the back
        bi = opt.index('head'); u, v = np.meshgrid(np.linspace(0, np.pi, 11), np.arange(18)/18*2*np.pi, indexing='ij'); s = np.stack([np.sin(u)*np.cos(v), np.cos(u), np.sin(u)*np.sin(v)], -1).reshape(-1,3)
        b = np.zeros((len(s), A.shape[1])); b[:,3+bi] = 1; back = A[use][:,1].max(); b[:,:3] = [0, back+.022*k, eyes[2]+.045*k] + s*np.array([.036,.032,.036])*k; b[:,:3] += s*(noise(b[:,:3], .01*k)[:,None]-.5)*.006
        t = [[i*18+j, i*18+(j+1)%18, (i+1)*18+j] for i in range(10) for j in range(18)]+[[i*18+(j+1)%18, (i+1)*18+(j+1)%18, (i+1)*18+j] for i in range(10) for j in range(18)]; q, f = parts[4][:2]; parts[4] = (np.concatenate([q, b]), np.concatenate([f, np.array(t)+len(q)]), 4)
    V, W, Fs, paint, groups = [], [], [], [], []; n = 0
    for Q, f, g in parts:
        use = np.unique(f); m = -np.ones(len(Q), int); m[use] = np.arange(len(use)); q = Q[use]; Fs.append(m[f]+n); n += len(q); V.append(q[:,:3]); W.append(q[:,3:3+nB]); groups.append(len(f)); paint.append(colour(q[:,:3], q[:,3+nB+1], g, KV, k, man, line, ears, hem))
    return dict(V=np.concatenate(V), F=np.concatenate(Fs), W=np.concatenate(W), groups=groups, paint=np.clip(np.concatenate(paint), 0, 1), gl=gl, feet=feet)
def colour(P, hw, g, KV, k, man, line, ears, hem):
    c = np.ones((len(P), 3)); mix = lambda c, t, m: c*(1-t[:,None]) + c*np.array(m)*t[:,None]; nose, eyes = KV[0], (KV[1]+KV[2])/2; mouth = np.array([0, nose[1], eyes[2]-.063*k]); x, y, z = np.abs(P[:,0])/k, (P[:,1]-eyes[1])/k, (P[:,2]-eyes[2])/k
    if g == 0:
        f = smooth(hw, .3, .6); ear = np.exp(-(((np.abs(P[:,0])/k-.078)/.014)**2)-((P[:,1]-ears[1])/k/.03)**2-((P[:,2]-ears[2])/k/.035)**2)
        c = mix(c, f*smooth(line(P), -.007, .006)*(1-np.clip(1.6*ear, 0, 1)), (.10,.09,.09))                                       # scalp under the hair
        ex = np.abs(KV[1][0])/k; u = (x-ex)/.0225; arch = .0205+.0035*np.cos(np.clip(u-.25, -1, 1)*1.5)-.0015*u; thick = (.0040 if man else .0026)*(1-.35*np.clip(u, 0, 1)); front = smooth(-y, -.028, -.018)
        c = mix(c, f*front*smooth(1.12-np.abs(u), 0, .2)*smooth(thick*1.5-np.abs(z-arch), 0, thick*.7)*.85, (.17,.14,.13))         # eyebrows
        lx, lz = x/.025, (P[:,2]-mouth[2])/k/.0085; lip = f*smooth(1.15-np.sqrt(lx**2+lz**2), 0, .3)*smooth(-y, -.02, -.005)
        if man:                                                                    # stubble: moustache, chin, jaw up to the sideburns
            edge = np.interp(y, [-.03,-.01,.01,.04,.07,.095], [-.047,-.047,-.055,-.056,-.036,-.012]); b = f*smooth(edge-z, -.004, .012)*smooth(.10-y, 0, .02)*smooth(z, -.135, -.115)*(1-np.clip(1.6*ear, 0, 1)); b *= .75+.5*noise(P, .003*k, 5)
            c = mix(c, np.clip(b, 0, 1)*(1-lip)*.62, (.36,.35,.38))
        c = mix(c, lip*(.55 if man else .8), (.86,.60,.56))
    if g == 1: c = mix(c, smooth(.012-(P[:,2]-hem)/k, 0, .004)*.5, (.8,.8,.8))
    if g == 4: c *= (.62+.75*noise(P*[1,.5,1], .006*k, 2))[:,None]
    if g == 5:
        for e in (P[:,0] > 0, P[:,0] <= 0):
            q = P[e]; ctr = (q.min(0)+q.max(0))/2; d = np.hypot(q[:,0]-ctr[0], q[:,2]-ctr[2])/k; f = q[:,1] < ctr[1]; col = np.full((len(q),3), .80); col[f & (d < .0068)] = (.10,.055,.03); col[f & (d < .003)] = (.01,.01,.01); c[e] = col
    return c
