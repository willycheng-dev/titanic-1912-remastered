"""The sinking, staged again from the collision to the seabed. Preview first; see AGENTS.md.

  python sink.py <work> <shot> <first> <last> <step> <height> <samples> <out folder>

Body metres: x along the hull from midships (bow -134.5), y to starboard, z up from the waterline (keel -10.5).
`night.py` lends the ship, sea and sky. Everything that moves is decided here.
"""
import sys, os, math, json, time
import numpy as np
FPS = 60
CUT = 28.          # the hull parts between funnels three (13) and four (48)
KEEL = -10.5
V = 11.3           # 22 knots
FIRST = -126.      # where the ice first bears on the plating
LAST = -36.        # and where it lets go, 90 m aft

# name, mode, seconds, sim range, camera keys (eye, target, field), options, caption
SHOTS = [
 ('01', 'hit', 3.6, (-7.5, -1.9), [((-168, -26, 9), (-60, 22, 12), 48), ((-160, -20, 8), (-70, 20, 12), 46), ((-152, -13, 7.5), (-84, 20, 12), 46)], dict(follow=1, shake=.05), '23:40　正前方，冰山'),
 ('02', 'hit', 2.6, (-3.0, -.15), [((-92, 3.0, 27), (-140, 9, 13), 62), ((-92, 3.2, 26.4), (-138, 10, 12), 60), ((-92, 3.4, 26), (-134, 10, 11), 58)], dict(follow=1, shake=.09), '船橋視角：來不及轉開'),
 ('03', 'hit', 3.6, (-.5, 3.4), [((-176, 9, 6), (-122, 8, 7), 40), ((-166, 12, 5), (-112, 10, 6), 38), ((-154, 15, 4.5), (-98, 13, 5), 40)], dict(follow=1, shake=.35, hitshake=1), '撞擊：右舷船艏直接撞上冰山'),
 ('04', 'hit', 3.2, (1.5, 3.4), [((-131, 5.0, 4.6), (-109, 6.4, 1.2), 54), ((-122, 8.2, 4.2), (-99, 9, 1.2), 54), ((-112, 10.6, 4.0), (-88, 12, 1.2), 56)], dict(follow=1, shake=.3), '水線特寫：冰壓凹鋼板，一路刮過'),
 ('05', 'under', 4.0, (2.0, 4.6), [((-130, 5.4, -6.6), (-106, 7.6, -5.0), 60), ((-117, 9.4, -7), (-92, 10.6, -5.0), 60), ((-101, 13.6, -7.2), (-76, 13.6, -5.0), 60)], dict(follow=1, shake=.22), '水線下：鋼板屈曲，鉚釘崩飛，接縫撐開'),
 ('06', 'hit', 2.8, (3.0, 6.2), [((-96, -9, 17.5), (-92, 9, 11), 62), ((-95, -8, 17), (-91, 9, 11), 60), ((-94, -7, 16.6), (-90, 9, 11), 58)], dict(follow=1, shake=.3), '碎冰砸落前井甲板'),
 ('07', 'boiler', 4.2, (0, 4.2), [((-66.7, 5.0, -6.6), (-60, 13.4, -5.4), 66), ((-66.6, 5.6, -6.5), (-60, 13.4, -5.6), 64), ((-66.8, 5.0, -6.1), (-60, 13.2, -6.0), 68)], dict(shake=.3), '6 號鍋爐房：船殼向內爆開，海水灌入'),
 ('08', 'under', 4.2, (9.5, 13), [((-138, 15, -7), (-110, 6, -5), 56), ((-112, 27, -9.5), (-88, 9, -5), 60), ((-70, 46, -13), (-78, 11, -4), 64)], dict(follow=1, shake=.04, after=1), '右舷水線下約 90 公尺，前 6 個艙室進水'),
 ('09', 'sink', 3.6, (6, 14), [((-206, 74, 20), (-50, 0, 8), 40), ((-196, 92, 17), (-46, 0, 8), 41), ((-180, 108, 14), (-40, 0, 8), 42)], dict(shake=.05), '00:00　右傾 5 度，船艏開始下沉'),
 ('10', 'cutaway', 6.4, (8, 46), [((-52, -170, 4), (-50, 0, 3), 40), ((-46, -166, 6), (-44, 0, 3), 40), ((-6, -236, 10), (-4, 0, 4), 42)], dict(), '剖面：海水越過艙壁頂端，逐艙溢流'),
 ('11', 'sink', 3.4, (38, 46), [((-150, -30, 5.5), (-96, 0, 6), 54), ((-142, -27, 5), (-92, 0, 7), 54), ((-132, -23, 4.6), (-84, 0, 9), 56)], dict(shake=.1), '01:30　左傾，前傾 10 度，海水淹上船艏甲板'),
 ('12', 'sink', 3.4, (53.5, 59), [((-27, -10.6, 22.6), (-72, -7, 17.5), 58), ((-28, -10.6, 22.3), (-70, -7, 17.5), 58), ((-30, -10.6, 21.8), (-66, -7, 17.5), 60)], dict(ride=1, shake=.16), '02:15　海水漫過船橋，沿甲板衝上來'),
 ('13', 'sink', 3.4, (52.4, 56.4), [((-104, 46, 4), (-56, 6, 18), 56), ((-100, 43, 5), (-56, 9, 14), 58), ((-96, 42, 6), (-58, 14, 8), 60)], dict(shake=.22), '第一煙囪倒下，砸進海面'),
 ('14', 'sink', 3.6, (50, 58), [((168, -30, 3), (116, 0, 8), 56), ((160, -34, 2.6), (112, 0, 20), 58), ((150, -38, 2.4), (106, 0, 32), 62)], dict(shake=.1), '螺旋槳升出水面'),
 ('15', 'sink', 3.0, (57, 61), [((132, -30, 22), (40, 0, 10), 52), ((130, -25, 24), (36, 0, 10), 55), ((128, -19, 26), (32, 0, 10), 60)], dict(ride=2, shake=.14), '從船尾往下看：甲板像懸崖'),
 ('16', 'sink', 3.0, (59.5, 62.4), [((70, -190, 6), (26, 0, 24), 40), ((56, -182, 6), (26, 0, 24), 39), ((44, -170, 6), (27, 0, 24), 38)], dict(shake=.08), '02:17　仰角 23 度，彎矩到達極限'),
 ('17', 'sink', 3.0, (62.2, 64.5), [((17, -10, 28), (29, 0, 17.0), 58), ((17.5, -10, 32), (29, 0, 14), 60), ((18, -10, 36), (29, 0, 10), 62)], dict(ride=1, shake=.42), '上層甲板先被拉斷，裂縫由上往下'),
 ('18', 'sink', 3.6, (62.8, 65.6), [((44, -52, 5), (27, 0, 18), 56), ((34, -50, 4.6), (27, 0, 15), 60), ((22, -50, 4.4), (28, 0, 12), 64)], dict(shake=.5), '裂縫直達龍骨'),
 ('19', 'sink', 4.2, (65, 69.6), [((116, -128, 9), (44, 0, 20), 50), ((98, -128, 8), (44, 0, 15), 50), ((78, -126, 8), (46, 0, 9), 50)], dict(shake=.3), '船尾失去牽引，重重砸回海面'),
 ('20', 'sink', 3.6, (70.5, 78.5), [((14, -70, 4), (62, 0, 14), 60), ((26, -74, 4), (64, 0, 24), 62), ((40, -78, 4), (66, 0, 36), 64)], dict(shake=.14), '斷口進水，船尾再度豎起'),
 ('21', 'sink', 3.8, (79, 86), [((92, -44, 2.6), (66, 0, 30), 70), ((88, -46, 2.4), (66, 0, 33), 72), ((82, -46, 2.4), (66, 0, 27), 74)], dict(shake=.12), '接近垂直，從海面仰望'),
 ('22', 'sink', 3.6, (86, 93.4), [((94, -44, 52), (66, 0, 14), 54), ((88, -38, 48), (66, 0, 8), 54), ((82, -30, 45), (66, 0, 0), 54)], dict(shake=.1), '02:20　船尾沒入海中'),
 ('23', 'glide', 4.4, (0, 9), [((-190, -58, -58), (-60, 0, -4), 60), ((-170, -74, -30), (-56, 0, -4), 60), ((-120, -96, 6), (-50, 0, -4), 60)], dict(follow=2, shake=.05), '船艏：流線俯衝，時速約 48 公里'),
 ('24', 'implode', 5.0, (0, 10), [((8, -108, 34), (0, 0, 2), 64), ((36, -100, 8), (0, 0, 2), 64), ((64, -84, -20), (0, 0, 4), 64)], dict(follow=2, shake=.2), '船尾：旋轉下墜，水壓內爆，甲板層層剝落'),
 ('25', 'bowland', 4.6, (0, 9.5), [((-196, -66, 9), (-110, 0, 16), 58), ((-190, -70, 9), (-108, 0, 13), 58), ((-180, -76, 11), (-104, 0, 11), 58)], dict(bed=1, shake=.35), '船艏撞入海床，深 3,800 公尺'),
 ('26', 'sternland', 4.2, (0, 8.5), [((-58, -112, 9), (0, 0, 44), 60), ((-52, -114, 9), (0, 0, 40), 60), ((-44, -118, 11), (0, 0, 32), 60)], dict(bed=1, shake=.4), '船尾垂直重擊海床，距船艏約 600 公尺'),
]
def list_shots(version='tour'):
    if version=='tour':return list(SHOTS)
    if version!='promo': raise ValueError(version)
    from portrait import EDIT
    return [(key,mode,*EDIT[key],dict(opt,shake=opt.get('shake',0)*.72),cap)
            for key,mode,_,_,_,opt,cap in SHOTS if key in EDIT]

def frames(s): return round(s[2] * FPS)

def keyed(t, *k):
    """Monotone cubic through (time, value) keys."""
    k = np.array(k, float); x, y = k[:, 0], k[:, 1]
    if t <= x[0]: return float(y[0])
    if t >= x[-1]: return float(y[-1])
    h = np.diff(x); d = np.diff(y) / h; m = np.zeros(len(x))
    for i in range(1, len(x) - 1):
        if d[i - 1] * d[i] > 0: m[i] = 2 * d[i - 1] * d[i] / (d[i - 1] + d[i])
    i = int(np.searchsorted(x, t, 'right') - 1); u = (t - x[i]) / h[i]
    return float(y[i] * (1 + 2 * u) * (1 - u) ** 2 + h[i] * m[i] * u * (1 - u) ** 2 + y[i + 1] * u * u * (3 - 2 * u) + h[i] * m[i + 1] * u * u * (u - 1))
def soft(t, a, b): u = min(1., max(0., (t - a) / (b - a))); return u * u * (3 - 2 * u)

# Seconds of the sinking, compressed: 0 is just after the blow, 62 is 02:17, 93 the end.
def trim(s): return keyed(s, (0, .2), (14, 3.2), (24, 4.6), (34, 5.2), (45, 9.5), (52, 13), (57, 18), (61, 23), (63, 24.5), (66, 30), (72, 46), (80, 58))
def heel(s): return keyed(s, (0, 0), (8, 5), (16, 5), (28, 0), (40, -7), (50, -9), (58, -5), (66, -2), (76, 0))
def waterline(s): return keyed(s, (0, 0), (14, 25), (34, 30), (45, 18), (54, 12), (62, 6))  # body x that stays at the surface
OPEN = [(62.3, 0), (62.9, 1.2), (63.6, 4), (64.6, 10), (66, 19), (68, 26)]
def hinge(s):
    """World position of the keel at the fracture."""
    a = math.radians(trim(min(s, 63))); w = waterline(min(s, 63)); x = CUT * math.cos(a) - KEEL * math.sin(a); z = CUT * math.sin(a) + KEEL * math.cos(a) - w * math.sin(a)
    return x, z - 1.5 * soft(s, 63, 66) - 24 * soft(s, 65.5, 72) - 90 * soft(s, 70, 84)

if __name__ == '__main__':
    work, name, first, last, step, height, samples, out = sys.argv[1:9]; first, last, step, height, samples = map(int, (first, last, step, height, samples)); out = os.path.abspath(out) + '/'
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); sys.argv = sys.argv[:2]
    import rooms as R, night as Q, film as F, bpy
    from mathutils import Matrix, Vector
    from mathutils.bvhtree import BVHTree
    os.makedirs(out, exist_ok=True); sc, O, M, S = R.sc, R.O, R.M, Q.S
    import aerosol
    from aerosol import Cloud
    import flow
    version=os.environ.get('CINEMA_VERSION','tour')
    shot = next(s for s in list_shots(version) if s[0] == name); _, mode, seconds, span, keys, opt, _ = shot; n = frames(shot)
    todo = [k for k in range(first, min(last, n - 1) + 1, step) if not os.path.exists(f'{out}{k:04d}.png')]
    if os.environ.get('CINEMA_PROBE')=='ends':
        todo=[i for i in todo if i in (0,n//2,n-1)]
    if not todo: sys.exit()
    WET = mode in ('under', 'glide', 'implode', 'bowland', 'sternland'); HIT = mode in ('hit', 'under', 'boiler')
    T, rad = Matrix.Translation, math.radians
    def rot(a, axis): return Matrix.Rotation(rad(a), 4, axis)

    # ---------- the ship, parted at CUT
    CLEAN = HIT or mode == 'cutaway'
    Q.ship_cut = CUT; Q.ship()
    mid = S['mid']; FUN = [76 - mid, 112 - mid, 147.5 - mid, 182.5 - mid]
    from pressure import Structure, POPS
    damage=Structure(mode,S['bodies'],O-[mid,0,0])
    raw = R.load('range'); P0 = raw[0] + O - [mid, 0, 0]; tree = BVHTree.FromPolygons(P0.tolist(), raw[4].tolist())
    def side(x, z):
        h = tree.ray_cast(Vector((x, 60, z)), Vector((0, -1, 0)))[0]; return h.y if h else np.nan
    def top(x, y):
        h = tree.ray_cast(Vector((x, y, 70)), Vector((0, 0, -1)))[0]; return h.z if h else np.nan
    # half breadth of the starboard side, for ice and plating
    GX = np.arange(-134, 60, 1.); GZ = np.arange(-10, 12.1, .5); TB = np.array([[side(x, z) for z in GZ] for x in GX])
    for r in TB:
        g = np.isfinite(r); r[:] = np.interp(GZ, GZ[g], r[g]) if g.any() else 0
    def breadth(x, z):
        i = np.clip((x - GX[0]), 0, len(GX) - 1.001); j = np.clip((z - GZ[0]) / .5, 0, len(GZ) - 1.001); a, b = i.astype(int), j.astype(int); u, v = i - a, j - b
        return (TB[a, b] * (1 - u) + TB[a + 1, b] * u) * (1 - v) + (TB[a, b + 1] * (1 - u) + TB[a + 1, b + 1] * u) * v

    # ---------- the wounded plating
    N2 = Q.noise2
    def front(t): return FIRST + V * t                     # contact point, body x
    def ragged(x): return np.interp(x, [-127, -121, -112, -104, -98, -88, -78, -70, -61, -50, -42, -36], [0, .8, .55, 1, .6, 1, .75, 1, .9, .7, .8, 0])
    def wound(x, z, t):
        """How far in the plating has gone, metres, and how wide its seams gape (0 to 1)."""
        on = np.clip((front(t) - x + 1.5) / 5., 0, 1); on = on * on * (3 - 2 * on)
        low = np.exp(-((z + 5.2 + 1.1 * np.sin(x * .11)) / 1.9) ** 2); high = .62 * np.exp(-((z - 1.1 - .7 * np.sin(x * .16)) / 1.15) ** 2) * np.interp(x, [-127, -120, -84, -72], [0, 1, 1, 0])
        A = ragged(x) * on; pl = .55 + .9 * N2(np.floor(x / 4.5) + .37, np.floor(z / 1.5) + .21, 4); buckle = .55 + .45 * np.cos(x * 2 * np.pi / 2.7 + 2 * N2(x * .3, z * .5, 9)) * np.cos((z - .25) * 2 * np.pi / 3.)
        return 1.06 * A * (low + high) * pl * (.35 + .65 * buckle), np.clip(A * (low * 1.25 + high * .8) * (.25 + 1.1 * N2(x * .33, z * .3, 12)), 0, 1)
    X0, X1, Z0, Z1 = -129., -33., -9.4, 3.9
    if HIT:
        fine = .09 if mode != 'boiler' else .09; x0, x1 = (X0, X1) if mode != 'boiler' else (-76, -44)
        gx = np.arange(x0, x1 + .01, fine); gz = np.arange(Z0, Z1 + .01, .075); A, B = np.meshgrid(gx, gz, indexing='ij'); base = breadth(A, B); nx, nz = A.shape
        idx = np.arange(nx * nz).reshape(nx, nz); Fq = np.dstack([idx[:-1, :-1], idx[:-1, 1:], idx[1:, 1:], idx[1:, :-1]]).reshape(-1, 4)
        me = bpy.data.meshes.new('Plating'); me.from_pydata(np.dstack([A, base, B]).reshape(-1, 3).tolist(), [], Fq.tolist()); me.attributes.new('gape', 'FLOAT', 'POINT'); me.attributes.new('scar', 'FLOAT', 'POINT'); me.shade_smooth()
        plate = bpy.data.objects.new('Plating', me); sc.collection.objects.link(plate)
        s = M('Wounded plating', Roughness=.3); tc = s.n('ShaderNodeTexCoord'); xyz = s.n('ShaderNodeSeparateXYZ'); s.l(tc.outputs['Object'], xyz.inputs[0]); px, pz = xyz.outputs[0], xyz.outputs[2]
        def attr(k): a = s.n('ShaderNodeAttribute'); a.attribute_name = k; return a.outputs['Fac']
        gape, scar = attr('gape'), attr('scar'); mth = s.math
        near = lambda v, period, shift: mth('ABSOLUTE', mth('SUBTRACT', mth('PINGPONG', mth('ADD', v, shift), period / 2), 0.))   # 0 on each seam
        wob = mth('MULTIPLY', mth('SUBTRACT', s.noise(1.1, 6, rough=.7, at=tc.outputs['Object']), .5), .34)
        seam = near(mth('ADD', pz, mth('MULTIPLY', wob, gape)), 1.5, 30.); row = mth('FLOOR', mth('DIVIDE', mth('ADD', pz, 30.), 1.5)); butt = near(mth('ADD', mth('ADD', px, mth('MULTIPLY', row, 3.7)), mth('MULTIPLY', wob, gape)), 9., 300.)
        width = mth('MULTIPLY', mth('SUBTRACT', gape, .24), .34); torn = mth('MAXIMUM', mth('LESS_THAN', seam, width), mth('LESS_THAN', butt, mth('MULTIPLY', width, .8)))
        edge = mth('LESS_THAN', mth('MINIMUM', seam, butt), mth('ADD', width, .07)); edge = mth('MULTIPLY', edge, mth('GREATER_THAN', gape, .2))
        rivx = mth('SUBTRACT', mth('PINGPONG', px, .11), .055); rivz = mth('SUBTRACT', mth('ABSOLUTE', mth('SUBTRACT', seam, .12)), 0.); riv = mth('LESS_THAN', mth('ADD', mth('MULTIPLY', rivx, rivx), mth('MULTIPLY', rivz, rivz)), .0011)
        red = mth('LESS_THAN', pz, -.75); paint = s.mix(red,(.012,.013,.016),(.17,.022,.014)) if mode!='boiler' else (.044,.042,.041); streak = s.noise(1., 8, (.16, 1, 5.5), .75, at=tc.outputs['Object']); bare = mth('MULTIPLY', scar, s.ramp(streak, (.36, (0,) * 3), (.60, (1,) * 3)))
        c = s.mix(bare, paint, (.36,.37,.38) if mode!='boiler' else (.152,.165,.168)); c = s.mix(edge, c, (.40, .36, .33)); line = mth('LESS_THAN', mth('MINIMUM', seam, butt), .012); c = s.mix(mth('MULTIPLY', line, .7), c, (.004, .004, .005)); s.set('Base_Color', c); s.set('Metallic', mth('MULTIPLY', mth('MAXIMUM', bare, edge), .75))
        roll=s.noise(4.5,4,(.24,2.6,10.),.64,at=tc.outputs['Object'])
        scratches=mth('MULTIPLY',bare,roll)
        s.set('Roughness',mth('ADD',.20,mth('MULTIPLY',.32,roll)))
        s.set('Normal',s.bump(riv,.018,.90,s.bump(scratches,.018,.62,s.bump(line,.009,.7,s.bump(streak,.036,.44)))))

        mix = s.n('ShaderNodeMixShader'); s.l(torn, mix.inputs[0]); s.l(s.p.outputs[0], mix.inputs[1]); s.l(s.n('ShaderNodeBsdfTransparent').outputs[0], mix.inputs[2]); s.l(mix.outputs[0], s.out.inputs[0]); me.materials.append(s.m)
        # blackness behind the open seams, with a cold glint of water
        dark = bpy.data.objects.new('Hold', bpy.data.meshes.new('Hold')); sc.collection.objects.link(dark); ok = np.dstack([A, np.maximum(base - 2.2, .02), B]).reshape(-1, 3)
        if mode != 'boiler': dark.data.from_pydata(ok.tolist(), [], Fq.tolist()); dark.data.materials.append(R.simple('Hold', .9, False)); dark.data.materials[0].node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.0015, .002, .003, 1)
        # the original shell gives way to the patch, per pixel
        for ob in S['bodies'][0]:
            for sl in ob.material_slots:
                m = sl.material.copy(); t_ = m.node_tree; o = next(q for q in t_.nodes if q.type == 'OUTPUT_MATERIAL'); src = o.inputs[0].links[0].from_socket; w = object.__new__(M); w.m = m; w.t = t_; w.n = lambda k, t_=t_, **a: Q.node(t_, k, **a); w.l = lambda a, b, t_=t_: t_.links.new(a, b)
                q = w.n('ShaderNodeSeparateXYZ'); w.l(w.n('ShaderNodeTexCoord').outputs['Object'], q.inputs[0]); off = O[0] - mid; g = None
                for v, lo, hi in ((q.outputs[0], x0 - off + .1, x1 - off - .1), (q.outputs[2], Z0 - O[2] + .1, Z1 - O[2] - .1), (q.outputs[1], 0., 90.)):
                    for op, lim in (('GREATER_THAN', lo), ('LESS_THAN', hi)): k = w.math(op, v, lim); g = k if g is None else w.math('MULTIPLY', g, k)
                x = w.n('ShaderNodeMixShader'); w.l(g, x.inputs[0]); w.l(src, x.inputs[1]); w.l(w.n('ShaderNodeBsdfTransparent').outputs[0], x.inputs[2]); w.l(x.outputs[0], o.inputs[0]); sl.link = 'OBJECT'; sl.material = m
    def wounded(t):
        d, g = wound(A, B, t); S['press']=d; y = base - d; co = np.dstack([A, y, B]).reshape(-1, 3); me.vertices.foreach_set('co', co.astype('f4').ravel()); me.attributes['gape'].data.foreach_set('value', g.astype('f4').ravel()); me.attributes['scar'].data.foreach_set('value', np.clip(d * 2.6, 0, 1).astype('f4').ravel()); me.update(); return d

    # ---------- the ice, crushed against whatever plating it meets
    if mode in ('hit', 'under'):
        Q.berg(); ice = S['bodies'][6][0]; I0 = np.empty(len(ice.data.vertices) * 3, 'f4'); ice.data.vertices.foreach_get('co', I0); I0 = I0.reshape(-1, 3); keep = (I0[:, 2] > -40); wall = keep & (I0[:, 2] > -9) & (I0[:, 2] < 6) & (np.abs(I0[:, 0]) < 14); face = float(np.percentile(I0[wall, 1], 6))
    def icy(t):
        """Berg offset in body metres. It bears on the side from FIRST to LAST, then is shouldered off."""
        c = front(t); b = float(breadth(np.array([np.clip(c, -128, 40)]), np.array([-4.]))[0]); y = b - face - 1.1; y += .5 * max(0, -t) + (.0 if c < LAST else .22 * (c - LAST)); return c + 1., y
    def crush(t):
        cx, cy = icy(t); p = I0 + np.array([cx, cy, 0], 'f4'); near = (p[:, 0] > -136) & (p[:, 0] < 58); x, z = p[near, 0], p[near, 2]; b = breadth(x, np.clip(z, -10, 12))
        # Reconstruct the moved shell on the *actual* two triangles of each quad.
        # A changing patch of the crushed ice is in continuous contact, rather
        # than several centimetres off the undented hull. The rest shears away.
        X=(x-X0)/fine
        Z=(z-Z0)/.075
        ix=np.clip(np.floor(X).astype(int),0,nx-2)
        iz=np.clip(np.floor(Z).astype(int),0,nz-2)
        u=np.clip(X-ix,0,1);v=np.clip(Z-iz,0,1)
        Y=base-S['press']
        surface=(1-np.maximum(u,v))*Y[ix,iz]+np.minimum(u,v)*Y[ix+1,iz+1]+np.maximum(0,u-v)*Y[ix+1,iz]+np.maximum(0,v-u)*Y[ix,iz+1]
        on=(X>=0)&(X<nx-1)&(Z>=0)&(Z<nz-1)
        plate_y=np.where(on,surface,b)
        rel=x-front(t)
        shoulder=np.clip((np.abs(rel+1.65)-2.4)/3.3,0,1)
        pressure=soft(t,-.05,.25)*(1-soft(t,7.55,8.2))
        load=(1-shoulder)*pressure*np.clip((3.1-z)/.85,0,1)*np.clip((z+8.6)/.9,0,1)
        ice_y=p[near,1]
        squeezed=np.clip((plate_y+2.-ice_y)*1.25,0,1)*load
        # Surface roughness survives outside the pressure patch. Only allow
        # 1.5 mm engagement, below one plate gauge, at the actual bearing area.
        chipped=plate_y+.015+.27*N2(x*1.7,z*1.9,21)**2
        relaxed=np.maximum(ice_y,chipped)
        raised=relaxed+(plate_y-.0015-relaxed)*squeezed
        p[near,1]=np.where(z<KEEL-.5,ice_y,raised)
        contact=on & (squeezed>.998)
        if name in ('03','04','05'):
            print('bearing',round(t,3),'vertices',int(contact.sum()),'dent',round(float(S['press'].max()),3),'m',flush=True)
        ice.data.vertices.foreach_set('co',p.ravel())
        ice.data.update()
        return cx,cy

    # ---------- loose things: ice blocks, rivets, plates
    def lumps(name, count, material, seed, box=(1, 1, 1), rough=.35):
        g = np.random.default_rng(seed); obs = []; kinds = []
        for k in range(6):
            bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=.5) if rough else bpy.ops.mesh.primitive_cube_add(size=1); o = bpy.context.object; m = o.data; v = np.empty(len(m.vertices) * 3, 'f4'); m.vertices.foreach_get('co', v); v = v.reshape(-1, 3); v *= 1 + rough * (g.random((len(v), 1)) - .5) * 2; m.vertices.foreach_set('co', (v * box).astype('f4').ravel()); m.materials.append(material); kinds.append(m); bpy.data.objects.remove(o)
        for k in range(count): o = bpy.data.objects.new(name, kinds[k % 6]); sc.collection.objects.link(o); o.hide_render=True; obs.append(o)
        return obs
    def fly(obs, seed, start, origin, speed, size, t, g=9.8, floor=None, drag=0., rest=8.):
        """Each piece leaves origin(k) at start(k); parked out of sight before that and long after."""
        r = np.random.default_rng(seed)
        for k, o in enumerate(obs):
            b, at, v, z, axis, w, ph = start(k, r), np.array(origin(k, r), float), np.array(speed(k, r), float), size(k, r), Vector(r.normal(size=3)).normalized(), r.uniform(1, 7), r.uniform(0, 6); a = t - b
            if a < 0 or a > rest: o.hide_render = True; continue
            o.hide_render = False; f = (1 - math.exp(-drag * a)) / drag if drag else a; p = at + v * f; p[2] -= .5 * g * a * a if not drag else g * (a - f) / max(drag, .01) * .2
            fl = floor(p[0], p[1]) if floor else None
            if fl is not None and p[2] < fl: p[2] = fl; w *= .15
            o.matrix_world = T(p) @ Matrix.Rotation(ph + w * a, 4, axis) @ Matrix.Diagonal((*np.broadcast_to(z, 3), 1))
    steel = R.simple('Torn steel', .5, False); steel.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.09, .085, .08, 1); steel.node_tree.nodes['Principled BSDF'].inputs['Metallic'].default_value = .5
    wood = R.simple('Torn deck', .7, False); wood.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.20, .13, .08, 1)
    CH = {}
    if mode in ('hit', 'under'): m = ice.data.materials[0]; CH['ice'] = lumps('Block', 170, m, 3)
    if mode in ('under', 'boiler'): CH['rivet'] = lumps('Rivet', 110, steel, 4, (1, 1, .8), .1)
    if mode == 'sink' and span[1] > 62: CH['plate'] = lumps('Plate', 150, steel, 5, (1, .8, .03), 0.); CH['plank'] = lumps('Plank', 130, wood, 6, (1, .12, .05), 0.); CH['beam'] = lumps('Beam', 46, steel, 7, (1, .07, .09), 0.)
    if mode in ('implode', 'sternland'): CH['plate'] = lumps('Plate', 260, steel, 5, (1, .75, .03), .0); CH['beam'] = lumps('Beam', 80, steel, 7, (1, .06, .08), 0.)

    # ---------- water, light
    if mode == 'boiler': pass
    elif WET:
        if opt.get('bed'): Q.seabed(); S['mud'] = Cloud('mud')
        C = {'under': ((.004, .034, .048), 62), 'glide': ((.00047, .0057, .0122), 121), 'implode': ((.00038, .0044, .009), 127), 'bowland': ((.00042, .0034, .0066), 137), 'sternland': ((.00036, .0034, .0066), 137)}[mode]
        snow_count=3100 if mode=='under' else 13800
        S['snow'] = Q.glowdust('Snow', snow_count, (.44, .69, .79), .061); S['air'] = Cloud('bubbles' if mode=='under' else 'air')
        S['sun'] = Q.spot((0, 0, 0), (0, 0, -1), {'under': 7e4}.get(mode, 5.5e6), (.55, .86, 1.), 1.1, 5); S['fill'] = Q.spot((0, 0, 0), (0, 0, -1), {'under': 2.2e4}.get(mode, 1.1e6), (.35, .7, 1.), 1.3, 3)
        if mode!='under':
            # Simulated survey light in the aphotic zone. Turn the large key
            # across the deck to let raised edges, plating and rigging read.
            bed=bool(opt.get('bed'))
            sun,fill=S['sun'].data,S['fill'].data
            sun.energy=1.85e6 if bed else 1.67e6
            sun.color=(.29,.72,1.)
            sun.spot_size=.76 if bed else .93
            sun.spot_blend=.96
            fill.energy=5.3e5 if bed else 3.8e5
            fill.color=(.47,.75,.87)
            fill.spot_size=.68 if bed else 1.02
            fill.spot_blend=.91
            S['edge']=Q.spot((0,0,0),(0,0,-1),2.2e6 if bed else 1.95e6,(.24,.62,.97),.96,8)
        Q.flood(*C)
    elif mode == 'cutaway':
        w = bpy.data.worlds.new('Void'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.006, .012, .022, 1); d = bpy.data.lights.new('Key', 'SUN'); d.energy = 1.1; d.angle = .1; o = bpy.data.objects.new('Key', d); o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = Vector((.35, .9, -.5)).to_track_quat('-Z', 'Y'); sc.collection.objects.link(o)
    else:
        Q.heaven(); Q.dark_sea(); S['spray'] = Cloud('shards' if mode=='hit' else 'crown' if name=='13' else 'spray'); S['mist'] = Cloud('spindrift' if mode=='hit' else 'mist')
        d = bpy.data.lights.new('Rim', 'SUN'); d.energy = .24; d.angle = .05; d.color = (.6, .78, 1.); o = bpy.data.objects.new('Rim', d); o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = Vector((-.5, -.8, -.33) if mode != 'hit' else (.75, -.6, -.4)).to_track_quat('-Z', 'Y'); sc.collection.objects.link(o); o.visible_glossy = False
        if mode == 'sink' and span[1] > 34: S['roil']=Cloud('roil'); S['spume']=Cloud('spume')
        if mode == 'sink' and span[1] > 62: d = bpy.data.lights.new('Arc', 'POINT'); d.color = (1., .52, .2); d.shadow_soft_size = 1.; S['arc'] = bpy.data.objects.new('Arc', d); sc.collection.objects.link(S['arc']); S['arc'].visible_camera = False; S['sparks'] = Q.glowdust('Sparks', 5000, (1., .45, .12), 60.)

    if (mode=='hit' and name!='04') or (mode=='sink' and span[0]<59):S['smoke']=Cloud('smoke')
    if 'mud' in S: S['sun'].data.energy *= .15; S['fill'].data.energy *= .31
    if mode == 'hit': d = bpy.data.lights.new('Bounce', 'AREA'); d.energy = 470 if name == '04' else 420; d.size = 7; d.color = (.62, .82, 1.); S['bounce'] = bpy.data.objects.new('Bounce', d); S['bounce'].rotation_mode = 'QUATERNION'; sc.collection.objects.link(S['bounce']); S['bounce'].visible_camera = False; S['bounce'].visible_glossy = False

    # ---------- the boiler room, seen from inside
    if mode == 'boiler':
        for b in S['bodies']:
            for ob in b: ob.hide_render = True
        rust = M('Boiler iron', Roughness=.55, Metallic=.35); rust.set('Base_Color', rust.ramp(rust.noise(.9, 9), (.3, (.022, .019, .018)), (.6, (.07, .048, .035)), (.75, (.13, .07, .04)))); rust.set('Normal', rust.bump(rust.noise(3, 8), .03, .6))
        def box(at, size, m=rust.m, r=(0, 0, 0)): bpy.ops.mesh.primitive_cube_add(size=1, location=at, rotation=r); o = bpy.context.object; o.scale = size; o.data.materials.append(m); return o
        for x in np.arange(-75, -45, .915):
            z = np.linspace(-9.3, 3.8, 24); y = breadth(np.full(24, x), z) - .14; cu = bpy.data.curves.new('Frame', 'CURVE'); cu.dimensions = '3D'; cu.extrude = .11; cu.bevel_depth = .012; sp = cu.splines.new('POLY'); sp.points.add(23)
            for q, a, b in zip(sp.points, y, z): q.co = (x, a, b, 1); q.tilt = 0
            o = bpy.data.objects.new('Frame', cu); cu.materials.append(rust.m); sc.collection.objects.link(o)
        for z in (-7.4, -4.4, -1.4): box((-60, float(breadth(np.array([-60.]), np.array([z]))[0]) - .5, z), (30, .5, .05))
        box((-60, 6, -9.0), (32, 16, .1)); box((-60, 6, 3.6), (32, 17, .1)); box((-76, 6, -3), (.1, 17, 14)); box((-45, 6, -3), (.1, 17, 14))
        for x in (-71, -56.5): bpy.ops.mesh.primitive_cylinder_add(radius=2.4, depth=6, location=(x + .6, 6.8, -5.9), rotation=(0, math.pi / 2, 0), vertices=96); o = bpy.context.object; o.data.materials.append(rust.m); bpy.ops.object.shade_auto_smooth(); [box((x + .6 + e, 6.8, -5.9), (.08, 4.9, .14)) for e in ()]
        for x, y in ((-68, 9.5), (-61.5, 10.4), (-53, 10.4)):
            d = bpy.data.lights.new('Lamp', 'POINT'); d.energy = 330; d.color = (1., .60, .28); d.shadow_soft_size = .12; o = bpy.data.objects.new('Lamp', d); o.location = (x, y, -2.2); sc.collection.objects.link(o)
        d = bpy.data.lights.new('Fire', 'POINT'); d.energy = 260; d.color = (1., .28, .07); d.shadow_soft_size = .4; o = bpy.data.objects.new('Fire', d); o.location = (-66.5, 3.6, -7.9); sc.collection.objects.link(o)
        d = bpy.data.lights.new('Cold', 'AREA'); d.energy = 1500; d.color = (.5, .8, 1.); d.size = 9; o = bpy.data.objects.new('Cold', d); o.rotation_mode = 'QUATERNION'; o.location = (-60, 17.5, -4.5); o.rotation_quaternion = Vector((0, -1, 0)).to_track_quat('-Z', 'Y'); sc.collection.objects.link(o)
        w = bpy.data.worlds.new('Dark'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.004, .005, .006, 1)
        S['jet'] = Cloud('jets'); S['mist'] = Cloud('fog'); nozzles=flow.Inrush(R)
        wm = M('Bilge', Roughness=.06, IOR=1.33); wm.set('Base_Color', (.02, .05, .06)); wm.set('Normal', wm.bump(wm.noise(1.6, 7), .12, .9)); bilge = flow.Stokehold(R,wm.m)

    # ---------- the ice tray: starboard half of the hull, bulkheads and flood
    BULK = [-134, -120.5, -105.5, -90, -73.5, -57, -39, -21.5, -4.5, 12.5, 22.5, 43.5, 61.5, 80, 98, 113, 126]; TOPS = [4.6, 4.6, 4.6, 4.6, 4.6, 4.6, 4.6, 4.6, 4.6, 7., 7., 7., 7., 7., 7., 7.]
    if mode == 'cutaway':
        for b in S['bodies'][:2]:
            for ob in b:
                if ob.type != 'MESH': ob.hide_render = True; continue
                for sl in ob.material_slots:
                    m = sl.material.copy(); t_ = m.node_tree; o = next(q for q in t_.nodes if q.type == 'OUTPUT_MATERIAL'); src = o.inputs[0].links[0].from_socket; w = object.__new__(M); w.m = m; w.t = t_; w.n = lambda k, t_=t_, **a: Q.node(t_, k, **a); w.l = lambda a, b, t_=t_: t_.links.new(a, b)
                    q = w.n('ShaderNodeSeparateXYZ'); w.l(w.n('ShaderNodeTexCoord').outputs['Object'], q.inputs[0]); x = w.n('ShaderNodeMixShader'); w.l(w.math('MULTIPLY', w.math('LESS_THAN', q.outputs[1], 0.), w.math('LESS_THAN', q.outputs[2], 10.9 - O[2])), x.inputs[0]); w.l(src, x.inputs[1]); w.l(w.n('ShaderNodeBsdfTransparent').outputs[0], x.inputs[2]); w.l(x.outputs[0], o.inputs[0]); sl.link = 'OBJECT'; sl.material = m
        def flat(name, colour, glow_=0., alpha=1.):
            m = R.simple(name, .5, False); p = m.node_tree.nodes['Principled BSDF']; p.inputs['Base Color'].default_value = (*colour, 1); p.inputs['Emission Color'].default_value = (*colour, 1); p.inputs['Emission Strength'].default_value = glow_; p.inputs['Alpha'].default_value = alpha; return m
        amber, pale, blue, outer = flat('Bulkhead', (1., .50, .12), .74), flat('Deck', (.45, .55, .62), .12), flat('Flood', (.03, .30, .62), .75), flat('Ocean', (.02, .12, .22), .5, .35); cage = bpy.data.objects.new('Cage', None); sc.collection.objects.link(cage)
        def slab(x0, x1, z0, z1, y, m, th=.3): bpy.ops.mesh.primitive_cube_add(size=1, location=((x0 + x1) / 2, y, (z0 + z1) / 2)); o = bpy.context.object; o.scale = (max(x1 - x0, th), th, max(z1 - z0, th)); o.data.materials.append(m); o.parent = cage; return o
        for x, z in zip(BULK[1:], TOPS): slab(x, x, KEEL + .3, z, -.5, amber, .55)
        for z in (-7.5, 4.8, 7.6, 10.6): slab(-124 if z > 0 else -112, 124 if z > 0 else 104, z, z, -.2, pale, .16)
        back = slab(-118, 116, KEEL + .5, 10.4, 1.4, flat('Within', (.018, .022, .028), .15), .1)
        from section import Cutaway
        section=Cutaway(R,BULK,TOPS,cage,flat,trim)
        bpy.ops.mesh.primitive_plane_add(size=1, location=(0, 24, 0)); sea_ = bpy.context.object; sea_.scale = (900, 30, 1); sea_.data.materials.append(outer)
    # ---------- poses
    def state(t):
        """Matrices of bow, stern, four funnels, and the ship's own velocity frame."""
        if HIT:
            k = 2.2 * math.exp(-max(0, t) * .5) * math.sin(max(0, t) * 2.1) * (t > 0) if not opt.get('after') else 0; m = T((-V * min(t, 8), 0, 0)) @ rot(.5 * k, 'X'); m = Matrix() if mode == 'boiler' else m; return m, m
        if mode in ('sink', 'cutaway'):
            hx, hz = hinge(t); H = rot(-heel(t), 'X'); bow = T((hx, 0, hz)) @ rot(-trim(t) * -1, 'Y') if False else T((hx, 0, hz)) @ Matrix.Rotation(-rad(trim(t)), 4, 'Y') @ H @ T((-CUT, 0, -KEEL))
            if t < OPEN[0][0]: return bow, bow
            a = keyed(t, (62.3, trim(62.3)), (63.2, 23.6), (64.6, 19), (66.4, 7), (67.5, 1.5), (68.6, 3.4), (70, 3), (72.5, 9), (76, 36), (79.5, 74), (83, 86), (94, 89)); st = T((hx, 0, hz)) @ Matrix.Rotation(-rad(a), 4, 'Y') @ H @ T((-CUT, 0, -KEEL)); P = Vector((70, 0, 0)); w = st @ P
            u = soft(t, 64.4, 66.8); z = keyed(t, (62, 20), (66.4, 2.), (67.5, -5.5), (68.7, -1.6), (70, -2.6), (74, -5), (79.5, -12), (84, -20), (88, -36), (91, -56), (94, -82)); x = keyed(t, (64, 66), (70, 68), (80, 66), (94, 66)); w = Vector((w.x * (1 - u) + x * u, 0, w.z * (1 - u) + z * u))
            return bow, T(w) @ Matrix.Rotation(-rad(a), 4, 'Y') @ H @ T(-P)
        if mode == 'glide': p = Vector((-t * 13.4 * .9, 0, -700 - t * 13.4 * .42)); m = T(p) @ rot(2.5 * math.sin(t * .6), 'X') @ Matrix.Rotation(-rad(24 - .5 * t), 4, 'Y'); return m, None
        if mode == 'implode': p = Vector((0, 0, -900 - t * 14)); m = T(p) @ rot(26 * t, 'Z') @ Matrix.Rotation(-rad(62 + 9 * math.sin(t * .7)), 4, 'Y') @ rot(14 * math.sin(t * .9), 'X') @ T((-78, 0, 0)); return None, m
        if mode == 'bowland':
            e = soft(t, 3.2, 8.4); a = 19 * (1 - e) + .8; dive = max(0, 3.2 - t); slide = -13 * soft(t, 2.9, 8) ; tip = Vector((-134, 0, -6)); m = Matrix.Rotation(-rad(a), 4, 'Y'); w = m @ tip; at = Vector((-118 + slide + dive * 12.4, 0, Q.BED - 5.5 * soft(t, 2.7, 4.2) + dive * 5.4)); return T(at - w) @ m, None
        if mode == 'sternland':
            e = soft(t, 4.6, 8.6); a = 84 - 26 * e; m = rot(20 - 6 * min(t, 3), 'Z') @ Matrix.Rotation(-rad(a), 4, 'Y'); w = m @ Vector((CUT, 0, KEEL)); z = Q.BED - 7 * soft(t, 2.6, 3.8) + max(0, 2.8 - t) * 14; return None, T(Vector((0, 0, z)) - w) @ m
    # when each funnel goes, how, and how long it takes to reach the water
    GO = [(53.0, 1, 96), (58.4, -1, 100), (63.4, 1, 104), (67.2, -1, 98)]
    def funnel(k, t, m):
        if mode in ('hit', 'under', 'cutaway'): return m
        if mode != 'sink': return None
        b, sgn, end = GO[k]; a = t - b
        if a <= 0: return m
        f = min(end, 2.6 * a ** 2.6 + 5 * a); base = Vector((FUN[k], sgn * 3.4, 19.5)); drop = max(0, a - 2.1) ** 2 * 5
        w = m @ T(base) @ rot(-f * sgn, 'X') @ Matrix.Rotation(rad(-f * .22), 4, 'Y') @ T(-base); return T((0, sgn * 1.6 * a, -drop)) @ w
    def place(bodies, m):
        for ob in bodies:
            ob.hide_render = m is None or mode=='boiler' or bool(ob.get('missing_stays'))
            if m is not None: ob.matrix_world = m @ S['rest']

    # ---------- particles
    def burst(seed, n_, t, t0, at, spread_, vel, vs, life, size, long=0., g=9.8):
        r = np.random.default_rng(seed); b = t0 + (np.mod(r.random(n_)*long-t0,long) if long and t0>0 and abs(t0+long-t)<1e-6 else r.random(n_)*long); a = t - b; A_ = np.maximum(a, 0)[:, None]; at = np.asarray(at(b) if callable(at) else np.tile(at, (n_, 1)), float); p = at + r.normal(0, 1, (n_, 3)) * spread_; v = np.array(vel) * (.35 + .65 * r.random((n_, 1))) + r.normal(0, 1, (n_, 3)) * vs
        p = p + v * A_ * np.exp(-.25 * A_); p[:, 2] -= .5 * g * A_[:, 0] ** 2; dead = (a < 0) | (a > life); p[dead] = -900; s_ = size * (.25 + r.random(n_) ** 3 * 1.6); return p, s_
    def fillup(ob, parts, total):
        if isinstance(ob,Cloud):
            if not parts: ob.data=None; return
            ob.put(np.vstack([p for p, _ in parts]),np.concatenate([z for _,z in parts]))
            return
        P = np.vstack([p for p, _ in parts]) if parts else np.zeros((0, 3)); Z = np.concatenate([z for _, z in parts]) if parts else np.zeros(0); m = min(len(P), total); a = np.full((total, 3), -900.); b = np.full(total, .001); a[:m] = P[:m]; b[:m] = np.maximum(Z[:m], .0005); Q.put(ob, a, b)
    def puff(seed, n_, t, t0, at, spread_, up, life, big, long=0., wide=4.):
        r = np.random.default_rng(seed); b = t0 + (np.mod(r.random(n_)*long-t0,long) if long and t0>0 and abs(t0+long-t)<1e-6 else r.random(n_)*long); a = t - b; A_ = np.maximum(a, 0); at = np.asarray(at(b) if callable(at) else np.tile(at, (n_, 1)), float); p = at + r.normal(0, 1, (n_, 3)) * spread_ + r.normal(0, wide, (n_, 3)) * (1 - np.exp(-A_[:, None])) ; p[:, 2] += up * r.random(n_) * (1 - np.exp(-1.1 * A_)) - .7 * A_ ** 2 * (up > 3); z = big * (.3 + .7 * r.random(n_)) * np.sqrt(np.minimum(A_, 3) + .05) * np.clip((life - a) / (life * .4), 0, 1); z[(a <= 0) | (a >= life)] = .001; p[(a <= 0) | (a >= life)] = -900; return p, z
    def waterhit(m, x, y=0.):
        """Where the body line z=5 at x meets the sea."""
        p = m @ Vector((x, y, 5.)); return np.array([p.x, p.y, .2])
    def surface_line(m, lo, hi):
        """World x where the deck of a half goes under."""
        # The contact advances without snapping to the nearest station.
        root=m @ Vector((0.,0.,12.))
        axis=m.to_3x3() @ Vector((1.,0.,0.))
        intercept=-root.z/axis.z if abs(axis.z)>1.e-6 else 0.
        return root.x+float(np.clip(intercept,lo,hi))*axis.x

    def move(t, u):
        aerosol.clock=t
        damage.update(t)
        bow, stern = state(t); place(S['bodies'][0], bow); place(S['bodies'][1], stern)
        for k in range(4): place(S['bodies'][2 + k], funnel(k, t, bow if k < 3 else stern) if (bow is not None if k < 3 else stern is not None) else None)
        for ob in S.get('ribs', []): ob.hide_render = mode in ('hit', 'under', 'boiler', 'cutaway') or (mode == 'sink' and t < 62.3) or ob.hide_render
        parted = mode not in ('hit', 'under', 'boiler', 'cutaway') and (mode != 'sink' or t >= 62.3)
        for ob in S['whole']: ob.hide_render = parted or ob.hide_render
        for ob in S['torn']: ob.hide_render = not parted or ob.hide_render
        on = 1. if HIT else float(np.interp(t, [0, 57, 61.8, 62.2, 62.5, 62.9, 63.2, 63.7], [1, .85, .7, .15, .65, .1, .3, 0])) if mode == 'sink' else .6 if mode == 'cutaway' else 0.
        for v in S.get('power', []): v.default_value = on * .8
        if 'ocean' in R.ROOM: R.ROOM['clock'].default_value = t; R.ROOM['ocean'].time = t * .8 + 9; bpy.context.view_layer.update(); R.spread(R.ROOM['sea'])
        B0 = np.array(bow) if bow is not None else None; world = lambda p, m=B0: np.asarray(p) @ m[:3, :3].T + m[:3, 3]
        spray, mist, bub = [], [], []
        if HIT:
            tw = t if mode != 'boiler' else 5.6 + t * 1.2; tw = 99 if opt.get('after') else tw; wounded(tw)
            for o in (plate, dark): o.matrix_world = bow
            if mode == 'boiler': plate.matrix_world = Matrix()
        if mode in ('hit', 'under'):
            c = lambda b: np.clip(FIRST + V * b, FIRST - 3, 30.)
            if opt.get('after'): ice.hide_render = True; [setattr(o, 'hide_render', True) for q in CH.values() for o in q]
            else:
                crush(t); ice.matrix_world = bow
                def contact(b, z): x = c(b); return world(np.column_stack([x, breadth(x, np.full_like(x, z)) + .25, np.full_like(x, z)]), np.array(T((0, 0, 0)))) + np.column_stack([-V * np.minimum(b, 8), 0 * b, 0 * b])
                t0, t1 = max(0, t - 3.2), min(t, 8.); wv = -V
                if t > 0 and mode == 'hit':
                    L = max(t1 - t0, .02); spray += [burst(11, 26000, t, t0, lambda b: contact(b, .4), (1.6, .5, .5), (wv * .35, 3.2, 7.5), (2.2, 1.6, 2.2), 3.2, .035, L), burst(12, 15000, t, t0, lambda b: contact(b, 6.), (1.3, .3, 3.5), (wv * .5, 1.6, 1.5), (1.4, 1.1, 1.6), 3.2, .05, L)]
                    mist += [puff(13, 1500, t, t0, lambda b: contact(b, 1.5), (2, .8, 1.5), 8, 2.6, 1.9, L, 3)]
                fly(CH['ice'], 21, lambda k, r: (r.uniform(-.05, 7.2)), lambda k, r: (lambda b: (FIRST + V * b, 0, 0))(0), lambda k, r: (0, 0, 0), lambda k, r: 1, -99)
                r = np.random.default_rng(22)
                for k, o in enumerate(CH['ice']):
                    b = r.uniform(0, 7.6); a = t - b; onto = mode == 'hit' and k % 2 == 0; z = r.uniform(12, 20) if onto else r.uniform(-7, 9) if mode == 'hit' else r.uniform(-8.5, -2); size = r.uniform(.25, 1.) ** 1.6 * (1.7 if onto else 1.5); v = np.array([r.normal(1.5, 1.5), r.normal(-4.6, 1.3) if onto else r.uniform(.6, 3.2), r.uniform(-1, 2.5)]); ax = Vector(r.normal(size=3)).normalized(); w = r.uniform(1, 5); x = FIRST + V * b + r.normal(0, 3)
                    if a < 0 or a > 12: o.hide_render = True; continue
                    y = float(breadth(np.array([x]), np.array([min(z, 11.)]))[0]) + (1.2 if onto else .5); p = np.array([x, y, z])
                    if mode == 'under': f = (1 - math.exp(-1.2 * a)) / 1.2; p = p + v * f * [1, 1.4, 1] + [0, 0, .9 * a]; p[2] = min(p[2], -.6)
                    else:
                        p = p + v * a; p[2] -= 4.9 * a * a; dk = 11.2 if -106 < x < -84 else 14.3
                        if onto and p[2] < dk + size * .3 and abs(p[1]) < breadth(np.array([p[0]]), np.array([9.]))[0]: p = np.array([x, y, z]) + v * (tl := (v[2] + math.sqrt(max(0, v[2] ** 2 + 19.6 * (z - dk)))) / 9.8) + v * [.5, .35, 0] * (1 - math.exp(-2 * max(0, a - tl))) ; p[2] = dk + size * .3; w *= .2
                        elif p[2] < -.2: p[2] = -.2; p[0] += V * 0
                    o.hide_render = False; o.matrix_world = bow @ T(Vector(p)) @ Matrix.Rotation(w * a + k, 4, ax) @ Matrix.Diagonal((size, size * (.48+.24*math.sin(k*3)**2), size * (.22+.43*math.cos(k)**2), 1))
            if mode == 'under':
                r = np.random.default_rng(31)
                for k, o in enumerate(CH['rivet']):
                    b = r.uniform(1.6, 4.8); x = FIRST + V * b - r.uniform(1, 4); z = -30 + 1.5 * round((r.choice([-7.5, -6, -4.5, -3]) + 30) / 1.5) + r.choice([-.12, .12]); v = np.array([r.normal(-1, 2), r.uniform(3, 8), r.normal(0, 1.6)]); a = t - b
                    if a < 0 or opt.get('after'): o.hide_render = True; continue
                    f = (1 - math.exp(-1.8 * a)) / 1.8; y = float(breadth(np.array([x]), np.array([z]))[0]); o.hide_render = False; q = .075; o.matrix_world = bow @ T(Vector((x, y, z)) + Vector(v * f) + Vector((0, 0, -.35 * a * a)) ) @ Matrix.Rotation(9 * a + k, 4, Vector((.3, .5, .8)).normalized()) @ Matrix.Diagonal((q, q, q * 1.6, 1))
                n_ = 26000; r = np.random.default_rng(33); b = t - np.mod(t+r.random(n_) * 3.,3.); x = np.where(b > 0, c(b), 0) - r.random(n_) * 5; ok_ = (b > 0) & (b < 8)
                if opt.get('after'): b = t - np.mod(t+r.random(n_) * 2.2,2.2); x = r.uniform(-122, -40, n_); ok_ = wound(x, np.full(n_, -5.), 99)[1] > .5
                a = t - b; z = r.normal(-5, 1.7, n_); y = breadth(x, z) + .2 + a * r.uniform(.1, 1.3, n_); p = world(np.column_stack([x + r.normal(0, .3, n_) * a, y, np.minimum(z + a * r.uniform(.4, 2.2, n_), -.2)])); p[~ok_] = -900; bub.append((p, .008 + .05 * r.random(n_) ** 4))
        if mode == 'boiler':
            r = np.random.default_rng(41); n_ = 130000; px_ = r.uniform(-73, -47, n_ * 3); pz_ = -30 + 1.5 * np.round((r.uniform(-8.2, -2.2, n_ * 3) + 30) / 1.5); g_ = wound(px_, pz_, 99)[1]; ok_ = (g_ > .42) & (r.random(n_ * 3) < g_); px_, pz_, g_ = px_[ok_][:n_], pz_[ok_][:n_], g_[ok_][:n_]; n_ = len(px_); life = 1.5; ph = r.random(n_) * life; a = (t + ph) % life; b = t - a; start = (px_ + 76) / 13.6 * 1.25
            v = np.column_stack([r.normal(0, .9, n_), -(6.5 + 4.5 * r.random(n_)) * (.6 + .5 * g_), r.normal(.3, .8, n_)]); y0 = breadth(px_, pz_) - .45; p = np.column_stack([px_, y0, pz_ + r.normal(0, .05, n_)]) + v * a[:, None]; p[:, 2] -= 4.9 * a ** 2; level = -9.0 + .42 * max(0, t - .8); under_ = p[:, 2] < level; p[under_, 2] = level + .02; p[b < start] = -900; p[np.linalg.norm(p - [-66.6, 5.4, -6.4], axis=1) < 3.7] = -900; S['jet'].put( np.vstack([p, np.full((130000 - n_, 3), -900.)]), np.concatenate([.005 + .011 * r.random(n_) ** 3, np.full(130000 - n_, .0005)]))
            nozzles.update(t,level,breadth,wound)
            bilge.update(t,level)
            mist += [puff(44, 8000, t, .7, lambda b: np.column_stack([r.uniform(-65, -50, len(b)), r.uniform(7, 11, len(b)), np.full(len(b),level)]), (.8, .75, .29), 3.1, 1.56, .49, 3.6, .66)]
            q = np.random.default_rng(45)
            for k, o in enumerate(CH['rivet']):
                x = q.uniform(-71, -50); b = (x + 76) / 13.6 * 1.25 - .1 + q.uniform(-.1, .5); z = -30 + 1.5 * round((q.choice([-7.5, -6, -4.5, -3]) + 30) / 1.5) + q.choice([-.12, .12]); vv = np.array([q.normal(0, 2), -q.uniform(6, 13), q.normal(1, 2)]); a = t - b; o.hide_render = a < 0
                if a >= 0: p = np.array([x, float(breadth(np.array([x]), np.array([z]))[0]) - .3, z]) + vv * a; p[2] = max(p[2] - 4.9 * a * a, level); o.matrix_world = T(Vector(p) ) @ Matrix.Rotation(20 * a + k, 4, Vector((.3, .5, .8)).normalized()) @ Matrix.Diagonal((.06, .06, .1, 1))
        if mode == 'cutaway': cage.matrix_world = bow; section.update(t); sea_.location = Vector((0, 26, 0))
        if mode == 'sink':
            r = np.random.default_rng(int(t * 24))
            hit = [(b + 2.5, k) for k, (b, *_) in enumerate(GO)]
            if t > 34:   # the waterline boils where decks go under
                m = bow if t < 72 else stern; L = surface_line(m, -134, CUT) if t < 72 else (stern @ Vector((70, 0, 0))).x; pw = float(np.interp(t, [34, 48, 54, 62, 72, 80, 90, 94], [.25, .6, 1, .8, 1, .9, 1.3, 1.2]))
                foam,veil=flow.collapse(t,L,pw,t>=72)
                S['roil'].put(*foam)
                S['spume'].put(*veil)
            for b, k in hit:
                if b < t < b + 4:
                    m=state(b)[0 if k<3 else 1]
                    q=m@Vector((FUN[k],0,10))
                    jets,veil=flow.displacement(t-b,(q.x-3.,0.),GO[k][1],60+k)
                    spray.append(jets)
                    mist.append(veil)
            for k, b in enumerate(b for b, *_ in GO):   # steam and soot from the broken uptakes
                m = bow if k < 3 else stern
                if b < t < b + 8: q = m @ Vector((FUN[k], 0, 20)); mist += [puff(70 + k, 2900, t, max(b, t - 4), (q.x, q.y, q.z), (2.5, 2.5, 1), 15, 4, 1.27, 4, 2.5)]
            if t > 62.2:
                top_ = bow @ Vector((CUT, 0, 19)); keel_ = bow @ Vector((CUT, 0, KEEL)); 
                spray += [burst(81, 20000, t, 63.6, (keel_.x, 0, .2), (4, 11, .3), (0, 0, 17), (4, 3, 3), 4.5, .05, 3.5)]
                mist.append(puff(82, 5800, t, 62.6, (top_.x, 0, top_.z - 12), (2, 8, 7), 9, 4, 1.36, 4.5, 5))
                if 66.5<t<71.7:
                    jets,veil=flow.displacement(t-66.5,(0.,0.),1,84,True)
                    spray.append(jets)
                    mist.append(veil)
                f = sum(a * min(1, max(0, t - b) / .05) * math.exp(-max(0, t - b) / .28) for b, a in ((62.35, .7), (62.8, 1.), (63.3, .8), (63.9, .7), (64.6, .4), (65.4, .3)))
                S['arc'].data.energy = 6e4 * f; S['arc'].location = Vector((top_.x, -4, top_.z - 7)) ; Pp = [burst(90 + j, 830, t, b, (top_.x, (-6, 5, -3, 7, 0, -5)[j], top_.z - 2 - 3 * j), (.8, 3, 1.5), (0, -2, 6), (6, 5, 5), 1.7, .028, .25) for j, b in enumerate((62.35, 62.8, 63.3, 63.9, 64.6, 65.4))]; fillup(S['sparks'], [(p, z) for p, z in Pp], 5000)
                def off(zlo, zhi): return lambda k, r: (lambda y, z, s_: (state_top(z, s_, y)))(r.uniform(-12, 12), r.uniform(zlo, zhi), r.random() < .5)
                def state_top(z, s_, y): q = (bow if s_ else stern) @ Vector((CUT + (-1 if s_ else 1), y, z)); return (q.x, q.y, q.z)
                when = lambda k, r: 62.4 + 3.6 * r.random() ** 1.3; fly(CH['plate'], 91, when, off(4, 20), lambda k, r: (r.normal(0, 5), r.normal(-1, 4), r.uniform(0, 8)), lambda k, r: r.uniform(.4, 2.6), t, floor=lambda x, y: - 1.5, rest=4); fly(CH['plank'], 92, when, off(14, 21), lambda k, r: (r.normal(0, 5), r.normal(-1, 4), r.uniform(2, 10)), lambda k, r: r.uniform(.8, 3.6), t, floor=lambda x, y: - .1, rest=6); fly(CH['beam'], 93, when, off(-4, 19), lambda k, r: (r.normal(0, 3), r.normal(-1, 3), r.uniform(-1, 5)), lambda k, r: r.uniform(2, 6.5), t, floor=lambda x, y: - 7, rest=4)
        if mode in ('glide', 'implode', 'bowland', 'sternland'):
            n_ = 26000; r = np.random.default_rng(8); half = 0 if mode in ('glide', 'bowland') else 1; life = 4.5; ph = r.random(n_) * life; a = (t + ph) % life; b = np.floor((t - a) * 6) / 6; a = t - b; x = r.uniform(-125, CUT, n_) if half == 0 else r.uniform(CUT, 128, n_); heavy = r.random(n_) < .55; x = np.where(heavy, CUT + r.normal(0, 1.5, n_), x); y = r.uniform(-13, 13, n_); z = r.uniform(-9, 18, n_); p = np.empty((n_, 3))
            for v in np.unique(b): j = b == v; m = state(max(v, -5))[half]; m = np.array(m); p[j] = np.column_stack([x[j], y[j], z[j]]) @ m[:3, :3].T + m[:3, 3]
            p[:, 2] += a * r.uniform(1, 5, n_); p[:, :2] += r.normal(0, .5, (n_, 2)) * a[:, None]; z_ = .02 + .17 * r.random(n_) ** 4; z_[r.random(n_) > {'glide': .5, 'implode': .9, 'bowland': .12, 'sternland': .3}[mode]] = .0005; bub.append((p, z_))
        if mode == 'implode':
            m = np.array(stern)
            pops = POPS
            for j, (b, x, y) in enumerate(pops):   # a shell of vapour that collapses, then bursts out
                a = t - b
                if -.35 < a < 2.4: r = np.random.default_rng(100 + j); d = r.normal(size=(5000, 3)); d /= np.linalg.norm(d, axis=1)[:, None]; R_ = (17 * (1 - soft(a, -.35, 0)) + 1.5) if a < 0 else 1.5 + 25 * (1 - math.exp(-2.2 * a)); c_ = np.array(state(b if a > 0 else t)[1] @ Vector((x, y, 4))); bub.insert(0, (c_ + d * R_ * (.72 + .5 * r.random((5000, 1)) ** 2), (.03 + .20 * r.random(5000) ** 3) * (1 if a < 0 else max(.05, 1 - a / 2.4))))
            f = sum(math.exp(-max(0, t - b) / .16) * (t > b) for b, *_ in pops); S['sun'].data.energy = 5.5e6 * (1 + 1.6 * f)
            hulls = lambda k, r: (lambda b: (lambda q: (q.x, q.y, q.z))(state(b)[1] @ Vector((r.uniform(30, 118), r.choice([-13, 13]) * r.uniform(.6, 1), r.uniform(0, 20)))))(pops[k % 5][0]); fly(CH['plate'], 111, lambda k, r: pops[k % 5][0] + r.random() * .1, hulls, lambda k, r: r.normal(0, 11, 3) + [0, 0, 4], lambda k, r: r.uniform(1., 6.5), t, g=1.5, drag=.8, rest=9); fly(CH['beam'], 112, lambda k, r: pops[k % 5][0] + r.random() * .1, hulls, lambda k, r: r.normal(0, 9, 3), lambda k, r: r.uniform(3, 10), t, g=1.5, drag=.8, rest=9)
            for o in CH['plate'] + CH['beam']: pass
        if opt.get('bed'):
            b = 2.9; r = np.random.default_rng(120); half = mode == 'bowland'
            S['mud'].put(*flow.sediment(t,half,Q.BED))
            if not half: fly(CH['plate'], 122, lambda k, r: 2.9 + r.random() * .5, lambda k, r: (r.normal(0, 9), r.normal(0, 9), Q.BED + r.uniform(2, 40)), lambda k, r: r.normal(0, 9, 3) + [0, 0, 5], lambda k, r: r.uniform(1, 5), t, g=5, drag=.7, floor=lambda x, y: Q.BED + .3, rest=9); fly(CH['beam'], 123, lambda k, r: 2.9 + r.random() * .5, lambda k, r: (r.normal(0, 9), r.normal(0, 9), Q.BED + r.uniform(2, 40)), lambda k, r: r.normal(0, 7, 3), lambda k, r: r.uniform(2, 8), t, g=5, drag=.7, floor=lambda x, y: Q.BED + .3, rest=9)
        if 'smoke' in S:
            stacks=[np.array(bow@Vector((x-mid,0,42.))) if mode=='hit' or t<GO[j][0] else None for j,x in enumerate((79.,115.,150.6))]
            S['smoke'].put(*flow.funnel_plumes(t,stacks,1. if HIT else .54*(1-soft(t,37.,53.))))
        if 'bounce' in S: x = float(np.clip(front(t), FIRST, 0)); p_ = np.array([x - 9, 13., 9.]) if name == '04' else np.array([x - 24, 16., 14.]); d = np.array([-V * min(t, 8), 0, 0]); Q.aim(S['bounce'], (p_ + d).tolist(), (np.array([x + 2, breadth(np.array([x]), np.array([1.]))[0], 1.5]) + d).tolist())
        if 'spray' in S: fillup(S['spray'], [(p, z) for p, z in spray], 90000); S['churn'].default_value = float(np.interp(t, [0, 40, 55, 66, 95], [.7, .8, 1.1, 1.5, 1.5])) if mode == 'sink' else 1.1
        if 'mist' in S: fillup(S['mist'], [(p, z) for p, z in mist], 3600 if mode != 'boiler' else 500)
        if 'air' in S: fillup(S['air'], [(p, z) for p, z in bub], 26000)
        return bow, stern

    def eye(t, u, bow, stern):
        v = F.spline(keys, u); p, a = np.array(v[:3]), np.array(v[3:6]); up = 0.
        if opt.get('follow') == 1: d = np.array([-V * min(t, 8), 0, 0]); p, a = p + d, a + d
        if opt.get('follow') == 2: d = np.array((bow if mode == 'glide' else stern).translation if mode == 'glide' else stern @ Vector((78, 0, 0))); p, a = p + d, a + d
        if opt.get('ride'):
            m = bow if opt['ride'] == 1 else stern; p, a = np.array(m @ Vector(p)), np.array(m @ Vector(a)); up = -.55 * heel(t)
        if opt.get('bed'): p[2] += Q.BED; a[2] += Q.BED
        k = opt.get('shake', 0.); f = t if HIT or mode != 'sink' else u * seconds; f = u * seconds
        if opt.get('hitshake'): k *= .15 + 1.6 * math.exp(-max(0, t) * .7) * (t > 0)
        if mode in ('bowland', 'sternland'): k *= .1 + 1.5 * math.exp(-max(0, t - 2.9) * .8) * (t > 2.8)
        if name == '19': k *= .2 + 1.6 * math.exp(-max(0, t - 66.6) * .8) * (t > 66.5)
        L = np.linalg.norm(a - p); w = np.array([sum(math.sin(f * q * (3.1 + i * 1.7) + i * 2 + j) / (1 + .5 * i) for i, q in enumerate((2, 3.3, 5.1))) for j in range(3)]); a = a + w * k * L * .010; return dict(pos=(p + O).tolist(), at=(a + O).tolist(), fov=float(v[6]), roll=up + k * 1.6 * w[1], stop=11)

    def expose_motion(k):
        # Cycles needs object samples as well as camera samples. Centre every
        # shutter on local frame one so renders are repeatable after a seek.
        # The plate travels with the hull. The ice is approximately stationary
        # in the world, with a small lateral yield under the bearing load.
        if mode=='boiler': return
        matrices={}
        for f,j in enumerate([max(0,k-1),k,min(n-1,k+1)]):
            when=span[0]+(span[1]-span[0])*j/(n-1)
            ma,mb=state(when)
            transforms=[ma,mb]+[funnel(i,when,ma if i<3 else mb) if (ma if i<3 else mb) is not None else None for i in range(4)]
            for objects,m in zip(S['bodies'][:6],transforms):
                if m is None:continue
                for o in objects:
                    if not o.hide_render: matrices.setdefault(o,[]).append((f,m@S['rest']))
            if mode in ('hit','under'):
                for o in (plate,dark):matrices.setdefault(o,[]).append((f,ma))
                if not ice.hide_render:
                    x0,y0=icy(t);x1,y1=icy(when)
                    matrices.setdefault(ice,[]).append((f,ma@T((x1-x0,y1-y0,0))))
        for o,keys_ in matrices.items():
            o.animation_data_clear()
            o.rotation_mode='QUATERNION'
            reference=None
            for frame,m in keys_:
                q=m.to_quaternion()
                if reference is not None and reference.dot(q)<0.:q.negate()
                reference=q
                o.location=m.translation
                o.rotation_quaternion=q
                o.keyframe_insert('location',frame=frame)
                o.keyframe_insert('rotation_quaternion',frame=frame)

    w,h=(height,round(height*16/9)) if version=='promo' else (round(height*16/9),height)
    R.setup(w,h,samples)
    sc.cycles.transparent_max_bounces = 32 if mode != 'cutaway' else 60
    sc.cycles.max_bounces = 3
    sc.cycles.diffuse_bounces=1
    sc.cycles.glossy_bounces=2
    sc.cycles.transmission_bounces=2
    sc.cycles.seed=1912
    sc.view_settings.exposure = {'hit': 2.5, 'under': .4, 'boiler': .8, 'sink': 2.6, 'cutaway': .4, 'glide': 1.9, 'implode': 1.9, 'bowland': 2.0, 'sternland': 2.0}[mode]
    if 'arc' in S: S['arc'].visible_camera = False
    t0 = time.time()
    for k in todo:
        u = k / (n - 1); t = span[0] + (span[1] - span[0]) * u; bow, stern = move(t, u); c = eye(t, u, bow, stern); p, a = np.array(c['pos']) - O, np.array(c['at']) - O
        if WET:
            # Organic detritus settles slowly. Repeating a metric cell makes
            # the camera pass it in parallax, even 3,800 m below the surface.
            g=np.random.default_rng(77)
            bx=np.array([80.,80.,58.])
            w=g.random((snow_count,3))*bx
            w[:,0]+=.17*t+.28*np.sin(w[:,2]*.7+t*.49)
            w[:,1]+=.25*np.cos(.24*w[:,0]+.8*t)
            w[:,2]-=t*g.uniform(.04,.17,snow_count)
            rel=(w-p)%bx-bx/2.
            d=np.linalg.norm(rel,axis=1)
            r=.007+.024*g.random(snow_count)**3.9
            taper=np.clip((.5-np.max(np.abs(rel/bx),axis=1))/.12,0.,1.)
            taper*=np.clip((d-3.2)/6.,0.,1.)
            Q.put(S['snow'],rel+p,np.maximum(r*taper,.0002))
            if mode == 'under': Q.aim(S['sun'], (a + [-14, 26, 34]).tolist(), a.tolist()); Q.aim(S['fill'], (p + [0, 0, 5]).tolist(), a.tolist())
            else:
                # Tracking cone moves across the silhouette as we pass it.
                # Decouple the lamps from the high-frequency camera shake.
                axis=np.array(a)
                if mode=='glide': axis+=np.array([-27.,0.,-10.])
                if mode=='bowland': axis[0]-=8
                Q.aim(S['sun'],(axis+[-102,-24,154]).tolist(),(axis+[18.-22*u,4.,2.]).tolist())
                Q.aim(S['fill'],(axis+[-66,-142,12]).tolist(),(axis+[-26*u,0,-4]).tolist())
                Q.aim(S['edge'],(axis+[73,74,122]).tolist(),(axis+[9.,0.,15.]).tolist())
        def near_eye(frame):
            q = max(0,min(n-1,frame))/(n-1)
            when=span[0]+(span[1]-span[0])*q
            return eye(when,q,*state(when))
        expose_motion(k)
        R.shutter(c,near_eye(k-1),near_eye(k+1))
        t1=time.time()
        scatter=None
        if 'edge' in S:
            scatter=[aerosol.column(S['edge'],137.,40.,71.,.00012),
                     aerosol.column(S['sun'],163.,21.,56.,.000042),
                     aerosol.column(S['fill'],132.,28.,38.,.000038)]
        aerosol.trace(sc,out+'part.png',scatter)
        os.replace(out+'part.png',f'{out}{k:04d}.png')
        print('frame', name, k, 'of', n, round(time.time() - t1, 1), 's; since start', round(time.time() - t0), flush=True)
