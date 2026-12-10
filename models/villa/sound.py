# The film's sound: real recorded effects (CC0 files in models/villa/sfx/<name>.wav|mp3|ogg|flac) placed on the
# timeline, a music bed from ACE-Step 1.5 (local ComfyUI) that rises as the doors open, mixed in numpy, limited to
# -1 dBFS. Run: python models/villa/sound.py [--music-only | --mix-only]
import glob, os, sys
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from timeline import CUES

SR = 48000
SFX = os.path.join(HERE, 'sfx')
OUT = os.path.join(HERE, '..', 'renders', 'villa', 'audio')
D = CUES['door_open']
CUES_SFX = [
    {'name': 'birds_street', 'at': 0.0,   'dur': 9.0, 'gain_db': -14},   # morning birds, distant traffic
    {'name': 'digging',      'at': 1.0,   'dur': 2.0, 'gain_db': -16},
    {'name': 'mixer',        'at': 2.8,   'dur': 2.4, 'gain_db': -15},   # concrete mixer for the pour
    {'name': 'trowel',       'at': 4.2,   'dur': 2.4, 'gain_db': -13},   # bricklaying taps
    {'name': 'hammer',       'at': 5.4,   'dur': 1.6, 'gain_db': -17},   # scaffolding goes up
    {'name': 'evening',      'at': 7.6,   'dur': 8.4, 'gain_db': -16},   # quiet evening ambience, crickets
    {'name': 'footsteps',    'at': 9.6,   'dur': 3.3, 'gain_db': -12},   # footsteps on stone, up the steps
    {'name': 'door_latch',   'at': D,     'dur': .8,  'gain_db': -8},
    {'name': 'door_swing',   'at': D + .2, 'dur': 1.8, 'gain_db': -11},  # heavy teak doors swing in
]
MUSIC = ('warm cinematic ambient, soft sustained strings, gentle bansuri flute and a light veena motif, slow, hopeful, '
         'starts very quiet and swells gently at the end, instrumental, no vocals')

def mix(cues, music, length, sr=SR):
    """cues: [(at_seconds, stereo float32 array, gain_db)]; music: stereo array or None. Peak-limited to -1 dBFS."""
    out = np.zeros((int(round(length * sr)), 2), np.float32)
    if music is not None:
        n = min(len(music), len(out)); out[:n] += music[:n]
    for at, sig, g in cues:
        i = int(round(at * sr)); n = max(0, min(len(sig), len(out) - i))
        out[i:i + n] += sig[:n] * 10 ** (g / 20)
    peak, ceil = np.abs(out).max(), 10 ** (-1 / 20)
    return out * (ceil / peak) if peak > ceil else out

def load(path, sr=SR):
    """any audio file -> stereo float32 at sr (PyAV)"""
    import av
    with av.open(path) as c:
        rs = av.AudioResampler(format='fltp', layout='stereo', rate=sr)
        chunks = [f.to_ndarray() for fr in c.decode(audio=0) for f in rs.resample(fr)]
        chunks += [f.to_ndarray() for f in rs.resample(None)]
    return np.concatenate(chunks, 1).T.astype(np.float32)

def fade(sig, dur, sr=SR, edge=.25):
    sig = sig[:int(dur * sr)].copy(); n = min(int(edge * sr), len(sig) // 2)
    if n: sig[:n] *= np.linspace(0, 1, n)[:, None]; sig[-n:] *= np.linspace(1, 0, n)[:, None]
    return sig

def music_bed(length):
    """ACE-Step 1.5 via ComfyUI (workflows/music.json), shaped: quiet under the build, rising from the door"""
    import comfy, io, tempfile
    data = comfy.run(comfy.load_workflow('music', tags=MUSIC, seconds=length, seed=3), timeout=1800)[0]
    p = os.path.join(tempfile.mkdtemp(), 'music.flac'); open(p, 'wb').write(data)
    m = load(p)[:int(length * SR)]
    t = np.arange(len(m)) / SR
    env = np.interp(t, [0, D - 1, D + .5, length - .4, length], [.18, .25, .8, .8, 0])
    return m * env[:, None].astype(np.float32)

def write_wav(path, sig, sr=SR):
    import wave
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with wave.open(path, 'wb') as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(sr)
        w.writeframes((np.clip(sig, -1, 1) * 32767).astype('<i2').tobytes())

if __name__ == '__main__':
    mpath = os.path.join(OUT, 'music.wav')
    if '--mix-only' not in sys.argv:
        write_wav(mpath, music_bed(CUES['end'])); print('MUSIC', mpath)
    if '--music-only' in sys.argv: sys.exit(0)
    cues, missing = [], []
    for c in CUES_SFX:
        f = (glob.glob(os.path.join(SFX, c['name'] + '.*')) or [None])[0]
        if f: cues.append((c['at'], fade(load(f), c['dur']), c['gain_db']))
        else: missing.append(c['name'])
    if missing: print('MISSING SFX (mixed without them):', ', '.join(missing))
    write_wav(os.path.join(OUT, 'mix.wav'), mix(cues, load(mpath), CUES['end'])); print('MIX', os.path.join(OUT, 'mix.wav'))
