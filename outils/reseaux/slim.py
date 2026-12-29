"""usage: python slim.py in.onnx out.onnx  -> weights in 8 bits, one scale per output channel, computed in 32 bits (constants folded at load: same speed, half the download)"""
import sys,numpy as np,onnx
from onnx import numpy_helper as H,helper as h,TensorProto as T
g=onnx.load(sys.argv[1]);G=g.graph;I={i.name:i for i in G.initializer};new=[]
for n in list(G.node):
    if n.op_type!='Cast' or n.input[0] not in I: continue
    t=I[n.input[0]];a=H.to_array(t).astype(np.float32)
    if a.ndim<3 or a.size<4096: continue
    s=np.maximum(np.abs(a).reshape(len(a),-1).max(1),1e-8)/127;s=s.reshape((-1,)+(1,)*(a.ndim-1)).astype(np.float32);b=n.input[0]
    G.initializer.remove(t);G.initializer.extend([H.from_array(np.round(a/s).astype(np.int8),b+'q'),H.from_array(s,b+'s')])
    new+=[h.make_node('Cast',[b+'q'],[b+'f'],to=T.FLOAT),h.make_node('Mul',[b+'f',b+'s'],[n.output[0]])];G.node.remove(n)
for n in reversed(new): G.node.insert(0,n)
onnx.checker.check_model(g);onnx.save(g,sys.argv[2])
