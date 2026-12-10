# A labelled contact sheet of renders. Run: python models/villa/sheet.py OUT.jpg a.png b.png ...
import os, sys
from PIL import Image, ImageDraw

def sheet(paths, out, cols=2, w=960):
    ims = [Image.open(p).convert('RGB') for p in paths]
    h = round(w * ims[0].height / ims[0].width)
    rows = -(-len(ims) // cols)
    s = Image.new('RGB', (cols * w, rows * h), 'white')
    for i, (p, im) in enumerate(zip(paths, ims)):
        x, y = i % cols * w, i // cols * h
        s.paste(im.resize((w, h), Image.LANCZOS), (x, y))
        d = ImageDraw.Draw(s); label = os.path.splitext(os.path.basename(p))[0]
        d.rectangle((x, y, x + 12 + 9 * len(label), y + 26), fill='black'); d.text((x + 6, y + 6), label, fill='white')
    s.save(out, quality=88)

if __name__ == '__main__':
    sheet(sys.argv[2:], sys.argv[1])
