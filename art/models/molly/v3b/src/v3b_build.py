"""Molly: build scene in headless Blender (bpy), rig, shape keys, clips, export raw GLB.
Run:  /tmp/claude-0/bpyenv/bin/python molly_build.py   (writes ../build/molly_raw.glb ; then molly_post.sh does the rest)
"""
import os, sys
import numpy as np
import bpy
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import v3b_atlas as molly_atlas, v3b_model as fm

BUILD = os.path.abspath(os.path.join(HERE, "..", "build"))
os.makedirs(BUILD, exist_ok=True)
molly_atlas.write_all(fm.LM, BUILD)

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.fps = 30


def load_img(path, name, cs):
    img = bpy.data.images.load(path)
    img.name = name
    img.colorspace_settings.name = cs
    img.alpha_mode = "STRAIGHT"
    return img


img_body = load_img(os.path.join(BUILD, "molly_atlas_1024.png"), "molly_atlas_1024", "sRGB")
img_orm = load_img(os.path.join(BUILD, "molly_orm_256.png"), "molly_orm_256", "Non-Color")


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
    n.image = img; n.interpolation = "Linear"; n.extension = "EXTEND"; n.location = loc
    return n


m_body, nt, b = new_mat("Molly_Body")
t1 = tex(nt, img_body); t2 = tex(nt, img_orm, (-600, -300))
sep = nt.nodes.new("ShaderNodeSeparateColor")
nt.links.new(t1.outputs["Color"], b.inputs["Base Color"])
nt.links.new(t2.outputs["Color"], sep.inputs["Color"])
nt.links.new(sep.outputs["Green"], b.inputs["Roughness"])
nt.links.new(sep.outputs["Blue"], b.inputs["Metallic"])

m_gl, nt, b = new_mat("Molly_Glass")      # goggles: frame cells opaque, lens cell 15 % alpha
t1 = tex(nt, img_body)
nt.links.new(t1.outputs["Color"], b.inputs["Base Color"])
nt.links.new(t1.outputs["Alpha"], b.inputs["Alpha"])
b.inputs["Roughness"].default_value = 0.08
m_gl.surface_render_method = "BLENDED"

m_glow, nt, b = new_mat("Molly_Glow")     # star badge: emissive
t1 = tex(nt, img_body)
nt.links.new(t1.outputs["Color"], b.inputs["Base Color"])
nt.links.new(t1.outputs["Color"], b.inputs["Emission Color"])
b.inputs["Emission Strength"].default_value = 1.0
MATS = [m_body, m_gl, m_glow]

root_empty = bpy.data.objects.new("MollyScientist", None)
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


def make_mesh_obj(name, mb, mats, shape_keys=None):
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in mb.v], [], [tuple(f) for f in mb.f])
    me.update()
    for m in mats:
        me.materials.append(m)
    me.polygons.foreach_set("material_index", np.array([mats.index(MATS[k]) for k in mb.fm], np.int32))
    me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))
    uvl = me.uv_layers.new(name="UVMap")
    vi = np.empty(len(me.loops), np.int32)
    me.loops.foreach_get("vertex_index", vi)
    uvl.data.foreach_set("uv", np.array(mb.uv, np.float32)[vi].ravel())
    ob = bpy.data.objects.new(name, me)
    scene.collection.objects.link(ob)
    ob.parent = arm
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


mb0, gb0 = fm.build(0)
keys = [(n, fm.build(0, fm.POSES[n])[0]) for n in fm.EMOTION_ORDER + ["blink", "mouth_open"]]
make_mesh_obj("Molly_LOD0", mb0, [m_body, m_glow], keys)
mb1, gb1 = fm.build(1)
make_mesh_obj("Molly_LOD1", mb1, [m_body, m_glow])
make_mesh_obj("Molly_Goggles", gb0, [m_gl])
print("LOD0 tris", mb0.tris(), "goggles", gb0.tris(), "| LOD1 tris", mb1.tris())

import molly_retarget as rt
src = rt.Source(os.path.join(BUILD, "astro_frog_plain.glb"))
RB = {n: np.array(arm_data.bones[n].matrix_local.to_3x3()) for n in fm.BONES}
PAR = {n: fm.BONES[n][2] for n in fm.BONES}
ORDER = list(fm.BONES.keys())
bpy.context.view_layer.objects.active = arm
bpy.ops.object.mode_set(mode="POSE")
for pb in arm.pose.bones:
    pb.rotation_mode = "QUATERNION"
FPS = 30.0
for clipname in ("Idle", "Walk", "Run", "Jump_Idle", "Wave", "Punch", "Death", "HitReact"):
    kk = rt.retarget_clip(src, clipname, ORDER, RB, PAR, hips_height=fm.BONES["Hips"][0][2])
    act = bpy.data.actions.new(clipname)
    ad = arm.animation_data or arm.animation_data_create()
    ad.action = act
    for t, kb in kk.items():
        for bn, (q, loc) in kb.items():
            pb = arm.pose.bones[bn]
            pb.rotation_quaternion = tuple(float(x) for x in q)
            pb.keyframe_insert("rotation_quaternion", frame=t * FPS)
            if loc is not None:
                pb.location = tuple(float(x) for x in loc)
                pb.keyframe_insert("location", frame=t * FPS)
    ad.action = None
    tr = ad.nla_tracks.new(); tr.name = clipname
    tr.strips.new(clipname, 0, act)
for pb in arm.pose.bones:
    pb.rotation_quaternion = (1, 0, 0, 0); pb.location = (0, 0, 0)
bpy.ops.object.mode_set(mode="OBJECT")
print("clips:", [t.name for t in arm.animation_data.nla_tracks])

raw = os.path.join(BUILD, "molly_raw.glb")
bpy.ops.object.select_all(action="DESELECT")
bpy.ops.export_scene.gltf(filepath=raw, export_format="GLB", export_apply=False, export_animations=True,
                          export_animation_mode="NLA_TRACKS", export_skins=True, export_morph=True,
                          export_yup=True, export_texcoords=True, export_normals=True,
                          export_materials="EXPORT", export_image_format="AUTO", export_cameras=False,
                          export_lights=False, export_force_sampling=True, export_def_bones=False,
                          export_morph_normal=False, export_extras=False)
print("wrote", raw, os.path.getsize(raw))
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(BUILD, "molly.blend"))
