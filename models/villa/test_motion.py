# Run: D:\ComfyUI\venv\Scripts\python.exe models/villa/test_motion.py
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from motion import clip_prompt, SUFFIX, gen_length
from timeline import pairs

KEY = {'footings': 'pit', 'plinth': 'plinth', 'gf_frame': 'column', 'gf_walls': 'brick', 'ff_frame': 'scaffold',
       'plaster': 'plaster', 'finished': 'villa'}

def test_clip_prompts():
    for a, b, _ in pairs():
        p = clip_prompt(a, b)
        assert KEY[b] in p.lower(), (b, p)
        assert p.endswith(SUFFIX), p

def test_gen_length():
    # Wan wants 4k+1 frames, at least the clip's length
    for n in (24, 29, 33, 34):
        L = gen_length(n)
        assert L >= n and (L - 1) % 4 == 0 and L - n < 4, (n, L)

if __name__ == '__main__':
    test_clip_prompts(); test_gen_length(); print('ok')
