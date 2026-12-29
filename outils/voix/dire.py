"""python dire.py [prises] : dit les phrases nouvelles de phrases.json avec la voix de reference.wav -> out/<md5>_<prise>.wav. Qwen3-TTS (Apache 2.0), carte graphique de 8 Go.
La voix a ete creee une fois avec Qwen3-TTS-12Hz-1.7B-VoiceDesign, graine 1 : « Voix d'homme français d'une trentaine d'années, coach sportif dynamique. Timbre médium, diction parfaite, chaque syllabe bien détachée, ton ferme et encourageant, accent parisien neutre, studio sans écho. »
--tout : toutes les phrases, meme celles deja enregistrees
Apres choisir.py, relancer : seules les phrases mal comprises (note sous 1,8 sur 2) ont d'autres prises"""
import torch,json,soundfile as sf,sys,os,glob,hashlib
from qwen_tts import Qwen3TTSModel
R="Allez, on y va ! Remonte ta garde, plie les genoux, et frappe fort. Gauche, droite, crochet ! Très bien, on continue comme ça."
A=[a for a in sys.argv[1:] if a!='--tout'];os.makedirs('out',exist_ok=True);old={} if '--tout' in sys.argv else json.load(open('../../site/voice/coach.json',encoding='utf8'));T=[x for x in json.load(open('phrases.json',encoding='utf8')) if x['id'] not in old]
m=Qwen3TTSModel.from_pretrained('Qwen/Qwen3-TTS-12Hz-1.7B-Base',device_map='cuda:0',dtype=torch.bfloat16);p=m.create_voice_clone_prompt(ref_audio='reference.wav',ref_text=R);f=lambda x,s:f"out/{hashlib.md5(x['id'].encode()).hexdigest()[:12]}_{s}.wav"
q=lambda x:max([sum(json.load(open(j,encoding='utf8'))['q']) for j in glob.glob(f(x,'*')[:-3]+'json')] or [0])
for s in range(int(A[0]) if A else 3):
    L=[x for x in T if not os.path.exists(f(x,s)) and q(x)<1.8]
    for i in range(0,len(L),4):
        b=L[i:i+4];torch.manual_seed(100*s+i);W,sr=m.generate_voice_clone(text=[x['say'] for x in b],language=['French']*len(b),voice_clone_prompt=p,max_new_tokens=30+int(1.5*max(len(x["say"]) for x in b)))
        for x,w in zip(b,W): sf.write(f(x,s),w,sr)
        print(s,i+len(b),'/',len(L),flush=True)
