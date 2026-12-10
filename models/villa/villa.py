# The villa film's Blender scene: a modern tropical G+1 villa (the owner's reference photo) on a 40x60 ft plot in a Bangalore street, built stage by stage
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
    'sandstone': (.78, .7, .55), 'teak_dark': (.26, .13, .05), 'rail': (.6, .7, .72),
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
# The owner's photo 1 (modern tropical villa) with the arched double-door entrance from their photo 2.
X0, X1 = -4.6, 4.6        # building width 9.2 m
YP, YF, YB = 2.0, 3.5, 12.0   # porch front, ground-floor front wall, back wall
PL = .9                   # raised plinth / porch top
GF, FF = 4.2, 7.6         # slab soffits; slabs are SL thick
SL = .25
COLS_X, COLS_Y = [-4.6, -1.9, .9, 4.6], [YF, 7.7, YB]
DOOR = (1.7, 3.3)         # the arched entrance: x span; doors to SPRING, round arch above
SPRING = PL + 2.4
ARCH_R = (DOOR[1] - DOOR[0]) / 2
DOOR_CX = (DOOR[0] + DOOR[1]) / 2
VOID = (1.2, 5.5, 4.3, 7.6)   # x0, y0, x1, y1 of the double-height void over the foyer

def finish(name, x0, x1, y, t, z0, z1, holes, final, a):
    """a front wall the way it is built: brick, then wet plaster, then its final face"""
    wall_x(name, x0, x1, y, t, z0, z1, holes, 'brick', 'house', a, 'plaster')
    wall_x(name + '_p', x0, x1, y - .02, t + .02, z0, z1, holes, 'plaster_wet', 'house', 'plaster', 'finished')
    wall_x(name + '_f', x0, x1, y - .03, t + .03, z0, z1, holes, final, 'house', 'finished')

def side(name, x, y0, y1, z0, z1, a, final='plaster'):
    wall_y(name, x, .23, y0, y1, z0, z1, 'brick', 'house', a, 'plaster')
    wall_y(name + '_p', x - .02, .27, y0 - .02, y1 + .02, z0, z1, 'plaster_wet', 'house', 'plaster', 'finished')
    wall_y(name + '_f', x - .03, .29, y0 - .03, y1 + .03, z0, z1, final, 'house', 'finished')

def arch_head(name, y, t, m, a, b):
    """the round top of the entrance: a block over the opening with a half-circle cut out (boolean)"""
    o = box(name, DOOR[0], y, SPRING, DOOR[1], y + t, SPRING + ARCH_R, m, 'house', a, b)
    cutter = bpy.data.objects.get('arch_cutter')
    if cutter is None:
        bpy.ops.mesh.primitive_cylinder_add(vertices=48, radius=ARCH_R, depth=3, location=(DOOR_CX, YF, SPRING),
                                            rotation=(math.pi / 2, 0, 0))
        cutter = bpy.context.object; cutter.name = 'arch_cutter'; move(cutter, 'cutters'); cutter.hide_render = True
    mod = o.modifiers.new('arch', 'BOOLEAN'); mod.object = cutter; mod.operation = 'DIFFERENCE'
    return o

def leaf(name, hinge_x, width, sign):
    """one door leaf with its origin on the hinge, so it can swing (Task 4 animates rotation z)"""
    o = box(name, hinge_x, YF + .02, PL, hinge_x + sign * width, YF + .08, SPRING, 'teak', 'house', 'finished')
    o.data.transform(__import__('mathutils').Matrix.Translation(((o.location.x - hinge_x) / o.scale.x, 0, 0)))
    o.location.x = hinge_x
    for k in range(4):   # raised panels read as a carved door
        zz = PL + .25 + k * .55
        box(f'{name}_panel_{k}', hinge_x + sign * .12, YF - .01, zz, hinge_x + sign * (width - .12), YF + .02, zz + .42,
            'teak_dark', 'house', 'finished').parent = o
        o.children[-1].matrix_parent_inverse = o.matrix_world.inverted()
    return o

def build_villa():
    # site: ground, layout lines, pegs, heaps, tarp, brick stacks
    box('plot_earth', -6.1, 0, -.05, 6.1, 18.3, 0, 'earth', 'site', 'plot', 'finished')
    for i, (x0, y0, x1, y1) in enumerate([(X0, YP, X1, YP), (X0, YB, X1, YB), (X0, YP, X0, YB), (X1, YP, X1, YB)]):
        box(f'lime_{i}', min(x0, x1) - .04, min(y0, y1) - .04, 0, max(x0, x1) + .04, max(y0, y1) + .04, .005, 'lime', 'site', 'plot', 'footings')
    for x in COLS_X:
        for y in COLS_Y:
            cyl(f'peg_{x}_{y}', x, y, 0, .4, .025, 'wood_raw', 'site', 'plot', 'footings', 6)
            box(f'spoil_{x}_{y}', x - .9, y - 1.6, 0, x - .2, y - 1.0, .35, 'earth', 'site', 'footings', 'plinth')
            box(f'footing_{x}_{y}', x - .6, y - .6, 0, x + .6, y + .6, .06, 'concrete', 'house', 'footings', 'plinth')
            for dx in (-.08, .08):
                for dy in (-.15, .15):
                    cyl(f'starter_{x}_{y}_{dx}_{dy}', x + dx, y + dy, 0, 1.6, .012, 'rebar', 'house', 'footings', 'gf_frame', 5)
    box('sand', 3.4, .4, 0, 5.8, 1.5, .7, 'sand', 'site', 'footings', 'plaster')
    box('aggregate', -5.9, .4, 0, -4.7, 1.4, .55, 'concrete', 'site', 'plinth', 'ff_frame')
    box('tarp', -3.0, .3, 0, -1.4, 1.2, .5, 'tarp', 'site', 'plinth', 'plaster')
    for k in range(4):
        box(f'bricks_{k}', -5.9 + k * .55, 14.0, 0, -5.45 + k * .55, 15.2, .9, 'brick', 'site', 'gf_frame', 'plaster')

    # raised plinth with the front porch
    box('plinth', X0, YP, 0, X1, YB, PL, 'concrete', 'house', 'plinth')
    # ground floor frame: columns, the slab band (projects all round), props, shuttering edge
    for x in COLS_X:
        for y in COLS_Y:
            box(f'gf_col_{x}_{y}', x - .14, y - .14, PL, x + .14, y + .14, GF, 'concrete', 'house', 'gf_frame')
            box(f'ff_col_{x}_{y}', x - .14, y - .14, GF + SL, x + .14, y + .14, FF, 'concrete', 'house', 'ff_frame')
            for dx in (-.08, .08):
                cyl(f'gf_starter_{x}_{y}_{dx}', x + dx, y, GF + SL, GF + 1.1, .012, 'rebar', 'house', 'gf_frame', 'ff_frame', 5)
    # the slab has a void over the back of the foyer (double height behind the entrance, under the stair room)
    for nm, m, a, b, e in (('gf_slab', 'concrete', 'gf_frame', 'plaster', 0), ('gf_slab_f', 'plaster', 'plaster', END, .02)):
        z0, z1 = GF - e / 2, GF + SL + e / 2
        box(nm, X0 - .35 - e, YF - 1.0 - e, z0, X1 + .35 + e, VOID[1], z1, m, 'house', a, b)
        box(nm + '_back', X0 - .35 - e, VOID[3], z0, X1 + .35 + e, YB + .3 + e, z1, m, 'house', a, b)
        box(nm + '_l', X0 - .35 - e, VOID[1], z0, VOID[0], VOID[3], z1, m, 'house', a, b)
        box(nm + '_r', VOID[2], VOID[1], z0, X1 + .35 + e, VOID[3], z1, m, 'house', a, b)
    for i, x in enumerate([-3.8, -2.2, -.6, 1.0, 2.6, 4.0]):
        for j, y in enumerate([3.0, 5.2, 7.4, 9.6, 11.4]):
            cyl(f'prop_{i}_{j}', x, y, PL, GF, .03, 'pole', 'house', 'gf_frame', 'gf_walls', 6)
    box('shutter_edge', X0 - .37, YF - 1.04, GF - .3, X1 + .37, YF - 1.0, GF + SL + .05, 'ply', 'house', 'gf_frame', 'gf_walls')

    # ground floor walls. Front: glass between a sandstone pier, the louvre bay and the white entrance wall
    gf_glass = [(-1.75, .75, PL, GF - .2), (3.55, 4.45, PL, GF - .2)]
    finish('gf_front_l', -2.6, .9, YF - .12, .23, PL, GF, gf_glass[:1], 'sandstone', 'gf_walls')
    finish('gf_front_r', .9, X1, YF - .12, .23, PL, GF, [(DOOR[0], DOOR[1], PL, SPRING + ARCH_R), gf_glass[1]], 'plaster', 'gf_walls')
    finish('gf_front_louvre_bay', X0, -2.6, YF - .12, .23, PL, GF, [], 'teak', 'gf_walls')
    arch_head('arch_head', YF - .12, .23, 'brick', 'gf_walls', 'plaster')
    arch_head('arch_head_p', YF - .14, .25, 'plaster_wet', 'plaster', 'finished')
    arch_head('arch_head_f', YF - .15, .26, 'plaster', 'finished', END)
    wall_x('gf_back', X0, X1, YB - .13, .23, PL, GF, [], 'brick', 'house', 'gf_walls')
    side('gf_side_l', X0 - .1, YF, YB, PL, GF, 'gf_walls')
    side('gf_side_r', X1 - .13, YF, YB, PL, GF, 'gf_walls')

    # first floor: the tall fin wall (left), a recessed balcony (centre), the white box frame around a deep terrace (right)
    box('fin', X0 - .1, YF - 1.2, PL, X0 + .6, YB, GF, 'brick', 'house', 'gf_walls', 'plaster')
    box('fin_up', X0 - .1, YF - 1.2, GF, X0 + .6, YB, FF + 1.6, 'brick', 'house', 'ff_frame', 'plaster')
    box('fin_p', X0 - .12, YF - 1.22, PL, X0 + .62, YB + .02, FF + 1.6, 'plaster_wet', 'house', 'plaster', 'finished')
    box('fin_f', X0 - .13, YF - 1.23, PL, X0 + .63, YB + .03, FF + 1.62, 'plaster', 'house', 'finished')
    finish('ff_balcony_back', X0 + .6, .5, YF + 1.0, .23, GF + SL, FF, [(-2.2, .2, GF + SL, FF - .25)], 'sandstone', 'ff_frame')
    finish('ff_box_back', .5, X1, YF + 1.8, .23, GF + SL, FF, [(1.2, 4.0, GF + SL, FF - .25)], 'plaster', 'ff_frame')
    wall_x('ff_back', X0, X1, YB - .13, .23, GF + SL, FF, [], 'brick', 'house', 'ff_frame')
    side('ff_side_r', X1 - .13, YF - 1.0, YB, GF + SL, FF + 1.0, 'ff_frame')
    side('ff_side_m', .5, YF - 1.0, YF + 1.8, GF + SL, FF + 1.0, 'ff_frame')
    box('ff_box_top', .4, YF - 1.0, FF, X1 + .1, YF + 1.9, FF + 1.0, 'concrete', 'house', 'ff_frame', 'plaster')
    box('ff_box_top_f', .38, YF - 1.02, FF - .02, X1 + .12, YF + 1.92, FF + 1.02, 'plaster', 'house', 'plaster')
    box('roof', X0, YF + .9, FF, X1, YB + .2, FF + SL, 'concrete', 'house', 'ff_frame', 'plaster')
    box('roof_f', X0, YF + .88, FF, X1 + .02, YB + .22, FF + SL + .02, 'plaster', 'house', 'plaster')
    box('stair_room', -2.8, 8.0, FF + SL, .2, 11.0, FF + 2.6, 'brick', 'house', 'ff_frame', 'plaster')
    box('stair_room_f', -2.82, 7.98, FF + SL, .22, 11.02, FF + 2.62, 'sandstone', 'house', 'plaster')
    for x in (-1.9, .9, 4.6):
        cyl(f'roof_starter_{x}', x, YB, FF + SL, FF + 1.2, .012, 'rebar', 'house', 'ff_frame', 'plaster', 5)

    # scaffolding: casuarina poles along the front, ff_frame through plaster
    for i in range(8):
        cyl(f'scaf_v_{i}', X0 - .3 + i * 1.45, YF - 1.9, 0, FF + 1.4, .045, 'wood_raw', 'house', 'ff_frame', 'finished', 6)
    for j, z in enumerate([1.5, 3.0, 4.5, 6.0, 7.5, 8.6]):
        rod(f'scaf_h_{j}', (X0 - .3, YF - 1.9, z), (X0 - .3 + 10.2, YF - 1.9, z), .04, 'wood_raw', 'house', 'ff_frame', 'finished')

    # finishes: louvres, glass, railings, the entrance, steps, porch
    for k in range(9):
        x = X0 + .75 + k * .2
        box(f'louvre_{k}', x, YF - .5, PL, x + .09, YF - .38, FF + 1.2, 'teak', 'house', 'finished')
    for k, (hx0, hx1, hz0, hz1, y) in enumerate([(-1.75, .75, PL, GF - .2, YF - .1), (3.55, 4.45, PL, GF - .2, YF - .1),
                                                 (-2.2, .2, GF + SL, FF - .25, YF + 1.08), (1.2, 4.0, GF + SL, FF - .25, YF + 1.88)]):
        box(f'glass_{k}', hx0, y, hz0, hx1, y + .03, hz1, 'glass', 'house', 'finished')
        for xx in [hx0 + (hx1 - hx0) * f for f in (0, 1 / 3, 2 / 3, 1)]:
            box(f'mull_{k}_{xx:.2f}', xx - .03, y - .03, hz0, xx + .03, y + .02, hz1, 'frame', 'house', 'finished')
        for zz in (hz0, hz1):
            box(f'tran_{k}_{zz:.2f}', hx0, y - .03, zz - .03, hx1, y + .02, zz + .03, 'frame', 'house', 'finished')
    box('rail_balcony', X0 + .6, YF - .95, GF + SL, .5, YF - .9, GF + SL + 1.05, 'rail', 'house', 'finished')
    box('rail_box', .5, YF - .95, GF + SL, X1, YF - .9, GF + SL + 1.05, 'rail', 'house', 'finished')
    for k, x in enumerate([1.0, 2.4, 3.8]):
        box(f'planter_{k}', x, YF - .85, GF + SL, x + .7, YF - .45, GF + SL + .5, 'plaster', 'house', 'finished')
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=.5, location=(x + .35, YF - .65, GF + SL + .9))
        o = bpy.context.object; o.name = f'plant_{k}'; o.data.materials.append(mat('leaf', C['leaf'])); move(o, 'house'); stage_of(o, 'finished')
    for k in range(6):   # the slatted strip at the top of the box frame
        box(f'box_slat_{k}', 1.2, YF - 1.05, FF + .3 + k * .1, 4.0, YF - 1.0, FF + .35 + k * .1, 'teak', 'house', 'finished')
    # the arched entrance: double teak doors, a glass fanlight in the arch, brass handles
    leaf('door_l', DOOR[0], ARCH_R, 1); leaf('door_r', DOOR[1], ARCH_R, -1)
    for nm, x, door in (('handle_l', DOOR_CX - .12, 'door_l'), ('handle_r', DOOR_CX + .08, 'door_r')):
        h = box(nm, x, YF - .03, PL + .9, x + .04, YF + .02, PL + 1.7, 'brass', 'house', 'finished')
        h.parent = bpy.data.objects[door]; h.matrix_parent_inverse = h.parent.matrix_world.inverted()
    bpy.ops.mesh.primitive_cylinder_add(vertices=48, radius=ARCH_R, depth=.03, location=(DOOR_CX, YF + .05, SPRING), rotation=(math.pi / 2, 0, 0))
    o = bpy.context.object; o.name = 'fanlight'; o.data.materials.append(mat('glass', C['glass'])); move(o, 'house'); stage_of(o, 'finished')
    bpy.ops.mesh.primitive_cube_add(size=1, location=(DOOR_CX, YF, SPRING - 1)); cut = bpy.context.object   # keep the top half
    cut.name = 'fan_cutter'; cut.scale = (3, 3, 2); move(cut, 'cutters'); cut.hide_render = True
    mod = o.modifiers.new('half', 'BOOLEAN'); mod.object = cut; mod.operation = 'DIFFERENCE'
    box('fanlight_bar', DOOR[0], YF + .02, SPRING - .04, DOOR[1], YF + .08, SPRING + .04, 'teak', 'house', 'finished')
    # porch: stone-clad front face, stone + teak steps down to the path, rangoli and diya at the threshold
    box('porch_face', X0, YP - .04, 0, DOOR[0] - .9, YP, PL, 'stone', 'house', 'finished')
    box('porch_face_r', DOOR[1] + .9, YP - .04, 0, X1, YP, PL, 'stone', 'house', 'finished')
    for k in range(5):
        z = PL - (k + 1) * .18; y = YP - k * .32
        box(f'step_{k}', DOOR[0] - .9, y - .32, 0, DOOR[1] + .9, y, z + .18, 'stone', 'house', 'finished')
        box(f'step_teak_{k}', DOOR[0] - .9, y - .32, z + .16, DOOR[1] + .9, y - .3, z + .19, 'teak', 'house', 'finished')
    box('rangoli', DOOR_CX - .45, YF - .75, PL, DOOR_CX + .45, YF - .2, PL + .005, 'lime', 'house', 'finished')
    cyl('diya', DOOR_CX, YF - .48, PL, PL + .06, .06, 'brass', 'house', 'finished', END, 12)

    # front: low grey-stone wall with a white cap, an opening at the steps, planting; palms both sides
    for nm, x0, x1 in (('cw_l', -6.1, DOOR[0] - 1.1), ('cw_r', DOOR[1] + 1.1, 6.1)):
        box(nm, x0, 0, 0, x1, .3, .9, 'stone', 'site', 'finished')
        box(nm + '_cap', x0 - .02, -.02, .9, x1 + .02, .32, 1.0, 'plaster', 'site', 'finished')
    for k in range(7):
        x = -5.6 + k * .9
        if DOOR[0] - 1.3 < x < DOOR[1] + 1.1: continue
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=.45, location=(x, .7, .55))
        o = bpy.context.object; o.name = f'shrub_{k}'; o.data.materials.append(mat('leaf', C['leaf'])); move(o, 'site'); stage_of(o, 'finished')
    box('lawn', -6.1, 0, -.05, 6.1, 18.3, .01, 'lawn', 'site', 'finished')
    box('paving', -6.1, .3, .01, 6.1, YP - 1.6, .03, 'paving', 'site', 'finished')
    palm(-5.6, 1.6, 7.5, 'site', 'finished'); palm(5.7, 2.2, 8.5, 'site', 'finished')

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

# ---------------------------------------------------------------- the walk to the door (9.0 s .. 15.0 s)
from timeline import CUES, FPS
WALK_T0, WALK_T1 = 9.0, 15.0
# (seconds from 9.0, camera position, look-at): street camera -> path -> up the steps -> the porch -> the threshold
WAY = [(0.0, (0, -18.5, 1.7), (0, 6.0, 3.0)), (1.7, (1.5, -8.0, 1.68), (2.4, 3.5, 2.9)),
       (3.1, (2.5, -.8, 1.66), (2.5, 3.5, 2.5)), (4.0, (2.5, 1.2, PL + 1.5), (2.5, 3.5, PL + 1.45)),
       (6.0, (2.5, 1.9, PL + 1.6), (2.3, 11.0, PL + 1.25))]
DOOR_OPEN_S, DOOR_SWING_S, DOOR_ANGLE = CUES['door_open'] - WALK_T0, 1.5, 85

def _ease(u): return u * u * (3 - 2 * u)

def pose(t):
    """camera position, look-at and roll noise at t seconds into the walk"""
    for (ta, pa, aa), (tb, pb, ab) in zip(WAY, WAY[1:]):
        if t <= tb: break
    u = _ease(min(max((t - ta) / (tb - ta), 0), 1))
    pos = [pa[k] + (pb[k] - pa[k]) * u for k in range(3)]
    aim = [aa[k] + (ab[k] - aa[k]) * u for k in range(3)]
    walking = t < WAY[3][0]
    pos[2] += .012 * math.sin(2 * math.pi * 1.8 * t) * walking          # footsteps
    sway = math.radians(.4) * (.6 * math.sin(1.3 * t) + .4 * math.sin(3.1 * t + 1))   # handheld, <= 0.4 deg
    return pos, aim, sway

def door_angle(t):
    u = min(max((t - DOOR_OPEN_S) / DOOR_SWING_S, 0), 1)
    return math.radians(DOOR_ANGLE) * _ease(u)

def set_walk(f):
    t = f / FPS
    pos, aim, sway = pose(t)
    cam = scene.camera; cam.location = pos
    dx, dy, dz = (aim[k] - pos[k] for k in range(3))
    cam.rotation_euler = (math.pi / 2 + math.atan2(dz, math.hypot(dx, dy)) + sway * .5, sway, -math.atan2(dx, dy))
    a = door_angle(t)
    bpy.data.objects['door_l'].rotation_euler.z = a
    bpy.data.objects['door_r'].rotation_euler.z = -a
    return a > 0

def render_doorway(path):
    """white where the interior is seen, black elsewhere: everything else is a holdout"""
    lcs = bpy.context.view_layer.layer_collection.children
    for lc in lcs: lc.holdout = lc.name != 'interior'
    scene.render.film_transparent = True
    render(path, 'mask')
    scene.render.film_transparent = False
    for lc in lcs: lc.holdout = False

def render_interior(path):
    """the real Cycles beauty of the scene, warm interior lights on, evening outside"""
    bg = scene.world.node_tree.nodes['Background'].inputs; keep = bg['Strength'].default_value
    sun = bpy.data.lights['sun']; e = sun.energy; sun.energy = 1.2; sun.color = (1, .75, .5)
    bg['Strength'].default_value = .25
    s = SAMPLES; globals()['SAMPLES'] = 160
    scene.view_settings.view_transform = 'AgX'; scene.view_settings.look = 'AgX - Medium High Contrast'
    render(path, 'clay')
    scene.view_settings.view_transform = 'Standard'; scene.view_settings.look = 'None'
    globals()['SAMPLES'] = s; sun.energy = e; sun.color = (1, 1, 1); bg['Strength'].default_value = keep

if __name__ == '__main__':
    from interior import build_interior
    build_villa(); build_street(); camera(); lights(); setup_render()
    build_interior(box, stage_of, move, PL, GF, FF, SL, YF, YB, X0, X1, VOID, DOOR)
    if '--walk' in argv:
        visible('finished')
        w = os.path.join(OUT, 'walk'); first = opt('--from', 0); last = opt('--to', round((WALK_T1 - WALK_T0) * FPS) - 1)
        for f in range(first, last + 1):
            open_ = set_walk(f)
            render(os.path.join(w, f'depth_{f:04d}.png'), 'depth')
            render_doorway(os.path.join(w, f'doorway_{f:04d}.png'))
            if f % 24 == 0: render(os.path.join(w, f'clay_{f:04d}.png'), 'clay')
            if open_: render_interior(os.path.join(w, f'interior_{f:04d}.png'))
        sys.exit(0)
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
