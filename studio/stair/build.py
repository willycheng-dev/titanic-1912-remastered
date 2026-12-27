"""Builds the Grand Staircase in Blender from the ship's own mesh.

  python build.py <work folder>    writes stair.blend there

Needs bpy, and the work folder filled by export.mjs and get.py. Metres, Z up,
the foot of the stairs at the origin.
"""
import bpy, json, math, os, sys
import numpy as np
from mathutils import Vector, Matrix
D = os.path.abspath(sys.argv[1]) + '/'
O = np.array([97.93, 0, 15.488673])
META = json.load(open(D + 'meta.json'))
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
        near = here; near.sort(key=lambda b: -b[0]); level = []
        for i, b in enumerate(near):
            hit = [level[j] for j in range(i) if (np.minimum(b[3], near[j][3]) - np.maximum(b[2], near[j][2]) > .004).all()]
            level.append(max(hit) + 1 if hit else 0)
            if level[i]:
                v = np.unique(f[b[1]]); out[v, a] -= np.sign(n[b[1][0], a]) * .0007 * min(level[i], 4); moved += 1
    print(name, 'boards parted', moved)
    return out

def load(name):
    raw = np.fromfile(D + name + '.v', np.uint8).reshape(-1, 24)
    pos = raw[:, :12].copy().view('<f4').reshape(-1, 3) - O
    o = np.clip(raw[:, 12:16].copy().view('<i2').reshape(-1, 2) / 32767, -1, 1)
    n = np.c_[o, 1 - np.abs(o).sum(1)]
    fold = np.clip(-n[:, 2], 0, 1)
    n[:, 0] += np.where(n[:, 0] >= 0, -fold, fold); n[:, 1] += np.where(n[:, 1] >= 0, -fold, fold)
    n /= np.linalg.norm(n, axis=1)[:, None]
    f = np.fromfile(D + name + '.f', '<u4').reshape(-1, 3).astype(np.int64)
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

walls = np.array([g['id'].startswith('well/walls') for g in META['stair']['groups']])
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
        good &= ~(walls[gid] & (fn[:, 0] < -.5) & (np.median(n[f][:, :, 0], axis=1) < 0))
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
    a = m.color_attributes.new('Tone', 'FLOAT_COLOR', 'POINT')
    lin = np.c_[(c[:, :3] / 255.) ** 2.2, c[:, 3] / 255.]; a.data.foreach_set('color', lin.astype('f4').ravel())
    a = m.color_attributes.new('Surf', 'FLOAT_COLOR', 'POINT')
    a.data.foreach_set('color', np.c_[s[:, 1] / 255., s[:, 2] / 255., s[:, 3] / 255., np.ones(len(s))].astype('f4').ravel())
    # Thin joinery shares vertices between its two faces, so a corner can carry the far side's normal.
    fn = np.cross(p[f[:, 1]] - p[f[:, 0]], p[f[:, 2]] - p[f[:, 0]]); fn /= np.linalg.norm(fn, axis=1)[:, None]
    cn = n[f]; dot = (cn * fn[:, None]).sum(2)  # the winding is the side to trust
    cn = np.where((dot < .15)[:, :, None], fn[:, None], cn)
    print(name, 'corners mended', int((dot < .15).sum()), 'of', dot.size)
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
        uv = s.n('ShaderNodeTexCoord'); mp = s.n('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (scale,) * 3; mp.inputs['Rotation'].default_value = (0, 0, rot)
        s.l(uv.outputs['UV'], mp.inputs[0]); t = s.n('ShaderNodeTexImage'); t.image = bpy.data.images.load(D + 'tex/' + file, check_existing=True)
        if data: t.image.colorspace_settings.name = 'Non-Color'
        s.l(mp.outputs[0], t.inputs[0]); return t.outputs[0]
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
    def noise(s, scale, detail=4, stretch=(1, 1, 1), rough=.55):
        g = s.n('ShaderNodeNewGeometry'); mp = s.n('ShaderNodeMapping'); mp.inputs['Scale'].default_value = stretch
        s.l(g.outputs['Position'], mp.inputs[0]); x = s.n('ShaderNodeTexNoise'); x.inputs['Scale'].default_value = scale; x.inputs['Detail'].default_value = detail; x.inputs['Roughness'].default_value = rough
        s.l(mp.outputs[0], x.inputs['Vector']); return x.outputs[0]
    def bevel(s, r=.004, k=4):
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

def build():
    M_ = {
        'oak': oak('English oak', (.80, .66, .53)), 'oakdeep': oak('Oak, deeper stain', (.52, .38, .28)), 'carved': oak('Carved oak', (.80, .62, .48), True),
        'gilt': metal('Ormolu', (1.0, .70, .30), .16, (.22, .10, .03)), 'brass': metal('Brass', (.93, .66, .32), .2, (.2, .11, .04)),
        'bronze': metal('Statuary bronze', (.33, .20, .115), .2, (.16, .10, .06), .8), 'iron': metal('Wrought iron', (.055, .052, .05), .34, (.3, .25, .2), .5),
        'plaster': plain('White plaster', rough=.62, bump=.25), 'tile': plain('Floor', rough=.16, bump=.04), 'plain': plain('Fittings'),
        'lamp': glow('Opal lamp', (1., .60, .27), 3.), 'pane': pane(),
    }
    v = M('Velvet', Roughness=.85, Sheen_Weight=.8, Sheen_Roughness=.35); v.set('Base_Color', v.attr('Tone').outputs[0]); M_['velvet'] = v.m
    g = M('Crystal', Roughness=.02, IOR=1.52, Transmission_Weight=1.); g.set('Base_Color', (.98, .98, .97)); M_['glass'] = g.m
    group = {15: 'oak', 16: 'oakdeep', 34: 'oak', 35: 'carved', 59: 'oak', 68: 'carved', 69: 'oakdeep', 39: 'gilt', 8: 'brass', 7: 'bronze', 10: 'iron', 11: 'iron',
             36: 'plaster', 2: 'plaster', 0: 'plaster', 66: 'plaster', 40: 'tile', 41: 'tile', 51: 'lamp', 53: 'pane', 46: 'velvet', 33: 'glass'}
    for part in ('stair', 'prom'):
        pos, n, c, s, f, gid = load(part)
        ids = [g['id'] for g in META[part]['groups']]
        kind = s[f[:, 2], 0].astype(int)
        cat = np.array([group.get(k, 'plain') for k in kind], dtype=object)
        # The dome's outer weather skylight would only stand in its own light.
        skip = np.array([i.startswith('well/protection') for i in ids])[gid]
        high = pos[f[:, 0], 2] > 5
        cat[(cat == 'pane') & ~high] = 'glass'
        for q in sorted(set(cat)):
            ob = mesh(part + ' ' + q, pos, n, c, s, f, gid, (cat == q) & ~skip, M_[q])
            if ob and q == 'lamp': ob.visible_shadow = False
            if ob and q in ('glass', 'pane'): ob.visible_shadow = False
    for part in ('stair', 'prom'):
        for i, L in enumerate(META[part]['lights']):
            p = np.array(L['world']) - O
            if np.linalg.norm(p - np.array([1, 0, 3])) > 13 or p[2] < -.2: continue
            d = bpy.data.lights.new('Lamp', 'POINT'); d.energy = L['lm'] / 9 * float(os.environ.get('LAMPS', .4)); d.shadow_soft_size = max(.07, L['r'] * .8); d.color = (1., .70, .42)
            ob = bpy.data.objects.new(f'Lamp {part} {i}', d); ob.location = p; sc.collection.objects.link(ob); ob.visible_camera = False
    d = bpy.data.lights.new('Sun', 'SUN'); d.energy = float(os.environ.get('SUN', 14)); d.angle = math.radians(2.2); d.color = (1., .87, .70)
    ob = bpy.data.objects.new('Sun', d); ob.rotation_mode = 'QUATERNION'; ob.rotation_quaternion = Vector((-.62, -.30, -1.)).to_track_quat('-Z', 'Y'); sc.collection.objects.link(ob)
    w = bpy.data.worlds.new('Sky'); sc.world = w; w.use_nodes = True; t = w.node_tree
    e = t.nodes.new('ShaderNodeTexEnvironment'); e.image = bpy.data.images.load(D + 'tex/kloofendal_overcast_puresky_hdri_1k.hdr'); t.links.new(e.outputs[0], t.nodes['Background'].inputs[0]); t.nodes['Background'].inputs[1].default_value = 3.

def camera():
    cd = bpy.data.cameras.new('Camera'); cam = bpy.data.objects.new('Camera', cd); sc.collection.objects.link(cam); sc.camera = cam
    cd.sensor_fit = 'VERTICAL'; cd.sensor_height = 18; cd.clip_start = .02; cd.dof.use_dof = True; cd.dof.aperture_fstop = 2.8
    for f, k in enumerate(META['camera'], 1):
        p, a = np.array(k['pos']) - O, np.array(k['at']) - O
        q = Vector(a - p); cam.location = p; cam.rotation_mode = 'QUATERNION'; cam.rotation_quaternion = q.to_track_quat('-Z', 'Y')
        cd.lens = 9 / math.tan(math.radians(k['fov']) / 2)
        cd.dof.focus_distance = np.linalg.norm(np.array([1.2, -.05, 2.]) - p)
        cam.keyframe_insert('location', frame=f); cam.keyframe_insert('rotation_quaternion', frame=f); cd.keyframe_insert('lens', frame=f); cd.dof.keyframe_insert('focus_distance', frame=f)

def panelling(material):
    # Raised and fielded panels for the bare walls below the upper flights.
    # Each ring is (distance in from the edge, height off the wall).
    ring = [(0, 0), (0, .016), (.010, .024), (.022, .026), (.034, .018), (.044, .006), (.058, .004), (.062, .010), (.105, .026), (.112, .026)]
    P, F, G, W = [], [], [], []
    for side in (-1, 1):
        for x0, x1 in ((-3.0, -1.78), (-1.62, -.40), (.06, 1.28)):
            for z0, z1 in ((.16, .86), (1.02, 2.70)):
                first = len(P)
                for d, h in ring:
                    for x, z in ((x0 + d, z0 + d), (x1 - d, z0 + d), (x1 - d, z1 - d), (x0 + d, z1 - d)): P.append((x, side * (3.121 - h), z))
                q = [(first + 4 * k + i, first + 4 * k + (i + 1) % 4, first + 4 * k + 4 + (i + 1) % 4, first + 4 * k + 4 + i) for k in range(len(ring) - 1) for i in range(4)]
                q.append(tuple(first + 4 * (len(ring) - 1) + i for i in range(4)))
                for n, a in enumerate(q): F.append(a if side > 0 else a[::-1]); W.append(n % 2 == 0 and n < len(q) - 1); G.append(len(G) // 37)
    m = bpy.data.meshes.new('Panels'); m.from_pydata(P, [], F); m.materials.append(material)
    uv = m.uv_layers.new(name='UV').data; seed = np.random.default_rng(3).random((99, 2)) * 1.83
    for poly in m.polygons:
        o = seed[G[poly.index]]
        for i in poly.loop_indices:
            x, _, z = P[m.loops[i].vertex_index]; uv[i].uv = (z + o[0], x + o[1]) if W[poly.index] else (x + o[0], z + o[1])
    a = m.color_attributes.new('Tone', 'FLOAT_COLOR', 'POINT')
    for i, v in enumerate(a.data): v.color = (.3, .15, .06, .3 if (i % (4 * len(ring))) // 4 in (5, 6) else 1.)
    sc.collection.objects.link(bpy.data.objects.new('Panels', m))

build(); camera(); panelling(bpy.data.materials['English oak'])
sc.render.engine = 'CYCLES'; sc.frame_start = 1; sc.frame_end = 112; sc.render.fps = 24
sc.render.resolution_x, sc.render.resolution_y = 1920, 816
c = sc.cycles; c.device = 'CPU'; c.use_adaptive_sampling = True; c.adaptive_threshold = .03; c.use_denoising = True; c.denoiser = 'OPENIMAGEDENOISE'
c.max_bounces = 7; c.diffuse_bounces = 4; c.glossy_bounces = 3; c.transmission_bounces = 6; c.sample_clamp_indirect = 6; c.caustics_reflective = False; c.caustics_refractive = False; c.blur_glossy = .6
c.use_light_tree = True
sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'; sc.view_settings.exposure = float(os.environ.get('EXP', 0))
bpy.ops.wm.save_as_mainfile(filepath=D + 'stair.blend')
print('faces', sum(len(o.data.polygons) for o in sc.objects if o.type == 'MESH'), 'lights', sum(o.type == 'LIGHT' for o in sc.objects))
