"""Adds the new sentences (out/*.wav) to site/voice: coach.mp3 (the sentences one after the other) and coach.json {sentence: [first byte, bytes, seconds]}.
A sentence recorded before is copied as it is; one that is no longer in phrases.json goes away."""
import json,hashlib,subprocess,os,soundfile as sf
D='../../site/voice/';P=json.load(open('phrases.json',encoding='utf8'));old=json.load(open(D+'coach.json',encoding='utf8'));raw=open(D+'coach.mp3','rb').read();B=b'';I={};new=0
for t in P:
    f='out/'+hashlib.md5(t.encode()).hexdigest()[:12]+'.wav'
    if os.path.exists(f): d=subprocess.run(['ffmpeg','-v','error','-i',f,'-af','loudnorm=I=-14:TP=-1.5:LRA=7','-ar','24000','-ac','1','-b:a','48k','-write_xing','0','-id3v2_version','0','-f','mp3','-'],capture_output=True,check=True).stdout;s=round(sf.info(f).duration,2);new+=1
    else: a,n,s=old[t];d=raw[a:a+n]
    I[t]=[len(B),len(d),s];B+=d
open(D+'coach.mp3','wb').write(B);json.dump(I,open(D+'coach.json','w',encoding='utf8'),ensure_ascii=False,separators=(',',':'));print(len(I),'phrases, dont',new,'nouvelles')
