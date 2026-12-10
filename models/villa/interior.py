# The villa's real interior, seen through the open double doors: a foyer that opens to double height, a grey
# stacked-stone feature wall, a pendant light, and the living room beyond. Real PBR textures
# (public/models/textures) and the Poly Haven furniture (public/models/furniture). Rendered in Cycles, never repainted.
import math, os
import bpy

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'public', 'models')
TEX = os.path.join(ROOT, 'textures')
WARM = (1.0, .9, .8)          # ~4000 K: a cool, clean white (the owner asked for a cooler inside)

def pbr(name, tex, tile=1.0, tint=None):
    m = bpy.data.materials.get(name)
    if m: return m
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree
    b = nt.nodes['Principled BSDF']
    tc = nt.nodes.new('ShaderNodeTexCoord'); mp = nt.nodes.new('ShaderNodeMapping')
    mp.inputs['Scale'].default_value = (1 / tile,) * 3
    nt.links.new(tc.outputs['Object'], mp.inputs['Vector'])
    def img(kind, non_color):
        n = nt.nodes.new('ShaderNodeTexImage'); n.projection = 'BOX'; n.projection_blend = .25
        n.image = bpy.data.images.load(os.path.join(TEX, f'{tex}_{kind}.webp'), check_existing=True)
        if non_color: n.image.colorspace_settings.name = 'Non-Color'
        nt.links.new(mp.outputs[0], n.inputs['Vector'])
        return n
    d = img('diffuse', False)
    if tint:
        mix = nt.nodes.new('ShaderNodeMix'); mix.data_type = 'RGBA'; mix.blend_type = 'MULTIPLY'
        mix.inputs['Factor'].default_value = 1; mix.inputs['B'].default_value = (*tint, 1)
        nt.links.new(d.outputs['Color'], mix.inputs['A']); nt.links.new(mix.outputs['Result'], b.inputs['Base Color'])
    else:
        nt.links.new(d.outputs['Color'], b.inputs['Base Color'])
    nt.links.new(img('rough', True).outputs['Color'], b.inputs['Roughness'])
    nm = nt.nodes.new('ShaderNodeNormalMap'); nt.links.new(img('nor_gl', True).outputs['Color'], nm.inputs['Color'])
    nt.links.new(nm.outputs['Normal'], b.inputs['Normal'])
    return m

def emissive(name, rgb, strength):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Emission Color'].default_value = (*rgb, 1); b.inputs['Emission Strength'].default_value = strength
    return m

def build_interior(box, stage_of, move, PL, GF, FF, SL, YF, YB, X0, X1, VOID, DOOR):
    """box(...) is villa.box; everything goes in the 'interior' collection and exists from the finished stage"""
    def part(name, x0, y0, z0, x1, y1, z1, material):
        o = box(name, x0, y0, z0, x1, y1, z1, 'plaster', 'interior', 'finished')
        o.data.materials[0] = material
        bpy.context.view_layer.objects.active = o; o.select_set(True)
        bpy.ops.object.transform_apply(location=False, rotation=False, scale=True); o.select_set(False)
        return o
    plaster = pbr('in_plaster', 'white_plaster_02', 2.0)
    floor = pbr('in_floor', 'concrete_tiles', 1.6, (1.0, .97, .92))
    stone = pbr('in_stone', 'stacked_stone_wall', 2.4, (.78, .84, .92))   # cooled toward grey stone
    teak = pbr('in_teak', 'fine_grained_wood', .8, (1.0, .95, .88))   # light oak-toned wood
    ceiling = bpy.data.materials.new('in_ceiling'); ceiling.use_nodes = True
    ceiling.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.86, .87, .88, 1)
    xi0, xi1, yi0, yi1 = X0 + .14, X1 - .14, YF + .14, YB - .14
    part('in_floor', xi0, yi0, PL - .02, xi1, yi1, PL, floor)
    part('in_ceiling', xi0, yi0, GF - .02, xi1, VOID[1], GF, ceiling)
    part('in_ceiling_back', xi0, VOID[3], GF - .02, xi1, yi1, GF, ceiling)
    part('in_ceiling_l', xi0, VOID[1], GF - .02, VOID[0], VOID[3], GF, ceiling)
    part('in_ceiling_hi', VOID[0], VOID[1], FF - .02, VOID[2], VOID[3], FF, ceiling)
    # no inner front wall: the front wall's own inside face is enough, and a skin here would close the doorway
    part('in_wall_back', xi0, yi1 - .02, PL, xi1, yi1, GF, pbr('in_back', 'painted_plaster_wall', 2.0, (.9, .93, .96)))   # soft cool-grey plaster closes the long view
    part('in_wall_l', xi0, yi0, PL, xi0 + .02, yi1, GF, plaster)
    part('in_wall_r', xi1 - .02, yi0, PL, xi1, yi1, GF, plaster)
    part('in_wall_r_hi', xi1 - .02, VOID[1], GF, xi1, VOID[3], FF, plaster)   # only the void is double height
    # the stacked-stone feature wall along the right, rising through the void
    part('in_stone_wall', xi1 - .12, yi0, PL, xi1, yi1, GF, stone)
    part('in_stone_wall_hi', xi1 - .12, VOID[1], GF, xi1, VOID[3], FF, stone)
    # cove light strips along the ceiling edges of the living room, a warm wall wash at the stone
    for nm, x0, y0, x1, y1 in (('cove_l', xi0, yi0 + .3, xi0 + .06, yi1 - .3), ('cove_back', xi0 + .3, yi1 - .06, xi1 - .3, yi1)):
        part(nm, x0, y0, GF - .08, x1, y1, GF - .04, emissive('in_cove', WARM, 12))
    part('stone_wash', xi1 - .2, yi0 + .2, PL + .02, xi1 - .14, yi1 - .2, PL + .06, emissive('in_wash', WARM, 15))
    # lights
    def light(name, kind, loc, energy, size=.3, rot=(0, 0, 0)):
        L = bpy.data.lights.new(name, kind); L.energy = energy; L.color = WARM
        if kind == 'AREA': L.size = size
        else: L.shadow_soft_size = size
        o = bpy.data.objects.new(name, L); o.location = loc; o.rotation_euler = rot
        bpy.data.collections['interior'].objects.link(o); stage_of(o, 'finished')
    cx = (VOID[0] + VOID[2]) / 2
    light('pendant_glow', 'POINT', (cx - .4, (VOID[1] + VOID[3]) / 2, PL + 2.75), 200, .12)
    light('foyer_fill', 'AREA', ((DOOR[0] + DOOR[1]) / 2, yi0 + 1.2, GF - .1), 150, 1.2)
    light('living_area', 'AREA', (-2.2, 7.5, GF - .1), 400, 2.5)
    light('stone_graze', 'AREA', (xi1 - .9, (VOID[1] + VOID[3]) / 2, FF - .3), 350, 2.0, (0, math.radians(20), 0))
    light('back_wash', 'AREA', (cx, yi1 - .8, GF - .1), 250, 2.5)
    # furniture (Poly Haven, CC0): living room on the left, seen past the door jamb; a plant at the stone wall
    def place(glb, loc, rot_z=0, scale=1.0):
        before = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=os.path.join(ROOT, glb))
        new = [o for o in bpy.data.objects if o not in before]
        roots = [o for o in new if o.parent is None]
        for o in new:
            move(o, 'interior'); stage_of(o, 'finished')
        for r in roots:
            r.location = loc; r.rotation_euler = (0, 0, math.radians(rot_z)); r.scale = (scale,) * 3
    # the living room straight ahead, past the foyer: sofa side-on, a lounge chair across, the teak wall behind
    place('furniture/sofa_02.glb', (.6, 9.4, PL), -90)
    place('furniture/modern_coffee_table_01.glb', (1.9, 9.4, PL), 0)
    place('furniture/mid_century_lounge_chair.glb', (3.1, 9.6, PL), 110)
    place('furniture/side_table_01.glb', (.6, 10.9, PL), 0)
    place('furniture/potted_plant_02.glb', (1.9, 6.2, PL), 0, 1.3)
    place('furniture/dining_table.glb', (-2.0, 10.4, PL), 90)
    for k, (x, y, r) in enumerate([(-2.6, 9.8, 0), (-1.4, 9.8, 0), (-2.6, 11.0, 180), (-1.4, 11.0, 180)]):
        place('furniture/dining_chair_02.glb', (x, y, PL), r)
    place('furniture/modern_ceiling_lamp_01.glb', (cx - .4, (VOID[1] + VOID[3]) / 2, PL + 2.9), 0, 1.4)
