"""in: frames, render/, punches.json, audio.wav   out: out/boxe_annotee.mp4 (real speed then quarter speed)"""
import json, os, subprocess
import cv2, numpy as np
from common import load, wp, meta, frames
c = load(); m = meta(c); F = frames(c); H = np.load(wp(c, 'camera.npz'))['H']; fps = m['fps']; T = m['n']
punches = json.load(open(wp(c, 'punches.json'), encoding='utf-8'))
w = 540; h = int(round(w*m['h']/m['w']/2))*2
def frame(n, slow):
    a = cv2.warpPerspective(cv2.imread(F[n]), np.linalg.inv(H[n]), (m['w'], m['h']), borderMode=cv2.BORDER_REPLICATE)
    im = np.hstack([cv2.resize(a, (w,h), interpolation=cv2.INTER_AREA), cv2.resize(cv2.imread(wp(c, f'render/{n:05d}.jpg')), (w,h))])
    im[h-60:] = 255
    txt = lambda s, x, y: cv2.putText(im, s, (x,y), 0, .6, (0,0,0), 1, cv2.LINE_AA)
    X = lambda i: int(280 + i/max(T-1,1)*(2*w-300))
    txt(f't = {n/fps:4.2f} s' + ('   ralenti x0,25' if slow else ''), 14, h-36); txt('Video', 14, 28); txt('Reconstruction 3D', w+14, 28)
    for p in punches:
        cv2.line(im, (X(p['frame']), h-52), (X(p['frame']), h-8), (150,150,150), 1)
        if 0 <= n/fps-p['t'] < .18 and p['hand']: txt('IMPACT ' + ('gauche' if p['hand'] == 'L' else 'droite') + ('' if p['sure'] else ' (probable)'), 14, h-10)
    cv2.line(im, (X(n), h-52), (X(n), h-8), (0,0,0), 2)
    return im
def enc(name, gen, audio):
    a = ['-i', audio] if audio else ['-f', 'lavfi', '-i', 'anullsrc=r=44100:cl=stereo']
    p = subprocess.Popen(['ffmpeg','-v','error','-y','-f','rawvideo','-pix_fmt','bgr24','-s',f'{2*w}x{h}','-r',str(fps),'-i','-'] + a +
        ['-map','0:v','-map','1:a','-c:v','libx264','-crf','22','-pix_fmt','yuv420p','-c:a','aac','-ac','2','-shortest',name], stdin=subprocess.PIPE)
    for im in gen: p.stdin.write(im.tobytes())
    p.stdin.close(); p.wait()
au = wp(c, 'audio.wav') if os.path.exists(wp(c, 'audio.wav')) else None
enc(wp(c, 'q1.mp4'), (frame(n, False) for n in range(T)), au)
enc(wp(c, 'q2.mp4'), (frame(n, True) for n in range(T) for _ in range(4)), None)
open(wp(c, 'list.txt'), 'w', encoding='utf-8').write('file q1.mp4\nfile q2.mp4\n')
subprocess.run(['ffmpeg','-v','error','-y','-f','concat','-i',wp(c, 'list.txt'),'-c','copy',wp(c, 'out/boxe_annotee.mp4')], check=True)
print('video ok')
