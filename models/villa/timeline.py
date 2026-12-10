# The film's clock: every shot, stage and cue. Every other villa script and the web hero (via write_web_cues) read it.
import json, os

FPS = 24
STAGES = ['plot', 'footings', 'plinth', 'gf_frame', 'gf_walls', 'ff_frame', 'plaster', 'finished']
_T = [('plot', 0, 1.0, 'morning'), ('footings', 1.0, 2.0, 'noon'), ('plinth', 2.0, 3.0, 'overcast'),
      ('gf_frame', 3.0, 4.2, 'morning'), ('gf_walls', 4.2, 5.2, 'noon'), ('ff_frame', 5.2, 6.6, 'overcast'),
      ('plaster', 6.6, 7.6, 'noon'), ('finished', 7.6, 9.0, 'golden'), ('walk', 9.0, 13.0, 'golden'),
      ('door', 13.0, 15.0, 'golden'), ('hold', 15.0, 16.0, 'golden')]
SHOTS = [{'name': n, 'start': s, 'end': e, 'plate': p} for n, s, e, p in _T]
CUES = {'door_open': 13.0, 'welcome': 15.0, 'end': 16.0}

def frames(start, end):
    """frames between two times, counted on frame boundaries so consecutive shots add up without drift"""
    return round(end * FPS) - round(start * FPS)

def pairs():
    """each stage change (a -> b) and its clip length: the length of b's shot"""
    shot = {s['name']: s for s in SHOTS}
    return [(a, b, frames(shot[b]['start'], shot[b]['end'])) for a, b in zip(STAGES, STAGES[1:])]

def crop_box(w, h, aspect):
    """the centred crop of a w×h frame at aspect (width/height): (x, y, cw, ch)"""
    cw, ch = (round(h * aspect), h) if w / h > aspect else (w, round(w / aspect))
    return (w - cw) // 2, (h - ch) // 2, cw, ch

def write_web_cues(path):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, 'w') as f: json.dump({'cues': CUES, 'fps': FPS}, f, indent=2)
