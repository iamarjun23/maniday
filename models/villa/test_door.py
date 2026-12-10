# Run: D:\ComfyUI\venv\Scripts\python.exe models/villa/test_door.py
import os, sys
import numpy as np
from PIL import Image
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from door import doorway_blend, hops

def test_doorway_blend():
    ai = Image.new('RGB', (40, 20), (10, 20, 30)); inside = Image.new('RGB', (40, 20), (200, 150, 100))
    full = Image.new('L', (40, 20), 255); empty = Image.new('L', (40, 20), 0)
    assert np.array_equal(np.asarray(doorway_blend(ai, inside, full, feather=0)), np.asarray(inside))
    assert np.array_equal(np.asarray(doorway_blend(ai, inside, empty, feather=0)), np.asarray(ai))
    assert doorway_blend(ai, inside, full).size == (40, 20)

def test_hops_cover_the_walk():
    h = hops()
    assert h[0][0] == 0 and h[-1][1] == 143
    assert all(b == c for (_, b), (c, _) in zip(h, h[1:]))          # each hop starts where the last ended

if __name__ == '__main__':
    test_doorway_blend(); test_hops_cover_the_walk(); print('ok')
