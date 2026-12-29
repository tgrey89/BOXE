"""usage: python s11_coach_video.py config.json [std|plus ...]
in: frames, coach3d/ (s11_coach_video.js), camera.npz, fit.npz, obs.npz, punches.json, coach.json, audio.wav
out: out/coach_plus.mp4 and out/coach_std.mp4. First pass: the round with no advice. Second pass: stop at each remark,
the fault circled on the video then replayed and marked on the 3D mannequin. Then a summary."""
import glob, json, os, re, subprocess, sys, wave
import cv2, numpy as np
from PIL import Image, ImageDraw, ImageFont
from common import load, wp, meta, cam, frames, project
from geom import gloves, velocity

c = load(); m = meta(c); fps = m['fps']; T = m['n']; F = frames(c); W, Hh = m['w'], m['h']; S = W/1080
H = np.load(wp(c, 'camera.npz'))['H']; f, R, cc = cam(c)
kp = np.load(wp(c, 'fit.npz'))['kp']; vis = np.load(wp(c, 'obs.npz'))['w'][:, [9, 10]]
punches = [p for p in json.load(open(wp(c, 'punches.json'), encoding='utf-8')) if p['hand']]; coach = json.load(open(wp(c, 'coach.json'), encoding='utf-8'))
g = gloves(kp); speed = np.linalg.norm(velocity(g, fps), axis=2); speed[:3] = speed[3]; speed[-2:] = speed[-3]      # the derivative is not reliable at the ends
P = project(kp, f, R, cc); G = project(g, f, R, cc)
chin = kp[:, 0, 1] + .07
met = {x['key']: x for x in coach['metrics']}
peak = [met.get(f'speed@{i}', {}).get('value', 0) for i in range(len(punches))]

STYLES = dict(
    plus=dict(ink=(255,255,255), grey=(150,160,175), L=(64,224,255), R=(255,150,40), ok=(60,220,130), bad=(255,72,80), note=(255,190,60), panel=(10,13,19), line=(255,255,255,28), bg=(11,15,23), veil=(5,8,12)),
    std=dict(ink=(26,26,26), grey=(95,95,95), L=(23,138,61), R=(198,40,40), ok=(19,115,51), bad=(198,40,40), note=(26,26,26), panel=(255,255,255), line=(0,0,0,40), bg=(244,243,240), veil=(0,0,0)))
def use(name):
    global st, PLUS, CYAN, ORANGE, GREEN, RED, AMBER, WHITE, GREY, PANEL, LINE, BG, VEIL, COL
    st = name; PLUS = name == 'plus'; k = STYLES[name]
    CYAN, ORANGE, GREEN, RED, AMBER, WHITE, GREY, PANEL, LINE, BG, VEIL = (k[x] for x in ('L','R','ok','bad','note','ink','grey','panel','line','bg','veil'))
    COL = [CYAN, ORANGE]                   # left, right
use('plus')
def font(size, bold=False):
    want = ['InterDisplay-Bold', 'Inter-Bold', 'DejaVuSans-Bold'] if bold else ['Inter-Medium', 'DejaVuSans']
    for n in want:
        hit = glob.glob(f'/usr/share/fonts/**/{n}.*', recursive=True)
        if hit: return ImageFont.truetype(hit[0], int(size*S))
    return ImageFont.load_default(int(size*S))
FT = {k: font(*v) for k, v in dict(huge=(128,True), big=(64,True), mid=(42,True), body=(36,False), small=(28,False), tag=(28,True)).items()}

def fr1(v): return f'{v:.1f}'.replace('.', ',')
def s(*v): return [int(round(x*S)) for x in v]
def panel(d, box, a=None, r=28): d.rounded_rectangle(s(*box), int((r if PLUS else 14)*S), fill=PANEL+(a or (185 if PLUS else 228),), outline=LINE, width=2)
def text(d, x, y, t, ft='body', fill=None, anchor='la'): d.text((x*S, y*S), t, font=FT[ft], fill=fill or WHITE, anchor=anchor)

# colour grade once per frame: darker, cooler, vignetted
yy, xx = np.mgrid[0:Hh, 0:W].astype(np.float32)
vig = np.clip(1.0 - .42*(((xx-W/2)/(W*.75))**2 + ((yy-Hh*.55)/(Hh*.62))**2), .35, 1)
tint = np.dstack([vig*.80, vig*.76, vig*.70])                  # BGR gains
tint8 = np.clip(tint*255, 0, 255).astype(np.uint8); del yy, xx, vig, tint
def base(n):
    a = cv2.warpPerspective(cv2.imread(F[n]), np.linalg.inv(H[n]), (W, Hh), borderMode=cv2.BORDER_REPLICATE)
    return cv2.multiply(a, tint8, scale=1/255) if PLUS else a

BONES = [(5,6,2), (11,12,2), (5,11,2), (6,12,2), (5,7,0), (7,9,0), (11,13,0), (13,15,0), (6,8,1), (8,10,1), (12,14,1), (14,16,1)]
def bgr(col): return (col[2], col[1], col[0])
def glow(img, draw):
    """draw(layer, scale) on a quarter-size black layer, blur it, add it: a cheap neon halo"""
    q = np.zeros((Hh//4, W//4, 3), np.uint8); draw(q, .25)
    q = cv2.GaussianBlur(q, (0, 0), 3.2*S)
    return cv2.add(img, cv2.resize(q, (W, Hh), interpolation=cv2.INTER_LINEAR))
def overlay(img, n):
    def draw(layer, k, core=False):
        for a, b, side in BONES:
            col = bgr((255,255,255) if side == 2 else COL[side])
            cv2.line(layer, tuple((P[n,a]*k).astype(int)), tuple((P[n,b]*k).astype(int)), col, max(1, int((3 if core else 16)*S*k)), cv2.LINE_AA)
        for h in (0, 1):
            tail = range(max(1, n-11), n+1)
            for i in tail:                                   # glove trail, fading with age
                age = (n-i)/12; wdt = max(1, int((1-age)*(10 if core else 30)*S*k))
                cv2.line(layer, tuple((G[i-1,h]*k).astype(int)), tuple((G[i,h]*k).astype(int)), tuple(int(v*(1-age)) for v in bgr(COL[h])), wdt, cv2.LINE_AA)
            cv2.circle(layer, tuple((G[n,h]*k).astype(int)), max(2, int(24*S*k)), bgr(COL[h]), max(1, int(4*S*k)) if core else -1, cv2.LINE_AA)
    if PLUS: img = glow(img, draw)
    draw(img, 1, core=True)
    for p in punches if PLUS else []:                        # expanding ring on each impact
        a = (n - p['frame'])/fps
        if 0 <= a < .3:
            h = 'LR'.index(p['hand']); k = a/.3; o = img.copy()
            cv2.circle(o, tuple(G[p['frame'],h].astype(int)), int((40+150*k)*S), (255,255,255), max(1, int(14*S*(1-k))), cv2.LINE_AA)
            img = cv2.addWeighted(o, 1-k, img, k, 0)
    return img

def guard(n, h):
    for p in punches:
        if 'LR'.index(p['hand']) == h and -.12 < (n-p['frame'])/fps < .18: return 'FRAPPE', COL[h]
    if vis[n, h] < .5: return 'MASQUÉE', GREY
    return ('BASSE', RED) if g[n, h, 1] - chin[n] > .10 else ('HAUTE', GREEN)

def hud(n, pip, simple=False):
    """simple: first pass, counter and last punch only"""
    im = Image.new('RGBA', (W, Hh)); d = ImageDraw.Draw(im); t = n/fps
    panel(d, (40,40,370,150)); text(d, 70, 52, '1 · LE ROUND' if simple else '2 · LE COACH', 'mid'); d.rectangle(s(70,118,172,125), fill=(CYAN if PLUS else WHITE)+(255,))
    done = [i for i, p in enumerate(punches) if p['frame'] <= n]
    panel(d, (40,190,370,420)); text(d, 70, 205, 'COUPS', 'tag', GREY); text(d, 66, 235, str(len(done)), 'huge')
    panel(d, (40,440,370,640)); text(d, 70, 456, 'DERNIER COUP', 'tag', GREY)
    if done:
        i = done[-1]; p = punches[i]; col = COL['LR'.index(p['hand'])]
        text(d, 68, 494, fr1(peak[i]), 'big', col); wd = d.textlength(fr1(peak[i]), font=FT['big'])/S
        text(d, 80+wd, 524, 'm/s', 'small', GREY)
        text(d, 70, 582, f"{(p['kind'] or '').upper()} {'G' if p['hand']=='L' else 'D'}" + ('' if p.get('sure', True) else ' · probable'), 'tag', col)
    if simple: return im
    if True:
        # 3D inset
        box = (640,150,1040,588); panel(d, box, 255)
        im.paste(pip.resize(tuple(s(384,420)), Image.LANCZOS), tuple(s(648,159)))
        text(d, 668, 172, 'VUE 3D', 'tag', CYAN)
    # guard + speed
    panel(d, (40,1620,1040,1880), 200 if PLUS else 235)
    for h, x in ((0,70), (1,560)):
        lab, col = guard(n, h)
        text(d, x, 1640, 'MAIN GAUCHE' if h == 0 else 'MAIN DROITE', 'tag', COL[h]); d.ellipse(s(x,1688,x+30,1718), fill=col+(255,)); text(d, x+46, 1680, lab, 'mid', col)
        v = float(speed[n, h]); d.rounded_rectangle(s(x,1748,x+450,1766), int(9*S), fill=WHITE+(35,))
        d.rounded_rectangle(s(x,1748,x+max(18, 450*min(v/8, 1)),1766), int(9*S), fill=COL[h]+(255,))
        text(d, x+450, 1686, fr1(v)+' m/s', 'small', GREY, 'ra')
    X = lambda i: 70 + i/(T-1)*940
    d.rectangle(s(70,1836,1010,1840), fill=WHITE+(50,)); d.rectangle(s(70,1836,X(n),1840), fill=WHITE+(255,))
    for p in punches:
        x = X(p['frame']); d.ellipse(s(x-8,1830,x+8,1846), fill=COL['LR'.index(p['hand'])]+(255,))
    return im

def wrap(d, t, ft, width):
    lines, cur = [], ''
    for word in t.split():
        nxt = (cur+' '+word).strip()
        if d.textlength(nxt, font=FT[ft]) > width*S and cur: lines.append(cur); cur = word
        else: cur = nxt
    return lines + [cur]

def focus(o, n):
    """screen points to circle for one remark, from the metric it comes from"""
    key = o['keys'][0]; name = key.split('@')[0]
    if '@' in key:
        h = 'LR'.index(punches[int(key.split('@')[1])]['hand'])
        if name == 'other_drop': return [G[n, 1-h]]
        if name in ('return', 'speed'): return [G[n, h]]
        if name == 'hip_turn': return [P[n, 11], P[n, 12]]
        return [P[n, 5], P[n, 6]]
    if name.startswith('stance'): return [P[n, 15], P[n, 16]]
    if name.startswith('knee'): return [P[n, 13 if name.endswith('L') else 14]]
    if name.startswith('guard'): return [G[n, 'LR'.index(name[-1])]]
    return [P[n, 0]]

def short(o): return re.sub(r'\s*\((\d+[.,]\d+ s(, )?)+\)$', '', o['finding'])
def tone(o): return GREEN if o.get('good') else RED
def circle(o, n, k):
    """fault circled on the frozen video"""
    im = Image.new('RGBA', (W, Hh)); d = ImageDraw.Draw(im); pts = focus(o, n)
    for x, y in pts:
        r = (62 + 60*(1-k))*S; d.ellipse([x-r, y-r, x+r, y+r], outline=tone(o)+(255,), width=int(8*S))
    if len(pts) == 2: d.line([tuple(pts[0]), tuple(pts[1])], fill=tone(o)+(255,), width=int(6*S))
    return im
def scene(o, i, shot3d, still):
    """full screen: mannequin on top, the real frame as an inset, the advice below"""
    im = Image.new('RGBA', (W, Hh), BG+(255,)); d = ImageDraw.Draw(im)
    im.paste(shot3d if shot3d.size == tuple(s(1080,1400)) else shot3d.resize(tuple(s(1080,1400)), Image.LANCZOS), (0, 0))
    im.paste(still, tuple(s(48,176))); d.rectangle(s(46,174,350,582), outline=LINE[:3]+(150,), width=int(3*S))
    base_ = im; im = Image.new('RGBA', (W, Hh)); d = ImageDraw.Draw(im)      # translucent parts on their own layer
    panel(d, (40,40,520,150), 225); text(d, 70, 62, f"{'POINT FORT' if o.get('good') else 'CONSEIL'} {i+1} / {len(order)}", 'mid', GREEN if o.get('good') else AMBER)
    body = wrap(d, short(o)[0].upper()+short(o)[1:]+'.', 'body', 900); tip = wrap(d, o['advice'], 'body', 870)
    y = 1400; panel(d, (40, y, 1040, 1880), 250); d.rounded_rectangle(s(40,y+34,52,1846), int(6*S), fill=tone(o)+(255,))
    text(d, 80, y+30, o['theme'].upper(), 'big', GREEN if o.get('good') else AMBER)
    text(d, 1006, y+52, 'mesuré' if o['confidence'] == 'solide' and o['keys'][0].split('@')[0] != 'hip_turn' else 'tendance', 'small', GREY, 'ra')
    for q, l in enumerate(body): text(d, 80, y+128+50*q, l)
    yy = y+160+50*len(body); text(d, 80, yy, '→', 'body', GREEN)
    for q, l in enumerate(tip): text(d, 128, yy+50*q, l, 'body', GREEN)
    base_.alpha_composite(im); return base_.convert('RGB')
def title(a, b, k):
    im = Image.new('RGBA', (W, Hh), VEIL+(int(150*k),)); d = ImageDraw.Draw(im); A = int(255*k)
    text(d, 540, 820, a, 'huge', (255,255,255,A), 'ma'); text(d, 540, 990, b, 'body', (215,222,232,A), 'ma')
    return im

def summary(k):
    im = Image.new('RGBA', (W, Hh), BG+(int(252*k),)); d = ImageDraw.Draw(im)
    text(d, 70, 150, 'BILAN', 'huge'); d.rectangle(s(70,300,230,310), fill=(CYAN if PLUS else WHITE)+(255,))
    stats = [(str(len(punches)), 'coups'), (fr1(max(peak)), 'm/s en pointe'), (fr1(np.median(peak)), 'm/s médian')]
    for i, (v, l) in enumerate(stats):
        panel(d, (70+i*320, 360, 370+i*320, 540)); text(d, 220+i*320, 378, v, 'big', WHITE, 'ma'); text(d, 220+i*320, 474, l, 'small', GREY, 'ma')
    y = 620
    for o in coach['observations']:
        col = GREEN if o.get('good') else AMBER if o['confidence'] == 'solide' else GREY
        d.ellipse(s(70,y+14,94,y+38), fill=col+(255,)); text(d, 120, y, o['theme'], 'mid', col); y += 66
        for l in wrap(d, o['advice'], 'body', 880): text(d, 120, y, l); y += 50
        y += 44
    text(d, 70, 1800, 'Une seule caméra à 30 images/s : valeurs estimées.', 'small', GREY)
    return im

def compose(img, *layers):
    out = Image.fromarray(cv2.cvtColor(img, cv2.COLOR_BGR2RGB)).convert('RGBA')
    for l in layers: out.alpha_composite(l)
    return out.convert('RGB')

# remarks in the order and at the frames chosen by the viewer
man = json.load(open(wp(c, 'coach3d/manifest.json'), encoding='utf-8'))['remarks']; order = [coach['observations'][r['index']] for r in man]
stops = [r['frame'] for r in man]

au = []                                        # audio: one chunk per output frame, silence while frozen
sr, ch, pcm = 44100, 1, None
if os.path.exists(wp(c, 'audio.wav')):
    with wave.open(wp(c, 'audio.wav')) as w: sr, ch, pcm = w.getframerate(), w.getnchannels(), np.frombuffer(w.readframes(w.getnframes()), np.int16).reshape(-1, w.getnchannels())
chunk = int(round(sr/fps)); silent = np.zeros((chunk, ch), np.int16)
def sound(n):
    if pcm is None: return silent
    a = pcm[int(n*sr/fps):int(n*sr/fps)+chunk]; return np.vstack([a, silent[:chunk-len(a)]])

def render(style):
    use(style); au.clear()
    out = wp(c, f'out/{style}_silent.mp4'); wav = wp(c, f'out/{style}.wav'); ow, oh = W - W % 2, Hh - Hh % 2
    enc = subprocess.Popen(['ffmpeg','-v','error','-y','-f','rawvideo','-pix_fmt','rgb24','-s',f'{W}x{Hh}','-r',str(fps),'-i','-',
        '-vf',f'crop={ow}:{oh}:0:0','-c:v','libx264','-preset','medium','-crf','23','-pix_fmt','yuv420p','-movflags','+faststart',out], stdin=subprocess.PIPE)
    def push(img, a=silent): enc.stdin.write(np.asarray(img).tobytes()); au.append(a)
    ease = lambda x: x*x*(3-2*x)
    pipf = lambda n: Image.open(wp(c, f'coach3d/{style}/pip/{n:05d}.jpg')).convert('RGB')
    def intro(img, h, a, b):
        L = int(1.3*fps)
        for i in range(L): push(compose(img, h, title(a, b, ease(min(1, (L-1-i)/9)))))
    # pass 1: no advice
    img = base(0); intro(img, hud(0, None, True), '1', 'Le round')
    ov = {}
    for n in range(T):
        ov[n] = cv2.imencode('.jpg', overlay(base(n), n), [1, 95])[1]
        push(compose(overlay(base(n), n) if PLUS else base(n), hud(n, None, True)), sound(n))
    get = lambda n: cv2.imdecode(ov[n], 1)
    for i in range(int(.4*fps)): push(compose(base(T-1), hud(T-1, None, True)))
    # pass 2: with the coach
    intro(get(0), hud(0, pipf(0)), '2', 'Avec le coach')
    for n in range(T):
        near = any(0 < q-n <= 8 for q in stops); full = compose(get(n), hud(n, pipf(n)))
        push(full, silent if near else sound(n))
        if near: push(full)                                  # slow down before a stop
        for i, q in enumerate(stops):
            if q != n: continue
            o = order[i]; img = get(n); h = hud(n, pipf(n)); L = int(1.0*fps)
            for a in range(L): push(compose(img, h, circle(o, n, ease(min(1, (a+1)/8)))))
            froz = compose(img, h, circle(o, n, 1)); raw = Image.fromarray(cv2.cvtColor(img, cv2.COLOR_BGR2RGB))
            fx_ = compose(img, circle(o, n, 1)); x0, x1 = np.clip([P[n,:17,0].mean()-.36*W, P[n,:17,0].mean()+.36*W], 0, W); x0 = min(x0, W-.72*W); x0 = int(max(0, x0)); hh = int(.72*W*4/3)
            y0 = int(np.clip(P[n,:17,1].mean()-hh/2, 0, Hh-hh)); still = fx_.crop((x0, y0, x0+int(.72*W), y0+hh)).resize(tuple(s(300,404)), Image.LANCZOS)
            N3 = man[i]['frames']; im = None
            for a in range(N3):
                im = scene(o, i, Image.open(wp(c, f'coach3d/{style}/r{i}/{a:04d}.jpg')).convert('RGB'), still)
                push(Image.blend(froz, im, ease((a+1)/9)) if a < 8 else im)
            for a in range(8): push(Image.blend(im, full, ease((a+1)/8)))
    quiet = base(T-1); full = compose(quiet, summary(1))
    for i in range(int(4.5*fps)):
        k = min(1, (i+1)/12); push(full if k == 1 else compose(quiet, summary(k)))
    enc.stdin.close(); assert enc.wait() == 0
    with wave.open(wav, 'wb') as w: w.setnchannels(ch); w.setsampwidth(2); w.setframerate(sr); w.writeframes(np.vstack(au).tobytes())
    subprocess.run(['ffmpeg','-v','error','-y','-i',out,'-i',wav,'-c:v','copy','-c:a','aac','-shortest','-movflags','+faststart',wp(c, f'out/coach_{style}.mp4')], check=True)
    os.remove(out); os.remove(wav); print('coach video', style, round(len(au)/fps, 1), 's', flush=True)

for name in [a for a in sys.argv[2:] if a in STYLES] or ['plus', 'std']: render(name)
