# The walk-up and the doors: photoreal keyframes every second along the Blender camera path (photos.photo on the walk
# guides; the first one is the finished stage photo, so the cut from the street is seamless), Wan first-last-frame
# hops between them, then the real Cycles interior laid into the open doorway on every frame (doorway mask).
# Run: python models/villa/door.py [keys|hops|blend]   (default: all three)
import io, os, shutil, sys
from PIL import Image, ImageFilter
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from timeline import FPS

R = os.path.join(HERE, '..', 'renders', 'villa')
WALK, KEYS, OUT = os.path.join(R, 'walk'), os.path.join(R, 'walk_keys'), os.path.join(R, 'clips', 'walk-door')
LAST = 143
KEY_FRAMES = list(range(0, LAST, 24)) + [LAST]
HOP_PROMPT = {
    0: 'Smooth gimbal shot walking across the street toward the villa gate, golden hour.',
    24: 'Smooth gimbal shot walking up the stone path toward the villa entrance, golden hour.',
    48: 'Smooth gimbal shot climbing the wide stone steps to the arched teak double doors.',
    72: 'Smooth gimbal shot arriving at the tall arched entrance, the carved teak double doors in front, a diya glowing.',
    96: 'The tall carved teak double doors slowly swing open inward, warm golden light spills out from inside.',
    120: 'The camera gently eases forward at the threshold as warm interior light glows, doors fully open.',
}

def doorway_blend(ai, interior, doorway, feather=2):
    m = doorway.convert('L')
    if feather: m = m.filter(ImageFilter.GaussianBlur(feather))
    return Image.composite(interior.convert('RGB').resize(ai.size), ai.convert('RGB'), m.resize(ai.size))

def hops():
    return list(zip(KEY_FRAMES, KEY_FRAMES[1:]))

def keys(seed=21):
    from photos import photo
    from prompts import LOOK, LIGHT, VILLA, STREET
    os.makedirs(KEYS, exist_ok=True)
    shutil.copy(os.path.join(R, 'photo', 'finished.png'), os.path.join(KEYS, '0000.png'))
    for f in KEY_FRAMES[1:]:
        photo(os.path.join(WALK, f'clay_{f:04d}.png'), os.path.join(WALK, f'depth_{f:04d}.png'),
              LOOK.replace('from the far side of a quiet residential street', 'walking up to a villa') + LIGHT['golden']
              + ' ' + VILLA + ' ' + STREET, seed, os.path.join(KEYS, f'{f:04d}.png'), denoise=.62)

def run_hops(size=(1280, 720)):
    import comfy
    from motion import gen_length
    os.makedirs(OUT, exist_ok=True)
    for a, b in hops():
        n = b - a + 1
        g = comfy.load_workflow(comfy.VIDEO_FLF, start=comfy.upload(os.path.join(KEYS, f'{a:04d}.png')),
                                end=comfy.upload(os.path.join(KEYS, f'{b:04d}.png')),
                                prompt=HOP_PROMPT[a] + ' Real footage, no people, no text.',
                                width=size[0], height=size[1], length=gen_length(n), seed=7)
        frames = comfy.run(g, timeout=7200)[:n]
        for i, fr in enumerate(frames):
            Image.open(io.BytesIO(fr)).convert('RGB').resize((1920, 1080), Image.LANCZOS).save(os.path.join(OUT, f'{a + i:04d}.png'))
        print('HOP', a, b, flush=True)

def blend():
    for f in range(LAST + 1):
        inside = os.path.join(WALK, f'interior_{f:04d}.png')
        if not os.path.exists(inside): continue
        p = os.path.join(OUT, f'{f:04d}.png')
        doorway_blend(Image.open(p), Image.open(inside), Image.open(os.path.join(WALK, f'doorway_{f:04d}.png'))).save(p)
    print('BLEND done', flush=True)

if __name__ == '__main__':
    step = sys.argv[1] if len(sys.argv) > 1 else 'all'
    if step in ('keys', 'all'): keys()
    if step in ('hops', 'all'): run_hops()
    if step in ('blend', 'all'): blend()
