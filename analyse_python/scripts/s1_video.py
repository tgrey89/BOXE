"""in: config.video   out: frames/*.jpg (upright), audio.wav, meta.json {n,w,h,fps,duration}"""
import glob, json, os, subprocess
import cv2
from common import load, wp
c = load(); os.makedirs(wp(c, 'frames'), exist_ok=True)
for f in glob.glob(wp(c, 'frames/*.jpg')): os.remove(f)
# a phone clip may be 4K, 60-240 fps and longer than the useful part
start, dur = float(c.get('start_s', 0)), float(c.get('duration_s', 8)); cut = (['-ss', str(start)] if start else []) + ['-t', str(dur)]
side = int(c.get('max_side', 1920)); top = float(c.get('max_fps', 30))
v = json.loads(subprocess.check_output(['ffprobe', '-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=avg_frame_rate', '-of', 'json', c['video']]))['streams'][0]
a, b = map(float, v['avg_frame_rate'].split('/')); src = a/b if b else 30.
vf = [f"scale='if(gt(iw,ih),min({side},iw),-2)':'if(gt(iw,ih),-2,min({side},ih))':flags=area"] + ([f'fps={top}'] if src > top*1.1 else [])
subprocess.run(['ffmpeg', '-v', 'error', '-y', *cut, '-i', c['video'], '-an', '-vf', ','.join(vf), '-fps_mode', 'passthrough', '-q:v', '2', '-start_number', '0', wp(c, 'frames/%05d.jpg')], check=True)
p = json.loads(subprocess.check_output(['ffprobe', '-v', 'error', '-show_entries', 'format=duration:stream=codec_type', '-of', 'json', c['video']]))
if any(s['codec_type'] == 'audio' for s in p['streams']):
    subprocess.run(['ffmpeg', '-v', 'error', '-y', *cut, '-i', c['video'], '-vn', '-ac', '1', '-ar', '44100', '-c:a', 'pcm_s16le', wp(c, 'audio.wav')], check=True)
n = len(glob.glob(wp(c, 'frames/*.jpg'))); h, w = cv2.imread(wp(c, 'frames/00000.jpg')).shape[:2]
d = min(dur, float(p['format']['duration'])-start); d = n/(top if src > top*1.1 else src) if abs(n/d-min(src, top)) > .02*top else d
json.dump(dict(n=n, w=w, h=h, duration=d, fps=n / d), open(wp(c, 'meta.json'), 'w', encoding='utf-8'))
print('frames', n, w, 'x', h, round(n / d, 2), 'fps')
