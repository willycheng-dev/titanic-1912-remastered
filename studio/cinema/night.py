"""The night of the sinking and the wreck, path traced.

World: x along the hull from midships (bow negative), z up from the waterline.
"""
import rooms as R, numpy as np, math, json, bpy
from mathutils import Matrix, Vector
D, sc, M, O = R.D, R.sc, R.M, R.O
FROM, RATE, BED = 146.22, 60, -3800.
KEY = Vector((-.319, -.907, .52)).normalized()
S = {}
ship_cut = 0.  # where the hull parts, metres aft of midships

def seam(p):
    d = .52 * np.sin(p[:, 1] * .71 + p[:, 2] * .91) + .26 * np.sin(p[:, 2] * 3.07 - p[:, 1] * 1.85)
    return d

def poses(t):
    i = min(max((t - FROM) * RATE, 0), len(S['m']) - 1.001); a = int(i); k = i - a
    m = S['m'][a] * (1 - k) + S['m'][a + 1] * k
    return [Matrix(x.reshape(4, 4).T.tolist()) for x in m], S['i'][a] * (1 - k) + S['i'][a + 1] * k

def lit_material(name, colour, strength):
    s = M(name, Roughness=.2); s.set('Base_Color', (.02, .02, .02)); v = s.n('ShaderNodeValue'); S.setdefault('power', []).append(v.outputs[0])
    s.set('Emission_Color', colour); j = s.n('ShaderNodeObjectInfo'); s.set('Emission_Strength', s.math('MULTIPLY', v.outputs[0], strength)); return s.m

def wet_iron(name, rust=0.):
    s = M(name); f = s.n('ShaderNodeSeparateColor'); s.l(s.attr('Surf').outputs[0], f.inputs[0])
    c = s.tone(s.tone(s.attr('Tone').outputs[0], 3, .21, .5), 2, (1.72, .4), .35)
    if rust:
        n = s.noise(.5, 10, (1, 1, .55), .74); drip = s.noise(1.9, 9, (1, 1, .13), .72); r = s.ramp(n, (.28, (.012, .010, .010)), (.44, (.050, .021, .012)), (.58, (.105, .036, .015)), (.74, (.040, .034, .028)))
        r = s.mix(.75, r, s.ramp(drip, (.38, (.16, .14, .13)), (.62, (1.35, 1.1, .92))), 'MULTIPLY'); c = s.mix(rust, c, r); s.set('Roughness', .88)
        s.set('Normal', s.bump(drip, .16, .8, s.bump(s.noise(3.2, 9, rough=.7), .05, .7)))
        # sediment settles on whatever faces up
        g = s.n('ShaderNodeNewGeometry'); z = s.n('ShaderNodeSeparateXYZ'); s.l(g.outputs['Normal'], z.inputs[0]); c = s.mix(s.math('MULTIPLY', s.ramp(z.outputs[2], (.55, (0,) * 3), (.92, (1,) * 3)), .55 * rust), c, (.15, .125, .095))
    else:
        b = s.n('ShaderNodeTexBrick'); b.offset = .27; b.inputs['Scale'].default_value = 1; b.inputs['Brick Width'].default_value = 11.35; b.inputs['Row Height'].default_value = 1.44; b.inputs['Mortar Size'].default_value = .012
        uv = s.n('ShaderNodeUVMap', uv_map='Metres'); s.l(uv.outputs[0], b.inputs[0]); s.set('Normal', s.bump(b.outputs['Fac'], .012, .6)); s.set('Roughness', .26); s.set('Coat_Weight', .4); s.set('Coat_Roughness', .08)
    s.set('Base_Color', c); return s.m

def torn(material, side):
    """A copy that vanishes past the jagged fracture, per pixel."""
    m = material.copy(); t = m.node_tree; out = next(n for n in t.nodes if n.type == 'OUTPUT_MATERIAL'); src = out.inputs[0].links[0].from_socket
    s = object.__new__(M); s.m = m; s.t = t
    s.n = lambda kind, **k: node(t, kind, **k); s.l = lambda a, b: t.links.new(a, b)
    tc = s.n('ShaderNodeTexCoord'); xyz = s.n('ShaderNodeSeparateXYZ'); s.l(tc.outputs['Object'], xyz.inputs[0])
    y = xyz.outputs[1]; z = s.math('ADD', xyz.outputs[2], O[2]); d = None
    for amp, a, b in ((.72, .71, .91), (.36, -1.85, 3.07), (.3, 3.7, -7.84), (.2, 7.3, 12.9)):
        w = s.math('MULTIPLY', s.math('SINE', s.math('ADD', s.math('MULTIPLY', y, a), s.math('MULTIPLY', z, b))), amp); d = w if d is None else s.math('ADD', d, w)
    x = s.math('SUBTRACT', s.math('SUBTRACT', xyz.outputs[0], S['mid'] + ship_cut - O[0]), d); gone = s.math('GREATER_THAN', x, 0.) if side == 0 else s.math('LESS_THAN', x, 0.)
    v = s.n('ShaderNodeValue'); S.setdefault('open', []).append(v.outputs[0]); mix = s.n('ShaderNodeMixShader'); s.l(gone, mix.inputs[0]); s.l(src, mix.inputs[1]); s.l(s.n('ShaderNodeBsdfTransparent').outputs[0], mix.inputs[2]); s.l(mix.outputs[0], out.inputs[0])
    return m

def node(t, kind, **k):
    x = t.nodes.new(kind)
    for a, b in k.items(): setattr(x, a, b)
    return x

def fog_all(colour, reach):
    """Water between the lens and everything else, as absorption along each camera ray."""
    for m in bpy.data.materials:
        if not m.node_tree or m.get('fogged'): continue
        t = m.node_tree; out = next((n for n in t.nodes if n.type == 'OUTPUT_MATERIAL'), None)
        if not out or not out.inputs[0].links: continue
        m['fogged'] = 1; src = out.inputs[0].links[0].from_socket; lp = node(t, 'ShaderNodeLightPath'); cam = node(t, 'ShaderNodeCameraData'); e = node(t, 'ShaderNodeEmission'); mix = node(t, 'ShaderNodeMixShader')
        a = node(t, 'ShaderNodeMath', operation='DIVIDE'); t.links.new(cam.outputs['View Distance'], a.inputs[0]); a.inputs[1].default_value = -reach; S.setdefault('reach', []).append(a.inputs[1])
        b = node(t, 'ShaderNodeMath', operation='EXPONENT'); t.links.new(a.outputs[0], b.inputs[0]); c = node(t, 'ShaderNodeMath', operation='SUBTRACT'); c.inputs[0].default_value = 1; t.links.new(b.outputs[0], c.inputs[1])
        d = node(t, 'ShaderNodeMath', operation='MULTIPLY'); t.links.new(c.outputs[0], d.inputs[0]); t.links.new(lp.outputs['Is Camera Ray'], d.inputs[1])
        e.inputs[0].default_value = (*colour, 1); S.setdefault('fog', []).append(e.inputs[0]); t.links.new(d.outputs[0], mix.inputs[0]); t.links.new(src, mix.inputs[1]); t.links.new(e.outputs[0], mix.inputs[2]); t.links.new(mix.outputs[0], out.inputs[0])

def ship(rust=0., whole=False):
    G = D + 'geo/'; S['m'] = np.fromfile(G + 'night.m', '<f4').reshape(-1, 7, 16); S['i'] = np.fromfile(G + 'night.i', '<f4').reshape(-1, 6); I = json.load(open(G + 'night.json')); S['mid'] = I['midship']
    mats = R.materials(); steel = wet_iron('Night steel', rust)
    for k in ('hull', 'paint', 'plain', 'plaster', 'teak', 'iron') if rust else ('hull',): mats[k] = steel
    mats['lit'] = lit_material('Lit window', (1., .56, .20), 7.) if not rust else R.simple('Dead window', .4, False); mats['lit'].node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.004, .005, .006, 1)
    if rust: mats['gilt'] = steel; mats['brass'] = steel; mats['velvet'] = steel; mats['linen'] = steel
    K = dict(R.KIND); K.update({20: 'lit', 21: 'lit', 18: 'lit', 51: 'lit', 19: 'clear', 3: 'hull'})
    pos, n, c, s, f, gid = R.load('range'); groups = R.META['range']['groups']; kind = s[f[:, 2], 0].astype(int)
    cat = np.array([K.get(k, 'plain') for k in kind], dtype=object); X = pos[f][:, :, 0] + O[0] - S['mid']
    keep = np.ones(len(f), bool); stack = np.zeros(len(f), int)
    skip = I['clear']
    for a, b in zip(skip[::2], skip[1::2]): keep[a:b] = False
    for a, b, tag in I['uptakes']: stack[a:b] = tag
    if rust: keep &= kind != 29
    keep &= stack < 5; S['bodies'] = [[] for _ in range(7)]
    def add(name, mask, body, side=None):
        for q in sorted(set(cat[mask])):
            m = mats[q]; ob = R.mesh(name + ' ' + q, pos, n, c, s, f, gid, mask & (cat == q), torn(m, side) if side is not None else m)
            if ob: S['bodies'][body].append(ob)
    for i in range(4): add(f'stack{i}', keep & (stack == i + 1), 2 + i)
    hullf = keep & (stack == 0); lo, hi = X.min(1), X.max(1)
    add('bow', hullf & (hi < ship_cut - 1.8), 0); add('stern', hullf & (lo > ship_cut + 1.8), 1); band = hullf & (hi >= ship_cut - 1.8) & (lo <= ship_cut + 1.8)
    add('whole', band, 0); S['whole'] = [o for o in S['bodies'][0] if o.name.startswith('whole')]  # two torn copies on top of each other leave a dark seam
    k = len(S['bodies'][0]), len(S['bodies'][1]); add('bow torn', band, 0, 0); add('stern torn', band, 1, 1); S['torn'] = S['bodies'][0][k[0]:] + S['bodies'][1][k[1]:]
    for i in (0, 1):
        p = np.fromfile(G + f'rib{i}.p', '<f4').reshape(-1, 3) + [S['mid'] + ship_cut, 0, 0] - O; col = np.fromfile(G + f'rib{i}.c', np.uint8).reshape(-1, 4) / 255.
        me = bpy.data.meshes.new('ribs'); me.from_pydata(p.tolist(), [], np.arange(len(p)).reshape(-1, 3).tolist()); ob = bpy.data.objects.new('ribs', me); sc.collection.objects.link(ob)
        rm = S.setdefault('ribm', M('Broken steel', Roughness=.55, Metallic=.5)); 
        if i == 0: rm.set('Base_Color', rm.ramp(rm.noise(.8, 8), (.3, (.03, .032, .036)), (.6, (.13, .10, .08)), (.75, (.24, .12, .06))))
        me.materials.append(rm.m); S['bodies'][i].append(ob); S.setdefault('ribs', []).append(ob)
    # rigging that survives: one curve per half
    ropes = np.array(R.META['range'].get('ropes') or []).reshape(-1, 11)
    if len(ropes) and not rust:
        wm = R.simple('Wire', .6, False); 
        for i in (0, 1):
            cu = bpy.data.curves.new('Rigging', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = 1.; cu.bevel_resolution = 0
            for r in ropes:
                a, b = r[0] - S['mid'] - ship_cut, r[3] - S['mid'] - ship_cut
                if (a + b < 0) != (i == 0) or max(a, b) > 0 > min(a, b): continue
                if any(abs(r[3 * e] - st) < 7 and abs(r[2 + 3 * e]) > 34.5 and abs(r[1 + 3 * e]) < 3.2 for e in (0, 1) for st in (76, 112, 147.5, 182.5)) and S.get('fallen'): continue
                sp = cu.splines.new('POLY'); sp.points.add(1)
                for q, v in zip(sp.points, (r[:3], r[3:6])): q.co = (*(v - O), 1); q.radius = max(.009, r[6] * .0002)
            ob = bpy.data.objects.new('Rigging', cu); cu.materials.append(wm); sc.collection.objects.link(ob); S['bodies'][i].append(ob)
    # portholes: an ellipse of light in every frame of the shell plating
    P = np.fromfile(G + 'ports.p', '<f4').reshape(-1, 9); a = np.linspace(0, 2 * np.pi, 13)[:-1]
    for i in (0, 1):
        q = P[(P[:, 0] < S['mid'] + ship_cut) == (i == 0)]; nrm = np.cross(q[:, 3:6], q[:, 6:9]); nrm /= np.linalg.norm(nrm, axis=1)[:, None]; nrm *= np.sign(nrm[:, 1] * q[:, 1])[:, None]
        v = (q[:, None, :3] + np.cos(a)[None, :, None] * q[:, None, 3:6] * .92 + np.sin(a)[None, :, None] * q[:, None, 6:9] * .92 + nrm[:, None] * .02) - O
        me = bpy.data.meshes.new('ports'); me.from_pydata(v.reshape(-1, 3).tolist(), [], np.arange(v.shape[0] * 12).reshape(-1, 12).tolist()); ob = bpy.data.objects.new('ports', me); me.materials.append(mats['lit']); sc.collection.objects.link(ob); S['bodies'][i].append(ob)
    S['rest'] = Matrix.Translation(Vector((O[0] - S['mid'], O[1], O[2])))

def berg():
    G = D + 'geo/'; p = np.fromfile(G + 'ice.p', '<f4').reshape(-1, 3); f = np.fromfile(G + 'ice.f', '<u4').reshape(-1, 3); me = bpy.data.meshes.new('ice'); me.vertices.add(len(p)); me.vertices.foreach_set('co', p.ravel()); me.loops.add(f.size); me.loops.foreach_set('vertex_index', f.ravel().astype('i4')); me.polygons.add(len(f)); me.polygons.foreach_set('loop_start', np.arange(0, f.size, 3, dtype='i4')); me.update(calc_edges=True); me.shade_smooth()
    ob = bpy.data.objects.new('Iceberg', me); sc.collection.objects.link(ob); S['bodies'][6].append(ob); s = M('Glacier ice', Roughness=.38, Subsurface_Weight=.14, Subsurface_Scale=.48, IOR=1.31); s.p.subsurface_method='BURLEY'; s.p.inputs['Subsurface Radius'].default_value = (.25, .75, 1.)
    n = s.noise(.22, 9, (1, 1, 2.6), .62); s.set('Base_Color', s.ramp(n, (.32, (.36, .60, .74)), (.50, (.72, .84, .90)), (.64, (.93, .95, .96)))); s.set('Normal', s.bump(s.noise(1.7, 9, rough=.68), .16, .8, s.bump(s.noise(9, 6), .02, .6))); me.materials.append(s.m)

def heaven(strength=1.):
    w = bpy.data.worlds.new('Night'); sc.world = w; w.use_nodes = True; t = w.node_tree; b = t.nodes['Background']; s = object.__new__(M); s.t = t; s.n = lambda k, **a: node(t, k, **a); s.l = lambda a, c: t.links.new(a, c)
    c = s.n('ShaderNodeTexCoord').outputs['Generated']; z = s.n('ShaderNodeSeparateXYZ'); s.l(c, z.inputs[0]); sky = s.ramp(z.outputs[2], (0., (.0125, .0195, .032)), (.13, (.0042, .0083, .0180)), (.75, (.0009, .0021, .0060)))
    v = s.n('ShaderNodeTexVoronoi'); v.inputs['Scale'].default_value = 210; s.l(c, v.inputs[0]); star = s.ramp(v.outputs['Distance'], (0., (1,) * 3), (.075, (0,) * 3)); g = s.n('ShaderNodeSeparateColor'); s.l(v.outputs['Color'], g.inputs[0])
    mag = s.math('POWER', g.outputs[0], 14.); band = s.n('ShaderNodeTexNoise'); band.inputs['Scale'].default_value = 3.1; band.inputs['Detail'].default_value = 9; s.l(c, band.inputs['Vector'])
    dot = s.n('ShaderNodeVectorMath', operation='DOT_PRODUCT'); s.l(c, dot.inputs[0]); dot.inputs[1].default_value = Vector((.62, .44, .65)).normalized(); river = s.math('MULTIPLY', s.ramp(s.math('ABSOLUTE', dot.outputs['Value']), (0., (1,) * 3), (.34, (0,) * 3)), s.ramp(band.outputs[0], (.40, (0,) * 3), (.72, (1,) * 3)))
    sky = s.mix(1., sky, s.mix(river, (0., 0., 0.), (.011, .011, .017)), 'ADD'); sky = s.mix(1., sky, s.mix(s.math('MULTIPLY', star, mag), (0., 0., 0.), (7., 7.6, 9.)), 'ADD'); s.l(sky, b.inputs[0]); b.inputs[1].default_value = strength
    d = bpy.data.lights.new('Moon', 'SUN'); d.energy = .50 * strength; d.angle = .012; d.color = (.55, .74, 1.); ob = bpy.data.objects.new('Moon', d); ob.rotation_mode = 'QUATERNION'; ob.rotation_quaternion = (-KEY).to_track_quat('-Z', 'Y'); sc.collection.objects.link(ob); S['moon'] = ob

def dark_sea(scale=.38, wind=6):
    """Glassy ice-field water; foam gathers wherever something pierces it."""
    ob = R.sea(0., O[2], wind=wind, scale=scale, calm=True); m = ob.data.materials[0]; s = object.__new__(M); s.m = m; s.t = m.node_tree; s.p = next(n for n in s.t.nodes if n.type == 'BSDF_PRINCIPLED'); s.n = lambda k, **a: node(s.t, k, **a); s.l = lambda a, c: s.t.links.new(a, c)
    ao = s.n('ShaderNodeAmbientOcclusion', samples=2, only_local=False); ao.inputs['Distance'].default_value = 5.; up = s.n('ShaderNodeCombineXYZ'); up.inputs[2].default_value = 1; s.l(up.outputs[0], ao.inputs['Normal']); near = s.math('SUBTRACT', 1., ao.outputs['AO'])
    st = s.n('ShaderNodeValue'); S['churn'] = st.outputs[0]; st.outputs[0].default_value = 1.
    lace = s.math('ADD', s.math('MULTIPLY', s.noise(.8, 9, rough=.74), .6), s.math('MULTIPLY', s.noise(4., 7, rough=.75), .4)); foam = s.ramp(s.math('ADD', s.math('MULTIPLY', s.math('MULTIPLY', near, st.outputs[0]), .95), s.math('MULTIPLY', lace, .62)), (.60, (0,) * 3), (.86, (1,) * 3))
    s.set('Base_Color', s.mix(foam, (.002, .008, .014), (.72, .80, .84))); s.set('Roughness', s.math('ADD', s.math('MULTIPLY', foam, .6), .035))

def points(name, n, material, size):
    me = bpy.data.meshes.new(name); me.from_pydata([(0, 0, 0)] * n, [], []); a = me.attributes.new('radius', 'FLOAT', 'POINT'); ob = bpy.data.objects.new(name, me); sc.collection.objects.link(ob); g = bpy.data.node_groups.new(name, 'GeometryNodeTree'); g.interface.new_socket('Geometry', in_out='INPUT', socket_type='NodeSocketGeometry'); g.interface.new_socket('Geometry', in_out='OUTPUT', socket_type='NodeSocketGeometry')
    i, o, p, q, k = (g.nodes.new(x) for x in ('NodeGroupInput', 'NodeGroupOutput', 'GeometryNodeMeshToPoints', 'GeometryNodeInputNamedAttribute', 'GeometryNodeSetMaterial')); q.data_type = 'FLOAT'; q.inputs[0].default_value = 'radius'; k.inputs['Material'].default_value = material
    g.links.new(i.outputs[0], p.inputs['Mesh']); g.links.new(q.outputs[0], p.inputs['Radius']); g.links.new(p.outputs[0], k.inputs[0]); g.links.new(k.outputs[0], o.inputs[0]); ob.modifiers.new('Points', 'NODES').node_group = g; return ob

def put(ob, p, r):
    ob.data.vertices.foreach_set('co', np.asarray(p, 'f4').ravel()); ob.data.attributes['radius'].data.foreach_set('value', np.asarray(r, 'f4').ravel()); ob.data.update()

def lift(t):
    """Staging: hold the fracture clear of the surface while it opens, so that it can be seen."""
    e = lambda a, b: (lambda u: u * u * (3 - 2 * u))(min(1, max(0, (t - a) / (b - a)))); return 15. * e(177.5, 182.) * (1 - e(187.2, 194.5))

def pose(t):
    m, i = poses(t); i = [float(x) for x in i]; up = lift(t)
    for x in m[:6]: x.translation.z += up

    for body, x in zip(S['bodies'], m):
        for ob in body: ob.matrix_world = (x @ S['rest']) if body is not S['bodies'][6] else x
    q = i[0]; on = float(np.interp(q, [28.8, 29.0, 29.25, 29.7, 29.95, 30.6], [1., .3, .8, .12, .4, 0.]))  # two slow dips, never a strobe
    for v in S.get('power', []): v.default_value = on * (.82 if q < 10 else .7)
    for ob in S.get('ribs', []): ob.hide_render = bool(q < 28.9)
    for ob in S['whole']: ob.hide_render = bool(q >= 28.9)
    for ob in S['torn']: ob.hide_render = bool(q < 28.9)
    if 'ocean' in R.ROOM: R.ROOM['clock'].default_value = t; R.ROOM['ocean'].time = t * .8; bpy.context.view_layer.update(); R.spread(R.ROOM['sea'])
    return m, i

def camera_world(p):
    """The shared camera code works relative to the staircase; give it world metres."""
    return {**p, 'pos': (np.array(p['pos']) + O).tolist(), 'at': (np.array(p['at']) + O).tolist()}

rng = np.random.default_rng(1912)

def noise2(x, y, seed=0):
    xi, yi = np.floor(x).astype(np.int64), np.floor(y).astype(np.int64); u, v = x - xi, y - yi; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v)
    def h(a, b): k = (a * 374761393 + b * 668265263 + seed * 69069) & 0xffffffff; k = ((k ^ (k >> 13)) * 1274126177) & 0xffffffff; return ((k ^ (k >> 16)) & 0xffff) / 65535
    return (h(xi, yi) * (1 - u) + h(xi + 1, yi) * u) * (1 - v) + (h(xi, yi + 1) * (1 - u) + h(xi + 1, yi + 1) * u) * v

def seabed():
    """Clay plain with ripples, a ploughed furrow and mounds against the hull."""
    u = np.linspace(-1, 1, 900); xs = -100 + u * 230 + u ** 9 * 1600; ys = u * 140 + u ** 9 * 1600; X, Y = np.meshgrid(xs, ys, indexing='ij')
    z = 5 * (noise2(X * .011, Y * .013, 1) - .5) + 1.6 * (noise2(X * .06, Y * .075, 2) - .5) + .5 * (noise2(X * .23, Y * .2, 3) - .5) + .16 * (noise2(X * .9, Y * .8, 4) - .5) + .05 * noise2(X * 3, Y * 3, 5)
    run = X * .5 + Y * .2 + 5 * noise2(X * .05, Y * .05, 6); z += .10 * np.sin(run * 3.1) * noise2(X * .03, Y * .03, 7)
    near = np.exp(-(np.maximum(0, np.abs(Y) - 12) / 9) ** 2); inside = (X > -290) & (X < 40); z = z * (1 - .8 * near) + inside * (2.8 * np.exp(-((np.abs(Y) - 16) / 5.5) ** 2) * (.55 + .8 * noise2(X * .07, Y * .1, 8)))
    n = len(u); P = np.dstack([X, Y, z]).reshape(-1, 3); i = np.arange(n * n).reshape(n, n); F = np.dstack([i[:-1, :-1], i[1:, :-1], i[1:, 1:], i[:-1, 1:]]).reshape(-1, 4)
    me = bpy.data.meshes.new('Bed'); me.vertices.add(len(P)); me.vertices.foreach_set('co', P.astype('f4').ravel()); me.loops.add(F.size); me.loops.foreach_set('vertex_index', F.astype('i4').ravel()); me.polygons.add(len(F)); me.polygons.foreach_set('loop_start', np.arange(0, F.size, 4, dtype='i4')); me.update(calc_edges=True); me.shade_smooth()
    ob = bpy.data.objects.new('Bed', me); ob.location.z = BED; sc.collection.objects.link(ob); s = M('Clay', Roughness=.95); s.set('Base_Color', s.ramp(s.noise(.35, 9, rough=.7), (.3, (.050, .043, .037)), (.7, (.137, .121, .090)))); s.set('Normal', s.bump(s.noise(2.4, 10, rough=.72), .12, .8)); me.materials.append(s.m)
    # Broken sheeting, pine shards and pebbles, laid on the *same* triangulated
    # bathymetry. A fixed Z would leave the pieces hovering over the hollows.
    s = M('River clay', Roughness=.94)
    s.set('Base_Color',s.ramp(s.noise(.84,6,rough=.65),(.21,(.038,.031,.029)),(.76,(.107,.120,.107))))
    mats=[s.m]
    for label,col,rough,met in [('Pine',(.112,.066,.033),.8,0.),('Buckled plate',(.065,.054,.045),.39,.64)]:
        m = M(label,Roughness=rough,Metallic=met)
        m.set('Base_Color',col)
        mats.append(m.m)
    def surface(X,Y):
        i=np.clip(np.searchsorted(xs,X)-1,0,n-2)
        j=np.clip(np.searchsorted(ys,Y)-1,0,n-2)
        u=(X-xs[i])/(xs[i+1]-xs[i])
        v=(Y-ys[j])/(ys[j+1]-ys[j])
        return ((1-np.maximum(u,v))*z[i,j]+np.minimum(u,v)*z[i+1,j+1]
                +np.maximum(0,u-v)*z[i+1,j]+np.maximum(0,v-u)*z[i,j+1])
    verts=[];faces=[];kinds=[]
    r=np.random.default_rng(14193)
    for kind,count in enumerate([5600,360,175]):
        x,y=r.normal(-80,94,count),r.normal(-42,49,count)
        mask=(np.abs(y)>16.) | (kind==0)
        x,y=x[mask],y[mask];N=len(x)
        span,wid,thick=[(.31,.72,.38),(2.1,.12,.054),(1.72,.74,.064)][kind]
        length=span*(.08+.92*r.random(N)**2.3)
        width=wid*(.54+.69*r.random(N))*length
        angle=r.uniform(-np.pi,np.pi,N);ca,sa=np.cos(angle),np.sin(angle)
        theta=(np.arange(6)+r.uniform(-.24,.24,(N,6)))*np.pi/3
        u=np.cos(theta)*length[:,None]*.6
        v=np.sin(theta)*width[:,None]*r.uniform(.38,.64,(N,6))
        X=x[:,None]+u*ca[:,None]-v*sa[:,None]
        Y=y[:,None]+u*sa[:,None]+v*ca[:,None]
        depth=length*thick
        Z=surface(X,Y)
        rise=depth[:,None]*r.uniform(.18,1.07,(N,6))
        base=np.stack((X,Y,Z-.056),axis=2)
        top=np.stack((X,Y,Z+rise),axis=2)
        point=np.stack((x,y,surface(x,y)+depth*1.22),axis=1)
        for j in range(N):
            k=len(verts)
            verts.extend(base[j]);verts.extend(top[j]);verts.append(point[j])
            for ii in range(6):
                a=k+ii; b=k+(ii+1)%6
                faces.extend([(a,b,b+6,a+6),(a+6,b+6,k+12)])
                kinds.extend([kind,kind])
    me=bpy.data.meshes.new('Bed scatter')
    me.from_pydata(verts,[],faces);me.update()
    for m in mats:me.materials.append(m)
    me.polygons.foreach_set('material_index',np.asarray(kinds,dtype='i4'))
    ob=bpy.data.objects.new('Bed scatter',me);ob.location.z=BED;sc.collection.objects.link(ob)

def flood(colour, reach, light=1.):
    """Open water: the world is the colour of the distance, and light falls from the surface or the lamps."""
    w = bpy.data.worlds.new('Deep'); sc.world = w; w.use_nodes = True; t = w.node_tree; b = t.nodes['Background']; lp = node(t, 'ShaderNodeLightPath'); mx = node(t, 'ShaderNodeMix', data_type='RGBA'); t.links.new(lp.outputs['Is Camera Ray'], mx.inputs[0]); mx.inputs[6].default_value = (*(np.array(colour) * 2.2 * light), 1)
    # brighter overhead, black beneath
    c = node(t, 'ShaderNodeTexCoord'); z = node(t, 'ShaderNodeSeparateXYZ'); t.links.new(c.outputs['Generated'], z.inputs[0]); r = node(t, 'ShaderNodeValToRGB'); q = node(t, 'ShaderNodeMath', operation='MULTIPLY_ADD'); q.inputs[1].default_value = .5; q.inputs[2].default_value = .5; t.links.new(z.outputs[2], q.inputs[0]); t.links.new(q.outputs[0], r.inputs[0])
    e = r.color_ramp.elements; e[0].position = .2; e[0].color = (*(np.array(colour) * .15), 1); e[1].position = 1.; e[1].color = (*(np.array(colour) * 3.4), 1); m = e.new(.5); m.color = (*colour, 1); t.links.new(r.outputs[0], mx.inputs[7]); t.links.new(mx.outputs[2], b.inputs[0])
    fog_all(colour, reach)

def spot(at, to, power, colour, size=.35, soft=1.5):
    d = bpy.data.lights.new('Lamp', 'SPOT'); d.energy = power; d.color = colour; d.spot_size = size; d.spot_blend = .7; d.shadow_soft_size = soft; ob = bpy.data.objects.new('Lamp', d); ob.rotation_mode = 'QUATERNION'; sc.collection.objects.link(ob); aim(ob, at, to); ob.visible_camera = False; ob.visible_glossy = False; return ob

def aim(ob, at, to): ob.location = at; ob.rotation_quaternion = (Vector(to) - Vector(at)).to_track_quat('-Z', 'Y')

def glowdust(name, n, colour, strength):
    s = M(name, Roughness=1.); s.set('Base_Color', colour); s.set('Emission_Color', colour); s.set('Emission_Strength', strength); return points(name, n, s.m, 0)

EXPOSE = {29: 2.5, 30: 2.4, 31: 1.6, 32: 2.5, 33: 2.5, 34: 2.6, 35: 2.6, 36: 2.6, 37: 1.5, 38: 1.6, 39: 2.0, 40: 2.3, 41: 2.2, 42: 2.0, 43: 1.7}

def stage(i, C):
    water = C.get('water')
    if not water: heaven(); dark_sea()
    if i in (29, 30, 31): berg()
    if C.get('bed'): seabed()
    if not water: S['spray'] = glowdust('Spray', 40000, (.75, .85, .92), .008); S['mist'] = haze(700)
    else:
        S['snow'] = glowdust('Snow', 2600, (.5, .7, .75), .04)
        if i < 41: S['air'] = glowdust('Air', 9000, (.55, .8, .9), .05)
    if water:
        S['sun'] = spot((0, 0, 0), (0, 0, -1), {31: 1.6e5, 37: 7e6, 38: 5e6, 39: 3.4e6, 40: 3e6, 41: 2.8e6, 42: 3.4e6, 43: 5e5}[i], (.55, .86, 1.), 1.0, 5); S['fill'] = spot((0, 0, 0), (0, 0, -1), {31: 2.5e4, 43: 5e5}.get(i, 6e5), (.35, .7, 1.), 1.3, 3); flood(*water)
    if i in (34, 35):
        d = bpy.data.lights.new('Arc', 'POINT'); d.color = (1., .52, .20); d.shadow_soft_size = 1.2; S['arc'] = bpy.data.objects.new('Arc', d); sc.collection.objects.link(S['arc']); S['arc'].visible_camera = False
    if i in (32, 33, 34, 35, 36):
        # a rim from behind so the black hull reads against the sky
        d = bpy.data.lights.new('Rim', 'SUN'); d.energy = .22; d.angle = .05; d.color = (.6, .78, 1.); ob = bpy.data.objects.new('Rim', d); ob.rotation_mode = 'QUATERNION'; ob.rotation_quaternion = Vector((-.5, -.8, -.33)).to_track_quat('-Z', 'Y'); sc.collection.objects.link(ob); ob.visible_glossy = False

def haze(n):
    """Soft puffs of spray: spheres that fade towards their rims."""
    s = M('Mist'); f = s.n('ShaderNodeLayerWeight'); f.inputs[0].default_value = .5; a = s.math('MULTIPLY', s.math('POWER', s.math('SUBTRACT', 1., f.outputs['Facing']), 1.9), s.math('MULTIPLY', s.ramp(s.noise(.4, 7, rough=.74), (.3, (0,) * 3), (.72, (1,) * 3)), .2)); mix = s.n('ShaderNodeMixShader'); d = s.n('ShaderNodeBsdfDiffuse'); d.inputs[0].default_value = (.12, .14, .16, 1); e = s.n('ShaderNodeEmission'); e.inputs[0].default_value = (.52, .70, .9, 1); e.inputs[1].default_value = .05; ad = s.n('ShaderNodeAddShader'); s.l(d.outputs[0], ad.inputs[0]); s.l(e.outputs[0], ad.inputs[1])
    s.l(a, mix.inputs[0]); s.l(s.n('ShaderNodeBsdfTransparent').outputs[0], mix.inputs[1]); s.l(ad.outputs[0], mix.inputs[2]); s.l(mix.outputs[0], s.out.inputs[0]); ob = points('Mist', n, s.m, 0); ob.visible_shadow = False; sc.cycles.transparent_max_bounces = 400; return ob

def fountain(t0, t, at, n, seed, up, out, life):
    """n drops thrown up at t0 from `at`; those alive at t, else parked below the sea."""
    g = np.random.default_rng(seed); b = g.random(n) ** 1.6 * life; a = t - t0 - b; v = np.column_stack([g.normal(0, out, n), g.normal(0, out, n), up * (.25 + .75 * g.random(n) ** 1.5)]); p = np.array(at) + g.normal(0, 1, (n, 3)) * [4, 11, .3]
    a2 = np.maximum(a, 0)[:, None]; p = p + v * a2 * np.exp(-.12 * a2); p[:, 2] -= 4.9 * a2[:, 0] ** 2; p[(a <= 0) | (p[:, 2] < -.2)] = [0, 0, -500]; r = .012 + .055 * g.random(n) ** 3; return p, r

FALLS = [(171.03 + 2.63, 0), (178.76 + 2.37, 1), (188.46 + 2.71, 2), (193.51 + 2.92, 3)]

def step(i, C, t, c):
    m, q = pose(t); p = np.array(c['pos'], float); a = np.array(c['at'], float)
    if C.get('follow'): L = np.array(q[3:6]); p = p + L; a = a + L
    if C.get('bed'): p[2] += BED; a[2] += BED
    if i == 41: a[2] = max(a[2], q[5] - 10) if False else .35 * a[2] + .65 * (q[5] + 4); a[0] = .5 * a[0] + .5 * q[3]
    if i == 42: a[0] = .5 * a[0] + .5 * q[3]
    water = C.get('water')
    if 'spray' in S:
        P, Z = [], []; J = m[0] @ Vector((0, 0, 0)); hx = float((m[0].translation)[0])
        P1, r1 = fountain(182.0, t, (hx + 22, 0, .5), 20000, 3, 26, 5.5, 6.) if t > 182.0 else (np.full((20000, 3), -500.), np.full(20000, .02)); P.append(P1); Z.append(r1)
        near = [(b, k) for b, k in FALLS if b <= t < b + 6]
        if near: b, k = near[0]; tip = poses(b)[0][2 + k] @ Vector(((76, 112, 147.5, 182.5)[k] + 4.5 - S['mid'], 0, 34)); P2, r2 = fountain(b - .1, t, (tip[0], tip[1], .3), 20000, 9 + k, 19, 5, 1.6)
        elif i == 30:
            g = np.random.default_rng(5); n = 20000; keep_ = g.random(n) < .3; born = 151.7 + g.random(n) * 7.6; age = t - born; ice = np.array([poses(min(b_, 159))[0][6].translation[0] for b_ in np.linspace(151.7, 159.3, 60)]); x0 = np.interp(born, np.linspace(151.7, 159.3, 60), ice); A = np.maximum(age, 0); P2 = np.column_stack([x0 + g.normal(0, 7, n) + A * g.normal(2, 2, n), 13.6 + g.normal(0, .9, n) + A * g.normal(.3, 1.2, n), 2 + 11 * g.random(n) + A * g.uniform(-1, 5, n) - 4.9 * A * A]); P2[(age < 0) | (P2[:, 2] < 0) | ~keep_] = -500; r2 = .012 + .11 * g.random(n) ** 6
        else: P2, r2 = np.full((20000, 3), -500.), np.full(20000, .02)
        P.append(P2); Z.append(r2); put(S['spray'], np.vstack(P), np.concatenate(Z))
        H = np.full((700, 3), -500.); q_ = np.full(700, .1); src = ([(hx + 24, 0, 26., 182.0, 12.)] if t > 182.0 else []) + ([(float(tip[0]), float(tip[1]), 15., b, 6.)] if near else [])
        for w_, (x_, y_, up, b0, life) in enumerate(src):
            g = np.random.default_rng(50 + w_); n = 350; age = t - b0 - g.random(n) ** 1.3 * life * .7; A = np.maximum(age, 0); L = 3.4; rise = up * (.08 + .85 * g.random(n) ** 2.2); P = np.column_stack([x_ + g.normal(0, 6, n) + g.normal(0, 4.5, n) * A, y_ + g.normal(0, 10, n) + g.normal(0, 3, n) * A, rise * (1 - np.exp(-A * .9)) - .9 * A * A + 1]); P[(age <= 0) | (age > L) | (P[:, 2] < -1)] = -500; r_ = np.where((age > 0) & (age < L), 1.2 + 2.6 * np.sqrt(A) * np.clip((L - age) / 1.2, 0, 1), .01); P[:, 1] = np.where(P[:, 1] < 0, -1, 1) * np.maximum(np.abs(P[:, 1]), 14.6 + r_ * (1 + .5 * g.random(n)))  # clear of the plating, or the hull would cut the puffs into discs
            H[w_ * 350:w_ * 350 + 350] = P; q_[w_ * 350:w_ * 350 + 350] = r_
        put(S['mist'], H, np.maximum(q_, .01))
        if 'arc' in S:
            f = 0. if not 182.3 < t < 187.5 else sum(a * min(1, max(0, t - b) / .08) * math.exp(-max(0, t - b) / .4) for b, a in ((182.4, 1.), (183.7, .8), (185.1, .55), (186.3, .25))); S['arc'].data.energy = 9e4 * f; S['arc'].location = m[1] @ Vector((-1.5, -3, 6))
        S['churn'].default_value = {32: .8, 33: 1.05, 34: 1.5, 35: 1.5, 36: 1.4}.get(i, .75)
    if 'snow' in S:
        g = np.random.default_rng(77); box = np.array([70, 70, 46.]); w = g.random((2600, 3)) * box + [t * .15, t * .05, -t * .12]; w = (w - p) % box - box / 2 + p; near = np.linalg.norm(w - p, axis=1); r = .006 + .02 * g.random(2600) ** 3; r[near < 3] = .0005; put(S['snow'], w, r)
    if 'air' in S:
        g = np.random.default_rng(8); n = 9000; life = 5.5; ph = g.random(n) * life; age = (t + ph) % life; b = t - age; x = g.uniform(-125, 125, n); y = g.choice([-1, 1], n) * g.uniform(4, 13.5, n); z = g.uniform(-2, 20, n); P = np.zeros((n, 3)); dense = {31: .0, 37: 1., 38: .7, 39: .3, 40: .12}.get(i, 0)
        b = np.floor(b * 4) / 4  # each bubble keeps the pose of the hull it left
        for v in np.unique(b):
            M_ = poses(max(FROM, v))[0]
            for h in (0, 1): j = (b == v) & ((x < 0) == (h == 0)); A = np.array(M_[h]); P[j] = np.column_stack([x[j], y[j], z[j]]) @ A[:3, :3].T + A[:3, 3]
        P[:, 2] += age * g.uniform(2, 7, n); P[:, :2] += np.sin(age[:, None] * [3.1, 2.7] + ph[:, None] * 9) * .4 * age[:, None]; r = (.03 + .17 * g.random(n) ** 3) * (1 + age * .15); r[g.random(n) > dense] = .0001; put(S['air'], P, r)
    if 'sun' in S:
        if i == 43: aim(S['sun'], (p + [6, -10, 16]).tolist(), a.tolist()); aim(S['fill'], (a + [30, 60, 52]).tolist(), a.tolist())
        elif i == 31: aim(S['sun'], (a + [-10, 12, 60]).tolist(), a.tolist()); aim(S['fill'], (p + [0, 0, 4]).tolist(), a.tolist())
        else: T = np.array(q[3:6]) if not C.get('bed') else np.array([q[3], 0, max(q[5], BED)]); aim(S['sun'], (T + [-60, -70, 230]).tolist(), T.tolist()); aim(S['fill'], (T + [-120, -160, 20]).tolist(), T.tolist())
    k = camera_world(dict(c, pos=p, at=a)); return k
