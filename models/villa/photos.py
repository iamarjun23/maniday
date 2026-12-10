# Turns the Blender guides into photographs (Z-Image Turbo + its Fun ControlNet on the depth pass, img2img from the
# colour clay, then a light refine at 1.5x for fine texture), through the local ComfyUI.
#   plates    the street alone, once per light (timeline plates)
#   stages    each build stage, painted, then composited over the plate for its shot (plot mask) so the street
#             never changes within a light
# Run: python models/villa/photos.py plates|stages [stage ...] [--seed N]
import os, sys
import numpy as np
from PIL import Image, ImageFilter
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import comfy
from prompts import LOOK, STREET, LIGHT, STAGE
from timeline import SHOTS, STAGES

R = os.path.join(HERE, '..', 'renders', 'villa')
G, OUT = os.path.join(R, 'stages'), os.path.join(R, 'photo')
W, H, W2, H2 = 1536, 864, 2304, 1296

def composite(house, plate, mask, feather=6):
    """house where the mask is white, plate elsewhere, with a soft seam"""
    m = mask.convert('L').filter(ImageFilter.GaussianBlur(feather))
    return Image.composite(house.convert('RGB'), plate.convert('RGB').resize(house.size), m.resize(house.size))

def graph(clay, depth, prompt, seed, denoise=.78, strength=.9):
    scale = lambda src, w, h: {'class_type': 'ImageScale', 'inputs': {'image': src, 'upscale_method': 'lanczos', 'width': w, 'height': h, 'crop': 'disabled'}}
    sample = lambda model, latent, d: {'class_type': 'KSampler', 'inputs': {
        'model': model, 'positive': ['12', 0], 'negative': ['13', 0], 'latent_image': latent, 'seed': seed,
        'steps': 9, 'cfg': 1.0, 'sampler_name': 'euler', 'scheduler': 'simple', 'denoise': d}}
    return {
        '1': {'class_type': 'UNETLoader', 'inputs': {'unet_name': 'z_image_turbo_bf16.safetensors', 'weight_dtype': 'default'}},
        '2': {'class_type': 'CLIPLoader', 'inputs': {'clip_name': 'qwen_3_4b_fp8_mixed.safetensors', 'type': 'lumina2'}},
        '3': {'class_type': 'VAELoader', 'inputs': {'vae_name': 'ae.safetensors'}},
        '4': {'class_type': 'ModelPatchLoader', 'inputs': {'name': 'Z-Image-Turbo-Fun-Controlnet-Union.safetensors'}},
        '5': {'class_type': 'LoadImage', 'inputs': {'image': depth}},
        '6': scale(['5', 0], W, H),
        '7': {'class_type': 'LoadImage', 'inputs': {'image': clay}},
        '8': scale(['7', 0], W, H),
        '9': {'class_type': 'VAEEncode', 'inputs': {'pixels': ['8', 0], 'vae': ['3', 0]}},
        '10': {'class_type': 'ZImageFunControlnet', 'inputs': {'model': ['1', 0], 'model_patch': ['4', 0], 'vae': ['3', 0], 'strength': strength, 'image': ['6', 0]}},
        '11': {'class_type': 'ModelSamplingAuraFlow', 'inputs': {'model': ['10', 0], 'shift': 3.0}},
        '12': {'class_type': 'CLIPTextEncode', 'inputs': {'clip': ['2', 0], 'text': prompt}},
        '13': {'class_type': 'CLIPTextEncode', 'inputs': {'clip': ['2', 0], 'text': ''}},
        '14': sample(['11', 0], ['9', 0], denoise),
        '15': {'class_type': 'VAEDecode', 'inputs': {'samples': ['14', 0], 'vae': ['3', 0]}},
        '20': scale(['15', 0], W2, H2),
        '21': {'class_type': 'VAEEncode', 'inputs': {'pixels': ['20', 0], 'vae': ['3', 0]}},
        '22': scale(['5', 0], W2, H2),
        '23': {'class_type': 'ZImageFunControlnet', 'inputs': {'model': ['1', 0], 'model_patch': ['4', 0], 'vae': ['3', 0], 'strength': .5, 'image': ['22', 0]}},
        '24': {'class_type': 'ModelSamplingAuraFlow', 'inputs': {'model': ['23', 0], 'shift': 3.0}},
        '25': sample(['24', 0], ['21', 0], .3),
        '26': {'class_type': 'VAEDecode', 'inputs': {'samples': ['25', 0], 'vae': ['3', 0]}},
        '27': {'class_type': 'SaveImage', 'inputs': {'images': ['26', 0], 'filename_prefix': 'villa_photo'}},
    }

def photo(clay_path, depth_path, prompt, seed, out_path, **kw):
    clay, depth = comfy.upload(clay_path), comfy.upload(depth_path)
    data = comfy.run(graph(clay, depth, prompt, seed, **kw), timeout=1200)[0]
    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    tmp = out_path + '.tmp.png'; open(tmp, 'wb').write(data)
    Image.open(tmp).convert('RGB').resize((1920, 1080), Image.LANCZOS).save(out_path); os.remove(tmp)
    print('PHOTO', out_path, flush=True)
    return out_path

def plates(seed):
    for light, text in LIGHT.items():
        photo(os.path.join(G, 'street_clay.png'), os.path.join(G, 'street_depth.png'),
              LOOK + text + ' ' + STREET + 'An empty plot of red earth between the houses.', seed, os.path.join(OUT, f'plate_{light}.png'))

def stages(seed, which):
    shot = {s['name']: s for s in SHOTS}
    for st in which:
        light = shot[st]['plate']
        raw = photo(os.path.join(G, f'{st}_clay.png'), os.path.join(G, f'{st}_depth.png'),
                    LOOK + LIGHT[light] + ' ' + STAGE[st] + ' ' + STREET, seed, os.path.join(OUT, f'_raw_{st}.png'))
        out = composite(Image.open(raw), Image.open(os.path.join(OUT, f'plate_{light}.png')),
                        Image.open(os.path.join(G, f'{st}_plot_mask.png')).filter(ImageFilter.MaxFilter(9)))
        out.save(os.path.join(OUT, f'{st}.png')); print('STAGE', st, flush=True)

if __name__ == '__main__':
    args = [a for i, a in enumerate(sys.argv[1:], 1) if not a.startswith('--') and not sys.argv[i - 1].startswith('--')]
    seed = int(sys.argv[sys.argv.index('--seed') + 1]) if '--seed' in sys.argv else 21
    if args[0] == 'plates': plates(seed)
    else: stages(seed, args[1:] or STAGES)
