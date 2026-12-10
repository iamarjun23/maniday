# Run: D:\ComfyUI\venv\Scripts\python.exe models/villa/test_comfy.py
import json, os, sys, tempfile
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import comfy

def _wf(graph):
    d = tempfile.mkdtemp()
    with open(os.path.join(d, 't.json'), 'w') as f: json.dump(graph, f)
    comfy.WORKFLOWS = d
    return 't'

def test_placeholders():
    name = _wf({'1': {'inputs': {'text': '$prompt', 'seed': '$seed', 'list': [['2', 0], '$prompt']}}})
    g = comfy.load_workflow(name, prompt='a villa', seed=7)
    assert g['1']['inputs']['text'] == 'a villa'
    assert g['1']['inputs']['seed'] == 7
    assert g['1']['inputs']['list'] == [['2', 0], 'a villa']

def test_missing_placeholder():
    name = _wf({'1': {'inputs': {'x': '$x'}}})
    try: comfy.load_workflow(name)
    except KeyError: return
    raise AssertionError('no KeyError')

if __name__ == '__main__':
    for n, fn in list(globals().items()):
        if n.startswith('test_'): fn()
    print('ok')
