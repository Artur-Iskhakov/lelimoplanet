"""Barbara the Bee: build scene in headless Blender (bpy), rig, shape keys, clips, export raw GLB.
Run:  /tmp/claude-0/bpyenv/bin/python barbara_build.py   (writes ../build/barbara_raw.glb ; then run barbara_post.sh)
"""
import os, sys, math, json
import numpy as np
import bpy
from mathutils import Matrix, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import barbara_atlas, barbara_model as fm

BUILD = os.path.abspath(os.path.join(HERE, "..", "build"))
os.makedirs(BUILD, exist_ok=True)
barbara_atlas.write_all(BUILD)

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

img_body = load_img(os.path.join(BUILD, "barbara_atlas_1024.png"), "barbara_atlas_1024", "sRGB")
img_orm = load_img(os.path.join(BUILD, "barbara_orm_256.png"), "barbara_orm_256", "Non-Color")
img_emo = load_img(os.path.join(BUILD, "barbara_emote_512.png"), "barbara_emote_512", "sRGB")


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

m_body, nt, b = new_mat("Barbara_Body")
t1 = tex(nt, img_body); t2 = tex(nt, img_orm, (-600, -300))
sep = nt.nodes.new("ShaderNodeSeparateColor"); sep.location = (-300, -300)
nt.links.new(t1.outputs["Color"], b.inputs["Base Color"])
nt.links.new(t2.outputs["Color"], sep.inputs["Color"])
nt.links.new(sep.outputs["Green"], b.inputs["Roughness"])
nt.links.new(sep.outputs["Blue"], b.inputs["Metallic"])

m_vis, nt, b = new_mat("Barbara_Visor")
t1 = tex(nt, img_body)
nt.links.new(t1.outputs["Color"], b.inputs["Base Color"])
nt.links.new(t1.outputs["Alpha"], b.inputs["Alpha"])
b.inputs["Roughness"].default_value = 0.05
m_vis.surface_render_method = "BLENDED"

m_emo, nt, b = new_mat("Barbara_Emote")
t1 = tex(nt, img_emo)
b.inputs["Base Color"].default_value = (0, 0, 0, 1)
nt.links.new(t1.outputs["Color"], b.inputs["Emission Color"])
b.inputs["Emission Strength"].default_value = 1.0
nt.links.new(t1.outputs["Alpha"], b.inputs["Alpha"])
m_emo.surface_render_method = "BLENDED"
MATS = [m_body, m_vis, m_emo]

# ------------------------------------------------------------------ armature
root_empty = bpy.data.objects.new("BarbaraTheBee", None)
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
ob0 = make_mesh_obj("Barbara_LOD0", mb0, keys)
mb1 = fm.build(1)
ob1 = make_mesh_obj("Barbara_LOD1", mb1)
print("LOD0 tris", mb0.tris(), "verts", len(mb0.v), "| LOD1 tris", mb1.tris(), "verts", len(mb1.v))

# ------------------------------------------------------------------ animation: Quaternius UAL clips retargeted onto Barbara (see barbara_retarget.py)
import barbara_retarget as rt
SRC_GLB = os.path.join(BUILD, "astro_frog_plain.glb")   # CC0 Quaternius clips, meshopt-decoded by barbara_post.sh (animation data only is read)
src = rt.Source(SRC_GLB)
RB = {n: np.array(arm_data.bones[n].matrix_local.to_3x3()) for n in fm.BONES}
PAR = {n: fm.BONES[n][2] for n in fm.BONES}
ORDER = list(fm.CLIP_BONES)
bpy.context.view_layer.objects.active = arm
bpy.ops.object.mode_set(mode="POSE")
for pb in arm.pose.bones:
    pb.rotation_mode = "QUATERNION"
FPS = 30.0
for clipname in ("Idle", "Walk", "Run", "Jump_Idle", "Wave", "Punch", "Death", "HitReact"):
    keys = rt.retarget_clip(src, clipname, ORDER, RB, PAR, hips_height=fm.BONES["Hips"][0][2])
    act = bpy.data.actions.new(clipname)
    ad = arm.animation_data or arm.animation_data_create()
    ad.action = act
    for t, kb in keys.items():
        fr = t * FPS
        for bn, (q, loc) in kb.items():
            pb = arm.pose.bones[bn]
            pb.rotation_quaternion = tuple(float(x) for x in q)
            pb.keyframe_insert("rotation_quaternion", frame=fr)
            if loc is not None:
                pb.location = tuple(float(x) for x in loc)
                pb.keyframe_insert("location", frame=fr)
    if clipname in ("Idle", "Walk", "Run", "Jump_Idle", "Wave"):   # simple wing flutter (rigid wings on Wing.L/R), amplitude by clip
        amp, nfl = {"Idle": (0.20, 6), "Walk": (0.12, 4), "Run": (0.12, 6), "Jump_Idle": (0.35, 6), "Wave": (0.18, 6)}[clipname]
        dur = max(max(keys.keys()), 1e-3)
        for k in range(nfl + 1):
            fr = dur * FPS * k / nfl
            a_ = amp * (1 if k % 2 == 0 else -1) * (1 if k < nfl else (1 if nfl % 2 == 0 else -1))
            for wn, sg in (("Wing.L", 1), ("Wing.R", -1)):
                pb = arm.pose.bones[wn]
                pb.rotation_quaternion = (math.cos(a_ / 2), 0, 0, sg * math.sin(a_ / 2))
                pb.keyframe_insert("rotation_quaternion", frame=fr)
    ad.action = None
    tr = ad.nla_tracks.new(); tr.name = clipname
    tr.strips.new(clipname, 0, act)
for pb in arm.pose.bones:
    pb.rotation_quaternion = (1, 0, 0, 0); pb.location = (0, 0, 0)
bpy.ops.object.mode_set(mode="OBJECT")
print("clips:", [t.name for t in arm.animation_data.nla_tracks])

# ------------------------------------------------------------------ export
raw = os.path.join(BUILD, "barbara_raw.glb")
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
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(BUILD, "barbara.blend"))
