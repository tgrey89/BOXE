"""python pack.py : la meilleure prise de chaque phrase -> site/voice : coach.mp3 (les phrases l'une apres l'autre), coach.json {phrase: [premier octet, octets, secondes]}, ralentis a 0,88 pour le niveau 1, et coach_vite, 1,25 fois plus rapide, pour les niveaux 2 et 3.
Une phrase deja enregistree est copiee telle quelle ; celle qui n'est plus dans phrases.json disparait."""
import json,hashlib,subprocess,glob,os
from concurrent.futures import ThreadPoolExecutor
D='../../site/voice/';P=[p['id'] for p in json.load(open('phrases.json',encoding='utf8'))]
CUT='silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse';CLEAR='highpass=f=90,equalizer=f=250:t=q:w=1:g=-2,equalizer=f=3000:t=q:w=1:g=4,acompressor=threshold=-20dB:ratio=3:attack=5:release=80:makeup=3,loudnorm=I=-14:TP=-1.5:LRA=7'
def ff(a,d=None): return subprocess.run(['ffmpeg','-v','error',*a,'-'],input=d,capture_output=True,check=True).stdout
def best(t):
    L=[(sum(j['q'])-.03*j['s'],f) for f in glob.glob('out/'+hashlib.md5(t.encode()).hexdigest()[:12]+'_*.json') for j in [json.load(open(f,encoding='utf8'))]];return max(L)[1][:-4]+'wav' if L else None
def make(t,speed):
    w=ff(['-i',best(t),'-af',CUT+','+CLEAR+(f',atempo={speed}' if speed!=1 else ''),'-ar','24000','-ac','1','-f','s16le']);return round(len(w)/48000,2),ff(['-f','s16le','-ar','24000','-ac','1','-i','-','-b:a','48k','-write_xing','0','-id3v2_version','0','-f','mp3'],w)
for name,speed in (('coach',.88),('coach_vite',1.25)):
    old=json.load(open(D+name+'.json',encoding='utf8'));raw=open(D+name+'.mp3','rb').read();one=lambda t:make(t,speed) if best(t) else (old[t][2],raw[old[t][0]:old[t][0]+old[t][1]])
    with ThreadPoolExecutor(8) as X: F=list(X.map(one,P))
    B=b'';I={}
    for t,(s,d) in zip(P,F): I[t]=[len(B),len(d),s];B+=d
    open(D+name+'.mp3','wb').write(B);json.dump(I,open(D+name+'.json','w',encoding='utf8'),ensure_ascii=False,separators=(',',':'));print(name,len(I),'phrases,',sum(1 for t in P if best(t)),'nouvelles,',len(B)//1024,'Ko')
