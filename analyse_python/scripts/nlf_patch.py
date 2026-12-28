"""usage: python nlf_patch.py nlf_l_multi_0.3.2.torchscript l32.pt    -- same weights, float32 casts so that the model runs on a CPU"""
import sys, zipfile
a = zipfile.ZipFile(sys.argv[1]); b = zipfile.ZipFile(sys.argv[2], 'w', zipfile.ZIP_STORED)
SUB = {'multiperson_model.py': [('torch.to(im, 5)', 'torch.to(im, 6)')],
       'nlf/pt/models/nlf_model.py': [('torch.conv2d(features, w_tensor0, b_tensor0)', 'torch.conv2d(features, torch.to(w_tensor0, 6), torch.to(b_tensor0, 6))')]}
for i in a.infolist():
    d = a.read(i)
    for end, subs in SUB.items():
        if i.filename.endswith(end):
            s = d.decode()
            for x, y in subs: assert x in s, x; s = s.replace(x, y)
            d = s.encode()
    b.writestr(i.filename, d)
b.close()
