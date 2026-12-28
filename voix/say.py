import numpy as np,glob,sys,re,subprocess,soundfile as sf
from piper import PiperVoice,SynthesisConfig
class voice:
    def __init__(self,d,noise=.6,w=.8):
        m=glob.glob(f'x/{d}/*.onnx')[0];self.v=PiperVoice.load(m);self.n,self.w=noise,w
    def generate(self,t,sid=0,speed=1.0):
        o=[c for c in self.v.synthesize(t,SynthesisConfig(speaker_id=sid if self.v.config.num_speakers>1 else None,length_scale=1/speed,noise_scale=self.n,noise_w_scale=self.w))]
        r=lambda:None;r.sample_rate=o[0].sample_rate;r.samples=np.concatenate([c.audio_float_array for c in o]);return r
def trainer(x,sr,pitch,out,tempo=1.0):
    """deeper: resampled down (longer throat too), speed given back, then chest, bite, a hall and a firm level"""
    sf.write(out+'.in.wav',x,sr)
    f=(f"aresample=44100,asetrate=44100*{pitch},aresample=44100,atempo={tempo/pitch:.4f},highpass=f=65,bass=g=5:f=130:w=.8,equalizer=f=350:t=q:w=1:g=-2,equalizer=f=2600:t=q:w=1:g=4,treble=g=2:f=6000,"
       "acompressor=threshold=-22dB:ratio=4:attack=4:release=90:makeup=6,aecho=.9:.5:23|41:.10|.06,asoftclip=type=tanh:threshold=.8,alimiter=limit=.93,silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse")
    subprocess.run(['ffmpeg','-v','error','-y','-i',out+'.in.wav','-af',f,'-ac','1','-ar','24000',out],check=True);import os;os.remove(out+'.in.wav')
def f0(p):
    x,sr=sf.read(p);v=[]
    for i in range(0,len(x)-1600,480):
        s=x[i:i+1600]
        if np.sqrt((s*s).mean())<.05:continue
        s=s-s.mean();a=np.correlate(s,s,'full')[1599:];lo,hi=int(sr/260),int(sr/55);k=lo+a[lo:hi].argmax()
        if a[k]>.45*a[0]:v.append(sr/k)
    return np.median(v),np.percentile(v,10),np.percentile(v,90)
