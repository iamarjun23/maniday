# Run: D:\ComfyUI\venv\Scripts\python.exe models/villa/test_cut.py
import os, sys
import numpy as np
from PIL import Image
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from cut import bitrate_kbps, grade, timeline_frames
from timeline import FPS, CUES

def test_bitrate():
    assert bitrate_kbps(4.6, 16, 128) == 2227          # floor(4.6*8192/16) - 128

def test_timeline_frames_cover_the_film():
    seq = timeline_frames()
    assert len(seq) == round(CUES['end'] * FPS)        # 384 frames, every one filled
    assert all(os.path.basename(p).endswith('.png') for p in seq)

def test_grade_keeps_size_and_warms():
    im = Image.new('RGB', (64, 36), (128, 128, 128))
    g = np.asarray(grade(im, frame=0, seed=1)).astype(int)
    assert g.shape == (36, 64, 3)
    assert g[18, 32, 0] >= g[18, 32, 2]                 # warmer: red >= blue at the centre
    assert g[0, 0].mean() < g[18, 32].mean()            # vignette darkens the corner

if __name__ == '__main__':
    test_bitrate(); test_grade_keeps_size_and_warms(); test_timeline_frames_cover_the_film(); print('ok')
