"""python reseau.py entree.onnx profondeur.bin site : le reseau de points BlazePose (converti par tf2onnx) et le reseau de profondeur -> site/model/{l,z}<i>.wasm, avec les tailles a mettre dans lib/reseau/model.js
Les poids sont gardes en 16 bits et elargis au chargement ; les deux sorties inutiles (silhouette, cartes) sont retirees."""
import sys,onnx,numpy as np,onnxruntime as rt
from onnx import numpy_helper as nh,helper,TensorProto
src,z,site=sys.argv[1:];o=rt.SessionOptions();o.graph_optimization_level=rt.GraphOptimizationLevel.ORT_ENABLE_BASIC;K=['Identity','Identity_1','Identity_4']
m=onnx.load(src);g=m.graph;keep=[x for x in g.output if x.name in K];del g.output[:];g.output.extend(keep)
by={n_:n for n in g.node for n_ in n.output};need=set();todo=list(K)
while todo:
    x=todo.pop();n=by.get(x)
    if n is None or id(n) in need: continue
    need.add(id(n));todo+=list(n.input)
N=[n for n in g.node if id(n) in need];used={x for n in N for x in n.input};del g.node[:]
new,cast=[],[]
for t in g.initializer:
    if t.name not in used: continue
    a=nh.to_array(t)
    if a.dtype==np.float32 and a.size>64: new.append(nh.from_array(a.astype(np.float16),t.name+'_h'));cast.append(helper.make_node('Cast',[t.name+'_h'],[t.name],to=TensorProto.FLOAT))
    else: new.append(t)
del g.initializer[:];g.initializer.extend(new);g.node.extend(cast+N);del g.value_info[:];b=m.SerializeToString()
x=np.random.default_rng(1).random((1,256,256,3),dtype=np.float32);A=rt.InferenceSession(src).run(K,{'input_1':x});B=rt.InferenceSession(b).run(K,{'input_1':x});print('ecart',[float(np.abs(p-q).max()) for p,q in zip(A,B)])
S={}
for k,d in (('l',b),('z',open(z,'rb').read())):
    S[k]=[]
    for i in range(0,len(d),4<<20): q=d[i:i+(4<<20)];open(f'{site}/model/{k}{i//(4<<20)}.wasm','wb').write(q);S[k].append(len(q))
print(S)
