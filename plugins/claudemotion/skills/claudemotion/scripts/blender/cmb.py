"""Claudemotion Blender library: photoreal product shots, scripted.

Runs inside Blender (scripts/blender3d.py starts Blender and imports this module).
A shot is a Python file that builds a scene with these helpers and returns nothing:

    import cmb as B
    B.reset(seconds=6, fps=30)
    B.studio('dark')                                    # world, softbox strips, floor
    ph = B.phone(color=B.FINISH['blue'], screen='screens/home.png')
    B.cam_keys([(0, (0.9, -2.6, 1.3), (0, 0, 0.75), 85), (6, (-0.6, -3.1, 0.9), (0, 0, 0.75), 70)])
    B.key_rot(ph, [(0, 0, 0, -25), (6, 0, 0, 15)])

Units: 1 unit = 10 cm (a phone is about 1.47 units tall). Z is up, the camera looks
along +Y by default, products face -Y. Times in keys are seconds.
"""
import math
import os

import bmesh
import bpy
from mathutils import Vector

FPS = 30
SCENE = None
PLAN = {"seconds": 6.0}

# finishes: (base color, roughness) for back glass / anodized parts
FINISH = {
    "black": "#1F2022", "white": "#E8E6E1", "natural": "#BFB9B0", "blue": "#2F3A4C", "desert": "#C7AE90",
    "silver": "#D6D7D9", "spaceblack": "#2A2A2C", "midnight": "#1E2430", "pink": "#E8C9C6", "green": "#3F4F45",
    "purple": "#6E5A8A", "orange": "#E06A2A", "red": "#9B1C24", "yellow": "#EBD58A", "teal": "#2E6C70",
}


# ---------------------------------------------------------------- basics

def hexrgb(h, a=1.0):
    h = h.lstrip("#")
    srgb = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    lin = [c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in srgb]
    return (*lin, a)


def f(t):
    """seconds -> frame number (frames start at 1)"""
    return 1 + round(t * FPS)


def reset(seconds=6.0, fps=30, w=1920, h=1080, engine="cycles", samples=96):
    """Empty scene, render settings, color management. Engine and samples can be
    overridden from the command line (blender3d.py --engine / --samples)."""
    global FPS, SCENE
    bpy.ops.wm.read_factory_settings(use_empty=True)
    FPS = fps
    sc = bpy.context.scene
    SCENE = sc
    PLAN["seconds"] = seconds
    sc.render.fps = fps
    sc.frame_start = 1
    sc.frame_end = f(seconds) - 1 if seconds > 0 else 1
    sc.render.resolution_x, sc.render.resolution_y = w, h
    sc.render.resolution_percentage = 100
    sc.unit_settings.system = "METRIC"
    vs = sc.view_settings
    vs.view_transform = "AgX"
    for look in ("AgX - Medium High Contrast", "Medium High Contrast", "AgX - Base Contrast", "None"):
        try:
            vs.look = look
            break
        except TypeError:
            continue
    vs.exposure = 0.0
    sc.render.film_transparent = False
    sc.render.use_motion_blur = True
    sc.render.motion_blur_shutter = 0.45
    sc.render.use_persistent_data = True   # keep the scene on the GPU between frames: about 2x faster animations
    set_engine(os.environ.get("CMB_ENGINE", engine), int(os.environ.get("CMB_SAMPLES", samples)))
    return sc


def set_engine(kind="cycles", samples=96):
    sc = bpy.context.scene
    if kind == "eevee":
        sc.render.engine = "BLENDER_EEVEE"
        e = sc.eevee
        e.taa_render_samples = max(16, samples // 2)
        for k, v in (("use_raytracing", True), ("use_shadows", True), ("use_gtao", True), ("ray_tracing_method", "SCREEN")):
            if hasattr(e, k):
                try:
                    setattr(e, k, v)
                except (TypeError, AttributeError):
                    pass
        if hasattr(e, "ray_tracing_options"):
            e.ray_tracing_options.resolution_scale = "1"
        return
    sc.render.engine = "CYCLES"
    c = sc.cycles
    prefs = bpy.context.preferences.addons["cycles"].preferences
    for dev in ("OPTIX", "CUDA", "HIP", "METAL", "ONEAPI"):
        try:
            prefs.compute_device_type = dev
            prefs.refresh_devices()
            gpus = [d for d in prefs.devices if d.type == dev]
            if gpus:
                for d in prefs.devices:
                    d.use = d.type == dev
                c.device = "GPU"
                break
        except TypeError:
            continue
    c.samples = samples
    c.use_adaptive_sampling = True
    c.adaptive_threshold = 0.02
    c.use_denoising = True
    try:
        c.denoiser = "OPTIX" if prefs.compute_device_type == "OPTIX" else "OPENIMAGEDENOISE"
    except TypeError:
        pass
    c.max_bounces, c.glossy_bounces, c.transmission_bounces, c.diffuse_bounces = 12, 6, 10, 3
    c.caustics_reflective = c.caustics_refractive = False
    c.blur_glossy = 0.6
    c.use_light_tree = True


# ---------------------------------------------------------------- nodes

class N:
    """tiny node-graph helper: N(material or world)"""

    def __init__(self, owner):
        owner.use_nodes = True
        self.tree = owner.node_tree
        self.nodes, self.links = self.tree.nodes, self.tree.links

    def clear(self):
        self.nodes.clear()
        return self

    def add(self, kind, x=0, y=0, **inputs):
        n = self.nodes.new(kind)
        n.location = (x, y)
        for k, v in inputs.items():
            if k.startswith("_"):
                setattr(n, k[1:], v)
            else:
                n.inputs[k].default_value = v
        return n

    def link(self, a, b, out=0, inp=0):
        self.links.new(a.outputs[out], b.inputs[inp])
        return b


def principled(name, color="#888888", metallic=0.0, rough=0.4, **kw):
    """A Principled BSDF material. kw: coat, coat_rough, transmission, ior, aniso, aniso_rot,
    emission (hex), strength, alpha, spec, sheen, bump (strength of a fine noise bump),
    bump_scale, image (path, base color), image_emit (path, emission texture)."""
    m = bpy.data.materials.new(name)
    g = N(m).clear()
    out = g.add("ShaderNodeOutputMaterial", 400, 0)
    p = g.add("ShaderNodeBsdfPrincipled", 0, 0)
    g.link(p, out)
    p.inputs["Base Color"].default_value = hexrgb(color)
    p.inputs["Metallic"].default_value = metallic
    p.inputs["Roughness"].default_value = rough
    if "coat" in kw:
        p.inputs["Coat Weight"].default_value = kw["coat"]
        p.inputs["Coat Roughness"].default_value = kw.get("coat_rough", 0.03)
    if "transmission" in kw:
        p.inputs["Transmission Weight"].default_value = kw["transmission"]
    if "ior" in kw:
        p.inputs["IOR"].default_value = kw["ior"]
    if "spec" in kw:
        p.inputs["Specular IOR Level"].default_value = kw["spec"]
    if "aniso" in kw:
        p.inputs["Anisotropic"].default_value = kw["aniso"]
        p.inputs["Anisotropic Rotation"].default_value = kw.get("aniso_rot", 0.0)
    if "emission" in kw:
        p.inputs["Emission Color"].default_value = hexrgb(kw["emission"])
        p.inputs["Emission Strength"].default_value = kw.get("strength", 1.0)
    if "alpha" in kw:
        p.inputs["Alpha"].default_value = kw["alpha"]
    if kw.get("bump"):
        tc = g.add("ShaderNodeTexCoord", -900, -300)
        nz = g.add("ShaderNodeTexNoise", -700, -300, Scale=kw.get("bump_scale", 900.0), Detail=2.0)
        g.link(tc, nz, "Object", "Vector")
        bp = g.add("ShaderNodeBump", -300, -300, Strength=kw["bump"], Distance=0.002)
        g.link(nz, bp, "Fac", "Height")
        g.link(bp, p, "Normal", "Normal")
    for key, socket in (("image", "Base Color"), ("image_emit", "Emission Color")):
        if kw.get(key):
            tex = g.add("ShaderNodeTexImage", -400, 200)
            tex.image = load_image(kw[key])
            tex.extension = "CLIP"
            g.link(tex, p, "Color", socket)
            if key == "image_emit":
                p.inputs["Emission Strength"].default_value = kw.get("strength", 1.0)
    return m


def load_image(path):
    """an image, or an image sequence when path contains #### (frame number) or is a folder"""
    path = os.path.abspath(path)
    if os.path.isdir(path):
        files = sorted(x for x in os.listdir(path) if x.lower().endswith((".png", ".jpg", ".jpeg")))
        img = bpy.data.images.load(os.path.join(path, files[0]))
        img.source = "SEQUENCE"
        img["frames"] = len(files)
        return img
    return bpy.data.images.load(path, check_existing=True)


def screen_material(name, image=None, color="#000000", strength=1.5):
    """A display under cover glass: the image (or a folder of frames = a sequence) glows,
    and a clear coat on top reflects the studio like real glass."""
    m = bpy.data.materials.new(name)
    g = N(m).clear()
    out = g.add("ShaderNodeOutputMaterial", 500, 0)
    p = g.add("ShaderNodeBsdfPrincipled", 150, 0)
    g.link(p, out)
    p.inputs["Base Color"].default_value = (0, 0, 0, 1)
    p.inputs["Roughness"].default_value = 0.08
    p.inputs["Coat Weight"].default_value = 1.0
    p.inputs["Coat Roughness"].default_value = 0.0
    p.inputs["Emission Strength"].default_value = strength
    if image:
        tex = g.add("ShaderNodeTexImage", -300, 0)
        img = load_image(image)
        tex.image = img
        tex.extension = "CLIP"
        if img.source == "SEQUENCE":
            u = tex.image_user
            u.frame_duration = img.get("frames", 1)
            u.frame_start = 1
            u.use_auto_refresh = True
        uv = g.add("ShaderNodeTexCoord", -600, 0)
        g.link(uv, tex, "UV", "Vector")
        g.link(tex, p, "Color", "Emission Color")
    else:
        p.inputs["Emission Color"].default_value = hexrgb(color)
    m["strength_node"] = p.name
    m["strength_input"] = "Emission Strength"
    return m


# a material library tuned for product shots
def mat_titanium(color="#8E8A84"):
    return principled("titanium", color, 1.0, 0.27, aniso=0.55, bump=0.03, bump_scale=2500)


def mat_aluminium(color="#C9CBCF"):
    return principled("aluminium", color, 1.0, 0.32, aniso=0.3, bump=0.02, bump_scale=3000)


def mat_steel(color="#D7D7D7"):
    return principled("steel", color, 1.0, 0.12)


def mat_chrome(color="#F2F2F2"):
    return principled("chrome", color, 1.0, 0.04)


def mat_gold(color="#E3BD7B"):
    return principled("gold", color, 1.0, 0.2)


def mat_frosted_glass(color="#2F3A4C"):
    """textured matte glass, the back of a pro phone"""
    return principled("frosted", color, 0.0, 0.5, coat=0.25, coat_rough=0.25, spec=0.35, bump=0.04, bump_scale=1500)


def mat_gloss(color="#111111", rough=0.18):
    return principled("gloss", color, 0.0, rough, coat=1.0, coat_rough=0.02)


def mat_black_glass():
    return principled("black_glass", "#020203", 0.0, 0.02, coat=1.0, coat_rough=0.0, spec=0.8)


def mat_glass(color="#FFFFFF", rough=0.0):
    return principled("glass", color, 0.0, rough, transmission=1.0, ior=1.5)


def mat_sapphire():
    return principled("sapphire", "#FFFFFF", 0.0, 0.0, transmission=1.0, ior=1.77)


def mat_matte(color="#DDDDDD", rough=0.75):
    return principled("matte", color, 0.0, rough)


def mat_rubber(color="#1A1A1A"):
    return principled("rubber", color, 0.0, 0.85)


def mat_ceramic(color="#F4F4F2"):
    return principled("ceramic", color, 0.0, 0.25, coat=0.6, coat_rough=0.08)


def mat_lens():
    """the dark, coated inside of a camera lens"""
    return principled("lens_coat", "#05070C", 0.6, 0.08, coat=1.0, coat_rough=0.0, spec=1.0)


def mat_emit(color="#FFFFFF", strength=5.0):
    m = bpy.data.materials.new("emit")
    g = N(m).clear()
    out = g.add("ShaderNodeOutputMaterial", 300, 0)
    em = g.add("ShaderNodeEmission", 0, 0, Color=hexrgb(color), Strength=strength)
    g.link(em, out)
    return m


# ---------------------------------------------------------------- geometry

def squircle(w, h, r, seg=18, n=2.6):
    """outline of a rounded rectangle with continuous-curvature (squircle) corners"""
    r = min(r, w / 2, h / 2)
    pts = []
    corners = [(w / 2 - r, h / 2 - r, 0), (-w / 2 + r, h / 2 - r, 1), (-w / 2 + r, -h / 2 + r, 2), (w / 2 - r, -h / 2 + r, 3)]
    for cx, cy, q in corners:
        for i in range(seg + 1):
            a = (q + i / seg) * math.pi / 2
            c, s = math.cos(a), math.sin(a)
            x = math.copysign(abs(c) ** (2 / n), c)
            y = math.copysign(abs(s) ** (2 / n), s)
            pts.append((cx + r * x, cy + r * y))
    return pts


def link(obj, parent=None, coll=None):
    (coll or bpy.context.scene.collection).objects.link(obj)
    if parent:
        obj.parent = parent
    return obj


def empty(name="group", parent=None, loc=(0, 0, 0)):
    e = bpy.data.objects.new(name, None)
    e.empty_display_size = 0.2
    e.location = loc
    return link(e, parent)


def smooth(obj, angle=35):
    for p in obj.data.polygons:
        p.use_smooth = True
    try:
        obj.data.set_sharp_from_angle(angle=math.radians(angle))
    except AttributeError:
        pass
    return obj


def slab(name, w, h, d, r, bevel=0.02, mat=None, parent=None, loc=(0, 0, 0), seg=18, n=2.6, bevel_seg=8, profile=0.5):
    """rounded rectangle w x h (corner radius r, squircle) extruded d along +z, centered,
    with a rounded edge bevel. The basic shape of phones, tablets, watches, cards, tiles."""
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    vs = [bm.verts.new((x, y, -d / 2)) for x, y in squircle(w, h, r, seg, n)]
    face = bm.faces.new(vs)
    ext = bmesh.ops.extrude_face_region(bm, geom=[face])
    top = [v for v in ext["geom"] if isinstance(v, bmesh.types.BMVert)]
    bmesh.ops.translate(bm, vec=(0, 0, d), verts=top)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    ob = link(bpy.data.objects.new(name, me), parent)
    ob.location = loc
    if bevel > 0:
        bv = ob.modifiers.new("bevel", "BEVEL")
        bv.width = min(bevel, d / 2 - 1e-4)
        bv.segments = bevel_seg
        bv.profile = profile
        bv.limit_method = "ANGLE"
        bv.angle_limit = math.radians(50)
        bv.harden_normals = False
    smooth(ob, 50)
    wn = ob.modifiers.new("wn", "WEIGHTED_NORMAL")
    wn.keep_sharp = True
    if mat:
        ob.data.materials.append(mat)
    return ob


def flat(name, w, h, r, mat=None, parent=None, loc=(0, 0, 0), seg=18, n=2.6):
    """a flat squircle face (for displays and labels) with 0..1 UVs, facing +z"""
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    pts = squircle(w, h, r, seg, n)
    vs = [bm.verts.new((x, y, 0)) for x, y in pts]
    bm.faces.new(vs)
    bmesh.ops.triangulate(bm, faces=bm.faces[:])
    uv = bm.loops.layers.uv.new("UVMap")
    for fc in bm.faces:
        for lp in fc.loops:
            lp[uv].uv = (lp.vert.co.x / w + 0.5, lp.vert.co.y / h + 0.5)
    bm.to_mesh(me)
    bm.free()
    ob = link(bpy.data.objects.new(name, me), parent)
    ob.location = loc
    smooth(ob, 180)
    if mat:
        ob.data.materials.append(mat)
    return ob


def cylinder(name, r, depth, mat=None, parent=None, loc=(0, 0, 0), rot=(0, 0, 0), bevel=0.0, verts=64, cap=True):
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=cap, cap_tris=False, segments=verts, radius1=r, radius2=r, depth=depth)
    bm.to_mesh(me)
    bm.free()
    ob = link(bpy.data.objects.new(name, me), parent)
    ob.location, ob.rotation_euler = loc, rot
    if bevel > 0:
        bv = ob.modifiers.new("bevel", "BEVEL")
        bv.width, bv.segments, bv.limit_method, bv.angle_limit = bevel, 5, "ANGLE", math.radians(40)
    smooth(ob, 40)
    if mat:
        ob.data.materials.append(mat)
    return ob


def ring(name, r_out, r_in, depth, mat=None, parent=None, loc=(0, 0, 0), bevel=0.0, verts=72):
    ob = cylinder(name, r_out, depth, mat, parent, loc, bevel=0, verts=verts)
    cut = cylinder(name + "_cut", r_in, depth * 3, None, parent, loc, verts=verts)
    b = ob.modifiers.new("hole", "BOOLEAN")
    b.object, b.operation, b.solver = cut, "DIFFERENCE", "EXACT"
    cut.hide_render = cut.hide_viewport = True
    bpy.context.view_layer.objects.active = ob
    if bevel > 0:
        bv = ob.modifiers.new("bevel", "BEVEL")
        bv.width, bv.segments, bv.limit_method, bv.angle_limit = bevel, 4, "ANGLE", math.radians(40)
    return ob


def dome(name, r, height, mat=None, parent=None, loc=(0, 0, 0), verts=64):
    """a shallow spherical cap facing +z (lens cover glass)"""
    R = (r * r + height * height) / (2 * height)
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=verts, v_segments=48, radius=R)
    cut_z = R - height
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.z < cut_z - 1e-6], context="VERTS")
    bmesh.ops.translate(bm, vec=(0, 0, -cut_z), verts=bm.verts)
    bm.to_mesh(me)
    bm.free()
    ob = link(bpy.data.objects.new(name, me), parent)
    ob.location = loc
    smooth(ob, 180)
    if mat:
        ob.data.materials.append(mat)
    return ob


def import_model(path, parent=None, size=None):
    """the user's own model: .glb/.gltf/.fbx/.obj/.stl/.blend. size scales its largest side."""
    ext = os.path.splitext(path)[1].lower()
    before = set(bpy.data.objects)
    if ext in (".glb", ".gltf"):
        bpy.ops.import_scene.gltf(filepath=path)
    elif ext == ".fbx":
        bpy.ops.import_scene.fbx(filepath=path)
    elif ext == ".obj":
        bpy.ops.wm.obj_import(filepath=path)
    elif ext == ".stl":
        bpy.ops.wm.stl_import(filepath=path)
    elif ext == ".blend":
        with bpy.data.libraries.load(path) as (src, dst):
            dst.objects = src.objects
        for o in dst.objects:
            if o:
                bpy.context.scene.collection.objects.link(o)
    else:
        raise ValueError(f"unsupported model type {ext}")
    new = [o for o in bpy.data.objects if o not in before]
    root = empty("model", parent)
    for o in new:
        if o.parent is None or o.parent not in new:
            o.parent = root
    if size:
        lo = Vector((1e9,) * 3)
        hi = Vector((-1e9,) * 3)
        bpy.context.view_layer.update()
        for o in new:
            if o.type == "MESH":
                for c in o.bound_box:
                    p = o.matrix_world @ Vector(c)
                    lo = Vector(map(min, lo, p))
                    hi = Vector(map(max, hi, p))
        k = size / max(hi - lo)
        root.scale = (k, k, k)
    root["product"] = True
    return root


def text3d(body, font=None, size=0.4, depth=0.05, bevel=0.006, mat=None, parent=None, loc=(0, 0, 0), align="CENTER"):
    cu = bpy.data.curves.new("text", "FONT")
    cu.body = body
    if font:
        cu.font = bpy.data.fonts.load(font, check_existing=True)
    cu.size, cu.extrude, cu.bevel_depth, cu.bevel_resolution = size, depth, bevel, 4
    cu.align_x, cu.align_y = align, "CENTER"
    ob = link(bpy.data.objects.new("text", cu), parent)
    ob.location = loc
    ob.rotation_euler = (math.radians(90), 0, 0)  # stands up, faces -Y
    if mat:
        ob.data.materials.append(mat)
    return ob


def logo_svg(path, size=1.0, depth=0.08, bevel=0.008, mat=None, parent=None):
    before = set(bpy.data.objects)
    bpy.ops.import_curve.svg(filepath=path)
    curves = [o for o in bpy.data.objects if o not in before and o.type == "CURVE"]
    root = empty("logo", parent)
    lo = Vector((1e9,) * 3)
    hi = Vector((-1e9,) * 3)
    for o in curves:
        o.data.extrude = depth / 2
        o.data.bevel_depth = bevel
        o.data.bevel_resolution = 4
        if mat:
            o.data.materials.clear()
            o.data.materials.append(mat)
        for c in o.bound_box:
            lo = Vector(map(min, lo, Vector(c)))
            hi = Vector(map(max, hi, Vector(c)))
    k = size / max(hi.x - lo.x, hi.y - lo.y)
    mid = (lo + hi) / 2
    for o in curves:
        o.parent = root
        o.location = (o.location - mid) * 1
    root.scale = (k, k, k * 0 + k)
    root.rotation_euler = (math.radians(90), 0, 0)
    return root


# ---------------------------------------------------------------- products

def phone(color=FINISH["blue"], frame="titanium", screen=None, screen_color="#000000", name="phone",
          w=0.715, h=1.466, d=0.0825, r=0.115, lenses=3, parent=None):
    """A pro smartphone, built like the real thing: titanium band, flat cover glass with a
    display under it, frosted back glass, a raised camera plateau with sapphire-covered
    lenses, flash and sensor, side buttons and antenna lines.
    Returns the root empty: it stands on z = 0, the display faces -Y.
    screen: an image or a folder of frames (an image sequence) shown on the display."""
    root = empty(name, parent)
    body = empty(name + "_body", root, (0, 0, h / 2))
    body.rotation_euler = (math.radians(90), 0, 0)   # local: x width, y height, +z = front
    fm = mat_titanium() if frame == "titanium" else mat_aluminium() if frame == "aluminium" else frame
    band = slab("band", w, h, d, r, bevel=0.012, mat=fm, parent=body, bevel_seg=10)
    # antenna lines: thin dark bands cut into the frame
    for y in (h / 2 - 0.12, -h / 2 + 0.12):
        a = slab("antenna", w + 0.002, 0.006, d * 0.55, 0.003, bevel=0, mat=mat_rubber("#2A2A2A"), parent=body, loc=(0, y, 0))
        a.scale = (1.0, 1.0, 1.0)
    # front: cover glass + display + island
    slab("cover", w - 0.006, h - 0.006, 0.006, r - 0.003, bevel=0.0028, mat=mat_black_glass(), parent=body, loc=(0, 0, d / 2 - 0.0015), bevel_seg=6)
    zt = d / 2 + 0.0015 + 0.0002          # just above the cover glass
    flat("display", w - 0.05, h - 0.05, r - 0.028, mat=screen_material("display", screen, screen_color), parent=body, loc=(0, 0, zt))
    flat("island", 0.2, 0.058, 0.029, mat=mat_black_glass(), parent=body, loc=(0, h / 2 - 0.085, zt + 0.0002))
    # back: frosted glass
    back = mat_frosted_glass(color)
    bk = slab("back", w - 0.008, h - 0.008, 0.006, r - 0.004, bevel=0.0025, mat=back, parent=body, loc=(0, 0, -d / 2 + 0.0015))
    # camera plateau (top left seen from the back = +x in local space, since the back faces -z)
    bs = 0.34 if lenses >= 2 else 0.2
    px, py = w / 2 - bs / 2 - 0.045, h / 2 - bs / 2 - 0.045
    plateau = slab("plateau", bs, bs, 0.013, 0.085, bevel=0.004, mat=mat_gloss(color, 0.12), parent=body, loc=(px, py, -d / 2 - 0.005))
    plateau.rotation_euler = (0, math.radians(180), 0)
    lens_pos = [(-0.077, 0.077), (-0.077, -0.077), (0.083, 0.0)][:max(1, lenses)] if lenses >= 3 else ([(-0.07, 0.07), (0.07, -0.07)] if lenses == 2 else [(0, 0)])
    z0 = -d / 2 - 0.014
    for i, (lx, ly) in enumerate(lens_pos):
        x, y = px - lx, py + ly
        ring("lens_ring", 0.064, 0.05, 0.022, mat_steel("#C8C8C8") if frame != "titanium" else mat_titanium("#9A958F"), body, (x, y, z0 - 0.009), bevel=0.004)
        cylinder("lens_well", 0.05, 0.02, mat_lens(), body, (x, y, z0 - 0.006))
        for k, rr in enumerate((0.036, 0.024, 0.012)):   # coated elements inside
            ring(f"lens_el{k}", rr, rr - 0.004, 0.002, principled("coat", "#1B2A4A", 0.9, 0.05), body, (x, y, z0 - 0.017 - 0.001 * k))
        cover = dome("lens_cover", 0.05, 0.006, mat_sapphire(), body, (x, y, z0 - 0.02))
        cover.rotation_euler = (math.radians(180), 0, 0)
    cylinder("flash", 0.022, 0.004, principled("flash", "#E9E2C8", 0.0, 0.35, coat=1.0), body, (px + 0.083, py + 0.105, z0 - 0.003))
    cylinder("lidar", 0.02, 0.004, mat_gloss("#060606", 0.05), body, (px + 0.083, py - 0.105, z0 - 0.003))
    # side buttons (local +x is the right side seen from the front)
    def button(y, length, side):
        b = slab("button", 0.03, length, 0.008, 0.012, bevel=0.0035, mat=fm, parent=body, loc=(side * (w / 2 + 0.0005), y, 0))
        b.rotation_euler = (0, math.radians(90), 0)
        return b
    button(0.22, 0.17, 1)       # power
    button(0.42, 0.075, -1)     # action
    button(0.27, 0.13, -1)      # volume up
    button(0.1, 0.13, -1)       # volume down
    root["body"] = body.name
    root["product"] = True
    return root


def tile(face_color="#22C55E", size=1.0, depth=0.16, r=0.23, image=None, parent=None, name="tile"):
    """an app-icon tile: glossy rounded square, optional face image"""
    root = empty(name, parent)
    body = empty(name + "_body", root, (0, 0, size / 2))
    body.rotation_euler = (math.radians(90), 0, 0)
    slab("tile_body", size, size, depth, r * size, bevel=0.05 * size, mat=mat_gloss(face_color, 0.15), parent=body, bevel_seg=10)
    if image:
        flat("tile_face", size * 0.94, size * 0.94, r * size * 0.94, mat=principled("face", "#FFFFFF", 0, 0.2, coat=1.0, image=image), parent=body, loc=(0, 0, depth / 2 + 0.001))
    root["product"] = True
    return root


def chip(label="QUASAR", sub="800M", size=1.0, board="#0B1510", lid=None, parent=None, name="chip", font=None):
    """An AI accelerator chip: PCB substrate with gold contacts and SMD parts, a brushed
    metal heat spreader with the name laser-etched into it. Lies flat on z = 0."""
    root = empty(name, parent)
    s = size
    slab("substrate", s, s, 0.05 * s, 0.03 * s, bevel=0.006 * s, mat=principled("pcb", board, 0.1, 0.45, coat=0.6, coat_rough=0.2), parent=root, loc=(0, 0, 0.025 * s))
    gold = mat_gold()
    n = 14
    for side in range(4):
        for i in range(n):
            u = (i - (n - 1) / 2) * s * 0.058
            e = s / 2 - 0.035 * s
            x, y = [(u, e), (u, -e), (e, u), (-e, u)][side]
            b = slab("pad", 0.03 * s, 0.03 * s, 0.006 * s, 0.006 * s, bevel=0.0015 * s, mat=gold, parent=root, loc=(x, y, 0.052 * s))
    for i in range(10):   # small capacitors around the lid
        a = i / 10 * math.tau
        x, y = math.cos(a) * s * 0.41, math.sin(a) * s * 0.41
        if abs(x) > s * 0.36 and abs(y) > s * 0.36:
            continue
        slab("cap", 0.05 * s, 0.025 * s, 0.018 * s, 0.006 * s, bevel=0.003 * s, mat=principled("cap", "#6B5A3A", 0.3, 0.4), parent=root, loc=(x, y, 0.059 * s))
    lm = lid or principled("ihs", "#B9BCC1", 1.0, 0.24, aniso=0.7, bump=0.015, bump_scale=4000)
    ls = s * 0.64
    slab("lid", ls, ls, 0.06 * s, 0.05 * s, bevel=0.012 * s, mat=lm, parent=root, loc=(0, 0, 0.05 * s + 0.03 * s))
    top = 0.05 * s + 0.06 * s
    etch = principled("etch", "#3A3C40", 0.9, 0.55)
    if label:
        t = text3d(label, font=font, size=0.11 * s, depth=0.0006 * s, bevel=0, mat=etch, parent=root, loc=(0, 0.03 * s, top + 0.0004 * s))
        t.rotation_euler = (0, 0, 0)
    if sub:
        t2 = text3d(sub, font=font, size=0.05 * s, depth=0.0006 * s, bevel=0, mat=etch, parent=root, loc=(0, -0.07 * s, top + 0.0004 * s))
        t2.rotation_euler = (0, 0, 0)
    root["product"] = True
    return root


def glass_shape(kind="sphere", size=0.6, color="#FFFFFF", rough=0.02, parent=None, loc=(0, 0, 0.6), name="shape"):
    """abstract hero shapes for AI and brand films: sphere, torus, capsule, cube (rounded),
    in clear or tinted glass (or pass color + rough for frosted)"""
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    if kind == "sphere":
        bmesh.ops.create_uvsphere(bm, u_segments=96, v_segments=64, radius=size / 2)
    elif kind == "torus":
        R, r = size * 0.36, size * 0.14
        for i in range(96):
            pass
        bm.free()
        bpy.ops.mesh.primitive_torus_add(major_radius=R, minor_radius=r, major_segments=128, minor_segments=48, location=loc)
        ob = bpy.context.active_object
        ob.name = name
        if parent:
            ob.parent = parent
        smooth(ob, 180)
        ob.data.materials.append(mat_glass(color, rough))
        ob["product"] = True
        return ob
    elif kind == "capsule":
        bmesh.ops.create_uvsphere(bm, u_segments=96, v_segments=64, radius=size / 4)
        for v in bm.verts:
            v.co.z += size / 4 if v.co.z > 0 else -size / 4
    else:
        bm.free()
        ob = slab(name, size, size, size, size * 0.18, bevel=size * 0.12, mat=mat_glass(color, rough), parent=parent, loc=loc, bevel_seg=10)
        ob["product"] = True
        return ob
    bm.to_mesh(me)
    bm.free()
    ob = link(bpy.data.objects.new(name, me), parent)
    ob.location = loc
    smooth(ob, 180)
    ob.data.materials.append(mat_glass(color, rough))
    ob["product"] = True
    return ob


# ---------------------------------------------------------------- studio

def _world_strips(look):
    """A procedural studio HDRI: soft strip lights and a top box in the world, black to the
    camera (camera rays see `bg`). Metal and glass reflect it in Cycles and EEVEE alike.
    Rotate it with B.key_world(...) for light sweeps."""
    world = bpy.data.worlds.new("studio")
    bpy.context.scene.world = world
    g = N(world).clear()
    out = g.add("ShaderNodeOutputWorld", 1400, 0)
    tc = g.add("ShaderNodeTexCoord", -1400, 0)
    mp = g.add("ShaderNodeMapping", -1200, 0)
    g.link(tc, mp, "Generated", "Vector")
    world["mapping"] = mp.name
    sep = g.add("ShaderNodeSeparateXYZ", -1000, 0)
    g.link(mp, sep, "Vector", "Vector")
    az = g.add("ShaderNodeMath", -800, 100, _operation="ARCTAN2")
    g.link(sep, az, "X", 1)
    g.link(sep, az, "Y", 0)

    def band(center, width, soft, x, y):
        """1 inside an azimuth band around `center` (radians), soft edges"""
        d = g.add("ShaderNodeMath", x, y, _operation="SUBTRACT")
        g.link(az, d, 0, 0)
        d.inputs[1].default_value = center
        # wrap to -pi..pi: sin/cos trick -> use abs(atan2(sin d, cos d))
        s = g.add("ShaderNodeMath", x + 150, y + 40, _operation="SINE")
        c = g.add("ShaderNodeMath", x + 150, y - 40, _operation="COSINE")
        g.link(d, s)
        g.link(d, c)
        w = g.add("ShaderNodeMath", x + 300, y, _operation="ARCTAN2")
        g.link(s, w, 0, 0)
        g.link(c, w, 0, 1)
        ab = g.add("ShaderNodeMath", x + 450, y, _operation="ABSOLUTE")
        g.link(w, ab)
        m = g.add("ShaderNodeMapRange", x + 600, y)
        g.link(ab, m, 0, "Value")
        m.inputs["From Min"].default_value = width
        m.inputs["From Max"].default_value = width + soft
        m.inputs["To Min"].default_value = 1.0
        m.inputs["To Max"].default_value = 0.0
        m.clamp = True
        return m

    def zrange(lo, hi, soft, x, y):
        a = g.add("ShaderNodeMapRange", x, y)
        g.link(sep, a, "Z", "Value")
        a.inputs["From Min"].default_value, a.inputs["From Max"].default_value = lo - soft, lo
        a.clamp = True
        b = g.add("ShaderNodeMapRange", x, y - 200)
        g.link(sep, b, "Z", "Value")
        b.inputs["From Min"].default_value, b.inputs["From Max"].default_value = hi, hi + soft
        b.inputs["To Min"].default_value, b.inputs["To Max"].default_value = 1.0, 0.0
        b.clamp = True
        m = g.add("ShaderNodeMath", x + 200, y, _operation="MULTIPLY")
        g.link(a, m, 0, 0)
        g.link(b, m, 0, 1)
        return m

    def mul(a, b, x, y, k=1.0):
        m = g.add("ShaderNodeMath", x, y, _operation="MULTIPLY")
        g.link(a, m, 0, 0)
        g.link(b, m, 0, 1)
        if k != 1.0:
            m2 = g.add("ShaderNodeMath", x + 120, y, _operation="MULTIPLY")
            g.link(m, m2, 0, 0)
            m2.inputs[1].default_value = k
            return m2
        return m

    def add(a, b, x, y):
        m = g.add("ShaderNodeMath", x, y, _operation="ADD")
        g.link(a, m, 0, 0)
        g.link(b, m, 0, 1)
        return m

    dark = look in ("dark", "black")
    # azimuth 0 = +X. Camera usually sits at -Y (azimuth -pi/2) looking +Y.
    vert = zrange(-0.25, 0.85, 0.25, -800, -500)
    s1 = mul(band(math.radians(-160), 0.07, 0.07, -800, 600), vert, 200, 600, 9.0 if dark else 5.0)    # left strip, slightly behind
    s2 = mul(band(math.radians(-20), 0.07, 0.07, -800, 300), vert, 200, 300, 9.0 if dark else 5.0)     # right strip
    s3 = mul(band(math.radians(-90), 0.45, 0.3, -800, 0), zrange(0.25, 0.75, 0.25, -800, -800), 200, 0, 1.6 if dark else 2.4)  # front box
    top = g.add("ShaderNodeMapRange", 0, -300)
    g.link(sep, top, "Z", "Value")
    top.inputs["From Min"].default_value, top.inputs["From Max"].default_value = 0.82, 0.95
    top.clamp = True
    topk = g.add("ShaderNodeMath", 200, -300, _operation="MULTIPLY")
    g.link(top, topk, 0, 0)
    topk.inputs[1].default_value = 4.0 if dark else 6.0
    s4 = mul(band(math.radians(90), 0.06, 0.05, -800, -1100), vert, 200, -600, 4.0 if dark else 2.0)   # back kicker
    tot = add(add(add(s1, s2, 500, 400), add(s3, topk, 500, 0), 650, 200), s4, 800, 100)
    amb = g.add("ShaderNodeMath", 950, 100, _operation="ADD")
    g.link(tot, amb, 0, 0)
    amb.inputs[1].default_value = 0.004 if dark else 0.35
    bgc = g.add("ShaderNodeBackground", 1100, 100)
    g.link(amb, bgc, 0, "Strength")
    bgc.inputs["Color"].default_value = (1, 1, 1, 1)
    # camera rays see a flat backdrop color instead
    lp = g.add("ShaderNodeLightPath", 900, 400)
    cam_bg = g.add("ShaderNodeBackground", 1100, 300)
    cam_bg.inputs["Color"].default_value = hexrgb("#000000" if dark else "#F2F2F4")
    cam_bg.inputs["Strength"].default_value = 1.0
    mix = g.add("ShaderNodeMixShader", 1250, 150)
    g.link(lp, mix, "Is Camera Ray", "Fac")
    g.link(bgc, mix, 0, 1)
    g.link(cam_bg, mix, 0, 2)
    g.link(mix, out)
    return world


def area(name, energy, size, size_y, loc, target=(0, 0, 0.7), color="#FFFFFF", spread=None, parent=None):
    li = bpy.data.lights.new(name, "AREA")
    li.shape = "RECTANGLE"
    li.size, li.size_y = size, size_y
    li.energy = energy
    li.color = hexrgb(color)[:3]
    if spread is not None:
        li.spread = math.radians(spread)
    ob = link(bpy.data.objects.new(name, li), parent)
    ob.location = loc
    ob.visible_camera = False      # a softbox lights and reflects, but is never seen directly
    aim(ob, target)
    return ob


def aim(ob, target):
    d = Vector(target) - Vector(ob.location)
    ob.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()


def studio(look="dark", floor=True, floor_rough=None, key=1.0):
    """The product studio: procedural strip-light world, a key softbox, two rim strips and a
    seamless floor. look: dark (black void, glossy black floor), light (soft white sweep),
    or a hex color for a colored backdrop. Returns the lights as a dict."""
    dark = look in ("dark", "black")
    _world_strips("dark" if dark else "light")
    L = {}
    k = key
    if dark:
        L["key"] = area("key", 45 * k, 2.6, 1.2, (-1.6, -2.2, 3.0), spread=60)
        L["rimL"] = area("rimL", 70 * k, 0.25, 3.2, (-2.4, 1.6, 1.4), spread=40)
        L["rimR"] = area("rimR", 70 * k, 0.25, 3.2, (2.4, 1.6, 1.4), spread=40)
        L["top"] = area("top", 18 * k, 2.0, 2.0, (0.0, 0.3, 4.0), spread=80)
    else:
        L["key"] = area("key", 70 * k, 3.5, 2.5, (-2.2, -2.6, 3.4))
        L["fill"] = area("fill", 30 * k, 4, 3, (2.8, -2.4, 2.0))
        L["rimL"] = area("rimL", 40 * k, 0.4, 3.0, (-2.4, 1.6, 1.6), spread=50)
        L["rimR"] = area("rimR", 40 * k, 0.4, 3.0, (2.4, 1.6, 1.6), spread=50)
        L["top"] = area("top", 45 * k, 3.0, 3.0, (0, 0.2, 4.2))
    if floor:
        col = "#050506" if dark else ("#EDEDEF" if look == "light" else look)
        rough = floor_rough if floor_rough is not None else (0.22 if dark else 0.6)
        L["floor"] = floor_plane("#000000") if dark else cyclorama(col, rough)
    for name, ob in L.items():
        if ob.type == "LIGHT":
            ob["base"] = ob.data.energy
    return L


def floor_plane(color="#000000", strength=0.22, radius=2.4, size=60):
    """The black product floor. It is a veil over a mirrored copy of the products (made by
    B.finish() after the shot is built): a clean reflection that fades with distance,
    with no stray light on the floor and no horizon line."""
    me = bpy.data.meshes.new("floor")
    bm = bmesh.new()
    bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=size / 2)
    bm.to_mesh(me)
    bm.free()
    ob = link(bpy.data.objects.new("floor", me))
    m = bpy.data.materials.new("floor_veil")
    g = N(m).clear()
    out = g.add("ShaderNodeOutputMaterial", 600, 0)
    tc = g.add("ShaderNodeTexCoord", -900, 0)
    ln = g.add("ShaderNodeVectorMath", -700, 0, _operation="LENGTH")
    g.link(tc, ln, "Object", 0)
    mr = g.add("ShaderNodeMapRange", -500, 0)
    g.link(ln, mr, "Value", "Value")
    mr.inputs["From Min"].default_value, mr.inputs["From Max"].default_value = radius * 0.25, radius
    mr.inputs["To Min"].default_value, mr.inputs["To Max"].default_value = 1.0 - strength, 1.0
    mr.clamp = True
    tr = g.add("ShaderNodeBsdfTransparent", 0, 100)
    em = g.add("ShaderNodeEmission", 0, -100, Color=hexrgb(color), Strength=1.0)
    mix = g.add("ShaderNodeMixShader", 300, 0)
    g.link(mr, mix, "Result", "Fac")
    g.link(tr, mix, 0, 1)
    g.link(em, mix, 0, 2)
    g.link(mix, out)
    m.blend_method = "BLEND" if hasattr(m, "blend_method") else None
    ob.data.materials.append(m)
    for k in ("visible_shadow", "visible_diffuse", "visible_glossy", "visible_transmission", "visible_volume_scatter"):
        setattr(ob, k, False)
    ob["mirror"] = True
    return ob


def bake_modifiers():
    """Turn every modifier stack (bevels, boolean lens holes, weighted normals) into plain
    meshes once. Otherwise Blender re-evaluates them on every frame of an animation,
    which made renders several times slower."""
    sc = bpy.context.scene
    bpy.context.view_layer.update()
    dg = bpy.context.evaluated_depsgraph_get()
    cutters = set()
    baked = []
    for ob in list(sc.objects):
        if ob.type != "MESH" or not ob.modifiers:
            continue
        for m in ob.modifiers:
            if m.type == "BOOLEAN" and m.object:
                cutters.add(m.object)
        baked.append((ob, bpy.data.meshes.new_from_object(ob.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg)))
    for ob, me in baked:
        ob.modifiers.clear()
        ob.data = me
    for c in cutters:
        bpy.data.objects.remove(c, do_unlink=True)
    return len(baked)


def finish():
    """Called after the shot script: bakes the modifiers and builds the floor reflection
    (a mirrored instance of every product under the veil floor)."""
    bake_modifiers()
    sc = bpy.context.scene
    floor = bpy.data.objects.get("floor")
    if not floor or not floor.get("mirror"):
        return
    roots = [o for o in sc.objects if o.get("product") and o.parent is None]
    if not roots:
        return
    coll = bpy.data.collections.new("cm_products")
    sc.collection.children.link(coll)
    for r in roots:
        for o in [r] + list(r.children_recursive):
            for c in list(o.users_collection):
                c.objects.unlink(o)
            coll.objects.link(o)
    inst = bpy.data.objects.new("reflection", None)
    inst.instance_type = "COLLECTION"
    inst.instance_collection = coll
    inst.scale = (1, 1, -1)
    sc.collection.objects.link(inst)


def cyclorama(color="#050506", rough=0.2, size=40, radius=6):
    """a seamless floor that curves up into a back wall far behind the product"""
    me = bpy.data.meshes.new("cyc")
    bm = bmesh.new()
    prof = [(-size, 0)]
    prof += [(size * 0.5 - radius + radius * math.sin(a * math.pi / 2 / 16), radius - radius * math.cos(a * math.pi / 2 / 16)) for a in range(17)]
    prof += [(size * 0.5, size)]
    rows = []
    for y, z in prof:
        rows.append([bm.verts.new((x, y, z)) for x in (-size, size)])
    for a, b in zip(rows, rows[1:]):
        bm.faces.new((a[0], a[1], b[1], b[0]))
    bm.to_mesh(me)
    bm.free()
    ob = link(bpy.data.objects.new("cyclorama", me))
    smooth(ob, 180)
    ob.data.materials.append(principled("floor", color, 0.0, rough, spec=0.5))
    return ob


# ---------------------------------------------------------------- camera and animation

def orbit(angle, dist, height, target=(0, 0, 0.73)):
    """a camera position around target: angle in degrees (0 = in front, at -Y; 90 = right
    side, +X; 180 = behind), dist from target in the floor plane, height above the floor"""
    a = math.radians(angle)
    return (target[0] + dist * math.sin(a), target[1] - dist * math.cos(a), height)


def fit(size, lens=70, fill=0.62, sensor=36, aspect=16 / 9):
    """camera distance at which an object `size` tall fills `fill` of the frame height"""
    fov_v = 2 * math.atan(sensor / aspect / 2 / lens)
    return size / fill / 2 / math.tan(fov_v / 2)


def ease(u, kind="inout"):
    u = max(0.0, min(1.0, u))
    if kind == "linear":
        return u
    if kind == "out":
        return 1 - (1 - u) ** 3
    if kind == "in":
        return u ** 3
    return u * u * u * (u * (6 * u - 15) + 10)   # smootherstep: long soft start and landing


def orbit_keys(t0, t1, a0, a1, dist, h0, h1=None, target=(0, 0, 0.73), lens=70, lens1=None, dist1=None, steps=8, kind="inout", look=None):
    """keys for cam_keys(..., mode="flow"): an arc around target from angle a0 to a1
    (degrees, see orbit), eased as ONE move (no stop in between), optionally changing
    height, distance (a push or pull while orbiting) and lens. look: the point the camera
    aims at, if not the target (aim beside the product to leave room for a title)"""
    h1 = h0 if h1 is None else h1
    dist1 = dist if dist1 is None else dist1
    lens1 = lens if lens1 is None else lens1
    out = []
    for i in range(steps + 1):
        u = i / steps
        e = ease(u, kind)
        out.append((t0 + (t1 - t0) * u, orbit(a0 + (a1 - a0) * e, dist + (dist1 - dist) * e, h0 + (h1 - h0) * e, target),
                    look or target, lens + (lens1 - lens) * e))
    return out


def line_keys(t0, t1, p0, p1, look0, look1=None, lens=70, lens1=None, steps=6, kind="inout"):
    """keys for a straight camera move (push in, glide, rise) eased as one move"""
    look1 = look0 if look1 is None else look1
    lens1 = lens if lens1 is None else lens1
    out = []
    for i in range(steps + 1):
        u = i / steps
        e = ease(u, kind)
        lerp = lambda a, b: tuple(x + (y - x) * e for x, y in zip(a, b))
        out.append((t0 + (t1 - t0) * u, lerp(p0, p1), lerp(look0, look1), lens + (lens1 - lens) * e))
    return out


def camera(lens=70, fstop=2.8, focus=None, sensor=36):
    cd = bpy.data.cameras.new("cam")
    cd.lens = lens
    cd.sensor_width = sensor
    cd.clip_start, cd.clip_end = 0.01, 300
    cam = link(bpy.data.objects.new("cam", cd))
    bpy.context.scene.camera = cam
    tgt = empty("cam_target")
    con = cam.constraints.new("TRACK_TO")
    con.target, con.track_axis, con.up_axis = tgt, "TRACK_NEGATIVE_Z", "UP_Y"
    cd.dof.use_dof = fstop is not None
    if fstop:
        cd.dof.aperture_fstop = fstop
        cd.dof.focus_object = focus or tgt
    cam["target"] = tgt.name
    return cam


def _ease(obj, data_path, mode):
    ad = obj.animation_data
    if not ad or not ad.action:
        return
    try:
        curves = [c for c in ad.action.fcurves if c.data_path == data_path]
    except AttributeError:   # Blender 5 layered actions
        curves = []
        for layer in ad.action.layers:
            for strip in layer.strips:
                for bag in strip.channelbags:
                    curves += [c for c in bag.fcurves if c.data_path == data_path]
    for c in curves:
        for k in c.keyframe_points:
            if mode == "linear":
                k.interpolation = "LINEAR"
            else:
                k.interpolation = "BEZIER"
                k.handle_left_type = k.handle_right_type = "AUTO_CLAMPED" if mode == "ease" else "AUTO"


def keys(obj, path, items, mode="ease"):
    """keyframe a property: items = [(seconds, value), ...]; mode ease (stops softly at
    each key), flow (keeps moving through keys) or linear"""
    for t, v in items:
        setattr(obj, path, v)
        obj.keyframe_insert(path, frame=f(t))
    _ease(obj, path, mode)


def key_loc(obj, items, mode="ease"):
    keys(obj, "location", items, mode)


def key_rot(obj, items, mode="ease"):
    """items = [(seconds, rx, ry, rz) in degrees]"""
    keys(obj, "rotation_euler", [(t, (math.radians(a), math.radians(b), math.radians(c))) for t, a, b, c in items], mode)


def key_scale(obj, items, mode="ease"):
    keys(obj, "scale", [(t, (s, s, s) if isinstance(s, (int, float)) else s) for t, s in items], mode)


def cam_keys(items, mode="ease", fstop=2.8, focus=None):
    """items = [(seconds, (x, y, z), (target x, y, z), lens mm), ...]. Creates the camera."""
    cam = bpy.context.scene.camera or camera(items[0][3], fstop, focus)
    tgt = bpy.data.objects[cam["target"]]
    for t, pos, look, lens in items:
        cam.location = pos
        cam.keyframe_insert("location", frame=f(t))
        tgt.location = look
        tgt.keyframe_insert("location", frame=f(t))
        cam.data.lens = lens
        cam.data.keyframe_insert("lens", frame=f(t))
    _ease(cam, "location", mode)
    _ease(tgt, "location", mode)
    _ease(cam.data, "lens", mode)
    return cam


def key_energy(light_ob, items, mode="ease"):
    """light intensity over time as a factor of its base: [(seconds, factor), ...]"""
    base = light_ob.get("base", light_ob.data.energy)
    for t, k in items:
        light_ob.data.energy = base * k
        light_ob.data.keyframe_insert("energy", frame=f(t))
    _ease(light_ob.data, "energy", mode)


def key_world(items, mode="ease"):
    """rotate the studio reflections (a light sweep): [(seconds, degrees), ...]"""
    w = bpy.context.scene.world
    mp = w.node_tree.nodes[w["mapping"]]
    for t, deg in items:
        mp.inputs["Rotation"].default_value[2] = math.radians(deg)
        mp.inputs["Rotation"].keyframe_insert("default_value", index=2, frame=f(t))
    try:
        for c in w.node_tree.animation_data.action.fcurves:
            for k in c.keyframe_points:
                k.interpolation = "BEZIER"
    except AttributeError:
        pass


def key_screen(obj_root, items):
    """display brightness: [(seconds, strength), ...] on the phone/tablet display"""
    for o in obj_root.children_recursive:
        if o.name.startswith("display") and o.data.materials:
            m = o.data.materials[0]
            em = m.node_tree.nodes[m["strength_node"]]
            sock = em.inputs[m.get("strength_input", "Strength")]
            for t, s in items:
                sock.default_value = s
                sock.keyframe_insert("default_value", frame=f(t))


def hide_between(obj, visible):
    """visible = [(t0, t1), ...]: the object renders only inside these windows (for cuts)"""
    obj.hide_render = True
    obj.keyframe_insert("hide_render", frame=1)
    for t0, t1 in visible:
        obj.hide_render = False
        obj.keyframe_insert("hide_render", frame=f(t0))
        obj.hide_render = True
        obj.keyframe_insert("hide_render", frame=f(t1))
    for o in obj.children_recursive:
        o.hide_render = True
        o.keyframe_insert("hide_render", frame=1)
        for t0, t1 in visible:
            o.hide_render = False
            o.keyframe_insert("hide_render", frame=f(t0))
            o.hide_render = True
            o.keyframe_insert("hide_render", frame=f(t1))
