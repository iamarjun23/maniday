# Checks the Blender guide renders. Run after villa.py:
#   D:\ComfyUI\venv\Scripts\python.exe models/villa/test_villa_outputs.py
import os, sys
import numpy as np
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from timeline import STAGES, crop_box

OUT = os.path.join(HERE, '..', 'renders', 'villa', 'stages')
W, H = 1920, 1080

def mask(path):
    return np.asarray(Image.open(path).convert('L')) > 127

def test_stage_files():
    for s in STAGES:
        for kind in ('depth', 'house_mask', 'plot_mask', 'clay'):
            p = os.path.join(OUT, f'{s}_{kind}.png')
            assert os.path.exists(p), p
            assert Image.open(p).size == (W, H), p
    for kind in ('depth', 'clay'):
        assert Image.open(os.path.join(OUT, f'street_{kind}.png')).size == (W, H)

def test_house_inside_portrait_crop():
    x, _, cw, _ = crop_box(W, H, 4 / 5)
    # the building itself must fit; footing pads and the front scaffolding may spill past the portrait crop
    for s in ('plinth', 'gf_frame', 'gf_walls', 'finished'):
        m = mask(os.path.join(OUT, f'{s}_house_mask.png'))
        cols = np.where(m.any(0))[0]
        assert cols[0] >= x and cols[-1] < x + cw, (s, cols[0], cols[-1], x, x + cw)

def test_house_grows():
    areas = [mask(os.path.join(OUT, f'{s}_house_mask.png')).mean() for s in STAGES]
    assert areas[0] == 0 and areas[-1] > .08, areas
    assert areas[STAGES.index('ff_frame')] > areas[STAGES.index('gf_walls')], areas

WALK = os.path.join(HERE, '..', 'renders', 'villa', 'walk')
WALK_FRAMES = 144                      # 9.0 s .. 15.0 s
OPEN_FRAME = 96                        # CUES['door_open'] - 9.0 s, at 24 fps

def test_walk_passes():
    for f in range(WALK_FRAMES):
        for kind in ('depth', 'doorway'):
            assert os.path.exists(os.path.join(WALK, f'{kind}_{f:04d}.png')), (kind, f)
    for f in range(0, WALK_FRAMES, 24):
        assert os.path.exists(os.path.join(WALK, f'clay_{f:04d}.png')), f
    for f in range(OPEN_FRAME, WALK_FRAMES):      # the interior, on every frame where the doorway shows it
        if mask(os.path.join(WALK, f'doorway_{f:04d}.png')).any():
            assert Image.open(os.path.join(WALK, f'interior_{f:04d}.png')).size == (W, H), f

def test_doorway_opens():
    assert not mask(os.path.join(WALK, 'doorway_0000.png')).any()
    assert not mask(os.path.join(WALK, f'doorway_{OPEN_FRAME - 1:04d}.png')).any()
    assert mask(os.path.join(WALK, f'doorway_{WALK_FRAMES - 1:04d}.png')).mean() > .05

if __name__ == '__main__':
    for n, fn in list(globals().items()):
        if n.startswith('test_'): fn()
    print('ok')
