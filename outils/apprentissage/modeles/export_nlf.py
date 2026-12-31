"""NLF-S (torchscript) -> small ONNX for the browser. usage: python export_nlf.py nlf_s.torchscript out.onnx
input  image[1,3,256,256] RGB 0..1 ;  output p[1,N,6] = x,y in crop pixels, X,Y,Z in metres (crop camera, relative), uncertainty"""
import sys, torch, torchvision, onnx, numpy as np
from onnx import numpy_helper, helper, TensorProto
m = torch.jit.load(sys.argv[1], map_location='cpu').eval().float(); cm = m.crop_model; h = cm.heatmap_head
sm = m.body_models.smpl
EXTRA = [332, 583, 4071, 3216, 3226, 3387, 6617, 6624, 6787]      # SMPL vertices: nose, ears L R, big toe, small toe, heel (L then R)
C = m.cano_all['smpl'][-24:]; J = sm.J_template                     # canonical space: arms out, legs spread
def move(v, joint, parent):
    """template vertex -> canonical space, carried rigidly by the bone parent-joint (rotation in the frontal plane)"""
    a = lambda q: torch.atan2(q[1], q[0]); r = a(C[joint]-C[parent])-a(J[joint]-J[parent]); c_, s_ = torch.cos(r), torch.sin(r); d = v-J[joint]
    return C[joint]+torch.stack([c_*d[0]-s_*d[1], s_*d[0]+c_*d[1], d[2]])
T = sm.v_template; cano = torch.cat([C, torch.stack([T[i]-J[15]+C[15] for i in EXTRA[:3]]+[move(T[i], 7, 4) for i in EXTRA[3:6]]+[move(T[i], 8, 5) for i in EXTRA[6:]])])
with torch.no_grad(): W = h.get_weights_for_canonical_points(cano)
w = W['w_tensor'].float(); b = W['b_tensor'].float(); N = len(cano); print(w.shape, b.shape)
class Net(torch.nn.Module):
    def __init__(s):
        super().__init__(); s.cm = cm; s.c = torch.nn.Conv2d(w.shape[2], N*10, 1); s.c.weight.data = w.flatten(0, 1)[..., None, None]; s.c.bias.data = b.reshape(-1)
        s.register_buffer('g', torch.linspace(0, 1, 8)); s.register_buffer('d', torch.linspace(0, 1, 8))
    def forward(s, x):
        q = s.c(s.cm.get_features(x)).reshape(1, N, 10, 64)
        un, mx, vol = q[:,:,0], torch.softmax(q[:,:,1], -1).reshape(1,N,8,8), torch.softmax(q[:,:,2:].reshape(1,N,512), -1).reshape(1,N,8,8,8)
        X = (mx.sum(2)*s.g).sum(-1); Y = (mx.sum(3)*s.g).sum(-1)
        x2 = (vol.sum((2,3))*s.g).sum(-1); y2 = (vol.sum((2,4))*s.g).sum(-1); z = (vol.sum((3,4))*s.d).sum(-1)
        u = torch.nn.functional.softplus((un*vol.sum(2).reshape(1,N,64)).sum(-1)) + .001
        im = lambda c: c*224+16
        return torch.stack([im(x2), im(y2), im(X)*2.2/256, im(Y)*2.2/256, z*2.2, u], -1)
net = Net().eval(); x = torch.rand(1,3,256,256)
with torch.no_grad():
    y = net(x); f = cm.get_features(x); r = h.decode_features_multi_same_weights(f, {k: v.float() for k, v in W.items()}, torch.tensor([False]))
    print('identical to the original:', (y[...,:2]-r[0]).abs().max().item(), (y[...,2:5]-r[1]).abs().max().item(), (y[...,5]-r[2]).abs().max().item())
ts = torch.jit.trace(net, x, check_trace=False); ts = torch.jit.freeze(ts)
torch.onnx.export(ts, x, sys.argv[2], input_names=['image'], output_names=['p'], opset_version=17, dynamo=False)
g = onnx.load(sys.argv[2]); new = []; nodes = []
for t in g.graph.initializer:                                      # weights stored in half precision, widened when loaded
    a = numpy_helper.to_array(t)
    if a.dtype == np.float32 and a.size > 64:
        new.append(numpy_helper.from_array(a.astype(np.float16), t.name+'_h')); nodes.append(helper.make_node('Cast', [t.name+'_h'], [t.name], to=TensorProto.FLOAT))
    else: new.append(t)
for k in list(g.graph.node):
    if k.op_type == 'Constant' and k.attribute[0].HasField('t') and k.attribute[0].t.data_type == 1 and len(k.attribute[0].t.raw_data) > 256:
        a = numpy_helper.to_array(k.attribute[0].t); o_ = k.output[0]; g.graph.node.remove(k)
        new.append(numpy_helper.from_array(a.astype(np.float16), o_+'_h')); nodes.append(helper.make_node('Cast', [o_+'_h'], [o_], to=TensorProto.FLOAT))
del g.graph.initializer[:]; g.graph.initializer.extend(new); old = list(g.graph.node); del g.graph.node[:]; g.graph.node.extend(nodes+old); onnx.save(g, sys.argv[2])
import onnxruntime as ort, os
s = ort.InferenceSession(sys.argv[2]); print('onnx vs torch', np.abs(s.run(None, {'image': x.numpy()})[0]-y.numpy()).max((0,1)), os.path.getsize(sys.argv[2])/1e6, 'MB', sorted({n.op_type for n in g.graph.node}))
