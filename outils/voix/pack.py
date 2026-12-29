"""Adds the new sentences (out/*.wav) to site/voice: coach.mp3 (the sentences one after the other) and coach.json {sentence: [first byte, bytes, seconds]}.
A sentence recorded before is copied as it is; one that is no longer in phrases.json goes away."""
import json,hashlib,subprocess,os,soundfile as sf
D='../../site/voice/';P=json.load(open('phrases.json',encoding='utf8'));old=json.load(open(D+'coach.json',encoding='utf8'));raw=open(D+'coach.mp3','rb').read();B=b'';I={};new=0
for t in P:
    f='out/'+hashlib.md5(t.encode()).hexdigest()[:12]+'.wav'
    if os.path.exists(f): d=subprocess.run(['ffmpeg','-v','error','-i',f,'-af','loudnorm=I=-14:TP=-1.5:LRA=7','-ar','24000','-ac','1','-b:a','48k','-write_xing','0','-id3v2_version','0','-f','mp3','-'],capture_output=True,check=True).stdout;s=round(sf.info(f).duration,2);new+=1
    else: a,n,s=old[t];d=raw[a:a+n]
    I[t]=[len(B),len(d),s];B+=d
# coach_vite: the same sentences a third faster at the same pitch, silences cut, for levels 2 and 3
def quick(d):
    w=subprocess.run(['ffmpeg','-v','error','-f','mp3','-i','-','-af','silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse,atempo=1.3','-ar','24000','-ac','1','-f','s16le','-'],input=d,capture_output=True,check=True).stdout
    return round(len(w)/48000,2),subprocess.run(['ffmpeg','-v','error','-f','s16le','-ar','24000','-ac','1','-i','-','-b:a','48k','-write_xing','0','-id3v2_version','0','-f','mp3','-'],input=w,capture_output=True,check=True).stdout
from concurrent.futures import ThreadPoolExecutor
with ThreadPoolExecutor(6) as X: F=list(X.map(lambda t:quick(B[I[t][0]:I[t][0]+I[t][1]]),P))
Q=b'';K={}
for t,(s,d) in zip(P,F): K[t]=[len(Q),len(d),s];Q+=d
open(D+'coach_vite.mp3','wb').write(Q);json.dump(K,open(D+'coach_vite.json','w',encoding='utf8'),ensure_ascii=False,separators=(',',':'))
open(D+'coach.mp3','wb').write(B);json.dump(I,open(D+'coach.json','w',encoding='utf8'),ensure_ascii=False,separators=(',',':'));print(len(I),'phrases, dont',new,'nouvelles')
