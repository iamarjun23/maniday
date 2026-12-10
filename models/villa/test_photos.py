# Run: D:\ComfyUI\venv\Scripts\python.exe models/villa/test_photos.py
import os, sys
import numpy as np
from PIL import Image
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from photos import composite

def test_composite():
    w, h = 200, 100
    house = Image.new('RGB', (w, h), 'white'); plate = Image.new('RGB', (w, h), 'black')
    m = np.zeros((h, w), np.uint8); m[:, :100] = 255
    out = composite(house, plate, Image.fromarray(m), feather=6)
    a = np.asarray(out.convert('L')).astype(int)
    assert out.size == (w, h)
    assert a[50, 10] == 255 and a[50, 190] == 0
    row = a[50]
    edge = np.where((row > 5) & (row < 250))[0]
    assert len(edge) and edge.min() >= 100 - 3 * 6 and edge.max() <= 100 + 3 * 6, edge   # a soft seam, a few px wide
    assert (np.diff(row[80:120]) <= 0).all()                                            # monotonic: white -> black

if __name__ == '__main__':
    test_composite(); print('ok')
