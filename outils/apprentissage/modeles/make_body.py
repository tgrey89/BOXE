"""usage: python make_body.py out.js male:<body.npz> [female:<body.npz>]   -> BODY[sex] = dressed rest mesh, skeleton, keypoint tables (body.npz: scripts/s5_body.py)"""
import base64, json, os, sys, numpy as np
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', '..', 'analyse_python', 'scripts')); import figure
b64 = lambda a: base64.b64encode(np.ascontiguousarray(a).tobytes()).decode(); out = {}
for a in sys.argv[2:]:
    sex, w = a.split(':'); b = dict(np.load(w)); V, Wd, Kw = b['V'], b['Wd'], b['Kw']; r = lambda x, n=5: np.round(np.asarray(x, float), n).tolist(); height = float(np.ptp(V[:,2]))
    ka = np.einsum('kv,vb,vi->kbi', Kw, Wd, V); kw = Kw @ Wd                      # keypoint k = sum over bones of GR ka + Gt kw  (exact)
    tab = [[[int(i), *r(ka[k,i]), round(float(kw[k,i]), 5)] for i in np.where(np.abs(kw[k]) > 1e-4)[0]] for k in range(24)]
    g = figure.build(b, height, sex); W = g['W']; t = np.argsort(-W, 1)[:,:4]; tw = np.take_along_axis(W, t, 1); tw /= tw.sum(1, keepdims=True); t8 = np.round(tw*255).astype(int); t8[:,0] += 255-t8.sum(1); assert len(W) < 65536
    mesh = dict(nv=len(W), nb=W.shape[1], groups=g['groups'], v=b64(np.round(g['V']*8000).astype(np.int16)), f=b64(g['F'].astype(np.uint16)), wi=b64(t.astype(np.uint8)), ww=b64(t8.astype(np.uint8)), p=b64(np.round(g['paint']*255).astype(np.uint8)), gl=g['gl'], feet=g['feet'])
    out[sex] = dict(height=height, bones=[str(x) for x in b['opt']], parent=b['bpar'].tolist(), joint=r(b['bh']), kp=tab, rest=r(Kw@V), sole=float(V[:,2].min()), mesh=mesh); print(sex, mesh['nv'], 'points', g['groups'])
open(sys.argv[1], 'w', encoding='utf-8').write('var BODY='+json.dumps(out, separators=(',', ':'))+';\n')
