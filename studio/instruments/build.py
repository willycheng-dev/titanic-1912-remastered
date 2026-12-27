"""Models the three bridge instruments, checks them and writes web-ready GLBs.

  python build.py <blender-skills folder> <serif.ttf> <work folder> <dist/instruments>

Needs the `bpy` module. Metres, Z up, fronts face -Y. The checks are qa_check,
review_shots, export_asset and check_export from EL4CTEO/blender-skills (MIT).
These are readable period types, not measured copies of Titanic's own fittings.
"""
import math
import subprocess
import sys
from pathlib import Path

import bpy  # first: it provides the modules below
import bmesh
from mathutils import Matrix, Vector
from PIL import Image, ImageDraw, ImageFont

skills, face, work, out = map(Path, sys.argv[1:5])
for name in ("blender-asset-qa", "blender-export-pipelines"):
    sys.path.insert(0, str(skills / "skills" / name / "scripts"))
work.mkdir(parents=True, exist_ok=True)
out.mkdir(parents=True, exist_ok=True)

ORDERS = ["FULL", "HALF", "SLOW", "DEAD\nSLOW", "STOP", "DEAD\nSLOW", "SLOW", "HALF", "FULL"]
STEP = 30  # degrees between orders, shared with src/cabinet.js


def paint_dial():
    n = 1024
    img = Image.new("RGB", (n, n), "#eee5cf")
    pen = ImageDraw.Draw(img)
    c = n / 2
    pen.ellipse((22, 22, n - 22, n - 22), outline="#1b2126", width=7)
    pen.ellipse((190, 190, n - 190, n - 190), outline="#1b2126", width=4)
    big, small, tiny = (ImageFont.truetype(str(face), s) for s in (50, 38, 40))
    for i, order in enumerate(ORDERS):
        turn = (i - 4) * STEP
        edge = math.radians(turn - STEP / 2)
        for a in (edge, edge + math.radians(STEP)):
            pen.line([(c + r * math.sin(a), c - r * math.cos(a)) for r in (322, 488)], fill="#1b2126", width=4)
        tag = Image.new("L", (220, 130))
        ImageDraw.Draw(tag).multiline_text((110, 65), order, 255, small if "\n" in order else big, "mm", align="center", spacing=2)
        tag = tag.rotate(-turn, expand=True, resample=Image.BICUBIC)
        a = math.radians(turn)
        x, y = c + 405 * math.sin(a) - tag.width / 2, c - 405 * math.cos(a) - tag.height / 2
        img.paste("#a3231c" if order == "STOP" else "#1b2126", (round(x), round(y)), tag)
    pen.text((c - 205, c + 40), "AHEAD", "#1b2126", tiny, "mm")
    pen.text((c + 205, c + 40), "ASTERN", "#1b2126", tiny, "mm")
    path = work / "dial.png"
    img.save(path)
    return bpy.data.images.load(str(path))


def material(name, color, metal, rough, image=None):
    m = bpy.data.materials.new(name)
    p = m.node_tree.nodes["Principled BSDF"]
    p.inputs["Base Color"].default_value = (*color, 1)
    p.inputs["Metallic"].default_value = metal
    p.inputs["Roughness"].default_value = rough
    m.diffuse_color = (*color, 1)
    if image:
        node = m.node_tree.nodes.new("ShaderNodeTexImage")
        node.image = image
        m.node_tree.links.new(node.outputs["Color"], p.inputs["Base Color"])
    return m


def curve(points, steps=5):
    """Catmull-Rom through the points, for cast shapes without visible facets."""
    p = [points[0], *points, points[-1]]
    fit = lambda a, b, c, d, t: .5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3)
    return [tuple(fit(*axis, k / steps) for axis in zip(*p[i:i + 4])) for i in range(len(points) - 1) for k in range(steps)] + [points[-1]]


class Part:
    """One mesh object. Each shape is a closed shell with its own material."""

    def __init__(self, name, origin=(0, 0, 0)):
        self.bm, self.name, self.origin, self.slots = bmesh.new(), name, Vector(origin), []
        self.uv = self.bm.loops.layers.uv.new("UVMap")

    def _finish(self, faces, mat, place):
        if mat not in self.slots:
            self.slots.append(mat)
        for f in faces:
            f.material_index, f.smooth = self.slots.index(mat), True
        for v in {v for f in faces for v in f.verts}:
            v.co = place @ v.co - self.origin

    def lathe(self, mat, profile, at=(0, 0, 0), axis="Z", n=48):
        """Profile is (radius, height) from bottom to top. Radius 0 closes an end."""
        turn = {"Z": Matrix(), "Y": Matrix.Rotation(math.pi / 2, 4, "X"), "X": Matrix.Rotation(math.pi / 2, 4, "Y")}[axis]
        bm, rings, length = self.bm, [], 0
        for r, h in profile:
            count = 1 if r == 0 else n
            rings.append([bm.verts.new((r * math.cos(k / n * math.tau), r * math.sin(k / n * math.tau), h)) for k in range(count)])
        faces = []
        for j, (a, b) in enumerate(zip(rings, rings[1:])):
            step = math.dist(profile[j], profile[j + 1])
            low, high = length * 2, (length + step) * 2
            for k in range(n):
                q, u, v, mid = (k + 1) % n, k / n, (k + 1) / n, (k + .5) / n
                ring = [(a[0], (mid, low))] if len(a) == 1 else [(a[k], (u, low)), (a[q], (v, low))]
                ring += [(b[0], (mid, high))] if len(b) == 1 else [(b[q], (v, high)), (b[k], (u, high))]
                f = bm.faces.new([vert for vert, _ in ring])
                for loop, (_, uv) in zip(f.loops, ring):
                    loop[self.uv].uv = uv
                faces.append(f)
            length += step
        self._finish(faces, mat, Matrix.Translation(at) @ turn)
        return faces

    def box(self, mat, size, at, bevel=.004, tilt=None):
        bm = self.bm
        old = set(bm.faces)
        bmesh.ops.create_cube(bm, size=1, matrix=Matrix.Diagonal((*size, 1)), calc_uvs=True)
        edges = list({e for f in set(bm.faces) - old for e in f.edges})
        bmesh.ops.bevel(bm, geom=edges, offset=bevel, segments=3, profile=.5, affect="EDGES", clamp_overlap=True)
        faces = list(set(bm.faces) - old)
        self._finish(faces, mat, Matrix.Translation(at) @ (tilt or Matrix()))

    def rod(self, mat, a, b, r, n=16):
        a, b = Vector(a), Vector(b)
        d = b - a
        old = set(self.bm.faces)
        self.lathe(mat, [(0, 0), (r * .8, 0), (r, r * .2), (r, d.length - r * .2), (r * .8, d.length), (0, d.length)], n=n)
        place = Matrix.Translation(a) @ d.to_track_quat("Z", "Y").to_matrix().to_4x4()
        for v in {v for f in set(self.bm.faces) - old for v in f.verts}:
            v.co = place @ (v.co + self.origin) - self.origin

    def done(self):
        bmesh.ops.remove_doubles(self.bm, verts=self.bm.verts, dist=1e-6)
        bmesh.ops.recalc_face_normals(self.bm, faces=self.bm.faces)
        mesh = bpy.data.meshes.new(self.name)
        self.bm.to_mesh(mesh)
        mesh.set_sharp_from_angle(angle=math.radians(34))
        for m in self.slots:
            mesh.materials.append(m)
        ob = bpy.data.objects.new(self.name, mesh)
        ob.location = self.origin
        bpy.context.scene.collection.objects.link(ob)
        return ob


bpy.ops.wm.read_factory_settings(use_empty=True)
brass = material("Brass", (.72, .46, .17), 1, .24)
bronze = material("Bronze", (.5, .31, .13), 1, .36)
wood = material("Mahogany", (.085, .022, .009), 0, .34)
black = material("Ebonite", (.014, .014, .016), 0, .28)
rope = material("Lanyard", (.62, .52, .36), 0, .9)
dial = material("Dial", (.86, .8, .66), 0, .5, paint_dial())


def telegraph():
    head = (0, 0, 1.08)
    s = Part("TelegraphStand")
    s.lathe(brass, [(0, 0), (.196, 0), (.2, .006), (.2, .02), (.19, .028), (.15, .034), (.118, .05), (.082, .085), (.064, .14),
                    (.056, .2), (.052, .3), (.049, .45), (.049, .62), (.053, .74), (.064, .8), (.072, .815), (.072, .835), (.062, .85),
                    (.066, .862), (.08, .872), (.084, .88), (.084, .902), (0, .902)])
    for k in range(6):
        a = k / 6 * math.tau
        s.lathe(bronze, [(0, 0), (.0105, 0), (.0105, .006), (.007, .011), (0, .012)], (.172 * math.cos(a), .172 * math.sin(a), .0285), n=6)
    # Drum: a case with a raised bezel at each end and the dial set back inside.
    s.lathe(brass, [(0, -.07), (.166, -.07), (.166, -.086), (.171, -.092), (.186, -.092), (.192, -.086), (.192, -.066), (.185, -.06),
                    (.185, .06), (.192, .066), (.192, .086), (.186, .092), (.171, .092), (.166, .086), (.166, .07), (0, .07)], head, "Y", 96)
    for side in (-1, 1):
        r = .1655
        faces = s.lathe(dial, [(0, .0695), (r, .0695), (r - .002, .0725), (0, .0725)] if side < 0 else [(0, -.0725), (r - .002, -.0725), (r, -.0695), (0, -.0695)], head, "Y", 96)
        for f in faces:
            for loop in f.loops:
                v = loop.vert.co - Vector(head)
                loop[s.uv].uv = (.5 - side * v.x / (2 * r), .5 + v.z / (2 * r))
    s.lathe(brass, [(0, -.103), (.012, -.103), (.012, .103), (0, .103)], head, "Y", 24)
    # The order lever straddles the drum. The reply pointer turns on the face.
    h = Part("OrderLever", head)
    for side in (-1, 1):
        h.lathe(brass, [(0, -.007), (.026, -.007), (.03, -.003), (.03, .003), (.026, .007), (0, .007)], (0, side * .1055, 1.08), "Y", 32)
        h.box(brass, (.011, .007, .27), (0, side * .1055, 1.08 + .135), .0025)
        h.box(bronze, (.008, .0055, .06), (0, side * .1035, 1.08 + .115), .002)
    h.lathe(brass, [(0, -.118), (.0105, -.118), (.013, -.115), (.013, .115), (.0105, .118), (0, .118)], (0, 0, 1.08 + .272), "Y", 24)
    h.lathe(wood, [(0, -.062), (.017, -.062), (.0215, -.056), (.0225, -.03), (.0205, 0), (.0225, .03), (.0215, .056), (.017, .062), (0, .062)], (0, 0, 1.08 + .272), "Y", 32)
    p = Part("ReplyPointer", head)
    p.lathe(black, [(0, .0735), (.017, .0735), (.019, .0755), (.019, .079), (.015, .0815), (0, .0815)], head, "Y", 32)
    p.box(black, (.0075, .003, .088), (0, -.0775, 1.08 + .05), .001)
    p.box(black, (.021, .0036, .021), (0, -.0775, 1.08 + .092), .001, Matrix.Rotation(math.pi / 4, 4, "Y"))
    return [s.done(), h.done(), p.done()]


def bell():
    top = .5
    s = Part("BellFrame")
    s.box(wood, (.3, .05, .56), (0, .245, .43), .008)
    s.box(bronze, (.12, .014, .2), (0, .214, .56), .004)
    s.box(bronze, (.034, .235, .034), (0, .1, .612), .006)
    s.rod(bronze, (0, .2, .478), (0, .06, .6), .011)
    s.lathe(bronze, [(0, 0), (.02, 0), (.024, .005), (.024, .012), (.02, .017), (0, .017)], (0, 0, .5785), n=32)
    for x in (-.04, .04):
        for z in (.49, .63):
            s.lathe(brass, [(0, 0), (.009, 0), (.009, .005), (.005, .009), (0, .01)], (x, .2075, z), "Y", 6)
    # Bronze with a thick sound bow at the lip, hollow underneath.
    outer = [(.158, .29), (.163, .294), (.162, .303), (.151, .322), (.135, .352), (.123, .39), (.114, .43), (.107, .468), (.098, .496), (.08, .516),
             (.05, .526), (.028, .53), (.02, .537), (.018, .56), (.018, .583), (0, .583)]
    inner = [(0, .508), (.045, .506), (.072, .498), (.087, .482), (.097, .458), (.104, .425), (.112, .388), (.123, .35), (.136, .32), (.146, .3), (.152, .291)]
    b = Part("Bell", (0, 0, .59))
    b.lathe(brass, inner + curve(outer[:12]) + outer[12:], n=96)
    for z, r in ((.448, .1115), (.337, .1435)):
        b.lathe(brass, [(r - .006, z - .004), (r, z - .004), (r + .0025, z), (r, z + .004), (r - .006, z + .004), (r - .006, z - .004)], n=96)
    c = Part("Clapper", (0, 0, .509))
    c.rod(bronze, (0, 0, .3), (0, 0, .5095), .006)
    c.lathe(bronze, [(0, -.028), (.014, -.026), (.024, -.016), (.028, 0), (.024, .016), (.014, .026), (0, .028)], (0, 0, .302), n=32)
    c.rod(rope, (0, 0, .125), (0, 0, .276), .005)
    c.lathe(rope, [(0, -.022), (.01, -.02), (.015, -.008), (.015, .008), (.01, .02), (0, .022)], (0, 0, .12), n=20)
    return [s.done(), b.done(), c.done()]


def key():
    s = Part("KeyBase")
    s.box(wood, (.1, .19, .018), (0, 0, .009), .004)
    s.box(brass, (.052, .15, .004), (0, .005, .0195), .001)
    for side in (-1, 1):
        s.box(brass, (.007, .026, .034), (side * .021, .012, .0375), .002)
        s.rod(brass, (side * .036, .012, .044), (side * .0115, .012, .044), .0035)
        s.lathe(brass, [(0, -.003), (.0075, -.003), (.0085, -.001), (.0085, .001), (.0075, .003), (0, .003)], (side * .031, .012, .044), "X", 24)
        s.lathe(brass, [(0, 0), (.0075, 0), (.0085, .002), (.0085, .008), (.007, .0105), (0, .0105)], (side * .032, .078, .0175), n=24)
    for y in (-.052, .064):
        s.lathe(brass, [(0, 0), (.0065, 0), (.0065, .009), (.004, .0115), (0, .0115)], (0, y, .021), n=20)
    lever = Part("KeyLever", (0, .012, .044))
    lever.box(brass, (.0125, .142, .0085), (0, .004, .044), .002)
    lever.rod(brass, (-.013, .012, .044), (.013, .012, .044), .0055)
    lever.rod(brass, (0, -.052, .0345), (0, -.052, .057), .0035)
    lever.rod(brass, (0, .064, .0322), (0, .064, .06), .0035)
    lever.lathe(brass, [(0, 0), (.0085, 0), (.0095, .0015), (.0095, .0045), (.0085, .006), (0, .006)], (0, .064, .0495), n=24)
    lever.lathe(black, [(0, 0), (.006, 0), (.006, .005), (.019, .0065), (.021, .009), (.0205, .0115), (.012, .0135), (.0065, .017), (.0075, .021),
                        (.0125, .0255), (.013, .029), (.008, .032), (0, .0325)], (0, -.0615, .048), n=48)
    return [s.done(), lever.done()]


sets = {"telegraph": telegraph(), "bell": bell(), "key": key()}
bpy.context.view_layer.update()
import export_asset  # noqa: E402
import qa_check  # noqa: E402
import review_shots  # noqa: E402

failed = False
for name, objects in sets.items():
    names = [o.name for o in objects]
    report = qa_check.run(objects=names, profile="game", eps=.0002, tol=.001)
    print(name, "QA pass:", report["pass"], report["errors"], report["warnings"], "skipped:", report.get("skipped"))
    failed |= not report["pass"]
    review_shots.run(objects=names, out=str(work / f"{name}.png"), mode="material", res=512, views=["front", "right", "three_quarter"])
    export_asset.run(preset="gltf", objects=names, out=str(out / f"{name}.glb"), no_anim=True)
bpy.ops.wm.save_as_mainfile(filepath=str(work / "instruments.blend"))

# Each delivery is read back in a clean process and compared with its source.
check = """import sys, bpy
sys.path.insert(0, sys.argv[1])
import check_export
bpy.ops.wm.open_mainfile(filepath=sys.argv[2])
r = check_export.run(file=sys.argv[3], source_objects=sys.argv[4:], require=["uv", "materials"], tolerance=.002)
print("export pass:", r.get("pass"), r.get("errors"), {k: r[k] for k in ("tris", "materials") if k in r})
sys.exit(not r.get("pass"))"""
for name, objects in sets.items():
    print(name, end=" ", flush=True)
    failed |= bool(subprocess.run([sys.executable, "-c", check, str(skills / "skills/blender-export-pipelines/scripts"),
                                   str(work / "instruments.blend"), str(out / f"{name}.glb"), *[o.name for o in objects]]).returncode)
sys.exit(failed)
