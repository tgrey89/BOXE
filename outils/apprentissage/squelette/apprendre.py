"""python apprendre.py dossier fichiers pas secondes : apprend la profondeur sur x_*.f32, y_*.f32 (gen.js) -> dossier/profondeur.bin, lu par site/lib/reseau/leger.js"""
import numpy as np,tensorflow as tf,time,json,sys
D=sys.argv[1]+'/';T=450;A,B=12,2;W=A+B+1;NI,NO=32,39
X=np.concatenate([np.fromfile(D+f'x_{g}.f32','f4').reshape(-1,T,NI) for g in range(1,int(sys.argv[2])+1)]);Y=np.concatenate([np.fromfile(D+f'y_{g}.f32','f4').reshape(-1,T,NO) for g in range(1,int(sys.argv[2])+1)])
X=np.clip(X,-4,4);nv=250
def win(x): return np.concatenate([x[:,i:T-W+1+i] for i in range(W)],-1).reshape(-1,W*NI)
yv=Y[:nv,A:T-B].reshape(-1,NO);xv=win(X[:nv])
XT=tf.constant(X[nv:]);YT=tf.constant(Y[nv:]);n=XT.shape[0]
mu=xv.mean(0);sd=xv.std(0)+1e-3
WT=tf.constant([[4. if 6<=k<18 else 2. if 24<=k<36 else 1. for k in range(NO)]])
L=[tf.keras.layers.Dense(448,activation='relu'),tf.keras.layers.Dense(320,activation='relu'),tf.keras.layers.Dense(NO)]
m=tf.keras.Sequential([tf.keras.Input((W*NI,))]+L);steps=int(sys.argv[3]);opt=tf.keras.optimizers.Adam(tf.keras.optimizers.schedules.CosineDecay(2e-3,steps))
@tf.function(jit_compile=True)
def step():
    q=tf.random.uniform((2048,),0,n,tf.int32);f=tf.random.uniform((2048,),A,T-B,tf.int32);idx=f[:,None]+tf.range(-A,B+1)[None]
    x=tf.gather_nd(XT,tf.stack([tf.repeat(q[:,None],W,1),idx],-1));y=tf.gather_nd(YT,tf.stack([q,f],-1));x=(tf.reshape(x,(-1,W*NI))-mu)/sd
    with tf.GradientTape() as t:
        p=m(x);l=tf.reduce_mean(tf.abs(p-y)*WT)
    g=t.gradient(l,m.trainable_variables);opt.apply_gradients(zip(g,m.trainable_variables));return l
t0=time.time();s=0
while s<steps and time.time()-t0<float(sys.argv[4]):
    l=step();s+=1
    if s%4000==0: print(s,float(l),round(time.time()-t0),flush=True)
p=m.predict((xv-mu)/sd,batch_size=8192,verbose=0);e=100*np.abs(p-yv).mean(0).reshape(-1,3);print('erreur cm x y z',dict(zip([16,17,18,19,20,21,1,2,4,5,7,8,24],e.round(1).tolist())))
r=lambda a,j:np.linalg.norm(a[:,12+3*j:15+3*j]-a[:,3*j:3+3*j],axis=1);print('corr allonge',[round(float(np.corrcoef(r(p,j),r(yv,j))[0,1]),3) for j in (0,1)])
h=json.dumps({'A':A,'B':B,'mu':[round(float(v),4) for v in mu],'sd':[round(float(v),4) for v in sd],'L':[[int(l.kernel.shape[0]),int(l.kernel.shape[1])] for l in L]}).encode();o=len(h).to_bytes(4,'little')+h
for l in L: o+=l.kernel.numpy().astype('<f2').tobytes()+l.bias.numpy().astype('<f2').tobytes()
open(D+'profondeur.bin','wb').write(o);print(len(o))
