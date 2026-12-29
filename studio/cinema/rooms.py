"""Path-traced rooms, built from the ship's own meshes.

Imported by shoot.py. Metres, Z up, the foot of the Grand Staircase at the origin.
"""
import bpy, json, math, os, sys
import numpy as np
from mathutils import Vector, Matrix
D = os.path.abspath(sys.argv[1]) + '/'
O = np.array([97.93, 0, 15.488673])
META = {}
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
WOOD = {15, 16, 34, 35, 59, 68, 69}

def part_planes(name, pos, f):
    """Two boards lying in exactly one plane shade each other black in a path tracer.
    Sink every board after the first by a fraction of a millimetre."""
    t = pos[f]; n = np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]); area = np.linalg.norm(n, axis=1); ok = area > 4e-4
    n = n / (area[:, None] + 1e-20); ax = np.abs(n).argmax(1); flat = ok & (np.abs(n).max(1) > .99995)
    d = t.mean(1)[np.arange(len(f)), ax]
    root = np.arange(len(pos))
    def find(i):
        while root[i] != i: root[i] = root[root[i]]; i = root[i]
        return i
    todo = np.where(flat)[0]
    for i in todo:
        a, b, c = (find(v) for v in f[i]); root[b] = a; root[find(c)] = find(a)
    boards = {}
    for i in todo: boards.setdefault((find(f[i, 0]), ax[i]), []).append(i)
    plane = {}
    for (r, a), tri in boards.items():
        tri = np.array(tri); q = pos[f[tri]].reshape(-1, 3); o = [k for k in range(3) if k != a]
        if np.ptp(q[:, a]) < .0012: plane.setdefault((a, round(float(d[tri[0]]) / .002)), []).append((area[tri].sum(), tri, q[:, o].min(0), q[:, o].max(0)))
    out = pos.copy(); moved = 0
    for (a, k), here in plane.items():
        here.sort(key=lambda b: -b[0]); lo = np.array([b[2] for b in here]); hi = np.array([b[3] for b in here]); level = np.zeros(len(here), int)
        for i in range(1, len(here)):
            hit = (np.minimum(hi[i], hi[:i]) - np.maximum(lo[i], lo[:i]) > .004).all(1)
            if not hit.any(): continue
            level[i] = level[:i][hit].max() + 1; tri = here[i][1]
            v = np.unique(f[tri]); out[v, a] -= np.sign(n[tri[0], a]) * .0007 * min(level[i], 4); moved += 1
    print(name, 'boards parted', moved)
    return out

def load(name):
    META[name] = json.load(open(D + 'geo/' + name + '.json'))
    raw = np.fromfile(D + 'geo/' + name + '.v', np.uint8).reshape(-1, 24)
    pos = raw[:, :12].copy().view('<f4').reshape(-1, 3) - O
    o = np.clip(raw[:, 12:16].copy().view('<i2').reshape(-1, 2) / 32767, -1, 1)
    n = np.c_[o, 1 - np.abs(o).sum(1)]
    fold = np.clip(-n[:, 2], 0, 1)
    n[:, 0] += np.where(n[:, 0] >= 0, -fold, fold); n[:, 1] += np.where(n[:, 1] >= 0, -fold, fold)
    n /= np.linalg.norm(n, axis=1)[:, None]
    f = np.fromfile(D + 'geo/' + name + '.f', '<u4').reshape(-1, 3).astype(np.int64)
    gid = np.zeros(len(f), int)
    for i, g in enumerate(META[name]['groups']): gid[g['offset'] // 3:(g['offset'] + g['count']) // 3] = i
    return part_planes(name, pos, f), n, raw[:, 16:20], raw[:, 20:24], f, gid

def grain(p, n, aux):
    """Length and width across the timber, following the ship's own grain codes."""
    a = np.abs(n)
    t = np.zeros_like(p); b = np.zeros_like(p)
    t[:, 2] = 1; b[:, 0] = 1
    x = a[:, 0] > np.maximum(a[:, 1], a[:, 2]); b[x] = (0, 1, 0)
    z = a[:, 2] > np.maximum(a[:, 0], a[:, 1]); t[z] = (1, 0, 0); b[z] = (0, 1, 0)
    for code, g, w in ((241, (0, 1, 0), (.91, 0, .452)), (242, (-1, 0, 0), (0, .799, .537)), (243, (0, 0, 1), (.834, .711, 0))):
        k = (aux == code) & (np.abs(n @ np.array(g, float)) <= .949)
        t[k] = g; b[k] = w
    k = (aux == 244) | (aux == 245)
    rise = np.where(p[:, 2] > 2.764, .491, np.where(p[:, 2] < -.352, .49, -.506)); rise = np.where(aux == 245, -.519, rise)
    v = np.c_[np.ones(len(p)), np.zeros(len(p)), rise]; v /= np.linalg.norm(v, axis=1)[:, None]
    w = np.c_[-rise, np.full(len(p), .371), np.ones(len(p))]; w /= np.linalg.norm(w, axis=1)[:, None]
    t[k] = v[k]; b[k] = w[k]
    return (t * p).sum(1), (b * p).sum(1)

def fn0(p, f): return np.cross(p[f[:, 1]] - p[f[:, 0]], p[f[:, 2]] - p[f[:, 0]])

def mesh(name, pos, nrm, col, srf, f, gid, pick, material):
    f = f[pick]; gid = gid[pick]
    if not len(f): return
    used, inv = np.unique(f, return_inverse=True); f = inv.reshape(-1, 3)
    p, n, c, s = pos[used], nrm[used], col[used], srf[used]
    if name == 'stair pane':
        # Bed the glass behind its wrought tracery, which was half sunk into it.
        out = p - np.array([-.47, 0, 3.6]); p = p + out / np.linalg.norm(out, axis=1)[:, None] * .035
    good = np.linalg.norm(np.cross(p[f[:, 1]] - p[f[:, 0]], p[f[:, 2]] - p[f[:, 0]]), axis=1) > 1e-12
    if name == 'stair oak' or name == 'stair oakdeep':
        # The wall panels are a millimetre thick after quantising. Their backs would show through.
        fn = np.cross(p[f[:, 1]] - p[f[:, 0]], p[f[:, 2]] - p[f[:, 0]]); fn /= np.linalg.norm(fn, axis=1)[:, None] + 1e-20
        good &= ~(np.array([g['id'].startswith('well/walls') for g in META['stair']['groups']])[gid] & (fn[:, 0] < -.5) & (np.median(n[f][:, :, 0], axis=1) < 0))
    f = f[good]; gid = gid[good]
    m = bpy.data.meshes.new(name)
    m.vertices.add(len(p)); m.vertices.foreach_set('co', p.astype('f4').ravel())
    m.loops.add(f.size); m.loops.foreach_set('vertex_index', f.ravel().astype('i4'))
    m.polygons.add(len(f)); m.polygons.foreach_set('loop_start', np.arange(0, f.size, 3, dtype='i4'))
    m.polygons.foreach_set('use_smooth', np.ones(len(f), bool))
    m.update(calc_edges=True)
    u, w = grain(p, n, s[:, 3].astype(int))
    # Every joinery piece is cut from its own stretch of veneer.
    seed = np.random.default_rng(1912).random((4096, 2))
    uv = np.c_[w, u][f.ravel()] + np.repeat(seed[gid % 4096], 3, 0) * 1.83
    m.uv_layers.new(name='UV').data.foreach_set('uv', uv.astype('f4').ravel())
    ax = np.abs(n).argmax(1); P = p + np.array([97.93, 0, 0])
    q = np.where((ax == 0)[:, None], P[:, [1, 2]], np.where((ax == 2)[:, None], P[:, [0, 1]], P[:, [0, 2]]))
    face = np.abs(fn0(p, f)).argmax(1); Q = P[f]
    q = np.where((face == 0)[:, None, None], Q[:, :, [1, 2]], np.where((face == 2)[:, None, None], Q[:, :, [0, 1]], Q[:, :, [0, 2]]))
    m.uv_layers.new(name='Metres').data.foreach_set('uv', q.astype('f4').ravel())
    a = m.color_attributes.new('Tone', 'FLOAT_COLOR', 'POINT')
    lin = np.c_[(c[:, :3] / 255.) ** 2.2, c[:, 3] / 255.]; a.data.foreach_set('color', lin.astype('f4').ravel())
    a = m.color_attributes.new('Surf', 'FLOAT_COLOR', 'POINT')
    a.data.foreach_set('color', np.c_[s[:, 1] / 255., s[:, 2] / 255., s[:, 3] / 255., np.ones(len(s))].astype('f4').ravel())
    # Thin joinery shares vertices between its two faces, so a corner can carry the far side's normal.
    fn = np.cross(p[f[:, 1]] - p[f[:, 0]], p[f[:, 2]] - p[f[:, 0]]); fn /= np.linalg.norm(fn, axis=1)[:, None]
    cn = n[f]; dot = (cn * fn[:, None]).sum(2)  # the winding is the side to trust
    cn = np.where((dot < .15)[:, :, None], fn[:, None], cn)
    m.normals_split_custom_set(cn.reshape(-1, 3).tolist())
    ob = bpy.data.objects.new(name, m); sc.collection.objects.link(ob); m.materials.append(material)
    return ob

class M:
    """A small node helper around one Principled surface."""
    def __init__(s, name, **k):
        s.m = bpy.data.materials.new(name); s.m.use_nodes = True; s.t = s.m.node_tree
        s.t.nodes.clear(); s.out = s.n('ShaderNodeOutputMaterial'); s.p = s.n('ShaderNodeBsdfPrincipled'); s.l(s.p.outputs[0], s.out.inputs[0])
        for a, v in k.items(): s.set(a, v)
    def n(s, kind, **k):
        x = s.t.nodes.new(kind)
        for a, v in k.items(): setattr(x, a, v)
        return x
    def l(s, a, b): s.t.links.new(a, b)
    def set(s, a, v):
        i = s.p.inputs[a.replace('_', ' ')]
        if hasattr(v, 'is_output'): s.l(v, i)
        else: i.default_value = (*v, 1) if isinstance(v, tuple) and len(v) == 3 else v
    def img(s, file, scale=1., rot=0, data=False):
        uv = s.n('ShaderNodeUVMap', uv_map='UV'); mp = s.n('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (scale,) * 3; mp.inputs['Rotation'].default_value = (0, 0, rot)
        s.l(uv.outputs[0], mp.inputs[0]); t = s.n('ShaderNodeTexImage'); t.image = bpy.data.images.load(D + 'tex/' + file, check_existing=True)
        if data: t.image.colorspace_settings.name = 'Non-Color'
        s.l(mp.outputs[0], t.inputs[0]); return t.outputs[0]
    def panel(s, layer, what, scale):
        uv = s.n('ShaderNodeUVMap', uv_map='Metres'); mp = s.n('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (*((scale, scale) if isinstance(scale, (int, float)) else scale), 1)
        s.l(uv.outputs[0], mp.inputs[0]); t = s.n('ShaderNodeTexImage'); t.image = bpy.data.images.load(D + f'tex/p{layer}_{what}.png', check_existing=True)
        if what != 'col': t.image.colorspace_settings.name = 'Non-Color'
        s.l(mp.outputs[0], t.inputs[0]); return t.outputs[0]
    def tone(s, base, layer, scale, amount):
        # The ship's textures hold tone as a deviation from middle grey.
        t = s.math('SUBTRACT', s.panel(layer, 'tone', scale), .5); c = s.n('ShaderNodeCombineColor')
        for i, k in enumerate(amount if isinstance(amount, tuple) else (amount,) * 3): s.l(s.math('MAXIMUM', s.math('ADD', s.math('MULTIPLY', t, k), 1.), .2), c.inputs[i])
        return s.mix(1., base, c.outputs[0], 'MULTIPLY')
    def attr(s, name): return s.n('ShaderNodeVertexColor', layer_name=name)
    def math(s, op, a, b=0., clamp=False):
        x = s.n('ShaderNodeMath', operation=op, use_clamp=clamp)
        for i, v in enumerate((a, b)):
            if hasattr(v, 'is_output'): s.l(v, x.inputs[i])
            else: x.inputs[i].default_value = v
        return x.outputs[0]
    def mix(s, fac, a, b, blend='MIX'):
        x = s.n('ShaderNodeMix', data_type='RGBA', blend_type=blend)
        for i, v in ((0, fac), (6, a), (7, b)):
            if hasattr(v, 'is_output'): s.l(v, x.inputs[i])
            else: x.inputs[i].default_value = (*v, 1) if isinstance(v, tuple) else v
        return x.outputs[2]
    def ramp(s, v, *stops):
        r = s.n('ShaderNodeValToRGB'); s.l(v, r.inputs[0]); e = r.color_ramp.elements
        while len(e) < len(stops): e.new(.5)
        for i, (at, c) in enumerate(stops): e[i].position = at; e[i].color = (*c, 1) if isinstance(c, tuple) else (c, c, c, 1)
        return r.outputs[0]
    def noise(s, scale, detail=4, stretch=(1, 1, 1), rough=.55, at=None):
        g = s.n('ShaderNodeNewGeometry'); mp = s.n('ShaderNodeMapping'); mp.inputs['Scale'].default_value = stretch
        s.l(at or g.outputs['Position'], mp.inputs[0]); x = s.n('ShaderNodeTexNoise'); x.inputs['Scale'].default_value = scale; x.inputs['Detail'].default_value = detail; x.inputs['Roughness'].default_value = rough
        s.l(mp.outputs[0], x.inputs['Vector']); return x.outputs[0]
    def bevel(s, r=.004, k=2):
        b = s.n('ShaderNodeBevel', samples=k); b.inputs[0].default_value = r; return b.outputs[0]
    def bump(s, h, dist, strength=1., normal=None):
        b = s.n('ShaderNodeBump'); b.inputs['Strength'].default_value = strength; b.inputs['Distance'].default_value = dist
        s.l(h, b.inputs['Height'])
        if normal: s.l(normal, b.inputs['Normal'])
        return b.outputs[0]
    def dirt(s, *_):
        return s.attr('Tone').outputs['Alpha']  # the mesh already carries its own occlusion

def oak(name, tint, carved=False):
    s = M(name); K = 1 / 1.83
    tex = s.img('oak_veneer_01_Diffuse_4k.jpg', K * (1.35 if not carved else 2.1))
    hsv = s.n('ShaderNodeHueSaturation'); hsv.inputs['Saturation'].default_value = 1.0; hsv.inputs['Value'].default_value = .82; s.l(tex, hsv.inputs['Color'])
    c = s.mix(1., hsv.outputs[0], tint, 'MULTIPLY')
    broad = s.ramp(s.noise(1.1, 2), (.3, .82), (.7, 1.12)); c = s.mix(1., c, broad, 'MULTIPLY')
    # Wax and a century of dusting leave the recesses darker.
    ao = s.ramp(s.dirt(.045 if carved else .03), (.18, (.26, .18, .13)), (.62, (1., 1., 1.)))
    c = s.mix(.85 if carved else .6, c, ao, 'MULTIPLY')
    s.set('Base_Color', c)
    r = s.img('oak_veneer_01_Rough_4k.jpg', K * 1.35, data=True)
    smudge = s.noise(7, 5)
    s.set('Roughness', s.math('ADD', s.math('MULTIPLY', r, .28), s.math('MULTIPLY', smudge, .26)))
    h = s.n('ShaderNodeRGBToBW'); s.l(tex, h.inputs[0])
    n = s.bump(h.outputs[0], .0006, .55, s.bevel(.0018))
    s.set('Normal', n); s.set('Coat_Weight', .35); s.set('Coat_Roughness', .16); s.set('Specular_IOR_Level', .5)
    return s.m

def metal(name, base, rough, patina=(.05, .035, .02), amount=.7):
    s = M(name, Metallic=1.)
    ao = s.ramp(s.dirt(.02), (.3, 0.), (.9, 1.)); blot = s.ramp(s.noise(38, 5), (.35, .75), (.7, 1.))
    c = s.mix(amount, base, s.mix(ao, patina, (1., 1., 1.)), 'MULTIPLY'); s.set('Base_Color', s.mix(1., c, blot, 'MULTIPLY'))
    s.set('Roughness', s.math('ADD', rough, s.math('MULTIPLY', s.noise(60, 4), .22))); s.set('Normal', s.bump(s.noise(140, 3), .0006, .35, s.bevel(.002)))
    return s.m

def plain(name, tint=(1., 1., 1.), rough=None, bump=0, **k):
    s = M(name, **k); a = s.attr('Tone'); f = s.n('ShaderNodeSeparateColor'); s.l(s.attr('Surf').outputs[0], f.inputs[0])
    c = s.mix(1., a.outputs[0], tint, 'MULTIPLY'); s.set('Base_Color', s.mix(.5, c, s.ramp(s.dirt(.06), (.2, .35), (.9, 1.)), 'MULTIPLY'))
    s.set('Metallic', f.outputs[1]); s.set('Roughness', rough if rough is not None else f.outputs[0])
    nb = s.bevel(.0018); s.set('Normal', s.bump(s.noise(55, 6), .001, bump, nb) if bump else nb)
    return s.m

def glow(name, color, strength):
    s = M(name, Roughness=.3); s.set('Base_Color', (.9, .85, .75)); s.set('Emission_Color', color)
    # Opal globes are hottest where the bulb sits behind the least glass.
    lw = s.n('ShaderNodeLayerWeight'); lw.inputs[0].default_value = .35
    s.set('Emission_Strength', s.math('MULTIPLY', s.math('SUBTRACT', 1.25, lw.outputs['Facing']), strength)); s.m.cycles.emission_sampling = 'NONE'
    return s.m

def pane():
    # Opalescent dome glass: a bright, soft sky with streaks and a warmer sun side.
    s = M('Opal pane'); g = s.n('ShaderNodeNewGeometry'); xyz = s.n('ShaderNodeSeparateXYZ'); s.l(g.outputs['Position'], xyz.inputs[0])
    streak = s.noise(2.6, 6, (1, 1, .4), .62)
    sun = s.math('ADD', s.math('MULTIPLY', xyz.outputs[1], .11), .5, True)
    c = s.mix(sun, (.36, .62, 1.), (1., .90, .74))
    s.set('Base_Color', (.16, .19, .24)); s.set('Roughness', .12); s.set('Emission_Color', c)
    s.set('Emission_Strength', s.math('MULTIPLY', s.math('ADD', s.math('MULTIPLY', streak, 1.1), s.math('ADD', s.math('MULTIPLY', sun, .8), .15)), float(os.environ.get('SKY', 4.))))
    # Seen directly, the glass is held below white so its tracery and streaks survive.
    lp = s.n('ShaderNodeLightPath'); e = s.p.inputs['Emission Strength'].links[0].from_socket
    s.set('Emission_Strength', s.math('MULTIPLY', e, s.math('SUBTRACT', 1., s.math('MULTIPLY', lp.outputs['Is Camera Ray'], .82))))
    return s.m


def cloth(name, layers, rough=.85, sheen=.5, weave=3.76, tint=(1., 1., 1.)):
    s = M(name, Roughness=rough, Sheen_Weight=sheen, Sheen_Roughness=.4); c = s.mix(1., s.attr('Tone').outputs[0], tint, 'MULTIPLY')
    for layer, scale, amount in layers: c = s.tone(c, layer, scale, amount)
    c = s.tone(c, 7, weave, .7); s.set('Base_Color', s.mix(.45, c, s.ramp(s.dirt(), (.2, .3), (.9, 1.)), 'MULTIPLY'))
    s.set('Normal', s.bump(s.panel(7, 'tone', weave), .002, .5, s.bump(s.panel(layers[0][0], 'tone', layers[0][1]), .003, .6) if layers else None)); return s.m

def stone(name, amount, rough=None, bump=.05):
    s = M(name); c = s.tone(s.tone(s.attr('Tone').outputs[0], 6, .7481, .74 * amount), 3, 1.491, .36 * amount)
    f = s.n('ShaderNodeSeparateColor'); s.l(s.attr('Surf').outputs[0], f.inputs[0])
    s.set('Base_Color', s.mix(.5, c, s.ramp(s.dirt(), (.2, .35), (.9, 1.)), 'MULTIPLY')); s.set('Roughness', rough if rough is not None else f.outputs[0]); s.set('Normal', s.bump(s.panel(3, 'tone', 1.491), .001, bump, s.bevel(.0018))); return s.m

def simple(name, rough, tone=True, **k):
    s = M(name, Roughness=rough, **k)
    if tone: s.set('Base_Color', s.attr('Tone').outputs[0])
    return s.m

def planks():
    """Scrubbed pine and teak decking: pale, dry, caulked."""
    s = M('Scrubbed deck', Roughness=.62); c = s.tone(s.tone(s.attr('Tone').outputs[0], 5, (.6, 1.2), .75), 2, (.24, 1.7), .4); g = s.n('ShaderNodeHueSaturation'); g.inputs['Saturation'].default_value = .62; g.inputs['Value'].default_value = 1.12; s.l(c, g.inputs['Color'])
    b = s.n('ShaderNodeTexBrick'); b.offset = .43; b.inputs['Scale'].default_value = 1; b.inputs['Brick Width'].default_value = 5.93; b.inputs['Row Height'].default_value = .11765; b.inputs['Mortar Size'].default_value = .0026; b.inputs['Mortar Smooth'].default_value = .1; b.inputs['Color1'].default_value = (.8, .8, .8, 1); b.inputs['Color2'].default_value = (1.1, 1.08, 1.04, 1); b.inputs['Mortar'].default_value = (.05, .045, .04, 1)
    uv = s.n('ShaderNodeUVMap', uv_map='Metres'); s.l(uv.outputs[0], b.inputs[0]); s.set('Base_Color', s.mix(1., g.outputs[0], b.outputs['Color'], 'MULTIPLY')); s.set('Normal', s.bump(b.outputs['Fac'], -.0015, .5, s.bump(s.panel(5, 'tone', (.6, 1.2)), .002, .4))); return s.m

def materials():
    clear = M('Window'); mix = clear.n('ShaderNodeMixShader'); t = clear.n('ShaderNodeBsdfTransparent'); g = clear.n('ShaderNodeBsdfGlossy'); g.inputs['Roughness'].default_value = .02
    fr = clear.n('ShaderNodeFresnel'); clear.l(fr.outputs[0], mix.inputs[0]); clear.l(t.outputs[0], mix.inputs[1]); clear.l(g.outputs[0], mix.inputs[2]); clear.l(mix.outputs[0], clear.out.inputs[0])
    tile = M('Lino tile', Roughness=.22); tile.set('Base_Color', tile.panel(13, 'col', 1 / .8128))
    rug = M('Madder rug', Roughness=.88, Sheen_Weight=.5); uv = rug.n('ShaderNodeUVMap', uv_map='Metres'); xy = rug.n('ShaderNodeSeparateXYZ'); rug.l(uv.outputs[0], xy.inputs[0]); co = rug.n('ShaderNodeCombineXYZ')
    rug.l(rug.math('ADD', rug.math('MULTIPLY', rug.math('SUBTRACT', xy.outputs[1], 10.742), 1 / 3.133), .5), co.inputs[0]); rug.l(rug.math('ADD', rug.math('MULTIPLY', rug.math('SUBTRACT', xy.outputs[0], 93.546), -1 / 2.168), .5), co.inputs[1])
    im = rug.n('ShaderNodeTexImage'); im.image = bpy.data.images.load(D + 'tex/madder.png', check_existing=True); rug.l(co.outputs[0], im.inputs[0]); rug.set('Base_Color', rug.tone(im.outputs[0], 7, 2.2, .6))
    leaf = M('Leaf', Roughness=.38, Subsurface_Weight=.12, Subsurface_Radius=[.01, .02, .005]); leaf.set('Base_Color', leaf.attr('Tone').outputs[0])
    shade = M('Silk shade', Roughness=.7); shade.set('Base_Color', shade.attr('Tone').outputs[0]); shade.set('Emission_Color', (1., .55, .22)); shade.set('Emission_Strength', 1.4)
    fire = M('Embers'); fire.set('Emission_Color', (1., .22, .03)); fire.set('Emission_Strength', fire.math('MULTIPLY', fire.noise(30, 4), 5.))
    glass = M('Crystal', Roughness=.015, IOR=1.52, Transmission_Weight=1.); glass.set('Base_Color', (.98, .98, .97))
    mirror = M('Mirror', Metallic=1., Roughness=.012); mirror.set('Base_Color', (.88, .89, .88))
    painted = plain('Painted woodwork', rough=.3, bump=.12)
    return {'hull': plating(),
        'oak': oak('English oak', (.80, .66, .53)), 'oakdeep': oak('Mahogany', (.62, .33, .20)), 'teak': oak('Teak', (.80, .56, .38)), 'deck': planks(), 'carved': oak('Carved oak', (.80, .62, .48), True), 'inlay': oak('Inlay', (.95, .72, .45)),
        'gilt': metal('Ormolu', (1.0, .70, .30), .16, (.22, .10, .03)), 'brass': metal('Brass', (.93, .66, .32), .2, (.2, .11, .04)), 'copper': metal('Copper', (.93, .5, .34), .2, (.2, .08, .04)),
        'bronze': metal('Statuary bronze', (.33, .20, .115), .2, (.16, .10, .06), .8), 'iron': metal('Wrought iron', (.055, .052, .05), .34, (.3, .25, .2), .5), 'silver': metal('Silver', (.93, .91, .87), .1, (.25, .2, .15), .6),
        'paint': painted, 'plaster': plain('White plaster', rough=.62, bump=.25), 'plain': plain('Fittings'), 'tile': plain('Floor', rough=.16, bump=.04), 'lino': tile.m, 'marble': stone('Marble', 1., .14), 'rug': rug.m,
        'damask': cloth('Damask velvet', [(9, 2.74, (3.2, 2.3, 1.7))]), 'velvet': cloth('Velvet', []), 'carpet': cloth('Axminster', [(10, 1.181, (1.36, 1.02, .79))], .92, .4, 2.31), 'pile': cloth('Pile carpet', [], .92, .4, 2.31),
        'linen': cloth('Linen', [], .8, .15), 'motif': cloth('Woven linen', [(11, 2.05, (-.83, -.63, -.81))], .8, .15), 'leather': simple('Leather', .42), 'porcelain': simple('Porcelain', .08, Coat_Weight=.6, Coat_Roughness=.04), 'paper': simple('Paper', .8),
        'lamp': glow('Opal lamp', (1., .60, .27), 3.), 'shade': shade.m, 'pane': pane(), 'glass': glass.m, 'clear': clear.m, 'mirror': mirror.m, 'leaf': leaf.m, 'liquid': simple('Liquid', .02, Transmission_Weight=.6, IOR=1.33), 'ember': fire.m,
    }

KIND = {15: 'teak', 14: 'deck', 59: 'deck', 16: 'oakdeep', 34: 'oak', 35: 'inlay', 68: 'carved', 69: 'oakdeep', 39: 'gilt', 32: 'gilt', 8: 'brass', 9: 'copper', 7: 'bronze', 10: 'iron', 11: 'iron', 56: 'brass', 49: 'silver',
        36: 'plaster', 2: 'paint', 0: 'paint', 1: 'hull', 4: 'hull', 26: 'hull', 12: 'hull', 25: 'hull', 66: 'plaster', 40: 'tile', 41: 'marble', 42: 'marble', 51: 'lamp', 52: 'shade', 53: 'pane', 46: 'velvet', 82: 'velvet', 75: 'velvet', 38: 'linen', 33: 'glass', 19: 'clear', 21: 'clear', 18: 'clear', 20: 'clear',
        50: 'mirror', 37: 'pile', 64: 'pile', 44: 'linen', 83: 'linen', 43: 'leather', 47: 'porcelain', 30: 'porcelain', 78: 'porcelain', 45: 'paper', 84: 'paper', 80: 'paper', 60: 'leaf', 61: 'leaf', 62: 'leaf', 48: 'liquid', 72: 'ember'}
AUX = {(46, 20): 'damask', (46, 216): 'damask', (37, 21): 'carpet', (44, 22): 'motif', (40, 177): 'lino', (64, 219): 'rug'}
CLEAR = ('glass', 'pane', 'clear', 'lamp', 'liquid')
SPARE = {'tray', 'pen', 'cuillere', 'sip', 'docket'}
ROOM = {}
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

def build(parts, key, eye):
    """Fill the scene with these parts, lit for one room. `eye` is a point in ship metres near the action."""
    M_ = materials(); eye = np.array(eye) - O
    for part in parts:
        pos, n, c, s, f, gid = load(part); groups = META[part]['groups']
        kind = s[f[:, 2], 0].astype(int); aux = s[f[:, 2], 3].astype(int)
        cat = np.array([AUX.get((k, a), KIND.get(k, 'plain')) for k, a in zip(kind, aux)], dtype=object)
        high = pos[f[:, 0], 2] > 5
        cat[(cat == 'pane') & (~high | (part != 'stair'))] = 'pane' if part != 'stair' else 'glass'
        joints = {g.get('joint') for p in parts for g in META.get(p, {'groups': []})['groups']}
        def hide(g):
            return g.get('joint') in SPARE or g['id'].startswith('well/protection') or g.get('without') in parts
        near = np.array([not hide(g) and not g.get('copies') for g in groups])
        keep = near[gid]
        for q in sorted(set(cat[keep])):
            ob = mesh(part + ' ' + q, pos, n, c, s, f, gid, (cat == q) & keep, M_[q])
            if ob and q in CLEAR: ob.visible_shadow = False
        for i, g in enumerate(groups):
            if not g.get('copies') or g.get('standIn') or hide(g): continue
            mine = gid == i
            for q in sorted(set(cat[mine])):
                ob = mesh(f'{part} {i} {q}', pos + O, n, c, s, f, gid, mine & (cat == q), M_[q])
                if not ob: continue
                first = True
                for x, y, z, a, *pitch in g['copies']:
                    o = ob if first else ob.copy(); first = False
                    if o is not ob: sc.collection.objects.link(o)
                    o.matrix_world = Matrix.Translation(Vector((x - O[0], y - O[1], z - O[2]))) @ Matrix.Rotation(pitch[0] if pitch else 0, 4, 'Y') @ Matrix.Rotation(a, 4, 'Z')
                    if q in CLEAR: o.visible_shadow = False
    lamps = [(np.linalg.norm(np.array(L['world']) - O - eye), L) for p in parts for L in META[p].get('lights') or []]
    for d_, L in sorted(lamps, key=lambda t: t[0])[:48]:
        if d_ > 22: continue
        d = bpy.data.lights.new('Lamp', 'POINT'); d.energy = L['lm'] / 9 * .4; d.shadow_soft_size = max(.05, L['r'] * .8); d.color = (1., .80, .57)
        ob = bpy.data.objects.new('Lamp', d); ob.location = np.array(L['world']) - O; sc.collection.objects.link(ob); ob.visible_camera = False
    ROOM['materials'] = M_

def daylight(direction, power=14, sky=3., colour=(1., .87, .70)):
    d = bpy.data.lights.new('Sun', 'SUN'); d.energy = power; d.angle = math.radians(1.6); d.color = colour
    ob = bpy.data.objects.new('Sun', d); ob.rotation_mode = 'QUATERNION'; ob.rotation_quaternion = Vector([-x for x in direction]).to_track_quat('-Z', 'Y'); sc.collection.objects.link(ob)
    w = bpy.data.worlds.new('Sky'); sc.world = w; w.use_nodes = True; t = w.node_tree
    e = t.nodes.new('ShaderNodeTexEnvironment'); e.image = bpy.data.images.load(D + 'tex/' + ROOM.get('sky', 'kloofendal_overcast_puresky_hdri_1k.hdr')); t.links.new(e.outputs[0], t.nodes['Background'].inputs[0]); t.nodes['Background'].inputs[1].default_value = sky
    # Through the windows the lens sees a clear day and the sea, stopped down as a print would be.
    v = t.nodes.new('ShaderNodeTexEnvironment'); v.image = bpy.data.images.load(D + 'tex/' + SKIES['day'][0]); g = t.nodes.new('ShaderNodeBackground'); t.links.new(v.outputs[0], g.inputs[0]); g.inputs[1].default_value = .9; p = t.nodes.new('ShaderNodeLightPath'); m = t.nodes.new('ShaderNodeMixShader'); t.links.new(p.outputs['Is Camera Ray'], m.inputs[0]); t.links.new(t.nodes['Background'].outputs[0], m.inputs[1]); t.links.new(g.outputs[0], m.inputs[2]); t.links.new(m.outputs[0], t.nodes['World Output'].inputs[0])
    me = bpy.data.meshes.new('Offing'); me.from_pydata([(-9e3, a, 0) if i < 2 else (9e3, a, 0) for i, a in enumerate((-9e3, 9e3, 9e3, -9e3))], [], [(0, 3, 2, 1)]); ob = bpy.data.objects.new('Offing', me); ob.location.z = -O[2]; sc.collection.objects.link(ob); s = M('Offing', Roughness=1., Specular_IOR_Level=0.); s.set('Base_Color', (.01, .04, .07)); s.set('Emission_Color', s.ramp(s.noise(.07, 9, (1, 2.2, 1), .72), (.35, (.045, .125, .21)), (.7, (.16, .30, .42)))); s.set('Emission_Strength', 1.3); me.materials.append(s.m)

def device():
    # Never mix a slower CPU into an accelerator queue. Fall back on CPU-only builds.
    prefs = bpy.context.preferences.addons['cycles'].preferences
    for backend in ('OPTIX', 'CUDA', 'HIP', 'METAL', 'ONEAPI'):
        try:
            prefs.compute_device_type = backend
            prefs.refresh_devices()
            if any(g.type == backend for g in prefs.devices):
                for g in prefs.devices: g.use = g.type == backend
                print('Cycles GPU', backend, flush=True)
                return 'GPU'
        except (TypeError, RuntimeError, ValueError):
            continue
    print('Cycles CPU', flush=True)
    return 'CPU'

def setup(width, height, samples):
    sc.render.engine = 'CYCLES'; sc.render.resolution_x, sc.render.resolution_y = width, height
    c = sc.cycles; c.device = device(); c.samples = samples; c.use_adaptive_sampling = True; c.adaptive_threshold = .03; c.use_denoising = True; c.denoiser = 'OPENIMAGEDENOISE'; c.use_animated_seed = False
    c.max_bounces = 7; c.diffuse_bounces = 4; c.glossy_bounces = 3; c.transmission_bounces = 6; c.transparent_max_bounces = 12; c.sample_clamp_indirect = 6; c.caustics_reflective = False; c.caustics_refractive = False; c.blur_glossy = .6; c.use_light_tree = True
    sc.render.resolution_percentage = 100
    sc.render.fps = 60
    sc.render.fps_base = 1
    sc.render.image_settings.compression = 5
    sc.render.image_settings.color_depth = '16'
    c.max_bounces = 4
    c.diffuse_bounces = 2
    c.glossy_bounces = 2
    c.transmission_bounces = 4
    c.volume_bounces = 0
    c.min_light_bounces = 0
    c.sample_clamp_indirect = 3.0
    c.denoising_prefilter = 'ACCURATE'
    sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'; sc.render.image_settings.file_format = 'PNG'; sc.render.use_persistent_data = True

def camera(poses, height=18):
    cd = bpy.data.cameras.new('Camera'); cam = bpy.data.objects.new('Camera', cd); sc.collection.objects.link(cam); sc.camera = cam
    cd.sensor_fit = 'VERTICAL'; cd.sensor_height = height; cd.clip_start = .005; cd.dof.use_dof = True
    for f, k in enumerate(poses, 1):
        p, a = np.array(k['pos']) - O, np.array(k['at']) - O
        q = Vector(a - p); cam.location = p; cam.rotation_mode = 'QUATERNION'; cam.rotation_quaternion = q.to_track_quat('-Z', 'Y')
        cd.lens = height / 2 / math.tan(math.radians(k['fov']) / 2); cd.dof.focus_distance = k.get('focus') or np.linalg.norm(a - p); cd.dof.aperture_fstop = k.get('stop', 2.8)
        cam.keyframe_insert('location', frame=f); cam.keyframe_insert('rotation_quaternion', frame=f)
        for x in (cd, ): x.keyframe_insert('lens', frame=f)
        cd.dof.keyframe_insert('focus_distance', frame=f); cd.dof.keyframe_insert('aperture_fstop', frame=f)
    return cam

SHIP = ('stem', 'forward', 'house', 'after', 'stern')
SKIES = {'day': ('kloofendal_48d_partly_cloudy_puresky_hdri_4k.hdr', 34.2, 1.0, 0.), 'dusk': ('kloppenheim_06_puresky_hdri_4k.hdr', 40.3, 1.0, 0.), 'twilight': ('belfast_sunset_puresky_hdri_4k.hdr', 37.7, .8, 0.)}

def plating():
    """Riveted steel: ship colour, plate seams and a little weather, all from world position."""
    s = M('Hull plating'); f = s.n('ShaderNodeSeparateColor'); s.l(s.attr('Surf').outputs[0], f.inputs[0])
    c = s.tone(s.tone(s.attr('Tone').outputs[0], 3, .21, .5), 2, (1.72, .4), .35); s.set('Base_Color', c); s.set('Roughness', .33)
    b = s.n('ShaderNodeTexBrick'); b.offset = .27; b.inputs['Scale'].default_value = 1; b.inputs['Brick Width'].default_value = 11.35; b.inputs['Row Height'].default_value = 1.44; b.inputs['Mortar Size'].default_value = .012; b.inputs['Mortar Smooth'].default_value = .3
    uv = s.n('ShaderNodeUVMap', uv_map='Metres'); s.l(uv.outputs[0], b.inputs[0])
    s.set('Normal', s.bump(b.outputs['Fac'], .012, .6, s.bump(s.panel(3, 'tone', .21), .02, .25)))
    s.set('Coat_Weight', .25); s.set('Coat_Roughness', .12); return s.m

def rigging(parts):
    done = set(); cu = bpy.data.curves.new('Rigging', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = 1.; cu.bevel_resolution = 1
    for p in parts:
        R_ = np.array(META[p].get('ropes') or []).reshape(-1, 11)
        for r in R_:
            k = tuple(np.round(r[:6], 2))
            if k in done: continue
            done.add(k); sp = cu.splines.new('POLY'); sp.points.add(1)
            for q, v in zip(sp.points, (r[:3], r[3:6])): q.co = (*(v - O), 1); q.radius = max(.008, r[6] * .0002)
    ob = bpy.data.objects.new('Rigging', cu); sc.collection.objects.link(ob); m = M('Wire', Roughness=.6); m.set('Base_Color', (.09, .075, .06)); cu.materials.append(m.m)

def sea(t=0., level=0., wind=11, chop=1., scale=1.35, calm=False):
    """One tile of simulated North Atlantic, laid out to the horizon as instances."""
    size = 170; me = bpy.data.meshes.new('Sea'); ob = bpy.data.objects.new('Sea', me); sc.collection.objects.link(ob)
    o = ob.modifiers.new('Ocean', 'OCEAN'); o.geometry_mode = 'GENERATE'; o.spatial_size = size; o.size = 1; o.resolution = 20; o.viewport_resolution = 20; o.wave_scale = scale; o.wind_velocity = wind; o.choppiness = chop; o.wave_scale_min = .02; o.wave_alignment = .35; o.wave_direction = 0; o.random_seed = 5
    o.use_foam = True; o.foam_coverage = .12; o.foam_layer_name = 'Foam'; o.time = t; ROOM['ocean'] = o
    s = M('Sea water', Roughness=.045, IOR=1.333); lay = s.attr('Foam'); g = s.n('ShaderNodeNewGeometry'); xy = s.n('ShaderNodeSeparateXYZ'); s.l(g.outputs['Position'], xy.inputs[0])
    x = s.math('ADD', xy.outputs[0], O[0]); y = s.math('ABSOLUTE', s.math('ADD', xy.outputs[1], O[1])); z = xy.outputs[2]
    # The hull's half breadth at the waterline, from the lines plan, roughly.
    a = s.n('ShaderNodeMapRange'); s.l(x, a.inputs[0]); a.inputs[1].default_value = 0; a.inputs[2].default_value = 75; a.interpolation_type = 'SMOOTHERSTEP' if False else 'SMOOTHSTEP'; a.inputs[4].default_value = 13.9
    b = s.n('ShaderNodeMapRange'); s.l(x, b.inputs[0]); b.inputs[1].default_value = 269; b.inputs[2].default_value = 205; b.interpolation_type = 'SMOOTHSTEP'; b.inputs[4].default_value = 1.
    outline=a.outputs[0]
    if not calm:
        waterline=((0,0),(8,2.08),(18,4.63),(28,7.04),(38,9.32),(48,11.34),(58,12.87),(68,13.8),(77,14.09))
        curve=s.ramp(s.math('DIVIDE',x,77),*((x_/77,(b_/14.1,)*3) for x_,b_ in waterline))
        outline=s.math('MULTIPLY',14.1,curve)
    half = s.math('MULTIPLY', outline, b.outputs[0]); off = s.math('SUBTRACT', y, half); co = s.n('ShaderNodeCombineXYZ'); clock = s.n('ShaderNodeValue'); ROOM['clock'] = clock.outputs[0]
    # Broken water travels aft with the ship's way.
    s.l(s.math('SUBTRACT', x, s.math('MULTIPLY', clock.outputs[0], 10.8)), co.inputs[0]); s.l(xy.outputs[1], co.inputs[1]); lace = s.noise(.9, 9, rough=.72, at=co.outputs[0]); fine = s.noise(4.2, 7, rough=.75, at=co.outputs[0])
    def band(v, lo, hi): return s.ramp(v, (lo, (1,) * 3), (hi, (0,) * 3))
    grain_ = s.math('ADD', s.math('MULTIPLY', lace, .62), s.math('MULTIPLY', fine, .38))
    wake=0.
    if not calm:
        add=lambda a,b:s.math('ADD',a,b)
        mul=lambda a,b:s.math('MULTIPLY',a,b)
        sub=lambda a,b:s.math('SUBTRACT',a,b)
        ratio=lambda a,b:s.math('DIVIDE',a,b)
        ab=lambda a:s.math('ABSOLUTE',a)
        high=lambda a,b:s.math('MAXIMUM',a,b)
        def fade(distance,start,end):
            return band(ratio(sub(distance,start),end-start),0.,1.)
        # Turbulence advects aft at the hull speed. At the stern the attached
        # sheet dies and twin turbulent screw wakes diffuse into the ocean.
        boils=s.noise(.139,5,(.49,1.37,.86),.72,at=co.outputs[0])
        shear=s.noise(.064,4,(.63,1.09,.77),.61,at=co.outputs[0])
        shearY=add(y,mul(sub(shear,.50),7.4))
        froth=s.ramp(boils,(.21,.18),(.41,.54),(.56,.84),(.78,1.))
        along=mul(sub(1.,fade(x,-2.,.2)),fade(x,231.,282.))
        margin=add(off,mul(sub(boils,.5),add(.4,mul(x,.031))))
        width=add(1.16,mul(x,.029))
        sheet=mul(fade(ratio(margin,width),.0,1.),along)
        # Broken, oblique ridges stretching out into the Kelvin wake.
        ripple=add(sub(shearY,half),mul(sub(boils,.5),6.3))
        delta=ab(sub(ripple,add(.62,mul(x,.177))))
        arm=mul(mul(fade(ratio(delta,add(1.,mul(x,.053))),0.,1.),along),
                mul(.9,fade(x,2.,196.)))
        astern=high(0.,sub(x,259.))
        separation=add(6.4,mul(astern,.032))
        trail=fade(ratio(ab(sub(shearY,separation)),add(7.6,mul(astern,.125))),0.,1.)
        middle=mul(.69,fade(ratio(shearY,add(9.,mul(astern,.042))),.16,1.))
        decay=mul(sub(1.,fade(x,248.,270.)),s.ramp(ratio(astern,510.),(0.,1.),(.065,.82),(.25,.46),(.53,.22),(1.,.0)))
        screws=mul(decay,high(trail,middle))
        wake=mul(high(sheet,high(arm,screws)),froth)
        grain_=add(mul(grain_,.78),mul(boils,.22))
    sep = s.n('ShaderNodeSeparateColor'); s.l(lay.outputs[0], sep.inputs[0]); caps = s.math('MULTIPLY', sep.outputs[0], .55)
    foam = s.ramp(s.math('ADD', s.math('MULTIPLY', s.math('MAXIMUM', wake, caps), .62), s.math('MULTIPLY', grain_, .62)), (.56, (0,) * 3), (.76, (1,) * 3))
    deep = s.mix(s.math('MULTIPLY', wake, .55), (.006, .032, .050), (.05, .24, .27)); s.set('Base_Color', s.mix(foam, deep, (.82, .87, .88))); s.set('Roughness', s.math('ADD', s.math('MULTIPLY', foam, .6), .05)); s.set('Specular_IOR_Level', .5)
    s.set('Normal', s.bump(s.noise(2.6, 7, rough=.62, at=co.outputs[0]), .11, .55, s.bump(foam, .10, .5))); me.materials.append(s.m)
    ob.location = (0, 0, level - O[2]); ROOM['sea'] = ob
    return ob

def spread(ob, ring=16):
    """Freeze the simulated tile for this frame and repeat it to the horizon."""
    dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg)); me.shade_smooth()
    old = ROOM.get('tile')
    if old:
        for t in ROOM['tiles']: t.data = me
        bpy.data.meshes.remove(old)
    else:
        ROOM['tiles'] = []
        for i in range(-ring, ring + 1):
            for j in range(-ring, ring + 1):
                t = bpy.data.objects.new('Swell', me); t.location = (i * 170 - 80, j * 170 + 30, ob.location.z); sc.collection.objects.link(t); ROOM['tiles'].append(t)
        ob.hide_render = True
    ROOM['tile'] = me

def tick(t):
    if 'smoke' in ROOM:
        import aerosol, flow
        aerosol.clock=t
        stacks=[np.array([x,0.,42.])-O for x in (79.,115.,150.6)]
        ROOM['smoke'].put(*flow.funnel_plumes(t,stacks))
        ROOM['crest'].put(*flow.bow_wake(t,O))
    if 'ocean' in ROOM: ROOM['clock'].default_value = t; ROOM['ocean'].time = t * .9; bpy.context.view_layer.update(); spread(ROOM['sea'])

def outside(sky, eye, bearing, parts=SHIP, power=1.):
    """The whole ship under an open sky. `bearing` turns the sky so its sun stands there, radians from the stern."""
    build(parts, 'ship', eye); rigging(parts); hull = plating()
    for ob in list(sc.objects):
        if ob.type == 'MESH' and ob.data.materials and ob.name.endswith((' paint', ' plain')) and ob.name.split()[0] in parts: pass
    name, az, gain, _ = SKIES[sky]; w = bpy.data.worlds.new('Sky'); sc.world = w; w.use_nodes = True; t = w.node_tree
    e = t.nodes.new('ShaderNodeTexEnvironment'); e.image = bpy.data.images.load(D + 'tex/' + name); c = t.nodes.new('ShaderNodeTexCoord'); mp = t.nodes.new('ShaderNodeMapping')
    # Blender places image centre at +X; azimuth runs clockwise across the image.
    mp.inputs['Rotation'].default_value = (0, 0, -math.radians(az) - bearing); t.links.new(c.outputs['Generated'], mp.inputs[0]); t.links.new(mp.outputs[0], e.inputs[0]); t.links.new(e.outputs[0], t.nodes['Background'].inputs[0]); t.nodes['Background'].inputs[1].default_value = gain * power
    if sky in ('dusk','twilight'):
        # Warm, shallow backlight on the prop wash and rails. Place the disc
        # on the measured solar elevation of the HDR panorama.
        angle=math.radians(4.66 if sky=='dusk' else 2.11)
        direction=(math.cos(bearing)*math.cos(angle),math.sin(bearing)*math.cos(angle),math.sin(angle))
        d=bpy.data.lights.new('Solar rim','SUN')
        d.energy=2.05 if sky=='dusk' else .72
        d.color=(1.,.46,.147)
        d.angle=math.radians(1.8)
        sun=bpy.data.objects.new('Golden hour',d)
        sc.collection.objects.link(sun)
        sun.rotation_mode='QUATERNION'
        sun.rotation_quaternion=Vector([-x for x in direction]).to_track_quat('-Z','Y')
        g=t.nodes.new('ShaderNodeVectorMath')
        g.operation='MULTIPLY'
        g.inputs[1].default_value=(1.32,1.,.72)
        t.links.new(e.outputs[0],g.inputs[0])
        t.links.new(g.outputs[0],t.nodes['Background'].inputs[0])
    sea()
    import aerosol
    ROOM['smoke']=aerosol.Cloud('soot')
    ROOM['crest']=aerosol.Cloud('whitewater')
    if sky!='day': ROOM['smoke'].coeff[4]*=.62

EXPOSE = {'prom': .65, 'passage': -.1, 'cafe': -.15, 'dine': -.1, 'lounge': .25, 'arrival': .1}

def look(c):
    """Point the one camera; no keyframes, so any frame can be rendered alone."""
    ob = sc.camera; cd = ob.data; ROOM['cam'] = ob; ob.animation_data_clear(); cd.animation_data_clear()
    p, a = np.array(c['pos']) - O, np.array(c['at']) - O; q = Vector(a - p); ob.location = p; ob.rotation_mode = 'QUATERNION'; ob.rotation_quaternion = q.to_track_quat('-Z', 'Y')
    if c.get('roll'): ob.rotation_quaternion = ob.rotation_quaternion @ __import__('mathutils').Quaternion((0, 0, 1), math.radians(c['roll']))
    cd.lens = 9 / math.tan(math.radians(c['fov']) / 2); cd.dof.focus_distance = float(np.linalg.norm(a - p)); cd.dof.aperture_fstop = c['stop']; cd.clip_end = 30000

def shutter(pose, before, after):
    # Trace actual sub-frame camera transforms, including roll, over 150 degrees.
    # Reuse three local keys to avoid accumulating f-curves across a resumable piece.
    if 'cam' not in ROOM: camera([pose])
    sc.render.use_motion_blur = True
    sc.render.motion_blur_shutter = 150/360
    cam = sc.camera
    cam.animation_data_clear()
    cam.data.animation_data_clear()
    for frame, key in [(0,before),(1,pose),(2,after)]:
        p,a = np.asarray(key['pos'])-O,np.asarray(key['at'])-O
        q = Vector(a-p)
        cam.location = p
        cam.rotation_mode = 'QUATERNION'
        cam.rotation_quaternion = q.to_track_quat('-Z','Y')
        if key.get('roll'): cam.rotation_quaternion = cam.rotation_quaternion @ __import__('mathutils').Quaternion((0,0,1),math.radians(key['roll']))
        cam.keyframe_insert('location', frame=frame)
        cam.keyframe_insert('rotation_quaternion', frame=frame)
        cam.data.lens = 9/math.tan(math.radians(key['fov'])/2)
        cam.data.keyframe_insert('lens', frame=frame)
    cam.data.dof.focus_distance = float(np.linalg.norm(np.array(pose['at'])-pose['pos']))
    cam.data.dof.aperture_fstop = pose.get('stop', 11)
    cam.data.clip_end = 30000
    sc.frame_set(1)
