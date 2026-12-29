"""Phone to 3D: small web server around the pipeline. One job at a time.
    BOXE_KEY=<secret> uvicorn app:app --host 0.0.0.0 --port 8000      (start.sh does it)
Every page and call needs the access key (first visit with ?k=..., then a cookie). Videos stay in BOXE_DATA and are erased after BOXE_KEEP_DAYS."""
import hmac, json, os, re, secrets, shutil, subprocess, sys, threading, time
from pathlib import Path
from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import FileResponse, HTMLResponse, RedirectResponse

HERE = Path(__file__).resolve().parent; SCRIPTS = HERE.parent/'scripts'
DATA = Path(os.environ.get('BOXE_DATA', Path.home()/'boxe3d_data')); DATA.mkdir(parents=True, exist_ok=True)
KEY = os.environ.get('BOXE_KEY') or secrets.token_urlsafe(12)
KEEP = float(os.environ.get('BOXE_KEEP_DAYS', 30)); MAX_MB = int(os.environ.get('BOXE_MAX_MB', 400))
app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)
lock = threading.Condition(); queue = []; running = None
# share of the whole time per step, measured on 5 s of video on a CPU
STEPS = [('video','Lecture de la vidéo',2), ('pose','Repérage du corps',28), ('camera','Position de la caméra',2), ('body3d','Corps en 3D',44), ('bag','Mouvement du sac',2),
         ('body','Mannequin à ta taille',2), ('solve','Recalage sur la vidéo',17), ('coach','Conseils du coach',1), ('export','Page 3D',2)]

def ok(req): return any(v and hmac.compare_digest(v.encode(), KEY.encode()) for v in (req.cookies.get('boxe'), req.headers.get('x-boxe-key')))
def need(req):
    if not ok(req): raise HTTPException(401, "Accès refusé : ouvre le lien complet affiché par le serveur.")
def path(jid):
    if not re.fullmatch(r'[0-9a-f]{12}', jid) or not (DATA/jid/'state.json').exists(): raise HTTPException(404, 'Séance introuvable.')
    return DATA/jid
def state(d): return json.loads((d/'state.json').read_text('utf-8'))
def put(d, **k):
    s = state(d) if (d/'state.json').exists() else {}; s.update(k); t = d/'state.tmp'; t.write_text(json.dumps(s, ensure_ascii=False), 'utf-8'); 
    for i in range(10):                                                # Windows refuses while the page is reading the same file
        try: t.replace(d/'state.json'); return s
        except PermissionError:
            if i == 9: raise
            time.sleep(.05)

class Failed(Exception): pass
def run(d, cmd, base=0, span=0):
    """run a command, follow the '== step' lines for the progress bar"""
    p = subprocess.Popen(cmd, cwd=d, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, encoding='utf-8', errors='replace', env={**os.environ, 'PYTHONUTF8': '1'}); names = [s[0] for s in STEPS]; tot = sum(s[2] for s in STEPS); tail = []
    with open(d/'log.txt', 'a', encoding='utf-8') as log:
        for line in p.stdout:
            log.write(line); log.flush(); tail = (tail+[line.strip()])[-12:]
            m = re.match(r'== (\w+)$', line.strip())
            if m and m[1] in names:
                i = names.index(m[1]); put(d, step=STEPS[i][1], pct=round(100*sum(s[2] for s in STEPS[:i])/tot))
            m = re.match(r'(pose|body3d) (\d+) / (\d+)', line)
            if m: i = names.index(m[1]); put(d, pct=round(100*(sum(s[2] for s in STEPS[:i]) + STEPS[i][2]*int(m[2])/max(1, int(m[3])))/tot))
    if p.wait():
        known = [l for l in tail if 'introuvable' in l]
        raise Failed(known[-1] if known else 'Le calcul a échoué. Essaie avec le corps entier visible et une image plus claire.')
def config(d): return json.loads((d/'config.json').read_text('utf-8'))

def process(jid, what):
    d = DATA/jid; py = [sys.executable, str(SCRIPTS/'run.py'), 'config.json']; t0 = time.time()
    put(d, status='running', started=t0, error=None, step='Démarrage', pct=0)
    try:
        if what == 'all':
            run(d, py+['--to', 'video']); c = config(d); m = json.loads((d/'work/meta.json').read_text('utf-8')); p = json.loads((d/'params.json').read_text('utf-8'))
            if m['n'] < 15: raise Failed('Extrait trop court : il faut au moins une seconde.')
            b = p.get('bag')
            if b:
                q = lambda k: [b[k][0]*m['w'], b[k][1]*m['h']]
                c['bag'] = dict(hook_px=q('hook'), top_px=q('top'), bottom_px=q('bottom'), width_px=b['width']*m['w'])
            (d/'config.json').write_text(json.dumps(c, indent=1), 'utf-8'); run(d, py+['--from', 'pose', '--to', 'export'])
        elif what == 'solve': run(d, py+['--from', 'solve', '--to', 'export']); (d/'work/out/coach_plus.mp4').unlink(missing_ok=True)
        elif what == 'video':
            put(d, step='Vidéo coach', pct=5); run(d, ['node', str(SCRIPTS/'s11_coach_video.js'), 'work', 'plus']); put(d, pct=70)
            run(d, [sys.executable, str(SCRIPTS/'s11_coach_video.py'), 'config.json', 'plus'])
        coach = json.loads((d/'work/coach.json').read_text('utf-8'))
        put(d, status='done', pct=100, step='Terminé', seconds=round(time.time()-t0), video=(d/'work/out/coach_plus.mp4').exists(),
            advice=[dict(theme=o['theme'], finding=o['finding'], advice=o['advice'], good=o.get('good', False), firm=o['confidence'] == 'solide') for o in coach['observations']])
    except Exception as e:
        if not isinstance(e, Failed): print(jid, repr(e), flush=True)
        if what == 'video': put(d, status='done', pct=100, step='Terminé', video=False, video_error='La vidéo coach n’a pas pu être faite. L’analyse reste disponible.')      # the analysis itself is fine
        else: put(d, status='error', error=str(e) if isinstance(e, Failed) else 'Erreur inattendue du serveur.')

def clean():
    """forget old videos, and what an interrupted upload left behind"""
    for d in DATA.iterdir():
        try:
            if not d.is_dir() or not re.fullmatch(r'[0-9a-f]{12}', d.name) or d.name == running: continue
            s = d/'state.json'; age = time.time()-(state(d).get('created', time.time()) if s.exists() else d.stat().st_mtime)
            if age > (KEEP if s.exists() else 1)*86400: shutil.rmtree(d, ignore_errors=True)
        except (OSError, ValueError) as e: print('nettoyage', d.name, repr(e), flush=True)
def worker():
    global running
    while True:
        with lock:
            if not queue: lock.wait(timeout=3600)
            jid, what = queue.pop(0) if queue else (None, None); running = jid
        try:
            if jid and (DATA/jid/'state.json').exists(): process(jid, what)
        except Exception as e: print(jid, repr(e), flush=True)               # one bad job never stops the next ones
        with lock: running = None
        clean()
def push(jid, what):
    with lock: queue.append((jid, what)); lock.notify()
for d in DATA.iterdir():                                               # restarted in the middle of a job
    try:
        if (d/'state.json').exists() and state(d)['status'] in ('queued', 'running'): put(d, status='queued'); queue.append((d.name, 'all'))
    except (OSError, ValueError, KeyError) as e: print('reprise', d.name, repr(e), flush=True)
clean()
threading.Thread(target=worker, daemon=True).start()

@app.get('/')
def home(req: Request, k: str = ''):
    if k and hmac.compare_digest(k.encode(), KEY.encode()):
        r = RedirectResponse('/', 303); r.set_cookie('boxe', KEY, max_age=365*86400, httponly=True, samesite='lax', secure=req.headers.get('x-forwarded-proto', req.url.scheme) == 'https'); return r
    if not ok(req): return HTMLResponse('<meta name=viewport content="width=device-width"><p style="font:18px system-ui;padding:24px">Ouvre le lien complet affiché par le serveur (avec la clé).</p>', 401)
    return FileResponse(HERE/'phone.html', headers={'Cache-Control': 'no-cache'})

def number(v, lo, hi, name):
    try: v = float(v)
    except (TypeError, ValueError): raise HTTPException(400, f'{name} manquant.')
    if not lo <= v <= hi: raise HTTPException(400, f'{name} hors limites.')
    return v
@app.post('/api/jobs')
async def create(req: Request):
    """body: the video itself; header X-Params: JSON (url-encoded)"""
    need(req)
    from urllib.parse import unquote
    try: p = json.loads(unquote(req.headers.get('x-params', '')))
    except ValueError: raise HTTPException(400, 'Réglages illisibles.')
    if not isinstance(p, dict): raise HTTPException(400, 'Réglages illisibles.')
    height = number(p.get('height_m'), 1.2, 2.2, 'Taille'); start = number(p.get('start_s', 0), 0, 3600, 'Début'); dur = number(p.get('duration_s', 5), 1, 10, 'Durée')
    bag = None
    if p.get('bag'):
        try: bag = {k: [number(p['bag'][k][0], 0, 1, 'Sac'), number(p['bag'][k][1], -.5, 1.5, 'Sac')] for k in ('hook', 'top', 'bottom')}; bag['width'] = number(p['bag']['width'], .01, .9, 'Largeur du sac')
        except (KeyError, TypeError, IndexError): raise HTTPException(400, 'Repérage du sac incomplet.')
        if bag['bottom'][1]-bag['top'][1] < .05: raise HTTPException(400, 'Le bas du sac doit être sous le haut.')
    jid = secrets.token_hex(6); d = DATA/jid; d.mkdir(); size = 0
    try:
        with open(d/'video.bin', 'wb') as f:
            async for part in req.stream():
                size += len(part)
                if size > MAX_MB*2**20: raise HTTPException(413, f'Vidéo trop lourde (plus de {MAX_MB} Mo).')
                f.write(part)
        from starlette.concurrency import run_in_threadpool
        try: probe = await run_in_threadpool(subprocess.run, ['ffprobe', '-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width', '-of', 'csv=p=0', str(d/'video.bin')], capture_output=True, text=True, timeout=30)
        except subprocess.TimeoutExpired: raise HTTPException(400, 'Ce fichier n\'est pas une vidéo lisible.')
        if probe.stdout.strip() == '':
            raise HTTPException(400, 'Ce fichier n\'est pas une vidéo lisible.')
    except BaseException: shutil.rmtree(d, ignore_errors=True); raise
    precise = p.get('mode') == 'precise'
    (d/'params.json').write_text(json.dumps(dict(bag=bag)), 'utf-8')
    (d/'config.json').write_text(json.dumps(dict(video='video.bin', workdir='work', mode='full' if precise else 'fast', max_fps=60 if precise else 30, start_s=start, duration_s=dur,
        athlete=dict(height_m=height, sex='female' if p.get('sex') == 'female' else 'male', gloves=True), camera=dict(focal_35mm=number(p.get('focal', 30), 12, 120, 'Focale')), bag=None, impacts=None, occluders_px=[]), indent=1))
    put(d, id=jid, status='queued', created=time.time(), step='En attente', pct=0, mode='precise' if precise else 'fast', has_bag=bool(bag)); push(jid, 'all'); return dict(id=jid)
@app.get('/api/jobs/{jid}')
def status(jid: str, req: Request):
    need(req); s = state(path(jid)); s['ahead'] = next((i+(running is not None) for i, q in enumerate(queue) if q[0] == jid), 0)
    if s['status'] == 'running': s['elapsed'] = round(time.time()-s['started'])
    return s
@app.get('/api/jobs/{jid}/punches')
def punches(jid: str, req: Request):
    need(req); f = path(jid)/'work/punches.json'
    if not f.exists(): raise HTTPException(409, 'Attends la fin du calcul.')
    return [p for p in json.loads(f.read_text('utf-8')) if p['hand']]
@app.put('/api/jobs/{jid}/punches')
async def correct(jid: str, req: Request):
    need(req); d = path(jid)
    try: L = await req.json()
    except ValueError: raise HTTPException(400, 'Liste invalide.')
    if state(d)['status'] in ('queued', 'running'): raise HTTPException(409, 'Un calcul est déjà en cours.')
    if not (d/'work/meta.json').exists(): raise HTTPException(409, 'Attends la fin du calcul.')
    if not isinstance(L, list) or len(L) > 80 or not all(isinstance(e, dict) for e in L): raise HTTPException(400, 'Liste invalide.')
    dur = json.loads((d/'work/meta.json').read_text('utf-8'))['duration']; out = []
    for e in L:
        if e.get('hand') not in ('L', 'R') or e.get('kind') not in ('direct', 'crochet', 'uppercut'): raise HTTPException(400, 'Coup invalide.')
        out.append(dict(t=number(e.get('t'), 0, dur, 'Instant'), hand=e['hand'], kind=e['kind']))
    c = config(d); c['impacts'] = sorted(out, key=lambda e: e['t']); (d/'config.json').write_text(json.dumps(c, indent=1), 'utf-8'); put(d, status='queued', pct=0, step='En attente', video=False); push(jid, 'solve'); return dict(ok=True)
@app.post('/api/jobs/{jid}/video')
def make_video(jid: str, req: Request):
    need(req); d = path(jid)
    if state(d)['status'] != 'done': raise HTTPException(409, 'Attends la fin du calcul.')
    put(d, status='queued', pct=0, step='En attente', video_error=None); push(jid, 'video'); return dict(ok=True)
@app.delete('/api/jobs/{jid}')
def erase(jid: str, req: Request):
    need(req); d = path(jid)
    if running == jid: raise HTTPException(409, 'Calcul en cours : attends la fin pour effacer.')
    with lock: queue[:] = [q for q in queue if q[0] != jid]
    shutil.rmtree(d); return dict(ok=True)
FILES = {'3d': ('index.html', 'text/html', None), 'video': ('coach_plus.mp4', 'video/mp4', 'boxe_coach.mp4'), 'csv': ('positions_3D.csv', 'text/csv', 'positions_3D.csv')}
@app.get('/r/{jid}/{kind}')
def result(jid: str, kind: str, req: Request, dl: int = 0):
    need(req); d = path(jid)
    if kind == 'still': f = d/'work/frames/00000.jpg'; return FileResponse(f) if f.exists() else HTMLResponse('', 404)
    if kind not in FILES or not (d/'work/out'/FILES[kind][0]).exists(): raise HTTPException(404, 'Pas encore prêt.')
    n, t, name = FILES[kind]; return FileResponse(d/'work/out'/n, media_type=t, filename=name if dl else None)
