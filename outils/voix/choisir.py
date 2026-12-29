"""python choisir.py partie parties : relit chaque prise avec un recogniseur (sherpa-onnx, whisper small dans w/), au calme puis avec un bruit de salle, et note -> out/<md5>_<prise>.json"""
import sys,glob,json,os,re,unicodedata,difflib,hashlib,numpy as np,soundfile as sf,sherpa_onnx
part,of=map(int,sys.argv[1:3]);W=glob.glob('w/*/')[0];g=lambda n:glob.glob(W+n)[0];rec=sherpa_onnx.OfflineRecognizer.from_whisper(encoder=g('*encoder.int8.onnx'),decoder=g('*decoder.int8.onnx'),tokens=g('*tokens.txt'),language='fr',num_threads=2)
def hear(x,sr):
    s=rec.create_stream();s.accept_waveform(sr,np.concatenate([np.zeros(sr//2,'f4'),x.astype('f4'),np.zeros(int(1.5*sr),'f4')]));rec.decode_stream(s);return s.result.text.strip()
N={'zero':'0','un':'1','deux':'2','trois':'3','dix':'10','une':'1','cents':'00'}
def norm(t):
    t=''.join(c for c in unicodedata.normalize('NFD',t.lower().replace('’',"'").replace('%',' pour cent ')) if unicodedata.category(c)!='Mn');t=re.sub(r'\bla (?=gauche|droite)','',t);t=''.join(N.get(w,w) for w in re.findall(r'[a-z0-9]+',t));return re.sub(r'([a-z])\1',r'\1',t)
def bruit(x,sr):
    r=np.random.default_rng(1);f=np.fft.rfft(x);k=np.fft.rfftfreq(len(x),1/sr);x=np.fft.irfft(f*(k>350)*(k<6500),len(x));n=np.cumsum(r.standard_normal(len(x)));n-=np.convolve(n,np.ones(400)/400,'same');return x+n/n.std()*np.sqrt((x**2).mean())*10**(-3/20)
for i,p in enumerate(json.load(open('phrases.json',encoding='utf8'))):
    if i%of!=part: continue
    for w in glob.glob(f"out/{hashlib.md5(p['id'].encode()).hexdigest()[:12]}_*.wav"):
        o=w[:-3]+'json'
        if os.path.exists(o): continue
        x,sr=sf.read(w,dtype='float32');x=x/max(1e-3,np.abs(x).max())*.8;H=[hear(x,sr),hear(bruit(x,sr),sr)];q=[difflib.SequenceMatcher(None,norm(p['say']),norm(h)).ratio() for h in H];json.dump({'t':p['id'],'q':q,'h':H,'s':len(x)/sr},open(o,'w',encoding='utf8'),ensure_ascii=False)
