"""Stage 4: final geometry, rig, weights, LOD1, face morphs, clips, raw GLB.
  s2_uv.blend + atlas_outfit.png -> head-height fix + game scale -> armature (v2's 20 bones) -> automatic (bone heat) weights, then rule-based
  fixes (head, hair, coat hem / skirt to the legs, star) -> LOD1 by decimation -> morph targets -> 8 retargeted Quaternius clips -> raw.glb
Run: python s4_rig.py
"""
import bpy, bmesh, numpy as np, sys, os, math
from mathutils import Vector
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
from paintlib import classify, sample, SKIN, HAIR, NAVY, WHITE, DARK, OTHER
import morphs
from PIL import Image

bpy.ops.wm.open_mainfile(filepath=b("s2_uv.blend"))
scene = bpy.context.scene
scene.render.fps = 30
ob = bpy.data.objects["Molly_LOD0"]
me = ob.data
n = len(me.vertices)
flags = {}
for nm in ("mouth_up", "mouth_lo"):
    gi = ob.vertex_groups[nm].index
    flags[nm] = np.array([any(g_.group == gi for g_ in v.groups) for v in me.vertices])
for vg in list(ob.vertex_groups): ob.vertex_groups.remove(vg)
# the mouth strip was a third material only as a tag for the paint stage: it is part of the body material
for p in me.polygons:
    if p.material_index == 2: p.material_index = 0
me.materials.pop(index=2)
bpy.data.materials.remove(bpy.data.materials["Molly_MouthTmp"])
raw = np.empty(n * 3, np.float32); me.vertices.foreach_get("co", raw); raw = raw.reshape(-1, 3).astype(np.float64)
rw = warp(raw)                      # raw units, head fixed: all rules below are written in these units
G = to_game(raw)
me.vertices.foreach_set("co", G.astype(np.float32).ravel()); me.update()

# ---------- materials ----------
img = bpy.data.images.load(b("atlas_outfit.png")); img.name = "molly_v3_atlas_1024"
img.pack()
for m in bpy.data.materials:
    nt = m.node_tree; bs = [x for x in nt.nodes if x.type == "BSDF_PRINCIPLED"][0]
    t = nt.nodes.new("ShaderNodeTexImage"); t.image = img
    nt.links.new(t.outputs["Color"], bs.inputs["Base Color"])
    bs.inputs["Roughness"].default_value = 0.78; bs.inputs["Metallic"].default_value = 0.0
    if m.name == "Molly_Glow":
        nt.links.new(t.outputs["Color"], bs.inputs["Emission Color"]); bs.inputs["Emission Strength"].default_value = 1.0
        bs.inputs["Roughness"].default_value = 0.5

# ---------- armature ----------
root_empty = bpy.data.objects.new("MollyScientist", None); scene.collection.objects.link(root_empty)
arm_data = bpy.data.armatures.new("CharacterArmature")
arm = bpy.data.objects.new("CharacterArmature", arm_data); scene.collection.objects.link(arm)
arm.parent = root_empty
gp = lambda p: Vector(((np.array(p, float) - [0, 0, RAW_ZMIN]) * GAME_K).tolist())
bpy.context.view_layer.objects.active = arm
bpy.ops.object.mode_set(mode="EDIT")
ebs = {}
for name, (h, t, par) in BONES_RAW.items():
    eb = arm_data.edit_bones.new(name); eb.head, eb.tail = gp(h), gp(t); eb.roll = 0.0; ebs[name] = eb
for name, (h, t, par) in BONES_RAW.items():
    if par: ebs[name].parent = ebs[par]
bpy.ops.object.mode_set(mode="OBJECT")
BN = list(BONES_RAW)
bi = {b_: i for i, b_ in enumerate(BN)}

# ---------- automatic weights ----------
bpy.ops.object.select_all(action="DESELECT")
ob.select_set(True); arm.select_set(True); bpy.context.view_layer.objects.active = arm
bpy.ops.object.parent_set(type="ARMATURE_AUTO")
Wm = np.zeros((n, len(BN)))
gname = {g.index: g.name for g in ob.vertex_groups}
for v in me.vertices:
    for g in v.groups:
        if gname[g.group] in bi: Wm[v.index, bi[gname[g.group]]] = g.weight
unw = int((Wm.sum(1) < 1e-6).sum())
print("bone heat: vertices without weights:", unw, "of", n)

# ---------- per-vertex facts ----------
# colour tests read atlas.png (before s3b repaints the clothes), so the weights do not depend on the outfit
atlas = np.asarray(Image.open(b("atlas.png")).convert("RGB")).astype(np.float32) / 255.0
uvv = np.zeros((n, 2)); vmat = np.zeros(n, int)
uvl = me.uv_layers[0].data
for p in me.polygons:
    for li in p.loop_indices:
        vi = me.loops[li].vertex_index; uvv[vi] = uvl[li].uv; vmat[vi] = p.material_index
vcls = classify(sample(atlas, uvv[:, 0] * ATLAS, (1 - uvv[:, 1]) * ATLAS))
x, y, z = rw.T
nbr = [[] for _ in range(n)]
for e in me.edges:
    a, c = e.vertices; nbr[a].append(c); nbr[c].append(a)
def vsmooth(f, it=1):
    f = np.asarray(f, float)
    for _ in range(it):
        f = np.array([(f[i] + sum(f[j] for j in nbr[i])) / (1 + len(nbr[i])) for i in range(n)])
    return f
star = vmat == 1
warm = (vcls == HAIR) | (vcls == SKIN)
# hair below the chin: blonde/skin-coloured, not the neck column, not the arms / hands; back hair or the two braids on the chest
neck_col = (np.abs(x) < 0.045) & (y > -0.06) & (y < 0.035)
hair_lo = warm & (z > 0.03) & (z < 0.262) & (np.abs(x) < 0.17) & ~neck_col & ((y > 0.045) | ((np.abs(x) > 0.035) & (np.abs(x) < 0.125) & (z > 0.10)))
hair_lo = vsmooth(hair_lo, 2) > 0.5
print("hair vertices below the chin:", int(hair_lo.sum()))

def setw(mask, d):
    Wm[mask] = 0
    for k, v in d.items(): Wm[mask, bi[k]] = v[mask] if hasattr(v, "__len__") else v

# fill unweighted from neighbours (if any)
for _ in range(20):
    bad = np.where(Wm.sum(1) < 1e-6)[0]
    if not len(bad): break
    for i in bad:
        if nbr[i]: Wm[i] = np.mean([Wm[j] for j in nbr[i]], axis=0)
Wm /= np.maximum(Wm.sum(1, keepdims=True), 1e-9)

# (1) head: everything above the chin line is rigid on Head; soft hand-over just below (jaw / neck skin)
Z_CHIN = 0.262
th = smoothstep(Z_CHIN - 0.022, Z_CHIN, z)[:, None]
H1 = np.zeros_like(Wm); H1[:, bi["Head"]] = 1
Wm = Wm * (1 - th) + H1 * th
# (2) hair below the chin hangs on Head -> Neck -> Torso by height, so it never tears off the head and never dives into the back
a_head = smoothstep(0.205, 0.262, z); a_torso = 1 - smoothstep(0.13, 0.215, z); a_neck = np.clip(1 - a_head - a_torso, 0, 1)
setw(hair_lo, {"Head": a_head, "Neck": a_neck, "Torso": a_torso})
# (3) spine, coat and skirt: weights by height (as v2's w_torso), arms and legs keep the bone-heat result.
#     The trunk is what is not a limb: inside |x| < trunk half-width, between hem and collar, not hair.
limb_w = Wm[:, [bi[k] for k in BN if k.split(".")[0] in ("UpperArm", "LowerArm", "Hand", "LowerLeg", "Foot")]].sum(1)
Z_HEM, Z_HIP = -0.215, -0.105
leg_skin = (vcls == SKIN) & (z < Z_HIP + 0.02)
trunk = (~hair_lo) & (~star) & (z < 0.215) & (z > Z_HEM - 0.01) & (np.abs(x) < 0.135) & ~leg_skin
trunk &= ~((np.abs(x) > 0.095) & (limb_w > 0.5) & (z < 0.13))         # the sleeves hang beside the coat
def spine(zz):
    w = np.zeros((len(zz), len(BN)))
    t1 = smoothstep(-0.105, -0.045, zz); t2 = smoothstep(-0.015, 0.060, zz); t3 = smoothstep(0.185, 0.225, zz)
    w[:, bi["Hips"]] = 1 - t1; w[:, bi["Abdomen"]] = t1 * (1 - t2); w[:, bi["Torso"]] = t2 * (1 - t3); w[:, bi["Neck"]] = t3
    return w
Ws = spine(z)
# coat hem + skirt follow the leg of their own side (up to 55 %, smooth across x), like v2 did, so the hem opens with the stride
tleg = 0.55 * smoothstep(Z_HIP, Z_HEM + 0.02, z)
sl = smoothstep(-0.035, 0.035, x)
Ws[:, bi["UpperLeg.L"]] = tleg * sl; Ws[:, bi["UpperLeg.R"]] = tleg * (1 - sl)
Ws[:, bi["Hips"]] *= (1 - tleg); Ws[:, bi["Abdomen"]] *= (1 - tleg)
Ws /= Ws.sum(1, keepdims=True)
# shoulders: keep the bone-heat arm share near the shoulder so sleeves blend into the coat
arm_share = Wm[:, [bi[k] for k in BN if k.split(".")[0] in ("Shoulder", "UpperArm", "LowerArm")]].sum(1)
arm_share = np.clip(arm_share, 0, 1) * smoothstep(0.045, 0.085, np.abs(x)) * smoothstep(0.02, 0.10, z)
tk = trunk.astype(float) * (1 - arm_share)
tk = vsmooth(tk, 1)[:, None] * trunk[:, None]
Wm = Wm * (1 - tk) + Ws * tk
# (4) legs under the coat: no arm / spine noise
legs = leg_skin & (z < Z_HIP)
for k in BN:
    if k.split(".")[0] in ("UpperArm", "LowerArm", "Hand", "Shoulder", "Torso", "Neck", "Head"): Wm[legs, bi[k]] = 0
# smooth once over the mesh (not across the rigid head), renormalise
Wm /= np.maximum(Wm.sum(1, keepdims=True), 1e-9)
Wsm = Wm.copy()
for _ in range(2):
    Wsm = np.array([(Wsm[i] * 2 + sum(Wsm[j] for j in nbr[i])) / (2 + len(nbr[i])) for i in range(n)])
keep = (z > Z_CHIN) | star
Wm = np.where(keep[:, None], Wm, Wsm)
# (5) star badge: rigid with the lapel under it
sidx = np.where(star)[0]
body_idx = np.where(~star)[0]
sc = rw[sidx].mean(0)
near = body_idx[np.argsort(np.linalg.norm(rw[body_idx] - sc, axis=1))[:6]]
Wm[sidx] = Wm[near].mean(0)

def finish(Wx):
    """max 4 influences, normalised"""
    Wx = Wx.copy()
    idx = np.argsort(-Wx, axis=1)[:, 4:]
    np.put_along_axis(Wx, idx, 0, axis=1)
    Wx[Wx < 0.01] = 0
    return Wx / np.maximum(Wx.sum(1, keepdims=True), 1e-9)
Wm = finish(Wm)

def write_weights(o, Wx):
    for vg in list(o.vertex_groups): o.vertex_groups.remove(vg)
    for k in BN:
        vg = o.vertex_groups.new(name=k); col = Wx[:, bi[k]]
        for i in np.where(col > 0)[0]: vg.add([int(i)], float(col[i]), "REPLACE")
write_weights(ob, Wm)
for p in me.polygons: p.use_smooth = True

# ---------- LOD1 ----------
bpy.ops.object.select_all(action="DESELECT")
ob.select_set(True); bpy.context.view_layer.objects.active = ob
bpy.ops.object.duplicate()
lod1 = bpy.context.active_object; lod1.name = "Molly_LOD1"; lod1.data.name = "Molly_LOD1"
fd = np.sqrt(((x - FACE_C[0]) / FACE_R[0]) ** 2 + ((z - 0.325) / 0.105) ** 2)
prot = (fd < 1.0) & (y < -0.03)
dg = lod1.vertex_groups.new(name="_decim")
for i in range(n):
    dg.add([i], 0.0 if star[i] else (0.9985 if prot[i] else 1.0), "REPLACE")
dec = lod1.modifiers.new("dec", "DECIMATE"); dec.decimate_type = "COLLAPSE"; dec.vertex_group = "_decim"; dec.vertex_group_factor = 1.0
dec.use_collapse_triangulate = True; dec.ratio = TARGET_LOD1 / len(me.polygons)
mods = [m_.name for m_ in lod1.modifiers]
lod1.modifiers.move(mods.index("dec"), 0)
bpy.ops.object.modifier_apply(modifier="dec")
lod1.vertex_groups.remove(lod1.vertex_groups["_decim"])
m1 = lod1.data
bm = bmesh.new(); bm.from_mesh(m1); bmesh.ops.triangulate(bm, faces=bm.faces); bm.to_mesh(m1); bm.free()
n1 = len(m1.vertices)
W1 = np.zeros((n1, len(BN)))
g1 = {g.index: g.name for g in lod1.vertex_groups}
for v in m1.vertices:
    for g in v.groups:
        if g1[g.group] in bi: W1[v.index, bi[g1[g.group]]] = g.weight
write_weights(lod1, finish(W1))
print("LOD0 tris", len(me.polygons), "verts", n, "| LOD1 tris", len(m1.polygons), "verts", n1)

# ---------- face morph targets (LOD0 only) ----------
names = morphs.add_shape_keys(ob, raw, flags)
print("morph targets:", names)

# ---------- clips: Quaternius (CC0) retargeted as in v2 ----------
import retarget as rt
src = rt.Source(b("astro_frog_plain.glb"))
RB = {k: np.array(arm_data.bones[k].matrix_local.to_3x3()) for k in BN}
PAR = {k: BONES_RAW[k][2] for k in BN}
bpy.context.view_layer.objects.active = arm
bpy.ops.object.mode_set(mode="POSE")
for pb in arm.pose.bones: pb.rotation_mode = "QUATERNION"
FPS = 30.0
hips_h = float(gp(BONES_RAW["Hips"][0])[2])
for clip in CLIPS:
    kk = rt.retarget_clip(src, clip, BN, RB, PAR, hips_height=hips_h)
    act = bpy.data.actions.new(clip)
    ad = arm.animation_data or arm.animation_data_create()
    ad.action = act
    for t, kb in kk.items():
        for bn, (q, loc) in kb.items():
            pb = arm.pose.bones[bn]
            pb.rotation_quaternion = tuple(float(v) for v in q); pb.keyframe_insert("rotation_quaternion", frame=t * FPS)
            if loc is not None:
                pb.location = tuple(float(v) for v in loc); pb.keyframe_insert("location", frame=t * FPS)
    ad.action = None
    tr = ad.nla_tracks.new(); tr.name = clip; tr.strips.new(clip, 0, act)
for pb in arm.pose.bones:
    pb.rotation_quaternion = (1, 0, 0, 0); pb.location = (0, 0, 0)
bpy.ops.object.mode_set(mode="OBJECT")
print("clips:", [t.name for t in arm.animation_data.nla_tracks])

bpy.ops.object.select_all(action="DESELECT")
bpy.ops.export_scene.gltf(filepath=b("raw.glb"), export_format="GLB", export_apply=False, export_animations=True,
                          export_animation_mode="NLA_TRACKS", export_skins=True, export_morph=True, export_yup=True,
                          export_texcoords=True, export_normals=True, export_materials="EXPORT", export_image_format="AUTO",
                          export_cameras=False, export_lights=False, export_force_sampling=True, export_def_bones=False,
                          export_morph_normal=False, export_extras=False)      # morph normals off: the closed-eye triangles have zero area and gave spiky shading
bpy.ops.wm.save_as_mainfile(filepath=b("s4_rig.blend"))
print("wrote", b("raw.glb"), os.path.getsize(b("raw.glb")))
