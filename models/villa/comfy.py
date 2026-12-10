# Talks to the local ComfyUI (D:\ComfyUI, http://127.0.0.1:8188) over its HTTP API. Workflows are ComfyUI's own
# templates saved in API format in models/villa/workflows/, with "$name" strings where this code fills in values.
import json, os, time, uuid, urllib.parse, urllib.request

API = 'http://127.0.0.1:8188'
WORKFLOWS = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'workflows')
VIDEO_FLF = 'flf_wan'          # set by the spike (spike.py)
VIDEO_CONTROL = 'control_wan'  # set by the spike

def _post(path, body, ctype='application/json'):
    req = urllib.request.Request(API + path, data=body, headers={'Content-Type': ctype})
    return json.loads(urllib.request.urlopen(req).read())

def upload(path):
    b = uuid.uuid4().hex
    data = (f'--{b}\r\nContent-Disposition: form-data; name="image"; filename="{os.path.basename(path)}"\r\n'
            'Content-Type: application/octet-stream\r\n\r\n').encode() + open(path, 'rb').read() + \
           f'\r\n--{b}\r\nContent-Disposition: form-data; name="overwrite"\r\n\r\ntrue\r\n--{b}--\r\n'.encode()
    return _post('/upload/image', data, f'multipart/form-data; boundary={b}')['name']

def load_workflow(name, **inputs):
    def fill(v):
        if isinstance(v, str) and v.startswith('$'): return inputs[v[1:]]
        if isinstance(v, dict): return {k: fill(x) for k, x in v.items()}
        if isinstance(v, list): return [fill(x) for x in v]
        return v
    with open(os.path.join(WORKFLOWS, f'{name}.json')) as f: return fill(json.load(f))

def run(graph, timeout=3600):
    """queue the graph, wait, return the bytes of every output file (images, videos, audio)"""
    pid = _post('/prompt', json.dumps({'prompt': graph}).encode())['prompt_id']
    end = time.time() + timeout
    while time.time() < end:
        h = json.loads(urllib.request.urlopen(f'{API}/history/{pid}').read()).get(pid)
        if h:
            st = h.get('status', {})
            if st.get('status_str') == 'error': raise RuntimeError(json.dumps(st)[:3000])
            if st.get('completed'):
                files = [f for out in h['outputs'].values() for k in ('images', 'gifs', 'videos', 'audio')
                         for f in out.get(k, []) if f.get('type') == 'output']
                return [urllib.request.urlopen(f'{API}/view?' + urllib.parse.urlencode(f)).read() for f in files]
        time.sleep(1)
    raise RuntimeError(f'timed out after {timeout}s: {pid}')
