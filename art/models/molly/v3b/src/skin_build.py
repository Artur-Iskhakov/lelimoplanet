"""Stage 1: MakeHuman child -> face shaping -> split into head / hands / legs -> decimate (LOD0 / LOD1) -> build/skin_parts.npz.
Run:  /tmp/claude-0/bpyenv/bin/python src/skin_build.py     (needs build/mh_child.npz from mh_load.py)
All coordinates here are FINAL (metres-like units, Z up, face toward -Y, character left = +X, height 2.50 to the skull top).
"""
import os, sys, math
import numpy as np
import bpy, bmesh

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import mh_load as M

BUILD = os.path.join(HERE, "..", "build")
d = np.load(os.path.join(BUILD, "mh_child.npz"))
P0, P, fv = d["P0"], d["P"].copy(), d["fv"]
MH = M.MH


def conv(p):  # MakeHuman (dm, y up, +z front) -> metres, Z up, -Y front, feet at 0
    p = np.asarray(p, float)
    if p.ndim == 1:
        return np.array([p[0], -p[2], p[1] + 8.3]) / 10.0
    return np.stack([p[:, 0], -p[:, 2], p[:, 1] + 8.3], 1) / 10.0


# ---- optional head-shape targets from the same CC0 set (weights chosen by eye against the canon face)
SHAPE = {"head/head-fat-incr.target": 0.35, "head/head-round.target": 0.55}
for tn, wt in SHAPE.items():
    P += wt * M.load_target(tn)

J, _ = M.joints()


def child_pt(p):
    dist = np.linalg.norm(P0 - p, axis=1)
    return p + (P - P0)[dist < 0.6].mean(0)


V = conv(P)
EYE = conv(child_pt(J["joint-l-eye"]))          # (+x, left eye)
MOUTH = conv(child_pt(J["joint-mouth"]))
print("eye", EYE, "mouth", MOUTH)

# ---- local face shaping (canon: larger softer eyes, smaller nose, fuller cheeks)
sym = lambda c: [c * np.array([1, 1, 1]), c * np.array([-1, 1, 1])]
EYE_K = float(os.environ.get("EYE_K", "1.28"))
for c in sym(EYE):
    r = np.linalg.norm(V - c, axis=1)
    fall = np.clip(1 - r / 0.055, 0, 1) ** 1.5
    # scale in the face plane (x, z) about the eye centre, push nothing in depth
    V[:, 0] = np.where(fall > 0, c[0] + (V[:, 0] - c[0]) * (1 + (EYE_K - 1) * fall), V[:, 0])
    V[:, 2] = np.where(fall > 0, c[2] + (V[:, 2] - c[2]) * (1 + (EYE_K - 1) * fall * 0.95), V[:, 2])
# fuller cheeks: push out along -y and x a bit around the cheek centres (below and outside the eyes)
for sx in (1, -1):
    cc = np.array([sx * 0.056, EYE[1], EYE[2] - 0.050])
    r = np.linalg.norm((V - cc) * np.array([1, 0.7, 1]), axis=1)
    fall = np.clip(1 - r / 0.062, 0, 1) ** 2
    V[:, 0] += sx * 0.004 * fall
    V[:, 1] -= 0.011 * fall
# smaller nose: pull the nose volume back towards the face plane
nose_c = np.array([0, EYE[1] - 0.02, EYE[2] - 0.045])
r = np.linalg.norm((V - nose_c) * np.array([1.0, 0.5, 1.0]), axis=1)
fall = np.clip(1 - r / 0.045, 0, 1) ** 1.2
face_plane = EYE[1] + 0.012
V[:, 1] = np.where(fall > 0, V[:, 1] + (face_plane - V[:, 1]) * 0.0 + 0.0, V[:, 1])
nose_scale = 0.62
V[:, 1] = np.where(fall > 0, V[:, 1] + (nose_scale - 1) * (V[:, 1] - (EYE[1] + 0.004)) * fall * (V[:, 1] < EYE[1] + 0.004), V[:, 1])

# ---- head enlarge (canon head about 1/5.5 of height) about the neck, then global scale
NECK_Z = 1.02
neck_y = float(V[(np.abs(V[:, 2] - NECK_Z) < 0.01) & (np.abs(V[:, 0]) < 0.06), 1].mean())
HS = float(os.environ.get("HS", "1.2"))
t = np.clip((V[:, 2] - 0.99) / 0.07, 0, 1); t = t * t * (3 - 2 * t)
k = 1 + (HS - 1) * t
V[:, 1] = neck_y + (V[:, 1] - neck_y) * k
V[:, 2] = NECK_Z + (V[:, 2] - NECK_Z) * k
V[:, 0] = V[:, 0] * k
top = V[:, 2].max()
S = 2.50 / top
V *= S
print("S", S, "neck_y", neck_y)


def tf_pt(p):
    p = np.asarray(p, float).copy()
    t_ = np.clip((p[2] - 0.99) / 0.07, 0, 1); t_ = t_ * t_ * (3 - 2 * t_)
    k_ = 1 + (HS - 1) * t_
    p[1] = neck_y + (p[1] - neck_y) * k_
    p[2] = NECK_Z + (p[2] - NECK_Z) * k_
    p[0] *= k_
    return p * S


EYE_F, MOUTH_F = tf_pt(EYE), tf_pt(MOUTH)
# rounder, shorter lower face (canon: eyes to chin about 7 % shorter): compress z below the eye line, fading out into the neck
zc = float(EYE_F[2])
dz = zc - V[:, 2]
sm = lambda t: np.clip(t, 0, 1) ** 2 * (3 - 2 * np.clip(t, 0, 1))
fcomp = 1 - 0.075 * sm(dz / 0.05) * (1 - sm((dz - 0.17) / 0.12))
V[:, 2] = np.where(dz > 0, zc - dz * fcomp, V[:, 2])

# ---- region masks (in pre-scale metres: use V/S un-scaled? simpler: thresholds scaled by S)
Z = V[:, 2]
head_m = (Z > NECK_Z * S) & ((Z > 2.07) | (np.abs(V[:, 0]) < 0.115))   # no shoulder tops: the coat covers them
# arm axis (pre-scale): hand starts at the wrist
Dh = np.array([0.55, 0.0, -0.83]); Dh /= np.linalg.norm(Dh)
Wr = np.array([0.316, 0.0, 0.74]) * S
hand_m = {}
for sx in (1, -1):
    W = Wr * np.array([sx, 1, 1]); D = Dh * np.array([sx, 1, 1])
    hand_m[sx] = (((V - W) @ D) > -0.02 * S) & (V[:, 0] * sx > 0.22 * S) & (Z < 0.80 * S)
leg_m = (Z < 0.62 * S) & (Z > 0.115 * S) & (np.abs(V[:, 0]) < 0.21 * S) & ~hand_m[1] & ~hand_m[-1]
print("masks", head_m.sum(), hand_m[1].sum(), hand_m[-1].sum(), leg_m.sum())

# vertex weight for decimation: keep the front face dense; skull behind the ears and neck coarse
def face_weight(V):
    w = np.zeros(len(V))
    c = np.array([0, EYE_F[1], EYE_F[2] - 0.12])
    fr = (V[:, 1] < EYE_F[1] + 0.05)                      # front half
    inside = (V[:, 2] > (NECK_Z + 0.015) * S) & (V[:, 2] < 2.5 * S / S * 0.98)
    ear = (np.abs(V[:, 0]) > 0.19) & (V[:, 1] > EYE_F[1] - 0.02)
    w[fr] = 1.0
    w[fr & (V[:, 2] > EYE_F[2] + 0.17)] = 0.35               # forehead / hairline
    w[V[:, 1] > EYE_F[1] + 0.12] = 0.0
    return w


def decimate(Vp, tri, ratio):
    me = bpy.data.meshes.new("part")
    me.from_pydata(np.asarray(Vp).tolist(), [], np.asarray(tri).tolist()); me.update()
    ob = bpy.data.objects.new("part", me); bpy.context.scene.collection.objects.link(ob)
    md = ob.modifiers.new("dec", "DECIMATE")
    md.decimate_type = "COLLAPSE"; md.ratio = ratio
    md.use_collapse_triangulate = True
    md.use_symmetry = True; md.symmetry_axis = "X"
    dg = bpy.context.evaluated_depsgraph_get()
    m2 = ob.evaluated_get(dg).to_mesh()
    Vo = np.array([v.co[:] for v in m2.vertices])
    Fo = np.array([[v for v in p.vertices] for p in m2.polygons])
    ob.evaluated_get(dg).to_mesh_clear()
    bpy.data.objects.remove(ob); bpy.data.meshes.remove(me)
    return Vo, Fo


def part_tris(Vp, mask):
    idx = np.where(mask)[0]
    remap = -np.ones(len(Vp), int); remap[idx] = np.arange(len(idx))
    tri = []
    for f in fv:
        if all(mask[i] for i in f):
            tri += [[remap[f[0]], remap[f[1]], remap[f[2]]], [remap[f[0]], remap[f[2]], remap[f[3]]]]
    return Vp[idx], np.array(tri)


bpy.ops.wm.read_factory_settings(use_empty=True)
out = {"S": S, "EYE": EYE_F, "MOUTH": MOUTH_F, "neck_y": neck_y}
TARGET = {"head": (2600, 800), "handL": (350, 150), "handR": (350, 150), "legs": (560, 220)}
for name, mask in (("head", head_m), ("handL", hand_m[1]), ("handR", hand_m[-1]), ("legs", leg_m)):
    Vp, tri = part_tris(V, mask)
    V0, F0 = decimate(Vp, tri, TARGET[name][0] / len(tri))
    V1, F1 = decimate(V0, F0, TARGET[name][1] / len(F0))
    print(name, len(tri), "->", len(F0), "->", len(F1))
    out[f"lod0_{name}_V"], out[f"lod0_{name}_F"] = V0, F0
    out[f"lod1_{name}_V"], out[f"lod1_{name}_F"] = V1, F1
np.savez(os.path.join(BUILD, "skin_parts.npz"), **out)
