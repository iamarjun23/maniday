# Builds the 3BHK floor plan for the home page's "How we work" section from src/data/floorplan.json and exports
#   models/floorplan.glb                  walls (wall_<i>), floors (floor_<id>) and furniture (item_<id>), origins at the base
#   models/floorplan-light.png            sunlight baked onto the walls and floors (UV map "light", TEXCOORD_1), / LIGHT_K
#   models/renders/floorplan-still.png    the furnished dollhouse from the tour's first camera, transparent background
# Run: blender -b -P models/floorplan.py -- models/floorplan.glb models/_tex      then: npm run assets:3d
# Reuses house.py's textures, materials and geometry helpers (everything above its "the house" marker) and its
# object-building block. Plan metres -> Blender: X = x - 5.5, Y = -(z - 5.5), Z = height.
import os, sys, json, math
HERE = os.path.dirname(os.path.abspath(__file__))
_src = open(os.path.join(HERE, 'house.py'), encoding='utf-8').read()
_mark = lambda s: _src.index(s)
exec(_src[:_mark('# ------------------------------------------------------------------ the house')])

PLAN = json.load(open(os.path.join(HERE, '..', 'src', 'data', 'floorplan.json'), encoding='utf-8'))
H = PLAN['wallHeight']
LIGHT_K = 2.8          # baked irradiance is divided by this before 8-bit encoding; the web scene multiplies it back
BX = lambda x: x - 5.5
BY = lambda z: -(z - 5.5)

# floors and walls get materials of their own: they carry the lightmap, furniture must not share them
real('floorwood', 'fine_grained_wood', 1.4, sat=.8, mul=(1.75, 1.45, 1.15))
mat('paint', (.93, .91, .88), rough=.9)        # walls: clean paint, like the reference
real('floortile', 'concrete_tiles', .6, sat=.3, mul=(1.3, 1.28, 1.24))
real('oak', 'fine_grained_wood', 1.4, sat=.8, mul=(1.55, 1.3, 1.05))    # furniture wood, a shade darker than the floor
mat('cabinet', (.9, .88, .84), rough=.55)
mat('worktop', (.32, .3, .28), rough=.3)
mat('steel', (.78, .78, .77), rough=.3, metal=.6)
mat('duvet', (.74, .73, .71), rough=1)
mat('linen', (.95, .94, .92), rough=.9)
mat('screen', (.02, .02, .025), rough=.15)
mat('porcelain', (.96, .96, .95), rough=.15)

def R(g, m, a, b, c, d, y0, y1, bev=.015):
    box(g, m, BX(a), BY(b), y0, BX(c), BY(d), y1, bev=bev)

# ------------------------------------------------------------------ shell
for i, (x1, z1, x2, z2, t) in enumerate(PLAN['walls']):
    g = group(f'wall_{i}', (BX((x1 + x2) / 2), BY((z1 + z2) / 2), 0))
    xa, xb = sorted((x1, x2)); za, zb = sorted((z1, z2))
    R(g, 'paint', xa - t / 2, za - t / 2, xb + t / 2, zb + t / 2, 0, H, bev=0)
for f in PLAN['floors']:
    a, b, c, d = f['rect']
    g = group(f"floor_{f['id']}", (BX((a + c) / 2), BY((b + d) / 2), 0))
    top = .006 if f['finish'] == 'tile' else 0
    R(g, 'floortile' if f['finish'] == 'tile' else 'floorwood', a, b, c, d, -.04, top, bev=0)

# ------------------------------------------------------------------ furniture: simple kinds, modelled here
def k_bed(g, a, b, c, d, h):
    R(g, 'oak', a, b, c, b + .08, 0, h); R(g, 'oak', a, b + .08, c, d, 0, .3)
    R(g, 'linen', a + .05, b + .1, c - .05, d - .05, .3, .52, bev=.05)
    R(g, 'duvet', a + .03, b + .8, c - .03, d - .02, .47, .58, bev=.04)
    m = (a + c) / 2
    R(g, 'linen', a + .12, b + .15, m - .05, b + .5, .5, .64, bev=.05); R(g, 'linen', m + .05, b + .15, c - .12, b + .5, .5, .64, bev=.05)
def k_wardrobe(g, a, b, c, d, h):
    R(g, 'oak', a, b, c, d, 0, h)
def k_counter(g, a, b, c, d, h):
    R(g, 'cabinet', a, b, c, d, 0, h - .04); R(g, 'worktop', a - .01, b - .01, c + .01, d + .01, h - .04, h, bev=.005)
def k_fridge(g, a, b, c, d, h):
    R(g, 'steel', a, b, c, d, 0, h, bev=.03)
def k_tv(g, a, b, c, d, h):
    R(g, 'oak', a, b, c, d, 0, .5); R(g, 'screen', a + .3, b + .04, c - .3, b + .1, .6, h, bev=.005)
def k_tub(g, a, b, c, d, h):
    R(g, 'porcelain', a, b, c, d, 0, h, bev=.06)
def k_vanity(g, a, b, c, d, h):
    R(g, 'oak', a, b, c, d, 0, h - .05); R(g, 'porcelain', a, b, c, d, h - .05, h, bev=.02)
def k_toilet(g, a, b, c, d, h):
    R(g, 'porcelain', a, b + .1, a + .18, d - .1, 0, .75, bev=.03); R(g, 'porcelain', a + .15, b + .05, c, d - .05, 0, h, bev=.08)
def k_nightstand(g, a, b, c, d, h):
    R(g, 'oak', a, b, c, d, 0, h)
def k_rug(g, a, b, c, d, h):
    R(g, 'rug', a, b, c, d, 0, h, bev=0)
KINDS = {k[2:]: f for k, f in globals().items() if k.startswith('k_')}

# ------------------------------------------------------------------ furniture: Poly Haven models, imported once each
FURN = os.path.join(HERE, '..', 'public', 'models', 'furniture')
_cache, PLACED = {}, []
def polyhaven(stem):
    if stem in _cache:
        o = _cache[stem].copy(); bpy.context.scene.collection.objects.link(o); return o   # linked duplicate: shares mesh
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=os.path.join(FURN, stem + '.glb'))
    new = [o for o in bpy.data.objects if o not in before]
    meshes = [o for o in new if o.type == 'MESH']
    for o in meshes:
        mw = o.matrix_world.copy(); o.parent = None; o.matrix_world = mw
    for o in new:
        if o.type != 'MESH': bpy.data.objects.remove(o)
    bpy.ops.object.select_all(action='DESELECT')
    for o in meshes: o.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    if len(meshes) > 1: bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    o.name = o.data.name = stem
    _cache[stem] = o
    return o

def bbox(o):
    bpy.context.view_layer.update()
    P = [o.matrix_world @ Vector(c) for c in o.bound_box]
    return [min(p[k] for p in P) for k in range(3)], [max(p[k] for p in P) for k in range(3)]

for it in PLAN['items']:
    a, b, c, d = it['rect']
    g = group(f"item_{it['id']}", (BX((a + c) / 2), BY((b + d) / 2), 0))
    if not it['asset'].startswith('polyhaven:'):
        KINDS[it['asset']](g, a, b, c, d, it['h']); continue
    o = polyhaven(it['asset'].split(':')[1])
    o.rotation_euler = (0, 0, math.radians(it.get('rot', 0)))
    lo, hi = bbox(o)
    if ((c - a) > (d - b)) != ((hi[0] - lo[0]) > (hi[1] - lo[1])):   # long side across the rect: turn it to match
        o.rotation_euler.z += math.pi / 2; lo, hi = bbox(o)
    s = min((c - a) / (hi[0] - lo[0]), (d - b) / (hi[1] - lo[1]))
    o.scale = (s, s, s)
    lo, hi = bbox(o)
    o.location += Vector((BX((a + c) / 2) - (lo[0] + hi[0]) / 2, BY((b + d) / 2) - (lo[1] + hi[1]) / 2, -lo[2]))
    PLACED.append((o, g))

# ------------------------------------------------------------------ objects (house.py's block, up to its export)
_b = _src[_mark('# ------------------------------------------------------------------ build objects and export'):_mark('kw = dict(')]
exec(_b)
bpy.context.view_layer.update()
for o, g in PLACED:
    mw = o.matrix_world.copy(); o.parent = EMPTY[g]; o.matrix_world = mw

shell = [o for o in bpy.data.objects if o.type == 'MESH' and o.parent and o.parent.name.startswith(('wall_', 'floor_'))]
furniture = [o for o in bpy.data.objects if o.type == 'MESH' and o not in shell]

# ------------------------------------------------------------------ light: a warm low sun from the +x windows, a pale sky
sc = bpy.context.scene
sc.render.engine = 'CYCLES'
cy = sc.cycles
try:
    prefs = bpy.context.preferences.addons['cycles'].preferences
    for kind in ('OPTIX', 'CUDA'):
        try:
            prefs.compute_device_type = kind; prefs.get_devices()
            if any(d.type == kind for d in prefs.devices):
                for d in prefs.devices: d.use = d.type == kind
                cy.device = 'GPU'; break
        except TypeError: pass
except Exception as e: print('GPU setup skipped:', e)
print('cycles device', cy.device)

w = bpy.data.worlds.new('sky'); sc.world = w; w.use_nodes = True
bg = w.node_tree.nodes['Background']; bg.inputs['Color'].default_value = (.82, .86, .95, 1); bg.inputs['Strength'].default_value = 1.0
sun_d = bpy.data.lights.new('sun', 'SUN'); sun_d.energy = 5.5; sun_d.color = (1, .84, .66); sun_d.angle = math.radians(3)
sun = bpy.data.objects.new('sun', sun_d); sun.rotation_euler = (0, math.radians(54), math.radians(-24)); sc.collection.objects.link(sun)
bpy.ops.mesh.primitive_plane_add(size=80, location=(0, 0, -.045))
ground = bpy.context.active_object; ground.name = 'paper'
gm = bpy.data.materials.new('paper'); gm.use_nodes = True
inp(gm.node_tree.nodes['Principled BSDF'], 'Base Color').default_value = (.9, .87, .83, 1)
ground.data.materials.append(gm)

# ------------------------------------------------------------------ bake the shell's light, furniture hidden
for o in furniture: o.hide_render = True
for o in shell:
    l = o.data.uv_layers.new(name='light'); o.data.uv_layers.active = l
bpy.ops.object.select_all(action='DESELECT')
for o in shell: o.select_set(True)
bpy.context.view_layer.objects.active = shell[0]
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=.004)
bpy.ops.object.mode_set(mode='OBJECT')

SIZE = 2048
IMG = bpy.data.images.new('floorplan_light', SIZE, SIZE, float_buffer=True)
shell_mats = {s.material for o in shell for s in o.material_slots}
for m in shell_mats:
    nt = m.node_tree
    n = nt.nodes.new('ShaderNodeTexImage'); n.image = IMG; n.name = 'BAKE'
    uvn = nt.nodes.new('ShaderNodeUVMap'); uvn.uv_map = 'light'; uvn.name = 'BAKEUV'
    nt.links.new(uvn.outputs['UV'], n.inputs['Vector']); nt.nodes.active = n
cy.samples = 256; cy.use_denoising = True
sc.render.bake.margin = 8
bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, margin=8, use_clear=True)

px = np.array(IMG.pixels[:], np.float32).reshape(-1, 4)
print('lightmap max', float(px[:, :3].max()), 'p99', float(np.percentile(px[:, :3], 99)))
px[:, :3] = np.clip(px[:, :3] / LIGHT_K, 0, 1) ** (1 / 2.2); px[:, 3] = 1
out = bpy.data.images.new('floorplan_light_8', SIZE, SIZE); out.colorspace_settings.name = 'Non-Color'
out.pixels.foreach_set(px.ravel())
out.filepath_raw = os.path.join(HERE, 'floorplan-light.png'); out.file_format = 'PNG'; out.save()
for m in shell_mats:
    for nm in ('BAKE', 'BAKEUV'): m.node_tree.nodes.remove(m.node_tree.nodes[nm])
for o in shell:
    o.data.uv_layers.active = o.data.uv_layers['UVMap']; o.data.uv_layers['UVMap'].active_render = True

# ------------------------------------------------------------------ still: the furnished dollhouse from the tour's first camera
for o in furniture: o.hide_render = False
ground.is_shadow_catcher = True
sc.render.film_transparent = True
sc.view_settings.exposure = .4
cam_d = bpy.data.cameras.new('cam'); cam_d.sensor_fit = 'VERTICAL'; cam_d.angle = math.radians(42)
cam = bpy.data.objects.new('cam', cam_d); sc.collection.objects.link(cam); sc.camera = cam
p, l = PLAN['tour'][0]['pos'], PLAN['tour'][0]['look']
cam.location = (BX(p[0]), BY(p[2]), p[1])
cam.rotation_euler = (Vector((BX(l[0]), BY(l[2]), l[1])) - cam.location).to_track_quat('-Z', 'Y').to_euler()
sc.render.resolution_x, sc.render.resolution_y, sc.render.resolution_percentage = 1600, 1000, 100
sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'
cy.samples = 128
STILL = os.path.join(HERE, 'renders', 'floorplan-still.png'); os.makedirs(os.path.dirname(STILL), exist_ok=True)
sc.render.filepath = STILL
bpy.ops.render.render(write_still=True)

# ------------------------------------------------------------------ export: the model only
for o in (ground, cam, sun): bpy.data.objects.remove(o)
kw = dict(filepath=OUT, export_format='GLB', export_cameras=False, export_lights=False)
try: bpy.ops.export_scene.gltf(**kw, export_image_format='JPEG', export_jpeg_quality=85)
except TypeError: bpy.ops.export_scene.gltf(**kw)
print('EXPORTED', OUT, os.path.getsize(OUT), 'bytes')
