"""One look render of the default detached ADU, styled after Level Up's real built ADUs
(light-gray smooth stucco, white vinyl sliders, low gray shingle roof, dark door with frosted
strips, concrete yard, orange tree). Dimensions and openings from the live studio scene (feet ->
meters, three Y-up -> Blender Z-up). Usage with bpy: python -I render_look.py ASSETS OUTPNG MODE.
With desktop Blender: blender -b -P render_look.py -- ASSETS OUTPNG MODE (preview|final|portfolio).
Portfolio renders a 1920 x 1200 still without saving an authoring file beside the image."""
import bpy, bmesh, math, random, os, sys, glob, time
import numpy as np
from mathutils import Vector, Matrix

args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
ASSETS, OUT, MODE = args
ASSETS, OUT = os.path.abspath(ASSETS), os.path.abspath(OUT)
if MODE not in ('preview', 'final', 'portfolio'):
    raise ValueError('Expected preview, final or portfolio')
T0 = time.time()
random.seed(7)
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
col = sc.collection

# ---------------------------------------------------------------- materials
def node_mat(name):
    m = bpy.data.materials.new(name); m.use_nodes = True
    nt = m.node_tree; p = nt.nodes['Principled BSDF']
    return m, nt, p

def flat(name, c, rough=0.5, metal=0.0, **kw):
    m, nt, p = node_mat(name)
    p.inputs['Base Color'].default_value = (*c, 1)
    p.inputs['Roughness'].default_value = rough
    p.inputs['Metallic'].default_value = metal
    for k, v in kw.items(): p.inputs[k].default_value = v
    return m

def img(path, noncolor=False):
    im = bpy.data.images.load(path, check_existing=True)
    if noncolor: im.colorspace_settings.name = 'Non-Color'
    return im

def boxtex(nt, image, scale, coord):
    n = nt.nodes.new('ShaderNodeTexImage'); n.image = image
    n.projection = 'BOX'; n.projection_blend = 0.25
    nt.links.new(coord, n.inputs['Vector'])
    return n

def textured(name, folder, scale, tint=(1, 1, 1), rough_mul=1.0, nstr=0.7, uv=False):
    m, nt, p = node_mat(name)
    tc = nt.nodes.new('ShaderNodeTexCoord'); mp = nt.nodes.new('ShaderNodeMapping')
    mp.inputs['Scale'].default_value = (scale, scale, scale)
    nt.links.new(tc.outputs['UV' if uv else 'Object'], mp.inputs['Vector'])
    d = os.path.join(ASSETS, 'tex', folder)
    f = lambda k: (glob.glob(os.path.join(d, k + '.*')) or [None])[0]
    diff = boxtex(nt, img(f('diff')), scale, mp.outputs['Vector'])
    mul = nt.nodes.new('ShaderNodeMixRGB'); mul.blend_type = 'MULTIPLY'; mul.inputs['Fac'].default_value = 1
    mul.inputs['Color2'].default_value = (*tint, 1)
    nt.links.new(diff.outputs['Color'], mul.inputs['Color1']); nt.links.new(mul.outputs['Color'], p.inputs['Base Color'])
    if f('rough'):
        r = boxtex(nt, img(f('rough'), True), scale, mp.outputs['Vector'])
        mm = nt.nodes.new('ShaderNodeMath'); mm.operation = 'MULTIPLY'; mm.inputs[1].default_value = rough_mul
        nt.links.new(r.outputs['Color'], mm.inputs[0]); nt.links.new(mm.outputs[0], p.inputs['Roughness'])
    if f('nor'):
        nn = boxtex(nt, img(f('nor'), True), scale, mp.outputs['Vector'])
        nm = nt.nodes.new('ShaderNodeNormalMap'); nm.inputs['Strength'].default_value = nstr
        nt.links.new(nn.outputs['Color'], nm.inputs['Color']); nt.links.new(nm.outputs['Normal'], p.inputs['Normal'])
    return m

def shingles(name, c1, c2):
    m, nt, p = node_mat(name)
    tc = nt.nodes.new('ShaderNodeTexCoord')
    br = nt.nodes.new('ShaderNodeTexBrick')
    br.offset = 0.5; br.offset_frequency = 2
    br.inputs['Scale'].default_value = 1
    br.inputs['Brick Width'].default_value = 0.336
    br.inputs['Row Height'].default_value = 0.143
    br.inputs['Mortar Size'].default_value = 0.004
    br.inputs['Color1'].default_value = (*c1, 1); br.inputs['Color2'].default_value = (*c2, 1)
    br.inputs['Mortar'].default_value = (c1[0] * 0.5, c1[1] * 0.5, c1[2] * 0.5, 1)
    br.inputs['Bias'].default_value = 0.0
    nt.links.new(tc.outputs['UV'], br.inputs['Vector'])
    no = nt.nodes.new('ShaderNodeTexNoise'); no.inputs['Scale'].default_value = 900
    nt.links.new(tc.outputs['UV'], no.inputs['Vector'])
    mix = nt.nodes.new('ShaderNodeMixRGB'); mix.blend_type = 'OVERLAY'; mix.inputs['Fac'].default_value = 0.35
    nt.links.new(br.outputs['Color'], mix.inputs['Color1']); nt.links.new(no.outputs['Color'], mix.inputs['Color2'])
    nt.links.new(mix.outputs['Color'], p.inputs['Base Color'])
    p.inputs['Roughness'].default_value = 0.88
    sep = nt.nodes.new('ShaderNodeSeparateXYZ'); nt.links.new(tc.outputs['UV'], sep.inputs['Vector'])
    dv = nt.nodes.new('ShaderNodeMath'); dv.operation = 'DIVIDE'; dv.inputs[1].default_value = 0.143
    nt.links.new(sep.outputs['Y'], dv.inputs[0])
    fr = nt.nodes.new('ShaderNodeMath'); fr.operation = 'FRACT'; nt.links.new(dv.outputs[0], fr.inputs[0])
    inv = nt.nodes.new('ShaderNodeMath'); inv.operation = 'SUBTRACT'; inv.inputs[0].default_value = 1
    nt.links.new(fr.outputs[0], inv.inputs[1])
    gap = nt.nodes.new('ShaderNodeMath'); gap.operation = 'MULTIPLY_ADD'
    nt.links.new(br.outputs['Fac'], gap.inputs[0]); gap.inputs[1].default_value = -0.6
    nt.links.new(inv.outputs[0], gap.inputs[2])
    g2 = nt.nodes.new('ShaderNodeMath'); g2.operation = 'MULTIPLY_ADD'
    nt.links.new(no.outputs['Fac'], g2.inputs[0]); g2.inputs[1].default_value = 0.25
    nt.links.new(gap.outputs[0], g2.inputs[2])
    bu = nt.nodes.new('ShaderNodeBump'); bu.inputs['Distance'].default_value = 0.006; bu.inputs['Strength'].default_value = 1
    nt.links.new(g2.outputs[0], bu.inputs['Height']); nt.links.new(bu.outputs['Normal'], p.inputs['Normal'])
    return m

def cmu(name):
    m, nt, p = node_mat(name)
    tc = nt.nodes.new('ShaderNodeTexCoord'); sep = nt.nodes.new('ShaderNodeSeparateXYZ')
    nt.links.new(tc.outputs['Object'], sep.inputs['Vector'])
    ad = nt.nodes.new('ShaderNodeMath'); ad.operation = 'ADD'
    nt.links.new(sep.outputs['X'], ad.inputs[0]); nt.links.new(sep.outputs['Y'], ad.inputs[1])
    cb = nt.nodes.new('ShaderNodeCombineXYZ'); nt.links.new(ad.outputs[0], cb.inputs['X']); nt.links.new(sep.outputs['Z'], cb.inputs['Y'])
    br = nt.nodes.new('ShaderNodeTexBrick'); br.offset = 0.5
    br.inputs['Scale'].default_value = 1; br.inputs['Brick Width'].default_value = 0.406; br.inputs['Row Height'].default_value = 0.203
    br.inputs['Mortar Size'].default_value = 0.008
    br.inputs['Color1'].default_value = (0.40, 0.385, 0.35, 1); br.inputs['Color2'].default_value = (0.46, 0.44, 0.40, 1)
    br.inputs['Mortar'].default_value = (0.33, 0.323, 0.30, 1)
    nt.links.new(cb.outputs['Vector'], br.inputs['Vector'])
    no = nt.nodes.new('ShaderNodeTexNoise'); no.inputs['Scale'].default_value = 80
    nt.links.new(tc.outputs['Object'], no.inputs['Vector'])
    mix = nt.nodes.new('ShaderNodeMixRGB'); mix.blend_type = 'OVERLAY'; mix.inputs['Fac'].default_value = 0.3
    nt.links.new(br.outputs['Color'], mix.inputs['Color1']); nt.links.new(no.outputs['Color'], mix.inputs['Color2'])
    nt.links.new(mix.outputs['Color'], p.inputs['Base Color'])
    p.inputs['Roughness'].default_value = 0.92
    h = nt.nodes.new('ShaderNodeMath'); h.operation = 'MULTIPLY_ADD'
    nt.links.new(br.outputs['Fac'], h.inputs[0]); h.inputs[1].default_value = -1.0
    nt.links.new(no.outputs['Fac'], h.inputs[2])
    bu = nt.nodes.new('ShaderNodeBump'); bu.inputs['Distance'].default_value = 0.008
    nt.links.new(h.outputs[0], bu.inputs['Height']); nt.links.new(bu.outputs['Normal'], p.inputs['Normal'])
    return m

def wood(name):
    m, nt, p = node_mat(name)
    tc = nt.nodes.new('ShaderNodeTexCoord'); mp = nt.nodes.new('ShaderNodeMapping')
    mp.inputs['Scale'].default_value = (60, 1.5, 60)
    nt.links.new(tc.outputs['Object'], mp.inputs['Vector'])
    no = nt.nodes.new('ShaderNodeTexNoise'); no.inputs['Scale'].default_value = 1.2; no.inputs['Detail'].default_value = 8
    nt.links.new(mp.outputs['Vector'], no.inputs['Vector'])
    ramp = nt.nodes.new('ShaderNodeValToRGB')
    ramp.color_ramp.elements[0].color = (0.20, 0.10, 0.05, 1); ramp.color_ramp.elements[1].color = (0.42, 0.24, 0.13, 1)
    nt.links.new(no.outputs['Fac'], ramp.inputs['Fac']); nt.links.new(ramp.outputs['Color'], p.inputs['Base Color'])
    p.inputs['Roughness'].default_value = 0.75
    return m

M = {}
M['stucco'] = textured('stucco', 'white_stucco', 1.0, tint=(0.56, 0.585, 0.60), nstr=0.5)
M['stuccoBeige'] = textured('stuccoBeige', 'white_stucco', 1.0, tint=(0.66, 0.58, 0.47), nstr=0.5)
M['stuccoWhite'] = textured('stuccoWhite', 'white_stucco', 1.0, tint=(0.80, 0.79, 0.76), nstr=0.5)
M['stuccoSand'] = textured('stuccoSand', 'white_stucco', 1.0, tint=(0.70, 0.64, 0.55), nstr=0.5)
M['paint'] = flat('paint', (0.82, 0.82, 0.80), 0.8)
M['vinyl'] = flat('vinyl', (0.86, 0.86, 0.84), 0.32)
M['trim'] = flat('trim', (0.80, 0.80, 0.78), 0.45)
M['glass'] = flat('glass', (0.95, 0.97, 0.97), 0.0, **{'Transmission Weight': 1.0, 'IOR': 1.45})
M['frost'] = flat('frost', (0.95, 0.95, 0.95), 0.35, **{'Transmission Weight': 1.0, 'IOR': 1.45})
M['screen'] = flat('screen', (0.02, 0.02, 0.02), 0.8, **{'Alpha': 0.55})
M['door'] = flat('door', (0.055, 0.06, 0.065), 0.35, **{'Coat Weight': 0.3})
M['black'] = flat('black', (0.015, 0.015, 0.015), 0.4, 0.6)
M['steel'] = flat('steel', (0.75, 0.75, 0.75), 0.3, 1.0)
M['concrete'] = textured('concrete', 'brushed_concrete_03', 0.5, tint=(1.3, 1.3, 1.27))
M['slab'] = textured('slab', 'smooth_concrete_floor', 0.5, tint=(1.1, 1.1, 1.08))
M['mulch'] = textured('mulch', 'wood_chip_path', 1.0, tint=(0.8, 0.75, 0.7))
M['ground'] = textured('ground', 'grass_ground', 0.35, tint=(0.55, 0.85, 0.38))
M['lawnBase'] = textured('lawnBase', 'grass_ground', 0.35, tint=(0.22, 0.43, 0.17))
if MODE == 'portfolio':
    # A photographed 2 m patch supplies small exposed roots; a separate yard-scale mask
    # controls where turf actually thins, so the worn pattern never reads as a grid.
    nt = M['lawnBase'].node_tree
    base = nt.nodes['Principled BSDF'].inputs['Base Color']
    green = base.links[0].from_socket
    coord = nt.nodes.new('ShaderNodeTexCoord').outputs['Object']
    mapping = nt.nodes.new('ShaderNodeVectorMath'); mapping.operation = 'SCALE'
    mapping.inputs['Scale'].default_value = 0.5
    nt.links.new(coord, mapping.inputs[0])
    sparse = boxtex(nt, img(os.path.join(ASSETS, 'tex', 'sparse_grass', 'diff.jpg')), 0.5, mapping.outputs[0])
    wear = nt.nodes.new('ShaderNodeTexNoise'); wear.inputs['Scale'].default_value = 0.31
    wear.inputs['Detail'].default_value = 2
    nt.links.new(coord, wear.inputs['Vector'])
    areas = nt.nodes.new('ShaderNodeMapRange')
    areas.inputs['From Min'].default_value = 0.41; areas.inputs['From Max'].default_value = 0.75
    areas.inputs['To Max'].default_value = 0.25
    nt.links.new(wear.outputs['Fac'], areas.inputs['Value'])
    mix = nt.nodes.new('ShaderNodeMixRGB')
    nt.links.new(areas.outputs['Result'], mix.inputs['Fac'])
    nt.links.new(green, mix.inputs[1]); nt.links.new(sparse.outputs['Color'], mix.inputs[2])
    nt.links.new(mix.outputs[0], base)
M['shingle'] = shingles('shingle', (0.115, 0.118, 0.122), (0.16, 0.163, 0.168))
M['shingleDark'] = shingles('shingleDark', (0.07, 0.065, 0.06), (0.10, 0.095, 0.085))
M['shingleBrown'] = shingles('shingleBrown', (0.12, 0.09, 0.07), (0.16, 0.12, 0.09))
M['cmu'] = cmu('cmu')
M['cedar'] = wood('cedar')
M['floor'] = flat('floor', (0.48, 0.36, 0.24), 0.45)
M['orange'] = flat('orange', (0.85, 0.32, 0.02), 0.45, **{'Subsurface Weight': 0.15})
M['blinds'] = flat('blinds', (0.72, 0.72, 0.70), 0.6)
M['soffit'] = flat('soffit', (0.78, 0.78, 0.76), 0.6)
M['winDark'] = flat('winDark', (0.02, 0.025, 0.03), 0.08, 0.0, **{'Specular IOR Level': 0.7})

# ---------------------------------------------------------------- geometry batches
B = {}
def bm_for(mat):
    if mat not in B: B[mat] = bmesh.new()
    return B[mat]

def box(mat, x0, x1, y0, y1, z0, z1):
    bm = bm_for(mat)
    c = Vector(((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2))
    mtx = Matrix.Translation(c) @ Matrix.Diagonal((abs(x1 - x0), abs(y1 - y0), abs(z1 - z0), 1))
    bmesh.ops.create_cube(bm, size=1.0, matrix=mtx)

def lbox(mat, F, u0, u1, v0, v1, w0, w1):
    """box in a wall frame F = (origin, t, n): u along t, v up, w along outward n"""
    o, t, n = F
    bm = bm_for(mat)
    R = Matrix(((t.x, 0, n.x), (t.y, 0, n.y), (t.z, 1, n.z)))
    c = o + t * ((u0 + u1) / 2) + Vector((0, 0, (v0 + v1) / 2)) + n * ((w0 + w1) / 2)
    mtx = Matrix.Translation(c) @ R.to_4x4() @ Matrix.Diagonal((abs(u1 - u0), abs(v1 - v0), abs(w1 - w0), 1))
    bmesh.ops.create_cube(bm, size=1.0, matrix=mtx)

def prism(mat, poly_yz, x0, x1):
    bm = bm_for(mat)
    a = [bm.verts.new((x0, y, z)) for y, z in poly_yz]
    b = [bm.verts.new((x1, y, z)) for y, z in poly_yz]
    bm.faces.new(a[::-1]); bm.faces.new(b)
    k = len(a)
    for i in range(k):
        j = (i + 1) % k
        bm.faces.new((a[i], a[j], b[j], b[i]))

def finalize():
    for mat, bm in B.items():
        me = bpy.data.meshes.new(mat); bm.to_mesh(me); bm.free()
        ob = bpy.data.objects.new(mat, me); ob.data.materials.append(M[mat]); col.objects.link(ob)
        if MODE == 'portfolio' and mat in ('concrete', 'vinyl', 'trim', 'door', 'steel'):
            bevel = ob.modifiers.new('Edge highlights', 'BEVEL')
            bevel.width = 0.003 if mat == 'concrete' else 0.0015
            bevel.segments = 2
    B.clear()

def mesh_obj(name, bm, mats):
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new(name, me)
    for m in mats: ob.data.materials.append(M[m])
    col.objects.link(ob); return ob

def apply_mods(ob):
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
    ob.modifiers.clear(); old = ob.data; ob.data = me; bpy.data.meshes.remove(old)

# ---------------------------------------------------------------- building
def building(name, x0, x1, y0, y1, wall_top, stucco, roof_mat, openings, slope=3.5 / 12, eave=0.5, rake=0.3,
             interior=False, ridge='x', slab=0.183, t=0.137):
    """walls with real openings (exact boolean), gable roof with shingle UVs, fascia, gutters."""
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1, matrix=Matrix.Translation((cx, cy, (slab + wall_top) / 2)) @ Matrix.Diagonal((x1 - x0, y1 - y0, wall_top - slab, 1)))
    wall = mesh_obj(name + '_walls', bm, [stucco, 'paint'])
    cut = bpy.data.collections.new(name + '_cut')
    def cutter(cbx):
        b2 = bmesh.new()
        bmesh.ops.create_cube(b2, size=1, matrix=Matrix.Translation(((cbx[0] + cbx[1]) / 2, (cbx[2] + cbx[3]) / 2, (cbx[4] + cbx[5]) / 2)) @ Matrix.Diagonal((cbx[1] - cbx[0], cbx[3] - cbx[2], cbx[5] - cbx[4], 1)))
        me = bpy.data.meshes.new('c'); b2.to_mesh(me); b2.free()
        cut.objects.link(bpy.data.objects.new('c', me))
    cutter((x0 + t, x1 - t, y0 + t, y1 - t, slab - 1, wall_top + 1))
    frames = []
    for (side, a, zc, w, h, kind) in openings:
        if side == 'F': o, tt, n = Vector((a, y0, zc)), Vector((1, 0, 0)), Vector((0, -1, 0))
        elif side == 'B': o, tt, n = Vector((a, y1, zc)), Vector((-1, 0, 0)), Vector((0, 1, 0))
        elif side == 'L': o, tt, n = Vector((x0, a, zc)), Vector((0, -1, 0)), Vector((-1, 0, 0))
        else: o, tt, n = Vector((x1, a, zc)), Vector((0, 1, 0)), Vector((1, 0, 0))
        if interior or kind == 'door':
            p0 = o - tt * (w / 2) - n * (t + 0.05) + Vector((0, 0, -h / 2)); p1 = o + tt * (w / 2) + n * 0.05 + Vector((0, 0, h / 2))
            cutter((min(p0.x, p1.x), max(p0.x, p1.x), min(p0.y, p1.y), max(p0.y, p1.y), p0.z, p1.z))
        frames.append(((o, tt, n), w, h, kind))
    md = wall.modifiers.new('cut', 'BOOLEAN'); md.operation = 'DIFFERENCE'; md.operand_type = 'COLLECTION'; md.collection = cut; md.solver = 'EXACT'
    apply_mods(wall)
    for ob in list(cut.objects): bpy.data.objects.remove(ob)
    bpy.data.collections.remove(cut)
    for p in wall.data.polygons:  # inner faces painted
        c = p.center
        if x0 + t - 0.002 <= c.x <= x1 - t + 0.002 and y0 + t - 0.002 <= c.y <= y1 - t + 0.002: p.material_index = 1
    # slab edge + weep screed
    box('slab', x0 - 0.01, x1 + 0.01, y0 - 0.01, y1 + 0.01, -0.05, slab)
    for (a0, a1, b0, b1) in ((x0 - 0.012, x1 + 0.012, y0 - 0.012, y0), (x0 - 0.012, x1 + 0.012, y1, y1 + 0.012), (x0 - 0.012, x0, y0, y1), (x1, x1 + 0.012, y0, y1)):
        box('steel', a0, a1, b0, b1, slab - 0.005, slab + 0.035)
    for (F, w, h, kind) in frames:
        recess = -0.03 if interior else 0.004
        if kind == 'door':
            hw = w / 2
            lbox('trim', F, -hw - 0.06, -hw, -h / 2, h / 2 + 0.06, -0.02, 0.012)
            lbox('trim', F, hw, hw + 0.06, -h / 2, h / 2 + 0.06, -0.02, 0.012)
            lbox('trim', F, -hw - 0.06, hw + 0.06, h / 2, h / 2 + 0.06, -0.02, 0.012)
            lbox('door', F, -hw, hw, -h / 2, h / 2, -0.09, -0.045)
            for i in range(6):
                v = -h / 2 + 0.33 + i * 0.27
                lbox('frost', F, hw - 0.36, hw - 0.08, v, v + 0.06, -0.093, -0.042)
            lbox('steel', F, -hw + 0.06, -hw + 0.2, -0.02, 0.0, -0.045, -0.0)
            lbox('steel', F, -hw + 0.06, -hw + 0.08, -0.02, 0.04, -0.045, -0.02)
            continue
        hw, hh, fw = w / 2, h / 2, 0.055
        if not interior:
            lbox('winDark', F, -hw, hw, -hh, hh, -0.01, recess)
        # outer frame
        lbox('vinyl', F, -hw, hw, hh - fw, hh, -0.08, recess + 0.012)
        lbox('vinyl', F, -hw, hw, -hh, -hh + fw, -0.08, recess + 0.012)
        lbox('vinyl', F, -hw, -hw + fw, -hh, hh, -0.08, recess + 0.012)
        lbox('vinyl', F, hw - fw, hw, -hh, hh, -0.08, recess + 0.012)
        if kind == 'small':
            lbox('frost' if interior else 'winDark', F, -hw + fw, hw - fw, -hh + fw, hh - fw, -0.05, -0.044)
            continue
        if not interior:
            lbox('vinyl', F, -0.02, 0.02, -hh, hh, -0.06, recess + 0.008)
            continue
        if kind == 'hung':  # single hung: meeting rail across
            lbox('vinyl', F, -hw + fw, hw - fw, -0.025, 0.025, -0.06, -0.02)
            lbox('glass', F, -hw + fw, hw - fw, -hh + fw, hh - fw, -0.05, -0.044)
            lbox('screen', F, -hw + fw, hw - fw, -hh + fw, 0, -0.025, -0.022)
            continue
        # horizontal slider: two sashes, the left one behind, screen on the right half
        lbox('vinyl', F, -0.03, 0.03, -hh + fw, hh - fw, -0.065, -0.015)
        lbox('vinyl', F, -hw + fw, hw - fw, -hh + fw, -hh + fw + 0.03, -0.065, -0.015)
        lbox('vinyl', F, -hw + fw, hw - fw, hh - fw - 0.03, hh - fw, -0.065, -0.015)
        lbox('glass', F, -hw + fw, 0, -hh + fw, hh - fw, -0.058, -0.052)
        lbox('glass', F, 0, hw - fw, -hh + fw, hh - fw, -0.036, -0.030)
        lbox('screen', F, 0.02, hw - fw, -hh + fw, hh - fw, -0.018, -0.016)
    # roof
    if ridge == 'x':
        L0, L1, W0, W1 = x0 - rake, x1 + rake, y0 - eave, y1 + eave
        half = (y1 - y0) / 2
    else:
        L0, L1, W0, W1 = y0 - rake, y1 + rake, x0 - eave, x1 + eave
        half = (x1 - x0) / 2
    ztw = wall_top + 0.10 + 0.14  # roof top surface at the wall line
    z_r = ztw + half * slope; z_e = ztw - eave * slope
    run = half + eave
    def P(l, wcoord, z):
        return (l, wcoord, z) if ridge == 'x' else (wcoord, l, z)
    rb = bmesh.new(); uv = rb.loops.layers.uv.new()
    mid = (W0 + W1) / 2
    for sgn in (-1, 1):
        e = mid + sgn * run
        vs = [rb.verts.new(P(L0, e, z_e)), rb.verts.new(P(L1, e, z_e)), rb.verts.new(P(L1, mid, z_r)), rb.verts.new(P(L0, mid, z_r))]
        if (sgn > 0) == (ridge == 'x'): vs = [vs[1], vs[0], vs[3], vs[2]]
        f = rb.faces.new(vs)
        f.normal_update()
        if f.normal.z < 0: f.normal_flip()
        slen = math.hypot(run, z_r - z_e)
        for lp in f.loops:
            co = lp.vert.co
            l = co.x if ridge == 'x' else co.y
            wv = co.y if ridge == 'x' else co.x
            d = abs(wv - e) / run * slen
            lp[uv].uv = (l * sgn, d)
    roof = mesh_obj(name + '_roof', rb, [roof_mat, 'soffit', 'trim'])
    so = roof.modifiers.new('th', 'SOLIDIFY'); so.thickness = 0.14; so.offset = -1; so.material_offset = 1; so.material_offset_rim = 2
    # ridge cap
    if ridge == 'x': box(roof_mat, L0, L1, mid - 0.16, mid + 0.16, z_r - 0.03, z_r + 0.03)
    else: box(roof_mat, mid - 0.16, mid + 0.16, L0, L1, z_r - 0.03, z_r + 0.03)
    # gables (stucco) + barge boards
    zu_w = ztw - 0.145; zu_r = z_r - 0.145
    poly = [(W0 + eave, slab + 0.01), (W1 - eave, slab + 0.01), (W1 - eave, zu_w), (mid, zu_r), (W0 + eave, zu_w)]
    poly = [(a, wall_top - 0.01) if i < 2 else (a, b) for i, (a, b) in enumerate(poly)]
    def gab(mat, pl, a0, a1):
        if ridge == 'x': prism(mat, pl, a0, a1)
        else:
            bm = bm_for(mat)
            a = [bm.verts.new((y, a0, z)) for y, z in pl]; b = [bm.verts.new((y, a1, z)) for y, z in pl]
            bm.faces.new(a); bm.faces.new(b[::-1])
            for i in range(len(a)):
                j = (i + 1) % len(a); bm.faces.new((a[j], a[i], b[i], b[j]))
    e0, e1 = (x0, x1) if ridge == 'x' else (y0, y1)
    gab(stucco, poly, e0, e0 + t); gab(stucco, poly, e1 - t, e1)
    barge = [(W0, z_e), (mid, z_r), (W1, z_e), (W1, z_e - 0.2), (mid, z_r - 0.2), (W0, z_e - 0.2)]
    gab('trim', barge, L0 - 0.001, L0 + 0.035); gab('trim', barge, L1 - 0.035, L1 + 0.001)
    # fascia + gutters + downspouts on the eaves
    for sgn in (-1, 1):
        e = mid + sgn * run
        if ridge == 'x':
            box('trim', L0, L1, min(e, e + sgn * 0.03), max(e, e + sgn * 0.03), z_e - 0.21, z_e + 0.01)
            g0, g1 = e + sgn * 0.03, e + sgn * 0.16
            box('trim', L0 + 0.02, L1 - 0.02, min(g0, g1), max(g0, g1), z_e - 0.17, z_e - 0.04)
            for xx in (x0 + 0.12, x1 - 0.12):
                wy = y0 if sgn < 0 else y1
                box('trim', xx - 0.04, xx + 0.04, min(wy, wy + sgn * 0.07), max(wy, wy + sgn * 0.07), slab + 0.12, z_e - 0.12)
                box('trim', xx - 0.04, xx + 0.04, min(wy + sgn * 0.02, g1), max(wy + sgn * 0.02, g1), z_e - 0.22, z_e - 0.13)
                box('trim', xx - 0.045, xx + 0.045, min(wy, wy + sgn * 0.35), max(wy, wy + sgn * 0.35), slab + 0.02, slab + 0.1)
        else:
            box('trim', min(e, e + sgn * 0.03), max(e, e + sgn * 0.03), L0, L1, z_e - 0.21, z_e + 0.01)
            g0, g1 = e + sgn * 0.03, e + sgn * 0.16
            box('trim', min(g0, g1), max(g0, g1), L0 + 0.02, L1 - 0.02, z_e - 0.17, z_e - 0.04)
    return frames

# ---------------------------------------------------------------- the ADU (default design: 800 sq ft, 2 bed)
X, Y, WT = 5.258, 3.649, 2.926
adu_open = [
    ('L', -1.28, 1.707, 1.524, 1.524, 'slider'),
    ('B', -3.682, 1.859, 1.219, 0.914, 'slider'),
    ('F', -3.255, 1.707, 1.372, 1.524, 'slider'),
    ('F', -0.792, 0.183 + 1.067, 0.914, 2.134, 'door'),
    ('B', 1.247, 1.783, 1.219, 1.372, 'slider'),
    ('F', 2.14, 2.012, 0.762, 0.61, 'small'),
    ('B', 3.877, 1.783, 1.219, 1.372, 'slider'),
    ('R', -1.369, 1.707, 0.61, 1.219, 'hung'),
    ('R', 1.372, 1.783, 1.219, 1.372, 'slider'),
]
building('adu', -X, X, -Y, Y, WT, 'stucco', 'shingle', adu_open, interior=True)
# interior: floor, ceiling, a partition, blinds half-drawn in the living window
box('floor', -X + 0.14, X - 0.14, -Y + 0.14, Y - 0.14, 0.183, 0.192)
box('paint', -X + 0.14, X - 0.14, -Y + 0.14, Y - 0.14, 2.74, 2.76)
box('paint', -1.6, -1.48, -Y + 0.14, Y - 0.14, 0.19, 2.74)
box('paint', 0.6, X - 0.14, 0.2, 0.32, 0.19, 2.74)
for i in range(9):
    xx = -3.255 - 0.62 + i * 0.09
    box('blinds', xx, xx + 0.075, -Y + 0.2, -Y + 0.205, 0.95, 2.55)
box('paint', 2.4, 4.6, 2.9, Y - 0.14, 0.19, 0.95)          # kitchen run
box('steel', 2.4, 4.6, 2.85, Y - 0.14, 0.95, 0.98)
# wall lanterns + gable vent + door landing
for (lx, ly) in ((-0.792 + 0.457 + 0.22, -Y), ):
    box('black', lx - 0.07, lx + 0.07, ly - 0.12, ly, 1.95, 2.28)
    box('frost', lx - 0.055, lx + 0.055, ly - 0.115, ly - 0.005, 1.99, 2.24)
box('black', X, X + 0.12, -0.07, 0.07, 2.0, 2.3)
box('trim', X, X + 0.03, -0.25, 0.25, 3.35, 3.65)
for i in range(5):
    box('black', X + 0.03, X + 0.035, -0.22, 0.22, 3.38 + i * 0.055, 3.40 + i * 0.055)
box('concrete', -0.792 - 0.75, -0.792 + 0.75, -Y - 1.05, -Y, 0.04, 0.11)

# ---------------------------------------------------------------- main house + neighbors
main_open = [('R', -11.2, 1.737, 1.219, 1.402, 'slider'), ('B', -17.0, 1.737, 1.524, 1.219, 'slider'),
             ('B', -13.4, 1.737, 1.219, 1.219, 'slider'), ('F', -16.84, 1.737, 1.219, 1.402, 'slider')]
building('main', -18.96, -10.61, -15.85, -6.55, WT, 'stuccoBeige', 'shingleDark', main_open, slope=4 / 12, eave=0.45)
NB = [((-16, -4, 12, 21), 'stuccoWhite', 'shingleBrown', 'x'), ((1, 13, 13.5, 22), 'stuccoSand', 'shingle', 'y'),
      ((16.5, 26, -8, 4), 'stucco', 'shingleDark', 'y'), ((-31, -21, 14, 25), 'stuccoBeige', 'shingle', 'x'),
      ((18, 28, 12, 22), 'stuccoWhite', 'shingleDark', 'x'), ((-9, 5, 30, 39), 'stuccoSand', 'shingleBrown', 'x'),
      ((13, 24, 30, 40), 'stuccoBeige', 'shingle', 'y'), ((30, 40, -10, 2), 'stuccoSand', 'shingleBrown', 'y'),
      ((-35, -24, -2, 8), 'stuccoWhite', 'shingle', 'y')]
for i, ((a0, a1, b0, b1), st, rf, rd) in enumerate(NB):
    if b0 >= 12: b0, b1 = b0 + 5, b1 + 5
    ops = []
    for k in range(3):
        ops.append(('F', a0 + (a1 - a0) * (k + 0.5) / 3, 1.7, 1.2, 1.2, 'slider'))
        ops.append(('B', a0 + (a1 - a0) * (k + 0.5) / 3, 1.7, 1.2, 1.2, 'slider'))
    ops.append(('R', (b0 + b1) / 2, 1.7, 1.2, 1.2, 'slider')); ops.append(('L', (b0 + b1) / 2, 1.7, 1.2, 1.2, 'slider'))
    building('nb%d' % i, a0, a1, b0, b1, WT, st, rf, ops, slope=4 / 12, eave=0.45, ridge=rd)

# ---------------------------------------------------------------- yard hardscape
xs = [-6.26, -3.8, -1.3, 1.2, 3.6, 5.45, 6.15, 6.26]
ys = [-6.9, -4.6, -3.28, -1.0, 1.2, 3.28, 4.64]
for i in range(len(xs) - 1):
    for j in range(len(ys) - 1):
        if xs[i] == 5.45 and -3.28 <= ys[j] < 3.28: continue
        box('concrete', xs[i] + 0.005, xs[i + 1] - 0.005, ys[j] + 0.005, ys[j + 1] - 0.005, -0.06, 0.04)
box('mulch', 5.45, 6.15, -3.28, 3.28, -0.05, 0.03)
box('mulch', -7.0, 6.2, 6.25, 7.35, -0.05, 0.03)
for yy in (-7.25, -8.05, -8.84, -9.63, -10.42):
    xx = -0.884 if round(yy * 100) % 2 else -0.701
    box('slab', xx - 0.457, xx + 0.457, yy - 0.274, yy + 0.274, -0.04, 0.035)
box('concrete', -11.28, -7.62, -26, -15.76, -0.06, 0.035)
box('concrete', -10.61, -7.62, -15.76, -6.55, -0.06, 0.035)
# walls/fences: CMU back + left, horizontal cedar on the right
box('cmu', -20.7, 10.97, 8.34, 8.54, 0, 1.83); box('cmu', -20.75, 11.02, 8.31, 8.57, 1.83, 1.88)
box('cmu', -20.8, -20.6, -14.5, 8.34, 0, 1.83); box('cmu', -20.83, -20.57, -14.5, 8.57, 1.83, 1.88)
for k in range(11):
    yy = -14.5 + k * 2.29
    box('cedar', 10.93, 11.02, yy - 0.045, yy + 0.045, 0, 1.9)
for k in range(12):
    z0 = 0.06 + k * 0.152
    box('cedar', 10.90, 10.92, -14.5, 8.34, z0, z0 + 0.14)
finalize()

# ---------------------------------------------------------------- ground + lawn with real blades
# The turf continues under the pavers and the clipped edge of the blade emitter.
# Give the whole property the same base material to avoid a pale outline at those edges.
gb = bmesh.new()
grid = [[gb.verts.new((x, y, -0.01)) for x in (-150, -20.65, 10.91, 150)]
        for y in (-150, -14.5, 8.40, 150)]
for j in range(3):
    for i in range(3):
        face = gb.faces.new((grid[j][i], grid[j][i + 1], grid[j + 1][i + 1], grid[j + 1][i]))
        face.material_index = int(i == 1 and j == 1)
ground = mesh_obj('ground', gb, ['ground', 'lawnBase'])
EX = [(-6.3, 6.3, -6.95, 4.7), (-7.05, 6.25, 6.2, 7.4), (-19.1, -10.5, -16, -6.4), (-11.4, -7.5, -26, -6.4), (10.85, 12, -15, 9), (-21, -20.5, -15, 9)]
EX += [((-0.884 if round(yy * 100) % 2 else -0.701) - 0.47, (-0.884 if round(yy * 100) % 2 else -0.701) + 0.47, yy - 0.29, yy + 0.29) for yy in (-7.25, -8.05, -8.84, -9.63, -10.42)]
lb = bmesh.new(); step = 0.25
nx, ny = int((10.85 + 20.55) / step), int((8.3 + 14.5) / step)
for i in range(nx):
    for j in range(ny):
        x0 = -20.55 + i * step; y0 = -14.5 + j * step; cx, cy = x0 + step / 2, y0 + step / 2
        if any(a <= cx <= b and c <= cy <= d for a, b, c, d in EX): continue
        v = [lb.verts.new((x0, y0, 0)), lb.verts.new((x0 + step, y0, 0)), lb.verts.new((x0 + step, y0 + step, 0)), lb.verts.new((x0, y0 + step, 0))]
        lb.faces.new(v)
bmesh.ops.remove_doubles(lb, verts=lb.verts, dist=1e-4)
mb, nt, p = node_mat('blade2')
hi = nt.nodes.new('ShaderNodeHairInfo')
ramp = nt.nodes.new('ShaderNodeValToRGB'); el = ramp.color_ramp.elements
el[0].color = (0.03, 0.09, 0.01, 1); el[1].color = (0.09, 0.2, 0.03, 1)
e2 = el.new(0.55); e2.color = (0.06, 0.16, 0.02, 1)
e3 = el.new(0.92); e3.color = (0.15, 0.2, 0.05, 1)
nt.links.new(hi.outputs['Random'], ramp.inputs['Fac'])
dk = nt.nodes.new('ShaderNodeMixRGB'); dk.blend_type = 'MULTIPLY'
nt.links.new(ramp.outputs['Color'], dk.inputs['Color1']); dk.inputs['Color2'].default_value = (0.55, 0.55, 0.55, 1)
inv = nt.nodes.new('ShaderNodeMath'); inv.operation = 'SUBTRACT'; inv.inputs[0].default_value = 1
nt.links.new(hi.outputs['Intercept'], inv.inputs[1]); nt.links.new(inv.outputs[0], dk.inputs['Fac'])
nt.links.new(dk.outputs['Color'], p.inputs['Base Color'])
p.inputs['Roughness'].default_value = 0.5
p.inputs['Subsurface Weight'].default_value = 0.2
M['blade2'] = mb
lawn = mesh_obj('lawn', lb, ['lawnBase', 'blade2'])
lawn.location.z = -0.005
psm = lawn.modifiers.new('grass', 'PARTICLE_SYSTEM'); st = lawn.particle_systems[0].settings
st.type = 'HAIR'; st.use_advanced_hair = False
st.count = 70000 if MODE == 'final' else 24000
st.hair_length = 0.075; st.emit_from = 'FACE'; st.distribution = 'RAND'; st.use_emit_random = True
pass
st.child_type = 'INTERPOLATED'; st.rendered_child_count = 22 if MODE == 'final' else 5; st.child_percent = 1
st.child_length = 1.0; st.child_length_threshold = 0.25
st.roughness_1 = 0.02; st.roughness_endpoint = 0.02; st.roughness_2 = 0.015
st.root_radius = 1.0; st.tip_radius = 0.0; st.radius_scale = 0.0045
st.material = 2; st.display_step = 2; st.render_step = 3 if MODE == 'final' else 1
sc.cycles_curves.shape = 'RIBBONS'; sc.cycles_curves.subdivisions = 2

# ---------------------------------------------------------------- CC0 plants and props (Poly Haven)
by_base = {}
for f in glob.glob(os.path.join(ASSETS, 'models', '**', '*'), recursive=True):
    by_base.setdefault(os.path.basename(f), f)
def load(model, names):
    path = glob.glob(os.path.join(ASSETS, 'models', model, '*.blend'))[0]
    with bpy.data.libraries.load(path, link=False) as (src, dst):
        dst.objects = [n for n in src.objects if n in names]
    return {o.name.split('.')[0]: o for o in dst.objects if o}
def place(tmpl, loc, rz=0.0, s=1.0):
    o = tmpl.copy()
    base = tmpl.matrix_world.copy(); base.translation = (0, 0, 0)
    o.matrix_world = Matrix.Translation(loc) @ Matrix.Rotation(rz, 4, 'Z') @ Matrix.Scale(s, 4) @ base
    col.objects.link(o); return o

def tree_source(model, parts):
    """Keep photographed branch and leaf meshes instanced, including across neighboring lots."""
    grove = bpy.data.collections.new(model)
    for ob in load(model, parts).values():
        ob.location = (0, 0, 0)
        ob.hide_render = False
        for modifier in ob.modifiers:
            if modifier.type != 'NODES': continue
            graph = modifier.node_group
            for output in (node for node in graph.nodes if node.type == 'GROUP_OUTPUT'):
                socket = output.inputs.get('Geometry')
                if socket is None or not socket.is_linked: continue
                source = socket.links[0].from_node
                if source.bl_idname == 'GeometryNodeRealizeInstances':
                    graph.links.new(source.inputs['Geometry'].links[0].from_socket, socket)
        grove.objects.link(ob)
    return grove

def place_tree(grove, loc, rz, scale):
    tree = bpy.data.objects.new(grove.name, None)
    tree.instance_type = 'COLLECTION'; tree.instance_collection = grove
    tree.location = loc; tree.rotation_euler.z = rz; tree.scale = (scale,) * 3
    col.objects.link(tree)
    return tree

isl = tree_source('island_tree_01', ['island_tree_01_geometry_nodes'])
jac = tree_source('jacaranda_tree', ['jacaranda_tree_geometry_nodes'])
tsm = tree_source('tree_small_02', ['tree_small_02_LOD1', 'tree_small_02_trunk'])
shr2 = load('shrub_02', ['shrub_02_%s_LOD0' % k for k in 'abcd'])
shr4 = load('shrub_04', ['shrub_04_%s_LOD0' % k for k in 'abcd'])
peri = load('periwinkle_plant', ['periwinkle_plant_0%d_LOD0' % k for k in range(1, 7)])
pot = load('potted_plant_02', ['potted_plant_02_pot', 'potted_plant_02_leaves', 'potted_plant_02_dirt'])
seat = load('outdoor_table_chair_set_01', ['outdoor_table_chair_set_01_table', 'outdoor_table_chair_set_01_chair_01', 'outdoor_table_chair_set_01_chair_02'])

def tree_jac(loc, rz, s):
    place_tree(jac, loc, rz, s)
def tree_small(loc, rz, s):
    place_tree(tsm, loc, rz, s)

# orange tree (left of the ADU, in the lawn) with fruit
otree = place_tree(isl, (-8.2, -2.6, 0), 0.6, 1.05)
bpy.context.view_layer.update()
# Branch tips in this source are shared instances. Anchor each fruit to one actual leaf cluster.
cand = [inst.matrix_world.translation.copy() for inst in bpy.context.evaluated_depsgraph_get().object_instances
        if inst.is_instance and 'island_tree_01_leaves' in inst.object.name and inst.matrix_world.translation.z > 2.1]
ob_ = bmesh.new()
for leaf in random.sample(cand, min(195, len(cand))):
    radius = random.uniform(0.036, 0.049)
    center = leaf - Vector((0, 0, radius))
    bmesh.ops.create_uvsphere(ob_, u_segments=10, v_segments=6, radius=radius, matrix=Matrix.Translation(center))
mesh_obj('oranges', ob_, ['orange'])
tree_small((8.6, 6.2, 0), 1.2, 1.0)
tree_jac((-2.5, 11.6, 0), 2.1, 0.42)
# background trees
BG = [(-12, 12.5, 'i'), (5, 13, 's'), (-24, 15, 'j'), (11, 15, 'i'), (-20, 10.5, 'i'), (8.5, 11.2, 's'), (14.5, 9.2, 'i'), (25, 6, 'j'), (14, -12, 's'), (31, -3, 'i'), (-12, 27, 'j'),
      (3, 27, 'i'), (22, 26, 's'), (-26, 30, 'i'), (36, 18, 'j'), (0, 46, 'i'), (-20, 45, 's'), (20, 47, 'j'), (-36, 10, 'i'),
      (42, 30, 'i'), (-8, 55, 'j'), (30, 52, 'i'), (13, 2.5, 'i'), (-28, -8, 's')]
for (x, y, k) in BG:
    r = random.uniform(0, 6.28); s = random.uniform(0.85, 1.3)
    if k == 'i': place_tree(isl, (x, y, 0), r, s * 1.25)
    elif k == 's': tree_small((x, y, 0), r, s * 1.2)
    else: tree_jac((x, y, 0), r, s * 0.38)
# back bed: shrub_02 row; right bed: periwinkle + shrub_04
s2 = list(shr2.values())
for k in range(12):
    place(random.choice(s2), (-6.5 + k * 1.1 + random.uniform(-0.1, 0.1), 6.8 + random.uniform(-0.1, 0.1), 0.02), random.uniform(0, 6.28), random.uniform(0.6, 0.8))
pv, s4 = list(peri.values()), list(shr4.values())
yy = -3.1
while yy < 3.15:
    if random.random() < 0.6: place(random.choice(pv), (5.8 + random.uniform(-0.12, 0.12), yy, 0.02), random.uniform(0, 6.28), random.uniform(1.5, 1.9))
    else: place(random.choice(s4), (5.8 + random.uniform(-0.1, 0.1), yy, 0.02), random.uniform(0, 6.28), random.uniform(1.8, 2.3))
    yy += random.uniform(0.26, 0.36)
for o in pot.values(): place(o, (0.05, -Y - 0.35, 0.04), 0.4, 1.0)
for o in seat.values(): place(o, (3.2, -5.5, 0.04), 0.35, 1.0)

# re-point textures of appended assets
miss = 0
for im in bpy.data.images:
    if im.source != 'FILE': continue
    pth = bpy.path.abspath(im.filepath)
    if not os.path.exists(pth):
        alt = by_base.get(os.path.basename(pth))
        if alt: im.filepath = alt; im.reload()
        else: miss += 1
print('missing images', miss, 'objects', len(bpy.data.objects), 't', round(time.time() - T0, 1))

# ---------------------------------------------------------------- sky: real HDRI, rotated so the sun comes from front-left
hdr = glob.glob(os.path.join(ASSETS, 'hdri', '*.hdr'))[0]
him = bpy.data.images.load(hdr)
W, H = him.size
px = np.empty(W * H * 4, np.float32); him.pixels.foreach_get(px); px = px.reshape(H, W, 4)
lum = px[..., 0] * 0.2126 + px[..., 1] * 0.7152 + px[..., 2] * 0.0722
r_, c_ = np.unravel_index(np.argmax(lum), lum.shape)
phi_s = 2 * math.pi * (0.5 - (c_ + 0.5) / W); elev = math.pi * ((r_ + 0.5) / H - 0.5)
phi_want = math.radians(-135)
print('sun az %.1f el %.1f' % (math.degrees(phi_s), math.degrees(elev)))
w = bpy.data.worlds.new('sky'); sc.world = w; w.use_nodes = True
wn = w.node_tree; bg = wn.nodes['Background']
tc = wn.nodes.new('ShaderNodeTexCoord'); mp = wn.nodes.new('ShaderNodeMapping'); env = wn.nodes.new('ShaderNodeTexEnvironment')
env.image = him; mp.inputs['Rotation'].default_value = (0, 0, phi_s - phi_want)
wn.links.new(tc.outputs['Generated'], mp.inputs['Vector']); wn.links.new(mp.outputs['Vector'], env.inputs['Vector'])
wn.links.new(env.outputs['Color'], bg.inputs['Color']); bg.inputs['Strength'].default_value = 1.0

# ---------------------------------------------------------------- camera (the configurator's angle, a bit closer)
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); col.objects.link(cam); sc.camera = cam
tgt = Vector((0.2, -0.6, 1.25)); dist, el_, az = 25.5, math.radians(21), math.radians(-54.5)
cam.location = tgt + dist * Vector((math.cos(el_) * math.cos(az), math.cos(el_) * math.sin(az), math.sin(el_)))
cam.rotation_euler = (tgt - cam.location).to_track_quat('-Z', 'Y').to_euler()
cam.data.lens = 40; cam.data.sensor_fit = 'HORIZONTAL'; cam.data.sensor_width = 36
cam.data.clip_end = 500

# ---------------------------------------------------------------- render
r = sc.render; r.engine = 'CYCLES'
sc.cycles.device = 'CPU'
if MODE == 'portfolio': r.resolution_x, r.resolution_y, sc.cycles.samples = 1920, 1200, 48
elif MODE == 'final': r.resolution_x, r.resolution_y, sc.cycles.samples = 1600, 1000, 128
else: r.resolution_x, r.resolution_y, sc.cycles.samples = 800, 500, 24
r.resolution_percentage = 100
sc.cycles.use_adaptive_sampling = True; sc.cycles.adaptive_threshold = 0.02
sc.cycles.debug_use_compact_bvh = True
sc.cycles.use_denoising = True
try: sc.cycles.denoiser = 'OPENIMAGEDENOISE'
except Exception as e: print('denoiser', e)
sc.cycles.max_bounces = 8; sc.cycles.transparent_max_bounces = 32; sc.cycles.diffuse_bounces = 3; sc.cycles.glossy_bounces = 3
sc.cycles.caustics_reflective = False; sc.cycles.caustics_refractive = False
sc.cycles.blur_glossy = 1.0
sc.view_settings.view_transform = 'AgX'
for lk in ('AgX - Medium High Contrast', 'Medium High Contrast'):
    try: sc.view_settings.look = lk; break
    except Exception: pass
sc.view_settings.exposure = 0.0
r.image_settings.file_format = 'PNG'; r.filepath = OUT
print('setup', round(time.time() - T0, 1))
if MODE == 'final': bpy.ops.wm.save_as_mainfile(filepath=os.path.join(os.path.dirname(OUT), 'adu_look.blend'))
bpy.ops.render.render(write_still=True)
print('done', round(time.time() - T0, 1))
