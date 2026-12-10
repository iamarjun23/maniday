# The cut: every frame of the film in order (timeline), graded like one camera (warm, grain, vignette, a small exposure
# jump at each "day"), with the sound mix, encoded with PyAV to the web hero's videos, posters and cue file.
# Run: python models/villa/cut.py [--preview]   (--preview: half size, to check the cut quickly)
import math, os, random, sys
import numpy as np
from PIL import Image, ImageFilter
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from timeline import FPS, CUES, SHOTS, pairs, crop_box, frames, write_web_cues

R = os.path.join(HERE, '..', 'renders', 'villa')
SITE = os.path.join(HERE, '..', '..')
PUB = os.path.join(SITE, 'public', 'video')
TARGET_MB, AUDIO_KBPS = 4.6, 128

def bitrate_kbps(target_mb, seconds, audio_kbps):
    return math.floor(target_mb * 8192 / seconds) - audio_kbps

def timeline_frames():
    """the PNG for each of the film's frames, in order"""
    shot = {s['name']: s for s in SHOTS}
    seq = [os.path.join(R, 'photo', 'plot.png')] * frames(0, shot['plot']['end'])
    for a, b, n in pairs():
        seq += [os.path.join(R, 'clips', f'{a}-{b}', f'{i:04d}.png') for i in range(n)]
    n = frames(shot['walk']['start'], shot['door']['end'])
    walk = [os.path.join(R, 'clips', 'walk-door', f'{i:04d}.png') for i in range(n)]
    return seq + walk + [walk[-1]] * frames(shot['hold']['start'], shot['hold']['end'])

_VIG = {}
def grade(im, frame, seed=0):
    """one camera's look: a touch warm, soft vignette, fine grain, and a small exposure step per shot (timelapse days)"""
    a = np.asarray(im.convert('RGB')).astype(np.float32) / 255
    h, w = a.shape[:2]
    if (w, h) not in _VIG:
        y, x = np.mgrid[0:h, 0:w]; r = np.hypot((x - w / 2) / (w / 2), (y - h / 2) / (h / 2)) / math.sqrt(2)
        _VIG[(w, h)] = (1 - .28 * r ** 2.2)[..., None].astype(np.float32)
    t = frame / FPS
    day = next((i for i, s in enumerate(SHOTS) if s['start'] <= t < s['end']), len(SHOTS) - 1)
    ex = 1 + (random.Random(day * 31 + seed).random() - .5) * (.06 if t < CUES['door_open'] - 4 else 0)
    a = a * ex * np.array([1.03, 1.0, .96], np.float32) * _VIG[(w, h)]
    rng = np.random.default_rng(frame * 7 + seed)
    a = a + rng.normal(0, .012, a.shape[:2])[..., None].astype(np.float32)
    return Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8))

def encode(images, audio_wav, out, size, crop=None, kbps=None):
    import av
    os.makedirs(os.path.dirname(out), exist_ok=True)
    with av.open(out, 'w', options={'movflags': '+faststart'}) as c:
        v = c.add_stream('libx264', rate=FPS); v.width, v.height = size; v.pix_fmt = 'yuv420p'
        v.bit_rate = (kbps or bitrate_kbps(TARGET_MB, CUES['end'], AUDIO_KBPS)) * 1000
        v.options = {'preset': 'slow', 'profile': 'high', 'maxrate': str(v.bit_rate * 2), 'bufsize': str(v.bit_rate * 4)}
        a = c.add_stream('aac', rate=48000); a.bit_rate = AUDIO_KBPS * 1000; a.layout = 'stereo'
        for im in images:
            if crop: im = im.crop((crop[0], crop[1], crop[0] + crop[2], crop[1] + crop[3]))
            for p in v.encode(av.VideoFrame.from_image(im.resize(size, Image.LANCZOS))): c.mux(p)
        for p in v.encode(): c.mux(p)
        with av.open(audio_wav) as src:
            rs = av.AudioResampler(format='fltp', layout='stereo', rate=48000)
            for fr in src.decode(audio=0):
                for f in rs.resample(fr):
                    for p in a.encode(f): c.mux(p)
        for p in a.encode(): c.mux(p)
    mb = os.path.getsize(out) / 2 ** 20
    print(f'VIDEO {out} {mb:.2f} MB', flush=True)
    return mb

def main(preview=False):
    seq = timeline_frames()
    graded = [grade(Image.open(p), i) for i, p in enumerate(seq)]
    audio = os.path.join(R, 'audio', 'mix.wav')
    wide, tall = ((960, 540), (432, 540)) if preview else ((1920, 1080), (864, 1080))
    x, y, cw, ch = crop_box(1920, 1080, 4 / 5)
    suffix = '-preview' if preview else ''
    for name, size, crop in (('hero-villa', wide, None), ('hero-villa-portrait', tall, (x, y, cw, ch))):
        kbps = None
        for _ in range(3):           # re-encode lower if a version comes out over 5 MB
            mb = encode(graded, audio, os.path.join(PUB if not preview else os.path.join(R, 'preview'), f'{name}{suffix}.mp4'), size, crop, kbps)
            if mb <= 5: break
            kbps = int(bitrate_kbps(TARGET_MB, CUES['end'], AUDIO_KBPS) * 4.6 / mb)
        if preview: continue
        for tag, im in (('poster', graded[0]), ('end', graded[-1])):
            im2 = im.crop((x, y, x + cw, y + ch)) if crop else im
            im2.resize(size, Image.LANCZOS).save(os.path.join(PUB, f'{name.replace("hero-villa", "hero-villa-" + tag)}.webp'), quality=82)
    if not preview: write_web_cues(os.path.join(SITE, 'src', 'data', 'hero-film.json'))

if __name__ == '__main__':
    main('--preview' in sys.argv)
