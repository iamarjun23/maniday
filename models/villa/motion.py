# The build in motion: one first-last-frame clip (Wan 2.2) between each pair of consecutive stage photos, exactly as
# long as the shot it lands in (timeline.pairs). Frames are kept as PNGs; cut.py joins and encodes.
# Run: python models/villa/motion.py [a b] [--size 1280x720]
import io, os, sys
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import comfy
from timeline import pairs

R = os.path.join(HERE, '..', 'renders', 'villa')
SUFFIX = 'static locked-off camera on a tripod, construction timelapse, no people, no text.'
CHANGE = {
    'footings': 'footing pits are dug into the red earth and small concrete pads with rusty steel bars appear',
    'plinth':   'the pits are filled and a grey concrete plinth is cast with rusty column bars standing up',
    'gf_frame': 'grey concrete columns rise and a concrete slab is cast on steel props',
    'gf_walls': 'red brick walls are laid course by course between the columns, the props come out',
    'ff_frame': 'the first floor rises in concrete and brick and casuarina pole scaffolding goes up across the front',
    'plaster':  'grey cement plaster spreads over all the brick walls behind the scaffolding',
    'finished': 'the scaffolding comes down and the white modern villa is finished with teak louvres, glass and garden',
}

def clip_prompt(a, b):
    return f'Construction timelapse of one house plot on an Indian street: {CHANGE[b]}. Sunlight and shadows shift between days, {SUFFIX}'

def gen_length(n):
    """Wan generates 4k+1 frames: the smallest such count that covers n"""
    return n + (-(n - 1)) % 4

def clip(a, b, n, size=(1280, 720), seed=7):
    out = os.path.join(R, 'clips', f'{a}-{b}'); os.makedirs(out, exist_ok=True)
    g = comfy.load_workflow(comfy.VIDEO_FLF, start=comfy.upload(os.path.join(R, 'photo', f'{a}.png')),
                            end=comfy.upload(os.path.join(R, 'photo', f'{b}.png')), prompt=clip_prompt(a, b),
                            width=size[0], height=size[1], length=gen_length(n), seed=seed)
    frames = comfy.run(g, timeout=7200)[:n]
    for i, f in enumerate(frames):
        Image.open(io.BytesIO(f)).convert('RGB').resize((1920, 1080), Image.LANCZOS).save(os.path.join(out, f'{i:04d}.png'))
    print('CLIP', a, b, len(frames), flush=True)

if __name__ == '__main__':
    args = [x for i, x in enumerate(sys.argv[1:], 1) if not x.startswith('--') and not sys.argv[i - 1].startswith('--')]
    size = tuple(map(int, sys.argv[sys.argv.index('--size') + 1].split('x'))) if '--size' in sys.argv else (1280, 720)
    for a, b, n in pairs():
        if not args or (a, b) == tuple(args): clip(a, b, n, size)
