# Model spike: one first-last-frame clip, timed, with peak VRAM, to pick sizes that run on this GPU.
# Run: python models/villa/spike.py START.png END.png OUT_DIR [--size 1280x720] [--length 33] [--prompt "..."]
import os, subprocess, sys, threading, time
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import comfy

def opt(name, default):
    return type(default)(sys.argv[sys.argv.index(name) + 1]) if name in sys.argv else default

def frames_to_mp4(frames, out, fps=24):
    """PNG bytes -> H.264 MP4 with PyAV (bundled with ComfyUI; no ffmpeg install needed)"""
    import io
    import av
    from PIL import Image
    ims = [Image.open(io.BytesIO(b)).convert('RGB') for b in frames]
    with av.open(out, 'w') as c:
        s = c.add_stream('libx264', rate=fps); s.width, s.height = ims[0].size; s.pix_fmt = 'yuv420p'; s.options = {'crf': '16'}
        for im in ims:
            for p in s.encode(av.VideoFrame.from_image(im)): c.mux(p)
        for p in s.encode(): c.mux(p)

if __name__ == '__main__':
    start, end, out = sys.argv[1:4]
    w, h = map(int, opt('--size', '1280x720').split('x')); n = opt('--length', 33)
    prompt = opt('--prompt', 'A smooth timelapse, static locked-off camera, no people, no text.')
    peak = [0]; done = [False]
    def watch():
        while not done[0]:
            r = subprocess.run(['nvidia-smi', '--query-gpu=memory.used', '--format=csv,noheader,nounits'], capture_output=True, text=True)
            peak[0] = max(peak[0], int(r.stdout.strip().split()[0] or 0)); time.sleep(1)
    threading.Thread(target=watch, daemon=True).start()
    t = time.time()
    g = comfy.load_workflow('flf_wan', start=comfy.upload(start), end=comfy.upload(end), prompt=prompt,
                            width=w, height=h, length=n, seed=7)
    frames = comfy.run(g, timeout=7200)
    done[0] = True
    os.makedirs(out, exist_ok=True)
    mp4 = os.path.join(out, f'spike_{w}x{h}_{n}.mp4'); frames_to_mp4(frames, mp4)
    print(f'SPIKE {w}x{h} {n} frames: {time.time() - t:.0f} s, peak VRAM {peak[0]} MiB -> {mp4}', flush=True)
