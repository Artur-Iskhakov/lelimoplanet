"""Finn the Frog: build scene in headless Blender (bpy), rig, shape keys, clips, export raw GLB.
Run:  /tmp/claude-0/bpyenv/bin/python finn_build.py   (writes ../build/finn_raw.glb ; then run finn_post.sh)
"""
import os, sys, math, json
import numpy as np
import bpy
from mathutils import Matrix, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import finn_atlas, finn_model as fm

BUILD = os.path.abspath(os.path.join(HERE, "..", "build"))
os.makedirs(BUILD, exist_ok=True)
finn_atlas.write_all(BUILD)

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.fps = 30

# ------------------------------------------------------------------ materials
def load_img(path, name, colorspace):
    img = bpy.data.images.load(path)
    img.name = name
    img.colorspace_settings.name = colorspace
    img.alpha_mode = "STRAIGHT"
    return img

img_body = load_img(os.path.join(BUILD, "finn_atlas_1024.png"), "finn_atlas_1024", "sRGB")
img_orm = load_img(os.path.join(BUILD, "finn_orm_256.png"), "finn_orm_256", "Non-Color")
img_emo = load_img(os.path.join(BUILD, "finn_emote_512.png"), "finn_emote_512", "sRGB")


def new_mat(name):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    m.use_backface_culling = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return m, nt, bsdf


def tex(nt, img, loc=(-600, 0)):
    n = nt.nodes.new("ShaderNodeTexImage")
    n.image = img
    n.interpolation = "Linear"
    n.extension = "EXTEND"
    n.location = loc
    return n

m_body, nt, b = new_mat("Finn_Body")
t1 = tex(nt, img_body); t2 = tex(nt, img_orm, (-600, -300))
sep = nt.nodes.new("ShaderNodeSeparateColor"); sep.location = (-300, -300)
nt.links.new(t1.outputs["Color"], b.inputs["Base Color"])
nt.links.new(t2.outputs["Color"], sep.inputs["Color"])
nt.links.new(sep.outputs["Green"], b.inputs["Roughness"])
nt.links.new(sep.outputs["Blue"], b.inputs["Metallic"])

m_vis, nt, b = new_mat("Finn_Visor")
t1 = tex(nt, img_body)
nt.links.new(t1.outputs["Color"], b.inputs["Base Color"])
nt.links.new(t1.outputs["Alpha"], b.inputs["Alpha"])
b.inputs["Roughness"].default_value = 0.05
m_vis.surface_render_method = "BLENDED"

m_emo, nt, b = new_mat("Finn_Emote")
t1 = tex(nt, img_emo)
b.inputs["Base Color"].default_value = (0, 0, 0, 1)
nt.links.new(t1.outputs["Color"], b.inputs["Emission Color"])
b.inputs["Emission Strength"].default_value = 1.0
nt.links.new(t1.outputs["Alpha"], b.inputs["Alpha"])
m_emo.surface_render_method = "BLENDED"
MATS = [m_body, m_vis, m_emo]

# ------------------------------------------------------------------ armature
root_empty = bpy.data.objects.new("FinnTheFrog", None)
scene.collection.objects.link(root_empty)
arm_data = bpy.data.armatures.new("CharacterArmature")
arm = bpy.data.objects.new("CharacterArmature", arm_data)
scene.collection.objects.link(arm)
arm.parent = root_empty
bpy.context.view_layer.objects.active = arm
bpy.ops.object.mode_set(mode="EDIT")
ebs = {}
for name, (h, t, par) in fm.BONES.items():
    eb = arm_data.edit_bones.new(name)
    eb.head, eb.tail = Vector(h), Vector(t)
    eb.roll = 0.0
    ebs[name] = eb
for name, (h, t, par) in fm.BONES.items():
    if par:
        ebs[name].parent = ebs[par]
bpy.ops.object.mode_set(mode="OBJECT")


# ------------------------------------------------------------------ meshes
def make_mesh_obj(name, mb, shape_keys=None):
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in mb.v], [], [tuple(f) for f in mb.f])
    me.update()
    for m in MATS:
        me.materials.append(m)
    me.polygons.foreach_set("material_index", np.array(mb.fm, np.int32))
    me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))
    uvl = me.uv_layers.new(name="UVMap")
    vi = np.empty(len(me.loops), np.int32)
    me.loops.foreach_get("vertex_index", vi)
    uvarr = np.array(mb.uv, np.float32)[vi]
    uvl.data.foreach_set("uv", uvarr.ravel())
    ob = bpy.data.objects.new(name, me)
    scene.collection.objects.link(ob)
    ob.parent = arm
    # vertex groups
    groups = {}
    for i, w in enumerate(mb.w):
        for bn, wt in w.items():
            groups.setdefault(bn, []).append((i, wt))
    for bn, lst in groups.items():
        vg = ob.vertex_groups.new(name=bn)
        for i, wt in lst:
            vg.add([i], float(wt), "REPLACE")
    mod = ob.modifiers.new("Armature", "ARMATURE")
    mod.object = arm
    if shape_keys:
        ob.shape_key_add(name="Basis", from_mix=False)
        for kn, mbk in shape_keys:
            k = ob.shape_key_add(name=kn, from_mix=False)
            k.slider_min, k.slider_max = 0.0, 1.0
            assert len(mbk.v) == len(mb.v)
            k.data.foreach_set("co", np.array(mbk.v, np.float32).ravel())
    return ob

mb0 = fm.build(0)
keys = [(n, fm.build(0, fm.POSES[n])) for n in fm.EMOTION_ORDER + ["blink", "mouth_open"]]
ob0 = make_mesh_obj("Finn_LOD0", mb0, keys)
mb1 = fm.build(1)
ob1 = make_mesh_obj("Finn_LOD1", mb1)
print("LOD0 tris", mb0.tris(), "verts", len(mb0.v), "| LOD1 tris", mb1.tris(), "verts", len(mb1.v))

# ------------------------------------------------------------------ animation (own clips, same names the game asks for)
RB = {n: arm_data.bones[n].matrix_local.to_3x3() for n in fm.BONES}
bpy.context.view_layer.objects.active = arm
bpy.ops.object.mode_set(mode="POSE")
for pb in arm.pose.bones:
    pb.rotation_mode = "QUATERNION"


def quat_for(bone, rx=0, ry=0, rz=0):
    Rw = Matrix.Rotation(math.radians(rz), 3, "Z") @ Matrix.Rotation(math.radians(ry), 3, "Y") @ Matrix.Rotation(math.radians(rx), 3, "X")
    return (RB[bone].inverted() @ Rw @ RB[bone]).to_quaternion()


def loc_for(bone, d):
    return RB[bone].inverted() @ Vector(d)

mir = lambda s: s.replace(".L", ".TMP").replace(".R", ".L").replace(".TMP", ".R")


def mirror_pose(p):
    out = {}
    for k, v in p.items():
        if k == "Hips@" or k.endswith("@"):
            out[k] = v; continue
        a, b, c = v
        out[mir(k)] = (a, -b, -c)   # mirror across the sagittal plane: swing (X) stays, abduction/twist flip
    return out

ND = (0, 0, 0)


def clip(name, length, keyposes, loop=True, rate=1.0):
    act = bpy.data.actions.new(name)
    ad = arm.animation_data or arm.animation_data_create()
    ad.action = act
    used = set()
    for f, p in keyposes:
        used |= set(p.keys())
    for pb in arm.pose.bones:
        pb.rotation_quaternion = (1, 0, 0, 0); pb.location = (0, 0, 0)
    for f, p in keyposes:
        for b in used:
            pb_name = b.rstrip("@")
            pb = arm.pose.bones[pb_name]
            v = p.get(b, ND)
            if b.endswith("@"):   # location in world metres
                pb.location = loc_for(pb_name, v)
                pb.keyframe_insert("location", frame=f)
            else:
                pb.rotation_quaternion = quat_for(pb_name, *v)
                pb.keyframe_insert("rotation_quaternion", frame=f)
    ad.action = None
    tr = ad.nla_tracks.new(); tr.name = name
    st = tr.strips.new(name, 0, act)
    return act


def walk_like(L, A, K, E, bob, lean, twist, n):
    # keyframes at 0, n/4, n/2, 3n/4, n for a symmetric gait; L=leg swing, A=arm swing, K=knee flex, E=elbow
    h = n // 2
    def pose(ph):  # ph 0: left leg forward ; 1: passing (left swinging) ; 2: right leg forward ; 3: passing (right swinging)
        if ph == 0:  lu, ll, ru, rl_, bo = -L, 4, L, 6, -bob
        elif ph == 1: lu, ll, ru, rl_, bo = L * .1, 6, L * .1, K, 0
        elif ph == 2: lu, ll, ru, rl_, bo = L, 6, -L, 4, -bob
        else:        lu, ll, ru, rl_, bo = L * .1, K, L * .1, 6, 0
        sgn = 1 if ph in (0, 1) else -1
        return {"UpperLeg.L": (lu, 0, 0), "LowerLeg.L": (ll, 0, 0), "UpperLeg.R": (ru, 0, 0), "LowerLeg.R": (rl_, 0, 0),
                "UpperArm.L": (A * (1 if ph == 0 else -1 if ph == 2 else 0), 0, 0), "UpperArm.R": (A * (-1 if ph == 0 else 1 if ph == 2 else 0), 0, 0),
                "LowerArm.L": (-E, 0, 0), "LowerArm.R": (-E, 0, 0),
                "Torso": (lean, 0, twist * (1 if ph == 0 else -1 if ph == 2 else 0)), "Hips@": (0, 0, bo), "Head": (-lean * .5, 0, 0)}
    return [(int(n * i / 4), pose(i % 4)) for i in range(5)]

wk = walk_like(22, 20, 48, 18, 0.02, 3, 5, 30)
clip("Walk", 30, wk)
rn = walk_like(42, 42, 95, 80, 0.045, 12, 8, 20)
clip("Run", 20, rn)
idle = lambda a, b: {"Torso": (a, 0, 0), "Head": (-a * 1.5, b, 0), "UpperArm.L": (0, -3 * a, 0), "UpperArm.R": (0, 3 * a, 0), "LowerArm.L": (-4 - a, 0, 0), "LowerArm.R": (-4 - a, 0, 0)}
clip("Idle", 60, [(0, idle(0, 0)), (30, idle(1.8, 2.5)), (60, idle(0, 0))])
jp = {"UpperLeg.L": (-28, 0, 0), "LowerLeg.L": (55, 0, 0), "UpperLeg.R": (-14, 0, 0), "LowerLeg.R": (40, 0, 0), "UpperArm.L": (-20, -65, 0), "UpperArm.R": (-20, 65, 0),
      "LowerArm.L": (-25, 0, 0), "LowerArm.R": (-25, 0, 0), "Torso": (4, 0, 0), "Head": (-6, 0, 0), "Foot.L": (-18, 0, 0), "Foot.R": (-18, 0, 0)}
jp2 = dict(jp, **{"UpperArm.L": (-20, -75, 0), "UpperArm.R": (-20, 75, 0), "Hips@": (0, 0, 0.02)})
clip("Jump_Idle", 20, [(0, jp), (10, jp2), (20, jp)])
wv = lambda a: {"UpperArm.L": (0, -145, 0), "LowerArm.L": (0, a, 0), "Torso": (0, 0, 3), "Head": (0, -8, 0), "UpperArm.R": (0, 4, 0)}
clip("Wave", 36, [(0, wv(-22)), (9, wv(22)), (18, wv(-22)), (27, wv(22)), (36, wv(-22))])
pu = lambda r, l, t: {"UpperArm.R": (r, 0, 0), "LowerArm.R": (-8 if r < -30 else -60, 0, 0), "UpperArm.L": (l, 0, 0), "LowerArm.L": (-8 if l < -30 else -60, 0, 0),
                      "Torso": (4, 0, t), "Head": (0, 0, -t * .5)}
clip("Punch", 20, [(0, pu(-10, -10, 0)), (4, pu(-85, 10, -10)), (9, pu(-10, -10, 0)), (13, pu(10, -85, 10)), (20, pu(-10, -10, 0))])
d0 = {"Root": (0, 0, 0)}
d1 = {"Root": (-40, 0, 0), "UpperLeg.L": (-30, 0, 0), "LowerLeg.L": (40, 0, 0), "UpperLeg.R": (-20, 0, 0), "LowerLeg.R": (30, 0, 0), "UpperArm.L": (10, -50, 0), "UpperArm.R": (10, 50, 0), "Head": (-10, 0, 0)}
d2 = {"Root": (-88, 0, 0), "UpperLeg.L": (-6, 0, 0), "LowerLeg.L": (8, 0, 0), "UpperLeg.R": (-3, 0, 0), "LowerLeg.R": (6, 0, 0), "UpperArm.L": (6, -70, 0), "UpperArm.R": (6, 70, 0), "Head": (-6, 0, 0), "Root@": (0, 0.0, 0)}
clip("Death", 36, [(0, {"Root": (0, 0, 0), "Root@": (0, 0, 0)}), (14, dict(d1, **{"Root@": (0, 0, 0)})), (36, d2)])
hr = lambda a: {"Torso": (-a, 0, 0), "Head": (a * 1.4, 0, 0), "UpperArm.L": (0, -a, 0), "UpperArm.R": (0, a, 0)}
clip("HitReact", 14, [(0, hr(0)), (4, hr(14)), (14, hr(0))])
for pb in arm.pose.bones:
    pb.rotation_quaternion = (1, 0, 0, 0); pb.location = (0, 0, 0)
bpy.ops.object.mode_set(mode="OBJECT")
print("clips:", [t.name for t in arm.animation_data.nla_tracks])

# ------------------------------------------------------------------ export
raw = os.path.join(BUILD, "finn_raw.glb")
bpy.ops.object.select_all(action="DESELECT")
try:
    bpy.ops.export_scene.gltf(filepath=raw, export_format="GLB", export_apply=False, export_animations=True,
                              export_animation_mode="NLA_TRACKS", export_skins=True, export_morph=True,
                              export_yup=True, export_texcoords=True, export_normals=True,
                              export_materials="EXPORT", export_image_format="AUTO", export_cameras=False,
                              export_lights=False, export_force_sampling=True, export_def_bones=False,
                              export_morph_normal=False, export_extras=False)
except TypeError as e:
    print("export arg problem:", e)
    raise
print("wrote", raw, os.path.getsize(raw))
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(BUILD, "finn.blend"))
