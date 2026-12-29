"""speaks every sentence of the coach: several takes, the one a speech recogniser understands best is kept"""
from say import *
import json,sys,unicodedata,hashlib,os,difflib
part,of=int(sys.argv[1]),int(sys.argv[2]);import sherpa_onnx
W=glob.glob('w/*/')[0];rec=sherpa_onnx.OfflineRecognizer.from_whisper(encoder=glob.glob(W+'*encoder.int8.onnx')[0],decoder=glob.glob(W+'*decoder.int8.onnx')[0],tokens=glob.glob(W+'*tokens.txt')[0],language='fr',num_threads=1)
def hear(p):
    x,sr=sf.read(p,dtype='float32');x=np.concatenate([np.zeros(sr//2,'f4'),x,np.zeros(int(1.5*sr),'f4')]);s=rec.create_stream();s.accept_waveform(sr,x);rec.decode_stream(s);return s.result.text.strip()
def norm(t):
    t=t.lower().replace('’',"'").replace('%','pour cent');t=''.join(c for c in unicodedata.normalize('NFD',t) if unicodedata.category(c)!='Mn')
    for a,b in (('zero','0'),('un ','1 '),('trois','3'),('dix','10'),('deux cents','200')): t=t.replace(a,b)
    t=re.sub(r"[^a-z0-9]",'',t);return re.sub(r'(.)\1',r'\1',t) if not re.search(r'\d',t) else t
os.makedirs('out',exist_ok=True);P=[t for t in json.load(open('phrases.json', encoding='utf-8')) if t not in (json.load(open('../../site/voice/coach.json', encoding='utf-8')) if '--tout' not in sys.argv else {})];print(len(P),'phrases à enregistrer');V=[voice('vits-piper-fr_FR-upmc-medium',n,w) for n,w in ((.5,.5),)]
for i,t in enumerate(P):
    if i%of!=part:continue
    o='out/'+hashlib.md5(t.encode()).hexdigest()[:12]
    if os.path.exists(o+'.json'):continue
    best=None;spoken=t.replace('%','pour cent').replace(' :',',');call=not re.search('[.!?]$',t)
    if call and t.startswith('Double') and ',' not in t: spoken=t.replace('Double ','Double la ')+' !'
    elif call: spoken=re.sub(r'(^|, )(gauche|droite)',lambda m:m[1]+'la '+m[2],t.lower());spoken=spoken[0].upper()+spoken[1:]+' !'
    for k in range(9):
        a=V[0].generate(spoken,sid=1,speed=[.92,.88,.85,.95,.9,.8][k%6]);trainer(np.array(a.samples),a.sample_rate,(.82,.84)[k%2],o+'t.wav',1.0);h=hear(o+'t.wav');q=difflib.SequenceMatcher(None,norm(t),norm(re.sub(r'\bla ','',h.lower()) if call else h)).ratio()
        if best is None or q>best[0]: best=(q,h);os.replace(o+'t.wav',o+'.wav')
        if q>.97:break
    if os.path.exists(o+'t.wav'):os.remove(o+'t.wav')
    json.dump({'t':t,'q':best[0],'h':best[1]},open(o+'.json','w', encoding='utf-8'),ensure_ascii=False)
