"""python run.py config.json [--from STEP] [--to STEP]     steps: video pose camera body3d bag body solve coach export render montage pip coachvideo"""
import argparse, os, subprocess, sys, time
from common import load
ap = argparse.ArgumentParser(); ap.add_argument('config'); ap.add_argument('--from', dest='a', default='video'); ap.add_argument('--to', dest='b', default='coachvideo'); args = ap.parse_args()
here = os.path.dirname(os.path.abspath(__file__))
STEPS = [('video','s1_video.py'), ('pose','s2_pose.py'), ('camera','s3_camera.py'), ('body3d','s2b_body3d.py'), ('bag','s4_bag.py'), ('body','s5_body.py'),
         ('solve','s6_solve.py'), ('coach','s7_coach.py'), ('export','s8_export.py'), ('render','s9_video.js'), ('montage','s10_montage.py'),
         ('pip','s11_coach_video.js'), ('coachvideo','s11_coach_video.py')]
names = [s for s, _ in STEPS]; c = load(args.config)
for name, script in STEPS[names.index(args.a):names.index(args.b)+1]:
    t = time.time(); print(f'== {name}', flush=True)
    if name == 'body3d':                                       # own interpreter: this model needs an older torch
        py = os.environ.get('BOXE_NLF_PY', '/root/nlfenv/bin/python')
        if not os.path.exists(py): print('body3d SKIPPED (run setup.sh): poses will be much less reliable'); continue
        subprocess.run([py, os.path.join(here, script), args.config], check=True); print(f'== {name} done ({time.time()-t:.0f}s)', flush=True); continue
    cmd = ['node', os.path.join(here, script), c['workdir']] if script.endswith('.js') else [sys.executable, os.path.join(here, script), args.config]
    subprocess.run(cmd, check=True); print(f'== {name} done ({time.time()-t:.0f}s)', flush=True)
