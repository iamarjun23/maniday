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

if __name__ == '__main__':
    for n, fn in list(globals().items()):
        if n.startswith('test_'): fn()
    print('ok')
