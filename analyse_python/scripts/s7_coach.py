"""in: fit.npz, fit_alt.npz, obs.npz, punches.json, bag.npz, coach_rules.json   out: coach.json, stills/*.jpg
Each metric is computed on both independent fits: their disagreement is its uncertainty.
  'solide'       both fits within the tolerance
  'indicatif'    within twice the tolerance
  'à confirmer'  otherwise (no advice is given from it)
Advice is emitted only when both fits trigger the same rule. Quantities the fit imposes (balance, bag contact,
head turned to the bag) are never judged."""
import json, os, re
import cv2, numpy as np
from common import load, wp, meta, cam, frames, project
from geom import gloves, velocity
LS,RS,LE,RE,LW,RW,LH,RH,LK,RK,LA,RA = 5,6,7,8,9,10,11,12,13,14,15,16
HZ = [0,2]

def unit(v): return v/(np.linalg.norm(v, axis=-1, keepdims=True)+1e-9)
def angle(a, b, c_):
    u, v = unit(a-b), unit(c_-b); return np.degrees(np.arccos(np.clip((u*v).sum(-1), -1, 1)))
def yaw(v): return np.degrees(np.unwrap(np.arctan2(v[:,2], v[:,0])))

def measures(kp, cam_h, punches, vis, fps, target=None):
    """kp[T,24,3] (y down) -> {key: (value, frame_of_interest)}; per-punch values are keyed key@i"""
    T = len(kp); g = gloves(kp); sp = np.linalg.norm(velocity(g, fps), axis=2); out = {}
    hit = [p for p in punches if p['hand']]
    busy = np.zeros(T, bool)
    for p in hit: busy[max(0, p['frame']-int(.2*fps)):p['frame']+int(.3*fps)] = True
    free = ~busy if (~busy).sum() > .2*T else np.ones(T, bool)
    pel = kp[:,[LH,RH]].mean(1); sh = kp[:,[LS,RS]].mean(1); chin = kp[:,0,1] + .07
    face = unit((target - pel)[:,HZ]) if target is not None else unit((kp[:,0]-sh)[:,HZ])
    feet = (kp[:,LA]-kp[:,RA])[:,HZ]
    width = np.linalg.norm(kp[:,[LS]][:,0]-kp[:,RS], axis=1)
    out['stance_width'] = (float(np.median((np.linalg.norm(feet, axis=1)/width)[free])), None)
    stag = (feet*face).sum(1)
    out['stance_stagger'] = (float(np.median(np.abs(stag)[free])*100), None)
    out['lead_foot'] = ('L' if np.median(stag[free]) > 0 else 'R', None)
    for k, (h, kn, a) in (('knee_L', (LH,LK,LA)), ('knee_R', (RH,RK,RA))):
        out[k] = (float(np.median(180-angle(kp[:,h], kp[:,kn], kp[:,a])[free])), None)
    for j, s in enumerate('LR'):
        m = free & (vis[:,j] > .35)
        if m.sum() < max(8, .15*T): continue
        drop = (g[:,j,1]-chin)*100                      # >0 : glove under the chin
        out[f'guard_low_{s}'] = (float((drop[m] > 10).mean()*100), int(np.where(m)[0][np.argmax(drop[m])]))
        out[f'guard_height_{s}'] = (float(-np.median(drop[m])), None)
    for i, p in enumerate(hit):
        n, j = p['frame'], 'LR'.index(p['hand']); a, b = max(0, n-int(.17*fps)), min(T, n+2)
        k = a + int(np.argmax(sp[a:b,j])); out[f'speed@{i}'] = (float(sp[k,j]), k)
        o = 1-j; a2, b2 = max(0, n-int(.15*fps)), min(T, n+int(.25*fps))
        m = vis[a2:b2,o] > .35
        for q in hit:                                   # a hand that is itself landing a punch is not a dropped guard
            if 'LR'.index(q['hand']) == o: m &= np.abs(np.arange(a2, b2)-q['frame']) > .1*fps
        if m.any():
            d = (g[a2:b2,o,1]-chin[a2:b2])*100; d = np.where(m, d, -1e9); out[f'other_drop@{i}'] = (float(d.max()), a2+int(np.argmax(d)))
        dist = np.linalg.norm(g[:,j]-np.stack([kp[:,0,0], chin, kp[:,0,2]], 1), axis=1)
        back = [q for q in range(n+1, min(T, n+int(fps))) if dist[q] < .35]
        again = [q['frame'] for q in hit if q['hand'] == p['hand'] and q['frame'] > n]      # doubled punch: no return to judge
        if not (again and (not back or again[0] <= back[0])): out[f'return@{i}'] = (float((back[0]-n)/fps) if back else 1.0, back[0] if back else min(T-1, n+int(fps*.4)))
        w0 = max(0, n-int(.3*fps))
        for key, v in (('shoulder_turn', kp[:,RS]-kp[:,LS]), ('hip_turn', kp[:,RH]-kp[:,LH])):
            y = yaw(v)[w0:n+1]; out[f'{key}@{i}'] = (float(np.ptp(y)), n)
    rel = (kp[:,0]-pel)[:,HZ]
    out['head_motion'] = (float(np.linalg.norm(np.percentile(rel, 95, 0)-np.percentile(rel, 5, 0))*100), None)
    if target is not None:
        out['range'] = (float(np.median(np.linalg.norm((target-pel)[:,HZ], axis=1))*100), None)
    return out

def main():
    c = load(); m = meta(c); fps = m['fps']; F = frames(c)
    here = os.path.dirname(os.path.abspath(__file__))
    rules = json.load(open(os.path.join(here, '..', 'coach_rules.json'), encoding='utf-8'))
    punches = json.load(open(wp(c, 'punches.json'), encoding='utf-8')); vis = np.load(wp(c, 'obs.npz'))['w'][:,[9,10]]
    res = []
    two = os.path.exists(wp(c, 'fit_alt.npz'))
    for name in ('fit.npz', 'fit_alt.npz') if two else ('fit.npz',):
        z = np.load(wp(c, name)); kp = z['kp']; tgt = None
        if c.get('bag'):
            b = np.load(wp(c, 'bag.npz')); k = float(z['bag_scale'])
            tgt = (b['hook'] + b['u']*float(b['s0']+b['s1'])/2)*k
        res.append(measures(kp, float(z['cam_height']), punches, vis, fps, tgt))
    A, B = res if two else res*2
    def conf(key):
        base = key.split('@')[0]; tol = rules['tolerance'][base]
        if key not in B: return 'à confirmer'
        if isinstance(A[key][0], str): return 'solide' if A[key][0] == B[key][0] else 'à confirmer'
        if not two and base not in ('stance_width','knee_L','knee_R','guard_low_L','guard_low_R','other_drop','speed'): return 'indicatif'      # weakly observed: see tests/reference_result.json
        d = abs(A[key][0]-B[key][0]); return 'solide' if d <= tol else 'indicatif' if d <= 2*tol else 'à confirmer'
    hit = [p for p in punches if p['hand']]
    side = dict(L='gauche', R='droit'); metrics, obs = [], []
    def add(name, key, fmt):
        if key in A:
            v, v2 = A[key][0], B.get(key, A[key])[0]
            txt = fmt(v) + ('' if isinstance(v, str) or fmt(v) == fmt(v2) else f' (autre calcul : {fmt(v2)})')
            metrics.append(dict(key=key, name=name, text=txt, value=v, alt=v2, confidence=conf(key)))
    add('Écart des pieds / largeur d\'épaules', 'stance_width', lambda v: f'{v:.1f}')
    add('Décalage avant-arrière des pieds', 'stance_stagger', lambda v: f'{v:.0f} cm')
    add('Pied avant', 'lead_foot', lambda v: side[v])
    add('Flexion genou gauche', 'knee_L', lambda v: f'{v:.0f}°'); add('Flexion genou droit', 'knee_R', lambda v: f'{v:.0f}°')
    for s in 'LR':
        add(f'Hauteur du gant {side[s]} / menton (hors coups)', f'guard_height_{s}', lambda v: f'{v:+.0f} cm')
        add(f'Temps avec le gant {side[s]} bas', f'guard_low_{s}', lambda v: f'{v:.0f} %')
    add('Mouvement de tête', 'head_motion', lambda v: f'{v:.0f} cm')
    add('Distance bassin-sac', 'range', lambda v: f'{v:.0f} cm')
    for i, p in enumerate(hit):
        who = f"{p['t']:.2f} s {side[p['hand']]}"
        add(f'Vitesse, {who}', f'speed@{i}', lambda v: f'{v:.1f} m/s')
        add(f'Retour en garde, {who}', f'return@{i}', lambda v: f'{v:.2f} s' if v < 1 else 'plus de 1 s')
        add(f'Rotation épaules / hanches, {who}', f'shoulder_turn@{i}', lambda v: f'{v:.0f}°')
        add(f'Rotation hanches, {who}', f'hip_turn@{i}', lambda v: f'{v:.0f}°')
    def both(key, test): return key in A and key in B and test(A[key][0]) and test(B[key][0])
    def hidden(k):              # a wrist the camera barely sees cannot give a firm remark
        base = k.split('@')[0]
        if base not in ('other_drop', 'return', 'speed') or k not in A or A[k][1] is None: return False
        j = 'LR'.index(hit[int(k.split('@')[1])]['hand']); j = 1-j if base == 'other_drop' else j
        return float(vis[A[k][1], j]) < rules.get('min_wrist_visibility', .6)
    def emit(theme, finding, advice, keys, frame=None, good=False):
        cf = [conf(k) for k in keys] + ['indicatif' for k in keys if hidden(k)]; worst = max(cf, key=['solide','indicatif','à confirmer'].index)
        if worst == 'à confirmer': return
        finding = re.sub(r'(\d)\.(\d)', r'\1,\2', finding)
        obs.append(dict(theme=theme, finding=finding, advice=advice, confidence=worst, keys=keys, good=good,
                        frame=frame, t=None if frame is None else round(frame/fps, 2)))
    for r in rules['rules']:
        key, op, lim = r['metric'], r['op'], r['limit']
        test = (lambda v: v > lim) if op == '>' else (lambda v: v < lim)
        if '{side}' in key:
            for s in 'LR':
                k = key.format(side=s)
                if both(k, test): emit(r['theme'], r['finding'].format(side=side[s], v=A[k][0]), r['advice'], [k], A[k][1])
        elif r.get('per_punch'):
            lead = A['lead_foot'][0]; only = r.get('only')          # a jab is not expected to turn the hips
            fits = lambda i: not only or (hit[i]['kind'] == 'direct' and hit[i]['hand'] != lead) or (only == 'rear_or_hook' and hit[i]['kind'] != 'direct')
            idx = [i for i in range(len(hit)) if fits(i)]
            bad = [i for i in idx if both(f'{key}@{i}', test) and conf(f'{key}@{i}') != 'à confirmer']
            judged = sum(1 for i in idx if f'{key}@{i}' in A and conf(f'{key}@{i}') != 'à confirmer')
            if bad:
                w = max(bad, key=lambda i: A[f'{key}@{i}'][0]*(1 if op == '>' else -1))
                emit(r['theme'], r['finding'].format(n=len(bad), total=judged, v=A[f'{key}@{w}'][0]).replace(' 1 coups', ' 1 coup').replace(' 1 directs', ' 1 direct') + ' (' + ', '.join(f"{hit[i]['t']:.2f} s" for i in bad) + ')',
                     r['advice'], [f'{key}@{w}'], A[f'{key}@{w}'][1], r.get('good', False))
        elif both(key, test): emit(r['theme'], r['finding'].format(v=A[key][0]), r['advice'], [key], A[key][1])
    # stills of the moments quoted, so that each remark can be checked by eye before it is passed on
    os.makedirs(wp(c, 'stills'), exist_ok=True)
    for i, o in enumerate(obs):
        if o['frame'] is not None: cv2.imwrite(wp(c, f'stills/{i:02d}_f{o["frame"]}.jpg'), cv2.resize(cv2.imread(F[o['frame']]), None, fx=.4, fy=.4))
    json.dump(dict(metrics=metrics, observations=obs), open(wp(c, 'coach.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    for o in obs: print(f"- [{o['confidence']}] {o['theme']}: {o['finding']}  t={o['t']}")
    print(len(metrics), 'metrics,', sum(x['confidence'] == 'solide' for x in metrics), 'solid')

if __name__ == '__main__': main()
