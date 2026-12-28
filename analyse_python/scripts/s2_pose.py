"""in: frames   out: pose.npz {k[T,4,17,3] repeated detections, mp2d[T,33,3], masks(packed)}"""
import os, zipfile, glob, subprocess, sys
import cv2, numpy as np
from ai_edge_litert.interpreter import Interpreter
from common import load, wp, frames, meta
c = load(); m = meta(c); F = frames(c); W, H = m['w'], m['h']
models = os.environ.get('BOXE_MODELS', os.path.expanduser('~/.cache/boxe3d')); os.makedirs(models, exist_ok=True)
tfl = os.path.join(models, 'pose_landmark_full.tflite')
if not os.path.exists(tfl):
    subprocess.run([sys.executable, '-m', 'pip', 'download', '--no-deps', '-d', models, 'mediapipe==0.10.14', '--only-binary=:all:'], check=True)
    with zipfile.ZipFile(glob.glob(os.path.join(models, 'mediapipe*.whl'))[0]) as z:
        open(tfl, 'wb').write(z.read('mediapipe/modules/pose_landmark/pose_landmark_full.tflite'))
fast = c.get('mode', 'fast') == 'fast'                     # fast: small models, two passes on a crop that follows the athlete
from ultralytics import YOLO
def net(name):
    q = os.path.join(models, name); return YOLO(q if os.path.exists(q) else name)
pose, seg = (net('yolo11s-pose.pt'), net('yolo11s-seg.pt')) if fast else (net('yolo11x-pose.pt'), net('yolo11x-seg.pt'))
it = Interpreter(tfl, num_threads=os.cpu_count() or 2); it.allocate_tensors()
inp = it.get_input_details()[0]; outs = it.get_output_details()
FLIP = [0,2,1,4,3,6,5,8,7,10,9,12,11,14,13,16,15]

def biggest(r):
    b = r.boxes.xyxy.cpu().numpy()
    return int(np.argmax((b[:,2]-b[:,0]) * (b[:,3]-b[:,1]) * r.boxes.conf.cpu().numpy())), b

K, M2, MK = [], [], []
for n, fn in enumerate(F):
    im = cv2.imread(fn)
    if fast and K:                                         # crop from the previous frame
        prev = K[-1][0]; q = prev[prev[:,2] > .3, :2]; hx, hy = np.ptp(q, 0); x0b, y0b = q.min(0)-.12*hy; x1b, y1b = q.max(0)+.12*hy; k0 = None
    else:
        r = pose(im, imgsz=960 if fast else 1280, verbose=False)[0]
        if len(r.boxes) == 0: raise SystemExit(f'personne introuvable sur l\'image {n}')
        i, boxes = biggest(r); k0 = r.keypoints.data[i].cpu().numpy(); x0b, y0b, x1b, y1b = boxes[i]
    # second opinions on a crop around the athlete: two scales and a mirrored view
    side = 1.25 * (y1b - y0b); cw, ch = int(min(W, side * .67)), int(min(H, side))
    x0 = int(np.clip((x0b+x1b)/2 - cw/2, 0, W-cw)); y0 = int(np.clip((y0b+y1b)/2 - ch/2, 0, H-ch))
    crop = im[y0:y0+ch, x0:x0+cw]; res = [] if k0 is None else [k0]
    for img, flip, sz in ((crop, False, 640), (crop[:, ::-1].copy(), True, 640)) if fast else ((crop, False, 960), (crop[:, ::-1].copy(), True, 960), (crop, False, 640)):
        r = pose(img, imgsz=sz, verbose=False)[0]
        if len(r.boxes) == 0: continue
        k = r.keypoints.data[biggest(r)[0]].cpu().numpy().copy()
        if flip: k[:,0] = cw - 1 - k[:,0]; k = k[FLIP]
        k[:,0] += x0; k[:,1] += y0; res.append(k)
    if not res: res = [K[-1][0]*[1,1,.3]]                    # lost for one frame
    k0 = res[0]; q = len(res)
    while len(res) < 4: res.append(res[len(res) % q])
    K.append(res[:4])
    # MediaPipe landmarks: feet
    hip = (k0[11,:2] + k0[12,:2]) / 2
    s = 2.4 * np.abs(k0[k0[:,2] > .3, :2] - hip).max()
    A = np.float32([[256/s, 0, 128-hip[0]*256/s], [0, 256/s, 128-hip[1]*256/s]])
    t = cv2.cvtColor(cv2.warpAffine(im, A, (256, 256)), cv2.COLOR_BGR2RGB).astype(np.float32) / 255
    it.set_tensor(inp['index'], t[None]); it.invoke()
    o = {tuple(d['shape']): it.get_tensor(d['index']) for d in outs}
    l = o[(1,195)].reshape(39,5)[:33]
    M2.append(np.c_[(l[:,:2] - A[:,2]) / (256/s), 1/(1+np.exp(-l[:,3]))])
    r = seg(crop if fast else im, imgsz=640 if fast else 960, classes=[0], verbose=False, retina_masks=True)[0]
    full = np.zeros((H, W), bool)
    if r.masks is not None:
        a = r.masks.data.cpu().numpy(); j = int(np.argmax(a.sum((1,2)) * r.boxes.conf.cpu().numpy())); a = a[j] > .5
        if fast: full[y0:y0+ch, x0:x0+cw] = a
        else: full = a
    MK.append(np.packbits(full))
    if n % 20 == 0: print('pose', n, '/', len(F), flush=True)
np.savez_compressed(wp(c, 'pose.npz'), k=np.array(K), mp2d=np.array(M2), masks=np.array(MK))
print('pose ok', len(F))
