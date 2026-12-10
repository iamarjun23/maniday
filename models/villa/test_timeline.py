# Run: D:\ComfyUI\venv\Scripts\python.exe models/villa/test_timeline.py
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from timeline import SHOTS, CUES, frames, pairs, crop_box

def test_shots_contiguous():
    assert SHOTS[0]['start'] == 0
    for a, b in zip(SHOTS, SHOTS[1:]): assert b['start'] == a['end'], (a, b)
    assert SHOTS[-1]['end'] == 16.0

def test_pairs():
    p = pairs()
    assert len(p) == 7
    assert p[0][:2] == ('plot', 'footings')
    assert sum(n for _, _, n in p) == frames(1.0, 9.0) == 192

def test_crop_box():
    assert crop_box(1920, 1080, 4 / 5) == (528, 0, 864, 1080)

def test_cues():
    assert CUES['welcome'] > CUES['door_open']
    shot = {s['name']: s for s in SHOTS}
    assert shot['door']['start'] <= CUES['door_open'] < shot['door']['end']
    assert shot['hold']['start'] <= CUES['welcome'] < shot['hold']['end']

if __name__ == '__main__':
    for name, fn in list(globals().items()):
        if name.startswith('test_'): fn()
    print('ok')
