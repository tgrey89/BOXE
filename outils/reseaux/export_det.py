"""usage: python export_det.py out.onnx   -> small open-vocabulary detector (YOLOE v8s, Ultralytics, AGPL-3.0) reduced to two names: punching bag, punching ball.
in: image[1,3,640,640] RGB 0..1, letterboxed   out: det[1,4+2+32,8400] (cx,cy,w,h px, scores, mask coefficients), proto[1,32,160,160]. Weights stored in 16 bits, computed in 32.
Needs: pip install ultralytics onnx onnxruntime git+https://github.com/ultralytics/CLIP.git ; downloads the weights and the text encoder (570 MB) once."""
import sys, os, numpy as np, onnx
from onnx import numpy_helper, helper, TensorProto
from ultralytics import YOLOE
N = ['punching bag', 'punching ball']
m = YOLOE('yoloe-v8s-seg.pt'); m.set_classes(N, m.get_text_pe(N))
p = m.export(format='onnx', imgsz=640, simplify=True, opset=17); g = onnx.load(p); G = g.graph; nodes = []
for i, t in enumerate(list(G.initializer)):
    a = numpy_helper.to_array(t)
    if a.dtype != np.float32 or a.size < 256: continue
    G.initializer.remove(t); G.initializer.append(numpy_helper.from_array(a.astype(np.float16), t.name+'_16')); nodes.append(helper.make_node('Cast', [t.name+'_16'], [t.name], to=TensorProto.FLOAT))
for n in reversed(nodes): G.node.insert(0, n)
onnx.checker.check_model(g); onnx.save(g, sys.argv[1]); print(os.path.getsize(sys.argv[1]), [i.name for i in G.input], [(o.name, [d.dim_value for d in o.type.tensor_type.shape.dim]) for o in G.output])
