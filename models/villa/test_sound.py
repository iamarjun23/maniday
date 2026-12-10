# Run: D:\ComfyUI\venv\Scripts\python.exe models/villa/test_sound.py
import os, sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from sound import CUES_SFX, SR, mix
from timeline import CUES

def test_mix_places_cues():
    one = np.ones((SR, 2), np.float32) * .5                    # 1 s of a constant signal
    out = mix([(.5, one, -6.0), (13.0, one, 0.0)], music=None, length=16.0)
    assert out.shape == (16 * SR, 2)
    assert abs(out[int(.25 * SR)]).max() == 0                   # silence before the first cue
    assert abs(out[int(1.0 * SR), 0] - .5 * 10 ** (-6 / 20)) < 1e-3   # -6 dB
    assert out[int(13.5 * SR), 0] > .4

def test_mix_limits_peaks():
    loud = np.ones((SR, 2), np.float32)
    out = mix([(0, loud, 0.0), (0, loud, 0.0)], music=None, length=2.0)
    assert abs(out).max() <= 10 ** (-1 / 20) + 1e-6             # peak <= -1 dBFS

def test_cues_fit_the_film():
    for c in CUES_SFX:
        assert 0 <= c['at'] and c['at'] + c['dur'] <= CUES['end'], c
    latch = [c for c in CUES_SFX if c['name'] == 'door_latch']
    assert latch and abs(latch[0]['at'] - CUES['door_open']) < .05

if __name__ == '__main__':
    test_mix_places_cues(); test_mix_limits_peaks(); test_cues_fit_the_film(); print('ok')
