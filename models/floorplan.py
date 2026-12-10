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
LIGHT_K = 3.3          # baked irradiance is divided by this before 8-bit encoding; the web scene multiplies it back
BX = lambda x: x - 5.5
BY = lambda z: -(z - 5.5)

def tex_oak():
    """Light oak planks: 8 rows of 0.15 m per 1.2 m tile, 0.6 m boards, a tone per board, grain along the board."""
    rows = 8; r = np.floor(Y * rows).astype(int)
    u = (X + rng.random(rows).astype(np.float32)[r]) % 1 * 2
    tone = rng.random(rows * 2).astype(np.float32)[np.floor(u).astype(int) + r * 2]
    grain = .6 * vnoise(N, 6, 192) + .4 * vnoise(N, 3, 64)
    rgb = lerp((.52, .36, .22), (.78, .6, .42), .2 + .35 * tone + .45 * grain)
    rgb[((Y * rows) % 1 < .025) | ((u % 1) < .006)] *= .6
    return image('oak_planks', rgb)

# floors and walls get materials of their own: they carry the lightmap, furniture must not share them
mat('floorwood', tex=tex_oak(), rough=.55, uv=1.2)
mat('paint', (.94, .93, .9), rough=.9)          # walls: clean paint, like the reference
real('floortile', 'concrete_tiles', .6, sat=.3, mul=(1.3, 1.28, 1.24))
mat('oak', (.5, .34, .21), rough=.55)          # furniture wood
mat('cabinet', (.93, .92, .89), rough=.5)
mat('worktop', (.36, .34, .32), rough=.3)
mat('groove', (.42, .4, .38), rough=.8)
mat('steel', (.8, .8, .79), rough=.3, metal=.6)
mat('duvet', (.9, .89, .86), rough=1)
mat('linen', (.97, .96, .94), rough=.9)
mat('sage', (.58, .63, .53), rough=1)
mat('screen', (.02, .02, .025), rough=.15)
mat('porcelain', (.96, .96, .95), rough=.15)
mat('door', (.62, .46, .32), rough=.5)
mat('frame', (.9, .9, .88), rough=.4)
mat('book1', (.62, .35, .25), rough=.8)
mat('book2', (.22, .27, .36), rough=.8)
mat('ceramic', (.84, .8, .72), rough=.35)

def R(g, m, a, b, c, d, y0, y1, bev=.015):
    box(g, m, BX(a), BY(b), y0, BX(c), BY(d), y1, bev=bev)

# ------------------------------------------------------------------ shell: walls with windows, open doors, floors
# windows: wall index -> (from, to, sill) along the wall, plan metres; the glass runs up to the cut
WINDOWS = {0: [(3.0, 4.3, .9), (6.8, 7.9, .9)], 1: [(.8, 2.4, .9), (4.6, 6.4, 1.0), (7.8, 8.7, .95)],
           2: [(.8, 2.4, .9), (4.2, 6.9, .35)], 4: [(7.0, 9.4, .9)]}
# doors: wall index -> leaf rect in plan metres (open, against the wall, hinged at the gap's edge)
DOORS = {5: (3.8, 2.62, 3.86, 3.45), 7: (7.14, 2.62, 7.2, 3.45), 12: (3.18, 8.94, 3.97, 9.0),
         14: (5.53, 10.04, 6.37, 10.1), 4: (5.44, 10.03, 5.5, 10.95)}
def frame_glazing(g, axis, c, a0, a1, z0, z1):
    f, d = .05, .04
    def bar(p, q, za, zb):
        if axis == 'x': box(g, 'frame', p, c - d, za, q, c + d, zb, .004)
        else: box(g, 'frame', c - d, p, za, c + d, q, zb, .004)
    bar(a0, a1, z0, z0 + f); bar(a0, a0 + f, z0, z1); bar(a1 - f, a1, z0, z1)
    n = max(1, round((a1 - a0) / 1.2))
    for i in range(1, n): m = a0 + (a1 - a0) * i / n; bar(m - f / 2, m + f / 2, z0, z1)
    if axis == 'x': box(g, 'glass', a0, c - .008, z0, a1, c + .008, z1 - .01, 0); box(g, 'frame', a0 - .04, c - .16, z0 - .04, a1 + .04, c + .16, z0, .008)
    else: box(g, 'glass', c - .008, a0, z0, c + .008, a1, z1 - .01, 0); box(g, 'frame', c - .16, a0 - .04, z0 - .04, c + .16, a1 + .04, z0, .008)
for i, (x1, z1, x2, z2, t) in enumerate(PLAN['walls']):
    g = group(f'wall_{i}', (BX((x1 + x2) / 2), BY((z1 + z2) / 2), 0))
    xa, xb = sorted((x1, x2)); za, zb = sorted((z1, z2))
    win = WINDOWS.get(i, [])
    if za == zb:   # runs along plan x
        holes = [(BX(p), BX(q), sl, H + 1) for p, q, sl in win]
        wall_x(g, 'paint', BY(za + t / 2), BY(za - t / 2), BX(xa - t / 2), BX(xb + t / 2), 0, H, holes)
        for p, q, sl in win: frame_glazing(g, 'x', BY(za), BX(p), BX(q), sl, H)
    else:          # runs along plan z
        holes = [(min(BY(p), BY(q)), max(BY(p), BY(q)), sl, H + 1) for p, q, sl in win]
        wall_y(g, 'paint', BX(xa - t / 2), BX(xa + t / 2), BY(zb + t / 2), BY(za - t / 2), 0, H, holes)
        for p, q, sl in win: frame_glazing(g, 'y', BX(xa), min(BY(p), BY(q)), max(BY(p), BY(q)), sl, H)
    if i in DOORS:
        da, db, dc, dd = DOORS[i]; R(g, 'door', da, db, dc, dd, 0, H - .02, bev=.006)
for f in PLAN['floors']:
    a, b, c, d = f['rect']
    g = group(f"floor_{f['id']}", (BX((a + c) / 2), BY((b + d) / 2), 0))
    top = .006 if f['finish'] == 'tile' else 0
    R(g, 'floortile' if f['finish'] == 'tile' else 'floorwood', a, b, c, d, -.04, top, bev=0)

# ------------------------------------------------------------------ furniture: modelled here, cut at the wall height like the walls
# rot (from the plan) is which way a chair or sofa faces: 0 the front door, 180 the back, 90 / -90 to the right / left
def legs(g, a, b, c, d, y1, w=.04, inset=.05):
    for x, z in ((a + inset, b + inset), (c - inset - w, b + inset), (a + inset, d - inset - w), (c - inset - w, d - inset - w)):
        R(g, 'oak', x, z, x + w, z + w, 0, y1, bev=.004)
def k_bed(g, a, b, c, d, h, rot=0):
    R(g, 'oak', a, b, c, b + .08, 0, h); R(g, 'oak', a, b + .08, c, d, 0, .3)
    R(g, 'linen', a + .05, b + .1, c - .05, d - .05, .3, .52, bev=.06)
    R(g, 'duvet', a + .03, b + .8, c - .03, d - .02, .47, .59, bev=.06)
    R(g, 'sage', a + .02, d - .6, c - .02, d - .3, .585, .61, bev=.02)
    m = (a + c) / 2
    R(g, 'linen', a + .12, b + .15, m - .05, b + .5, .5, .66, bev=.07); R(g, 'linen', m + .05, b + .15, c - .12, b + .5, .5, .66, bev=.07)
def k_wardrobe(g, a, b, c, d, h, rot=0):
    R(g, 'oak', a, b, c, d, 0, h)
def k_counter(g, a, b, c, d, h, rot=0):
    R(g, 'cabinet', a, b, c, d, .08, h - .04); R(g, 'groove', a + .03, b + .03, c - .03, d - .03, 0, .08, bev=0)
    R(g, 'worktop', a - .01, b - .01, c + .01, d + .01, h - .04, h, bev=.005)
    along_z = (d - b) > (c - a)                     # the long side is against the wall; the doors face the room
    L = (d - b) if along_z else (c - a); n = max(1, round(L / .6))
    for i in range(n):
        p0 = (b if along_z else a) + L * i / n; mid = p0 + L / n / 2
        if along_z:
            R(g, 'groove', c, p0, c + .004, p0 + .006, .1, h - .06, bev=0); R(g, 'steel', c, mid - .15, c + .02, mid + .15, h - .17, h - .15, bev=.004)
        else:
            R(g, 'groove', p0, d, p0 + .006, d + .004, .1, h - .06, bev=0); R(g, 'steel', mid - .15, d, mid + .15, d + .02, h - .17, h - .15, bev=.004)
    m = (b + d) / 2 if along_z else (a + c) / 2
    if along_z: R(g, 'steel', a + .1, m - .3, c - .08, m + .3, h - .01, h + .003, bev=.02)        # sink
    else: R(g, 'screen', m - .35, b + .08, m + .35, d - .08, h - .005, h + .004, bev=.01)         # hob
def k_fridge(g, a, b, c, d, h, rot=0):
    R(g, 'steel', a, b, c, d, 0, h, bev=.03)
def k_tv(g, a, b, c, d, h, rot=0):
    R(g, 'oak', a, b, c, d, 0, .5); R(g, 'screen', a + .3, b + .04, c - .3, b + .1, .6, h, bev=.005)
    C(g, 'ceramic', a + .15, (b + d) / 2, .5, .06, .25, r2=.035); R(g, 'book2', c - .4, b + .1, c - .12, d - .1, .5, .56, bev=.004)
def k_tub(g, a, b, c, d, h, rot=0):
    R(g, 'porcelain', a, b, c, d, 0, h, bev=.06)
    R(g, 'sage', c - .45, d - .02, c - .1, d + .04, h - .25, h + .01, bev=.01)
def k_vanity(g, a, b, c, d, h, rot=0):
    R(g, 'oak', a, b, c, d, 0, h - .05); R(g, 'porcelain', a, b, c, d, h - .05, h, bev=.02)
    C(g, 'porcelain', (a + c) / 2 + .03, (b + d) / 2, h, .17, .03, r2=.19)
def k_toilet(g, a, b, c, d, h, rot=0):
    R(g, 'porcelain', a, b + .1, a + .18, d - .1, 0, .75, bev=.03); R(g, 'porcelain', a + .15, b + .05, c, d - .05, 0, h, bev=.08)
def C(g, m, x, z, y, r, h, r2=None, seg=24):
    cyl(g, m, (BX(x), BY(z), y), r, h, seg=seg, r2=r2)
def k_nightstand(g, a, b, c, d, h, rot=0):
    R(g, 'oak', a, b, c, d, 0, h); x, z = (a + c) / 2, (b + d) / 2
    C(g, 'ceramic', x, z, h, .07, .03); C(g, 'steel', x, z, h + .03, .01, .2); C(g, 'linen', x, z, h + .2, .15, .17, r2=.1)
def k_rug(g, a, b, c, d, h, rot=0):
    R(g, 'rug', a, b, c, d, 0, h, bev=0)
def k_table(g, a, b, c, d, h, rot=0):
    R(g, 'oak', a, b, c, d, h - .04, h, bev=.01); legs(g, a, b, c, d, h - .04)
    C(g, 'ceramic', (a + c) / 2, (b + d) / 2, h, .16, .07, r2=.11)
def k_coffee(g, a, b, c, d, h, rot=0):
    R(g, 'oak', a, b, c, d, h - .04, h, bev=.01); R(g, 'oak', a + .05, b + .05, c - .05, d - .05, .1, .13, bev=.005); legs(g, a, b, c, d, h - .04)
    R(g, 'book1', a + .15, b + .12, a + .45, b + .34, h, h + .035, bev=.004); R(g, 'book2', a + .17, b + .14, a + .43, b + .32, h + .035, h + .065, bev=.004)
    C(g, 'ceramic', c - .25, (b + d) / 2, h, .07, .18, r2=.04)
def k_chair(g, a, b, c, d, h, rot=0):
    R(g, 'oak', a, b, c, d, .42, .46, bev=.01); legs(g, a, b, c, d, .42, w=.035, inset=.02)
    if rot == 90: R(g, 'oak', a, b, a + .04, d, .46, h, bev=.01)
    elif rot == -90: R(g, 'oak', c - .04, b, c, d, .46, h, bev=.01)
    elif rot == 180: R(g, 'oak', a, d - .04, c, d, .46, h, bev=.01)
    else: R(g, 'oak', a, b, c, b + .04, .46, h, bev=.01)
def k_sofa(g, a, b, c, d, h, rot=0):
    back = rot == 180                               # True: the back is on the d side, the seat faces the back wall
    R(g, 'fabric', a, b, c, d, .06, .26, bev=.03)
    R(g, 'fabric', a, b, a + .18, d, .06, .6, bev=.05); R(g, 'fabric', c - .18, b, c, d, .06, .6, bev=.05)
    zb0, zb1 = (d - .2, d) if back else (b, b + .2)
    R(g, 'fabric', a + .18, zb0, c - .18, zb1, .26, h, bev=.06)
    zs0, zs1 = (b, d - .2) if back else (b + .2, d)
    m = (a + c) / 2
    R(g, 'fabric', a + .18, zs0, m - .01, zs1, .26, .42, bev=.06); R(g, 'fabric', m + .01, zs0, c - .18, zs1, .26, .42, bev=.06)
    R(g, 'linen', a + .25, (zb0 - .1) if back else zb1, a + .65, zb0 if back else zb1 + .1, .42, .78, bev=.06)
    R(g, 'sage', c - .65, (zb0 - .1) if back else zb1, c - .25, zb0 if back else zb1 + .1, .42, .78, bev=.06)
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
        KINDS[it['asset']](g, a, b, c, d, min(it['h'], H - .05), it.get('rot', 0)); continue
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
bg = w.node_tree.nodes['Background']; bg.inputs['Color'].default_value = (.95, .97, 1, 1); bg.inputs['Strength'].default_value = 1.5
sun_d = bpy.data.lights.new('sun', 'SUN'); sun_d.energy = 4.5; sun_d.color = (1, .96, .9); sun_d.angle = math.radians(10)
sun = bpy.data.objects.new('sun', sun_d); sun.rotation_euler = (0, math.radians(54), math.radians(-24)); sc.collection.objects.link(sun)
bpy.ops.mesh.primitive_plane_add(size=80, location=(0, 0, -.045))
ground = bpy.context.active_object; ground.name = 'paper'
gm = bpy.data.materials.new('paper'); gm.use_nodes = True
inp(gm.node_tree.nodes['Principled BSDF'], 'Base Color').default_value = (.9, .87, .83, 1)
ground.data.materials.append(gm)

# ------------------------------------------------------------------ bake: the rooms empty, the rooms furnished, the furniture
# The web scene shows the empty-room light while the walls go up, cross-fades to the furnished one as the furniture
# arrives, and lights the furniture with its own bake. Glass is left out: it stays a live, see-through material.
glass = [o for o in bpy.data.objects if o.type == 'MESH' and any(s_.material and s_.material.name == 'glass' for s_ in o.material_slots)]
shell = [o for o in shell if o not in glass]
furniture = [o for o in furniture if o not in glass]
for o in furniture:
    if o.data.users > 1: o.data = o.data.copy()     # linked duplicates would share one lightmap island
def unwrap(objs):
    for o in objs:
        l = o.data.uv_layers.get('light') or o.data.uv_layers.new(name='light'); o.data.uv_layers.active = l
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=.003)
    bpy.ops.object.mode_set(mode='OBJECT')
def bake(objs, name, size=2048):
    img = bpy.data.images.new(name, size, size, float_buffer=True)
    mats = {s_.material for o in objs for s_ in o.material_slots if s_.material}
    for m in mats:
        nt = m.node_tree
        n = nt.nodes.new('ShaderNodeTexImage'); n.image = img; n.name = 'BAKE'
        uvn = nt.nodes.new('ShaderNodeUVMap'); uvn.uv_map = 'light'; uvn.name = 'BAKEUV'
        nt.links.new(uvn.outputs['UV'], n.inputs['Vector']); nt.nodes.active = n
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, margin=8, use_clear=True)
    px = np.array(img.pixels[:], np.float32).reshape(-1, 4)
    print('lightmap', name, 'max', float(px[:, :3].max()), 'p99', float(np.percentile(px[:, :3], 99)))
    px[:, :3] = np.clip(px[:, :3] / LIGHT_K, 0, 1) ** (1 / 2.2); px[:, 3] = 1
    out = bpy.data.images.new(name + '_8', size, size); out.colorspace_settings.name = 'Non-Color'
    out.pixels.foreach_set(px.ravel())
    out.filepath_raw = os.path.join(HERE, name + '.png'); out.file_format = 'PNG'; out.save()
    for m in mats:
        for nm in ('BAKE', 'BAKEUV'): m.node_tree.nodes.remove(m.node_tree.nodes[nm])
cy.samples = 256; cy.use_denoising = True
for o in furniture: o.hide_render = True
unwrap(shell); bake(shell, 'floorplan-light')
for o in furniture: o.hide_render = False
bake(shell, 'floorplan-light-furnished')
unwrap(furniture); bake(furniture, 'floorplan-light-furniture')
for o in shell + furniture:
    o.data.uv_layers.active = o.data.uv_layers['UVMap']; o.data.uv_layers['UVMap'].active_render = True

# ------------------------------------------------------------------ still: the furnished dollhouse from the tour's first camera
ground.is_shadow_catcher = True
sc.render.film_transparent = True
sc.view_settings.view_transform = 'Khronos PBR Neutral'; sc.view_settings.exposure = 0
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
