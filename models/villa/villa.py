# The villa film's Blender scene: a modern G+1 villa on a 40x60 ft plot in a Bangalore street, built stage by stage
# (timeline.STAGES), and the guides the AI paints from: per stage a colour "clay" render, a depth map (near = white)
# and two masks (house_mask: the building; plot_mask: everything on the plot), plus the street alone.
# Nobody sees these renders in the film; they hold the shape, the AI makes it real.
# Run: blender -b -P models/villa/villa.py -- [--out DIR] [--stage NAME ...] [--samples N]
import math, os, sys
import bpy

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from timeline import STAGES

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
def opt(name, default):
    return type(default)(argv[argv.index(name) + 1]) if name in argv else default
OUT = os.path.abspath(opt('--out', os.path.join(HERE, '..', 'renders', 'villa')))
SAMPLES = opt('--samples', 48)
ONLY = [a for i, a in enumerate(argv) if a in STAGES and (i == 0 or argv[i - 1] == '--stage')]
S = {s: i for i, s in enumerate(STAGES)}
END = len(STAGES)

# ---------------------------------------------------------------- scene, materials
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
COLS = {}
def coll(name):
    if name not in COLS:
        c = bpy.data.collections.new(name); scene.collection.children.link(c); COLS[name] = c
    return COLS[name]

MATS = {}
def mat(name, rgb, rough=.8):
    if name not in MATS:
        m = bpy.data.materials.new(name); m.use_nodes = True
        b = m.node_tree.nodes['Principled BSDF']
        b.inputs['Base Color'].default_value = (*rgb, 1); b.inputs['Roughness'].default_value = rough
        MATS[name] = m
    return MATS[name]
C = {  # flat colours that tell the AI what each thing is made of
    'earth': (.42, .17, .08), 'lime': (.9, .9, .88), 'concrete': (.45, .45, .44), 'rebar': (.32, .16, .08),
    'brick': (.55, .2, .12), 'plaster_wet': (.5, .5, .49), 'plaster': (.86, .84, .8), 'stone': (.36, .35, .33),
    'glass': (.05, .07, .08), 'frame': (.03, .03, .03), 'teak': (.36, .19, .08), 'wood_raw': (.55, .42, .28),
    'ply': (.6, .48, .3), 'lawn': (.18, .3, .08), 'paving': (.55, .52, .48), 'road': (.12, .12, .12),
    'neighbour': (.75, .68, .55), 'roof_tile': (.5, .2, .12), 'trunk': (.3, .24, .17), 'leaf': (.12, .25, .07),
    'sand': (.72, .6, .4), 'tarp': (.05, .2, .6), 'cement_bag': (.8, .8, .78), 'brass': (.7, .55, .2),
    'pole': (.5, .5, .5), 'wire': (.02, .02, .02), 'kerb': (.7, .7, .68),
}

def stage_of(obj, a, b=END):
    obj['from'], obj['until'] = S[a] if isinstance(a, str) else a, S[b] if isinstance(b, str) else b
    return obj

def box(name, x0, y0, z0, x1, y1, z1, m, where='house', a='plot', b=END):
    bpy.ops.mesh.primitive_cube_add(size=1, location=((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2))
    o = bpy.context.object; o.name = name; o.scale = (abs(x1 - x0), abs(y1 - y0), abs(z1 - z0))
    o.data.materials.append(mat(m, C[m])); move(o, where)
    return stage_of(o, a, b)

def cyl(name, x, y, z0, z1, r, m, where='house', a='plot', b=END, verts=10):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=z1 - z0, location=(x, y, (z0 + z1) / 2))
    o = bpy.context.object; o.name = name; o.data.materials.append(mat(m, C[m])); move(o, where)
    return stage_of(o, a, b)

def rod(name, p0, p1, r, m, where='house', a='plot', b=END):
    """a thin cylinder from p0 to p1 (scaffold ties, wires, braces)"""
    d = [p1[i] - p0[i] for i in range(3)]; L = math.sqrt(sum(v * v for v in d))
    bpy.ops.mesh.primitive_cylinder_add(vertices=6, radius=r, depth=L, location=[(p0[i] + p1[i]) / 2 for i in range(3)])
    o = bpy.context.object; o.name = name
    o.rotation_euler = (math.acos(d[2] / L), 0, math.atan2(d[0], -d[1])) if L else (0, 0, 0)
    o.data.materials.append(mat(m, C[m])); move(o, where)
    return stage_of(o, a, b)

def move(o, where):
    for c in o.users_collection: c.objects.unlink(o)
    coll(where).objects.link(o)

def wall_x(name, x0, x1, y, t, z0, z1, holes, m, where='house', a='plot', b=END):
    """a wall along x from x0 to x1 (front face at y, thickness t into +y) with rectangular holes (hx0, hx1, hz0, hz1)"""
    xs = sorted({x0, x1, *[h[0] for h in holes], *[h[1] for h in holes]})
    for i, (xa, xb) in enumerate(zip(xs, xs[1:])):
        cut = [h for h in holes if h[0] <= xa and h[1] >= xb]
        zs = [z0] + [v for h in cut for v in (h[2], h[3])] + [z1]
        for j in range(0, len(zs), 2):
            if zs[j + 1] - zs[j] > .01: box(f'{name}_{i}_{j}', xa, y, zs[j], xb, y + t, zs[j + 1], m, where, a, b)

def wall_y(name, x, t, y0, y1, z0, z1, m, where='house', a='plot', b=END):
    box(name, x, y0, z0, x + t, y1, z1, m, where, a, b)

# ---------------------------------------------------------------- the villa (plot: x -6.1..6.1, y 0..18.3; road at y < 0)
X0, X1 = -4.5, 4.5        # building width 9 m
YF, YB = 2.0, 11.0        # ground floor front and back
PL = .45                  # plinth top
GF, FF = 3.6, 6.9         # slab soffits... slab tops are +.15
SL = .15
COLS_X, COLS_Y = [-4.5, -.8, 2.2, 4.5], [2.0, 6.5, 11.0]
WIN = {'door': (.55, 1.65, PL, PL + 2.7), 'w1': (-3.8, -1.4, PL + .9, PL + 2.6), 'w2': (2.5, 4.1, PL + .9, PL + 2.6)}

def build_villa():
    # site: plot ground, layout lines, pegs, heaps, tarp
    box('plot_earth', -6.1, 0, -.05, 6.1, 18.3, 0, 'earth', 'site', 'plot', 'finished')
    for i, (x0, y0, x1, y1) in enumerate([(X0, YF, X1, YF), (X0, YB, X1, YB), (X0, YF, X0, YB), (X1, YF, X1, YB)]):
        box(f'lime_{i}', min(x0, x1) - .04, min(y0, y1) - .04, 0, max(x0, x1) + .04, max(y0, y1) + .04, .005, 'lime', 'site', 'plot', 'footings')
    for x in COLS_X:
        for y in COLS_Y:
            cyl(f'peg_{x}_{y}', x, y, 0, .4, .025, 'wood_raw', 'site', 'plot', 'footings', 6)
            # footings: pit spoil, footing pad + column starters
            box(f'spoil_{x}_{y}', x - .9, y - 1.6, 0, x - .2, y - 1.0, .35, 'earth', 'site', 'footings', 'plinth')
            box(f'footing_{x}_{y}', x - .6, y - .6, 0, x + .6, y + .6, .06, 'concrete', 'house', 'footings', 'plinth')
            for dx in (-.08, .08):
                for dy in (-.15, .15):
                    cyl(f'starter_{x}_{y}_{dx}_{dy}', x + dx, y + dy, 0, 1.2, .012, 'rebar', 'house', 'footings', 'gf_frame', 5)
    box('sand', 3.0, .5, 0, 5.6, 1.6, .7, 'sand', 'site', 'footings', 'plaster')
    box('aggregate', -5.8, .5, 0, -4.6, 1.5, .55, 'concrete', 'site', 'plinth', 'ff_frame')
    box('tarp', -2.8, .3, 0, -1.2, 1.2, .5, 'tarp', 'site', 'plinth', 'plaster')
    for k in range(4):
        box(f'bricks_{k}', -5.9 + k * .55, 13.0, 0, -5.45 + k * .55, 14.2, .9, 'brick', 'site', 'gf_frame', 'plaster')

    # plinth beam + floor
    box('plinth', X0, YF, 0, X1, YB, PL, 'concrete', 'house', 'plinth')
    # ground floor frame: columns, beams, slab, props
    for x in COLS_X:
        for y in COLS_Y:
            box(f'gf_col_{x}_{y}', x - .12, y - .12, PL, x + .12, y + .12, GF, 'concrete', 'house', 'gf_frame')
            box(f'ff_col_{x}_{y}', x - .12, y - .12, GF + SL, x + .12, y + .12, FF, 'concrete', 'house', 'ff_frame') if x != 4.5 or y != 2.0 else None
            for dx in (-.08, .08):
                cyl(f'gf_starter_{x}_{y}_{dx}', x + dx, y, GF + SL, GF + 1.1, .012, 'rebar', 'house', 'gf_frame', 'ff_frame', 5)
    box('gf_slab', X0 - .3, YF - .6, GF, X1 + .3, YB + .3, GF + SL, 'concrete', 'house', 'gf_frame')
    for i, x in enumerate([-3.6, -2.0, -.4, 1.2, 2.8, 4.0]):
        for j, y in enumerate([2.6, 4.6, 6.6, 8.6, 10.4]):
            cyl(f'prop_{i}_{j}', x, y, PL, GF, .03, 'pole', 'house', 'gf_frame', 'gf_walls', 6)
    box('shutter_edge', X0 - .32, YF - .62, GF - .25, X1 + .32, YF - .58, GF + SL + .05, 'ply', 'house', 'gf_frame', 'gf_walls')

    # walls: brick while building, plaster skin from the plaster stage, finishes at the end
    def walls(level, z0, z1, a):
        if level == 'gf':
            wall_x('gf_front', X0, X1, YF - .1, .23, z0, z1, list(WIN.values()), 'brick', 'house', a, 'plaster')
            wall_x('gf_front_p', X0 - .02, X1 + .02, YF - .15, .28, z0, z1, list(WIN.values()), 'plaster_wet', 'house', 'plaster', 'finished')
            wall_x('gf_front_f', X0 - .02, X1 + .02, YF - .15, .28, z0, z1, list(WIN.values()), 'plaster', 'house', 'finished')
            for nm, ys in (('gf_back', YB - .13),):
                wall_x(nm, X0, X1, ys, .23, z0, z1, [], 'brick', 'house', a)
            for side, x in (('l', X0 - .1), ('r', X1 - .13)):
                wall_y(f'gf_side_{side}', x, .23, YF, YB, z0, z1, 'brick', 'house', a, 'plaster')
                wall_y(f'gf_side_{side}_p', x - .01, .25, YF - .02, YB + .02, z0, z1, 'plaster_wet', 'house', 'plaster', 'finished')
                wall_y(f'gf_side_{side}_f', x - .01, .25, YF - .02, YB + .02, z0, z1, 'plaster', 'house', 'finished')
        else:
            # first floor: a stone-clad wing on the left, pulled forward; a glazed box on the right, set back
            win_l = [(-3.5, -1.6, z0 + .5, z0 + 2.6)]
            wall_x('ff_l_front', X0, -.8, YF - .7, .23, z0, z1 + .6, win_l, 'brick', 'house', a, 'plaster')
            wall_x('ff_l_front_p', X0 - .02, -.78, YF - .72, .25, z0, z1 + .6, win_l, 'plaster_wet', 'house', 'plaster', 'finished')
            wall_x('ff_l_front_f', X0 - .02, -.78, YF - .72, .25, z0, z1 + .6, win_l, 'stone', 'house', 'finished')
            wall_x('ff_r_front', -.8, X1, 3.4, .23, z0, z1, [(-.2, 3.9, z0, z0 + 2.6)], 'brick', 'house', a, 'plaster')
            wall_x('ff_r_front_p', -.8, X1 + .02, 3.38, .25, z0, z1, [(-.2, 3.9, z0, z0 + 2.6)], 'plaster_wet', 'house', 'plaster', 'finished')
            wall_x('ff_r_front_f', -.8, X1 + .02, 3.38, .25, z0, z1, [(-.2, 3.9, z0, z0 + 2.6)], 'plaster', 'house', 'finished')
            for side, x, y0 in (('l', X0 - .1, YF - .7), ('r', X1 - .13, 3.4), ('m', -.9, YF - .7)):
                wall_y(f'ff_side_{side}', x, .23, y0, YB, z0, z1 + (.6 if side != 'r' else 0), 'brick', 'house', a, 'plaster')
                wall_y(f'ff_side_{side}_f', x - .01, .25, y0 - .02, YB + .02, z0, z1 + (.6 if side != 'r' else 0),
                       'plaster_wet', 'house', 'plaster', 'finished')
                wall_y(f'ff_side_{side}_ff', x - .01, .25, y0 - .02, YB + .02, z0, z1 + (.6 if side != 'r' else 0),
                       'stone' if side == 'l' else 'plaster', 'house', 'finished')
            wall_x('ff_back', X0, X1, YB - .13, .23, z0, z1, [], 'brick', 'house', a)
    walls('gf', PL, GF, 'gf_walls')
    walls('ff', GF + SL, FF, 'ff_frame')
    box('ff_cantilever', X0 - .3, YF - 1.0, GF, -.6, YF - .6, GF + SL, 'concrete', 'house', 'gf_frame')
    box('roof_r', -.9, 2.2, FF, X1 + .3, YB + .2, FF + SL, 'concrete', 'house', 'ff_frame')
    box('sunshade_r', -.9, 1.0, FF, X1 + .3, 2.2, FF + .12, 'concrete', 'house', 'ff_frame')     # deep cantilever
    box('roof_l', X0 - .35, YF - 1.05, FF + .6, -.75, YB + .2, FF + .75, 'concrete', 'house', 'ff_frame')
    box('parapet_r', -.9, YB - .1, FF + SL, X1 + .3, YB + .1, FF + .9, 'brick', 'house', 'ff_frame', 'plaster')
    box('parapet_r_f', -.9, YB - .12, FF + SL, X1 + .32, YB + .12, FF + .9, 'plaster', 'house', 'plaster')
    for x in (-.8, 2.2, 4.5):
        cyl(f'roof_starter_{x}', x, YB, FF + SL, FF + 1.2, .012, 'rebar', 'house', 'ff_frame', 'plaster', 5)

    # scaffolding: casuarina poles along the front, ff_frame through plaster
    for i, x in enumerate([X0 - .4 + k * 1.5 for k in range(8)]):
        cyl(f'scaf_v_{i}', x, YF - 1.6, 0, FF + 1.4, .045, 'wood_raw', 'house', 'ff_frame', 'finished', 6)
    for j, z in enumerate([1.5, 3.0, 4.5, 6.0, 7.5]):
        rod(f'scaf_h_{j}', (X0 - .4, YF - 1.6, z), (X0 - .4 + 10.5, YF - 1.6, z), .04, 'wood_raw', 'house', 'ff_frame', 'finished')

    # finishes
    for k, (hx0, hx1, hz0, hz1) in enumerate([WIN['w1'], WIN['w2'], (-3.5, -1.6, GF + SL + .5, GF + SL + 2.6), (-.2, 3.9, GF + SL, GF + SL + 2.6)]):
        y = YF - .02 if k < 2 else (YF - .62 if k == 2 else 3.5)
        box(f'glass_{k}', hx0, y, hz0, hx1, y + .03, hz1, 'glass', 'house', 'finished')
        for xx in (hx0, (hx0 + hx1) / 2, hx1):
            box(f'mull_{k}_{xx}', xx - .03, y - .03, hz0, xx + .03, y + .02, hz1, 'frame', 'house', 'finished')
        for zz in (hz0, hz1):
            box(f'tran_{k}_{zz}', hx0, y - .03, zz - .03, hx1, y + .02, zz + .03, 'frame', 'house', 'finished')
    d = WIN['door']
    box('door', d[0], YF - .06, d[2], d[1], YF - .0, d[3], 'teak', 'house', 'finished').name = 'front_door'
    box('door_handle', d[0] + .12, YF - .11, d[2] + .6, d[0] + .16, YF - .07, d[2] + 1.9, 'brass', 'house', 'finished')
    box('railing', -.8, 2.05, GF + SL, X1, 2.12, GF + SL + 1.0, 'glass', 'house', 'finished')
    box('step', d[0] - .5, YF - 1.0, 0, d[1] + .5, YF - .1, PL, 'stone', 'house', 'finished')

    # compound wall, gates, path, lawn, palm (site; finished only)
    for nm, x0, x1 in (('cw_l', -6.1, .3), ('cw_m', 1.9, 2.2), ('cw_r', 5.6, 6.1)):
        box(nm, x0, 0, 0, x1, .2, 1.2, 'plaster', 'site', 'finished')
    for k in range(11):
        box(f'gate_slat_{k}', 2.25, .05, .12 + k * .1, 5.55, .15, .18 + k * .1, 'teak', 'site', 'finished')
    box('ped_gate', .35, .05, 0, 1.85, .15, 1.15, 'teak', 'site', 'finished')
    box('lawn', -6.1, 0, -.05, 6.1, 18.3, .01, 'lawn', 'site', 'finished')
    box('path', .5, .1, .01, 1.7, YF - 1.0, .03, 'paving', 'site', 'finished')
    box('drive', 2.2, .1, .01, 5.6, YF, .03, 'paving', 'site', 'finished')
    palm(-5.4, 1.2, 6.5, 'site', 'finished')

def palm(x, y, h, where, a, b=END):
    cyl(f'palm_trunk_{x}', x, y, 0, h, .16, 'trunk', where, a, b, 8)
    for k in range(9):
        t = k / 9 * 2 * math.pi
        rod(f'palm_leaf_{x}_{k}', (x, y, h), (x + 2.2 * math.cos(t), y + 2.2 * math.sin(t), h - 1.0), .12, 'leaf', where, a, b)

def tree(name, x, y, h, r):
    cyl(f'{name}_trunk', x, y, 0, h * .55, .18, 'trunk', 'street', 'plot', END, 8)
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=r, location=(x, y, h - r * .6))
    o = bpy.context.object; o.name = f'{name}_crown'; o.scale = (1, 1, .75)
    o.data.materials.append(mat('leaf', C['leaf'])); move(o, 'street'); stage_of(o, 'plot')

def gable_house(name, x0, x1, y0, y1, h):
    box(f'{name}_body', x0, y0, 0, x1, y1, h, 'neighbour', 'street')
    for k in range(int((x1 - x0) // 2.6)):
        xx = x0 + .8 + k * 2.6
        box(f'{name}_win_{k}', xx, y0 - .02, 1.0, xx + 1.2, y0 + .02, 2.3, 'glass', 'street')
        if h > 5: box(f'{name}_win2_{k}', xx, y0 - .02, 4.1, xx + 1.2, y0 + .02, 5.4, 'glass', 'street')
    mesh = bpy.data.meshes.new(f'{name}_roof'); r = h + 1.6
    v = [(x0 - .3, y0 - .4, h), (x1 + .3, y0 - .4, h), (x1 + .3, y1 + .4, h), (x0 - .3, y1 + .4, h),
         (x0 - .3, (y0 + y1) / 2, r), (x1 + .3, (y0 + y1) / 2, r)]
    mesh.from_pydata(v, [], [(0, 1, 5, 4), (3, 2, 5, 4)[::-1], (0, 4, 3), (1, 2, 5)])
    o = bpy.data.objects.new(f'{name}_roof', mesh); mesh.materials.append(mat('roof_tile', C['roof_tile']))
    coll('street').objects.link(o); stage_of(o, 'plot')

def build_street():
    box('road', -60, -13, -.06, 60, -1.2, -.02, 'road', 'street')
    box('kerb_near', -60, -1.2, -.06, 60, -.9, .1, 'kerb', 'street')
    box('footpath', -60, -.9, -.06, 60, 0, .02, 'paving', 'street')
    box('far_side', -60, -40, -.06, 60, -13, .02, 'paving', 'street')
    box('ground', -80, 0, -.08, 80, 80, -.06, 'earth', 'street')
    gable_house('nb_l', -14.5, -7.0, 2.5, 12, 6.6)
    gable_house('nb_r', 7.2, 15.5, 3.0, 13, 3.4)
    gable_house('nb_back', -5, 6, 21, 29, 6.6)
    gable_house('nb_ll', -26, -17, 3, 12, 3.4)
    gable_house('nb_rr', 18, 27, 2.5, 12, 6.6)
    for k, (x, y, h, r) in enumerate([(-17, -.5, 9, 3.2), (12, 17, 10, 3.6), (19, -.3, 8, 2.6), (-9, 16, 11, 3.8)]):
        tree(f'tree_{k}', x, y, h, r)
    for k, x in enumerate([-22, -8, 6.5, 20]):
        cyl(f'epole_{k}', x, -.6, 0, 8.5, .12, 'pole', 'street', 'plot', END, 8)
    for z in (7.6, 8.0, 8.3):
        rod(f'wire_{z}', (-40, -.6, z), (40, -.6, z), .012, 'wire', 'street')

# ---------------------------------------------------------------- camera, light, render passes
def camera():
    cam = bpy.data.cameras.new('street_cam'); cam.lens = 32; cam.sensor_width = 36
    o = bpy.data.objects.new('street_cam', cam); scene.collection.objects.link(o)
    o.location = (0, -18.5, 1.7)
    aim = (0, 6.0, 3.0)
    dx, dy, dz = (aim[i] - o.location[i] for i in range(3))
    o.rotation_euler = (math.pi / 2 + math.atan2(dz, math.hypot(dx, dy)), 0, math.atan2(dx, dy) * -1)
    scene.camera = o

def lights():
    w = bpy.data.worlds.new('world'); w.use_nodes = True; scene.world = w
    w.node_tree.nodes['Background'].inputs['Color'].default_value = (.62, .72, .85, 1)
    w.node_tree.nodes['Background'].inputs['Strength'].default_value = .9
    sun = bpy.data.lights.new('sun', 'SUN'); sun.energy = 3.5; sun.angle = math.radians(2)
    o = bpy.data.objects.new('sun', sun); scene.collection.objects.link(o)
    o.rotation_euler = (math.radians(50), 0, math.radians(-35))

def setup_render():
    r = scene.render; r.engine = 'CYCLES'; r.resolution_x, r.resolution_y, r.resolution_percentage = 1920, 1080, 100
    scene.cycles.device = 'GPU'
    prefs = bpy.context.preferences.addons['cycles'].preferences
    for kind in ('OPTIX', 'CUDA'):
        try:
            prefs.compute_device_type = kind; prefs.get_devices()
            for d in prefs.devices: d.use = d.type == kind
            break
        except TypeError: continue
    scene.view_settings.view_transform = 'Standard'
    r.image_settings.file_format = 'PNG'

def visible(stage):
    i = S[stage]
    for o in scene.objects:
        if 'from' in o: o.hide_render = not (o['from'] <= i < o['until'])

def override(kind):
    if kind is None: bpy.context.view_layer.material_override = None; return
    m = bpy.data.materials.get(f'_{kind}') or bpy.data.materials.new(f'_{kind}'); m.use_nodes = True
    nt = m.node_tree; nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial'); em = nt.nodes.new('ShaderNodeEmission')
    nt.links.new(em.outputs[0], out.inputs['Surface'])
    if kind == 'depth':
        cd = nt.nodes.new('ShaderNodeCameraData'); mr = nt.nodes.new('ShaderNodeMapRange')
        mr.inputs['From Min'].default_value, mr.inputs['From Max'].default_value = 4, 70
        mr.inputs['To Min'].default_value, mr.inputs['To Max'].default_value = 1, 0
        nt.links.new(cd.outputs['View Distance'], mr.inputs['Value']); nt.links.new(mr.outputs[0], em.inputs['Color'])
    bpy.context.view_layer.material_override = m

def render(path, kind, only=None):
    """kind: clay (colour), depth (16-bit, near white) or mask (white = the given collections)"""
    os.makedirs(os.path.dirname(path), exist_ok=True)
    hidden = []
    if only is not None:
        for o in scene.objects:
            if o.type == 'MESH' and not o.hide_render and o.users_collection[0].name not in only:
                o.hide_render = True; hidden.append(o)
    bg = scene.world.node_tree.nodes['Background'].inputs
    keep = bg['Color'].default_value[:], bg['Strength'].default_value
    sun = bpy.data.objects['sun']; sun.hide_render = kind != 'clay'
    if kind != 'clay': bg['Strength'].default_value = 0
    override(None if kind == 'clay' else kind)
    s = scene.render.image_settings
    s.color_mode, s.color_depth = ('RGB', '8') if kind == 'clay' else ('BW', '16' if kind == 'depth' else '8')
    scene.cycles.samples = SAMPLES if kind == 'clay' else 1
    scene.cycles.use_denoising = kind == 'clay'
    scene.render.filter_size = 1.5 if kind == 'clay' else .01
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True)
    for o in hidden: o.hide_render = False
    bg['Color'].default_value, bg['Strength'].default_value = keep
    print('RENDER', path, flush=True)

if __name__ == '__main__':
    build_villa(); build_street(); camera(); lights(); setup_render()
    d = os.path.join(OUT, 'stages')
    for st in ONLY or STAGES:
        visible(st)
        render(os.path.join(d, f'{st}_clay.png'), 'clay')
        render(os.path.join(d, f'{st}_depth.png'), 'depth')
        render(os.path.join(d, f'{st}_house_mask.png'), 'mask', {'house'})
        render(os.path.join(d, f'{st}_plot_mask.png'), 'mask', {'house', 'site'})
    if not ONLY:
        visible('plot')
        for o in scene.objects:
            if o.users_collection and o.users_collection[0].name in ('house', 'site'): o.hide_render = True
        render(os.path.join(d, 'street_clay.png'), 'clay')
        render(os.path.join(d, 'street_depth.png'), 'depth')
