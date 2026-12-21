"""Stage 1: clean the raw TRELLIS mesh, then rebuild it at the game budget.
  raw glb -> weld -> drop the broken star + floating fragment (small closed shells) -> hi.npz (bake source)
  hi -> Catmull-Clark x1 (removes the facets) -> collapse-decimate with the face / hands / joints protected -> low.blend
Run: python s1_mesh.py
"""
import bpy, bmesh, numpy as np, sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=RAW_GLB)
ob = [o for o in bpy.data.objects if o.type == "MESH"][0]
bpy.ops.object.select_all(action="DESELECT")
ob.select_set(True); bpy.context.view_layer.objects.active = ob
bpy.ops.object.parent_clear(type="CLEAR_KEEP_TRANSFORM")
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
for o in list(bpy.data.objects):
    if o is not ob: bpy.data.objects.remove(o)          # the importer's empty "world" parent
me = ob.data

# ---- clean ----
bm = bmesh.new(); bm.from_mesh(me)
n0 = len(bm.verts)
bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
bm.verts.ensure_lookup_table()
seen, comps = set(), []
for v in bm.verts:
    if v.index in seen: continue
    st, c = [v], []
    seen.add(v.index)
    while st:
        x = st.pop(); c.append(x)
        for e in x.link_edges:
            y = e.other_vert(x)
            if y.index not in seen:
                seen.add(y.index); st.append(y)
    comps.append(c)
comps.sort(key=len, reverse=True)
star_c = None
for c in comps:
    co = np.array([v.co for v in c])
    print("shell", len(c), co.min(0).round(3), co.max(0).round(3), "KEEP" if len(c) >= 400 else "DELETE")
    if 100 < len(c) < 400:
        star_c = co.mean(0)
kill = [v for c in comps if len(c) < 400 for v in c]
bmesh.ops.delete(bm, geom=kill, context="VERTS")
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
print("weld", n0, "->", len(bm.verts), "verts;", len(bm.faces), "faces; non-manifold edges:", sum(1 for e in bm.edges if not e.is_manifold))
bm.to_mesh(me); bm.free()
np.save(b("star_raw_centre.npy"), star_c)

# bake source
me.calc_loop_triangles()
V = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get("co", V); V = V.reshape(-1, 3)
T = np.empty(len(me.loop_triangles) * 3, np.int32); me.loop_triangles.foreach_get("vertices", T); T = T.reshape(-1, 3)
TL = np.empty(len(me.loop_triangles) * 3, np.int32); me.loop_triangles.foreach_get("loops", TL); TL = TL.reshape(-1, 3)
UV = np.empty(len(me.loops) * 2, np.float32); me.uv_layers[0].data.foreach_get("uv", UV); UV = UV.reshape(-1, 2)
np.savez(b("hi.npz"), V=V, T=T, UV=UV[TL])
img = bpy.data.images[0]
img.filepath_raw = b("raw_tex.png"); img.file_format = "PNG"; img.save()

# ---- smooth + reduce ----
for m in list(me.materials): pass
sub = ob.modifiers.new("sub", "SUBSURF"); sub.levels = 1; sub.subdivision_type = "CATMULL_CLARK"
bpy.ops.object.modifier_apply(modifier="sub")
me = ob.data
n = len(me.vertices)
co = np.empty(n * 3, np.float32); me.vertices.foreach_get("co", co); co = co.reshape(-1, 3)
no = np.empty(n * 3, np.float32); me.vertices.foreach_get("normal", no); no = no.reshape(-1, 3)
x, y, z = co.T
# protection weight: 1 = decimate freely, 0 = keep
face_d = np.sqrt(((x - FACE_C[0]) / FACE_R[0]) ** 2 + ((z - FACE_C[1]) / FACE_R[1]) ** 2)
face = (1 - smoothstep(0.8, 1.15, face_d)) * smoothstep(-0.02, -0.05, y) * (no[:, 1] < 0.2)
hands = smoothstep(0.165, 0.185, np.abs(x)) * smoothstep(0.02, -0.03, z)            # hands and wrists
knees = np.exp(-((z + 0.27) / 0.035) ** 2) * (np.abs(x) < 0.13)
elbow = np.exp(-((np.abs(x) - 0.155) / 0.02) ** 2) * (z > 0.0) * (z < 0.12)
# eyes and mouth need vertices for the lid / lip morphs: keep them several times denser than the rest of the face
ppx = CON_X0 + x * CON_S; ppy = CON_Y0 + (0.5 - warp_z(z)) * CON_S
feat = np.zeros(n)
for e in EYES:
    feat = np.maximum(feat, smoothstep(e["a"] + 8, e["a"] + 2, np.abs(ppx - e["cx"])) * smoothstep(145, 152, ppy) * smoothstep(194, 187, ppy))
feat = np.maximum(feat, smoothstep(MOUTH["lx"] - 9, MOUTH["lx"] - 3, ppx) * smoothstep(MOUTH["rx"] + 9, MOUTH["rx"] + 3, ppx) * smoothstep(209, 213, ppy) * smoothstep(235, 230, ppy))
feat = feat * (face > 0.5)
PROT = float(os.environ.get("PROT", 0.0022))   # the modifier is very sensitive: about 0.004 gives 2,000 face triangles
keep = np.clip(face * PROT + feat * 0.03 + (hands * 0.55 + knees * 0.3 + elbow * 0.3) * 0.004, 0, 1)
vg = ob.vertex_groups.new(name="decim")
for i in range(n):
    vg.add([i], float(1.0 - keep[i]), "REPLACE")
fg = ob.vertex_groups.new(name="face")
for i in np.where(face > 0.5)[0]:
    fg.add([int(i)], 1.0, "REPLACE")
ntri = sum(len(p.vertices) - 2 for p in me.polygons)
dec = ob.modifiers.new("dec", "DECIMATE"); dec.decimate_type = "COLLAPSE"
dec.vertex_group = "decim"; dec.vertex_group_factor = float(os.environ.get("VGF", 1.0))
dec.use_collapse_triangulate = True
STAR_TRIS = 50
CUT_RESERVE = int(os.environ.get("CUT_RESERVE", 295))     # triangles the lid / lip cuts below will add
MOUTH_STRIP = 50                                           # zero-area mouth-interior strip added in s2
dec.ratio = (TARGET_LOD0 - STAR_TRIS - CUT_RESERVE - MOUTH_STRIP - HEM_TRIS) / ntri      # HEM_TRIS: back hair hem panel added in s2
bpy.ops.object.modifier_apply(modifier="dec")
me = ob.data
bm = bmesh.new(); bm.from_mesh(me)
bmesh.ops.triangulate(bm, faces=bm.faces)
bmesh.ops.dissolve_degenerate(bm, edges=bm.edges, dist=1e-6)

# ---- cut the lid and lip lines into the face, so the morphs have real edges to fold on (no jagged lids) ----
def pxy(co):
    return CON_X0 + co.x * CON_S, CON_Y0 + (0.5 - float(warp_z(co.z))) * CON_S
def set_row(v, row):
    v.co.z = float(unwarp_z(0.5 - (row - CON_Y0) / CON_S))
def cut_curve(curve, x0, x1):
    """curve(px) -> row. Insert vertices where mesh edges cross it between columns x0..x1 (front of the face only) and join them."""
    def f(v):
        px, py = pxy(v.co)
        return py - float(curve(px)), px
    reg = lambda v: v.co.y < -0.035 and x0 - 6 < pxy(v.co)[0] < x1 + 6 and v.normal.y < 0
    on = set()
    for v in bm.verts:
        if reg(v):
            d, px = f(v)
            if abs(d) < 0.55 and x0 <= px <= x1:
                set_row(v, float(curve(px))); on.add(v)
    for e in list(bm.edges):
        a, c = e.verts
        if not (reg(a) and reg(c)) or a in on or c in on: continue
        (fa, pa), (fc, pc) = f(a), f(c)
        if fa * fc >= 0: continue
        fac = fa / (fa - fc)
        pxm = pa + (pc - pa) * fac
        if not (x0 <= pxm <= x1): continue
        ne, nv = bmesh.utils.edge_split(e, a, fac)
        set_row(nv, float(curve(pxy(nv.co)[0]))); on.add(nv)
    for face in list(bm.faces):
        if len(face.verts) <= 3: continue
        vs = [v for v in face.verts if v in on]
        if len(vs) >= 2:
            try: bmesh.utils.face_split(face, vs[0], vs[1])
            except Exception: pass
    bmesh.ops.triangulate(bm, faces=[fc for fc in bm.faces if len(fc.verts) > 3])
    return len(on)
bm.normal_update()
ncut = 0
for e in EYES:
    k = lambda px, e=e: 1 - np.clip((px - e["cx"]) / e["a"], -1, 1) ** 2
    ncut += cut_curve(lambda px, k=k: EYE_Y - EYE_UP * k(px), e["cx"] - e["a"], e["cx"] + e["a"])                 # under the lash band
    ncut += cut_curve(lambda px, k=k: EYE_Y - EYE_UP * k(px) - LASH, e["cx"] - e["a"] - 1, e["cx"] + e["a"] + 1)  # top of the lash band
    kl = lambda px, e=e: 1 - np.abs(np.clip((px - e["cx"]) / e["a"], -1, 1)) ** 3
    ncut += cut_curve(lambda px, kl=kl: EYE_Y + EYE_LOW * kl(px), e["cx"] - e["a"], e["cx"] + e["a"])             # lower lid
ncut += cut_curve(mouth_line, MOUTH["lx"] - 2, MOUTH["rx"] + 2)
print("lid / lip cut: vertices on the lines:", ncut)
bmesh.ops.dissolve_degenerate(bm, edges=bm.edges, dist=1e-6)
bm.to_mesh(me); bm.free()
for p in me.polygons: p.use_smooth = True
ob.name = "Molly_LOD0"; me.name = "Molly_LOD0"
n = len(me.vertices)
co = np.empty(n * 3, np.float32); me.vertices.foreach_get("co", co); co = co.reshape(-1, 3)
fd = np.sqrt(((co[:, 0] - FACE_C[0]) / FACE_R[0]) ** 2 + ((co[:, 2] - FACE_C[1]) / FACE_R[1]) ** 2)
inface = (fd < 1.0) & (co[:, 1] < -0.03)
nface = sum(1 for p in me.polygons if all(inface[v] for v in p.vertices))
nhead = sum(1 for p in me.polygons if all(co[v, 2] > 0.2 for v in p.vertices))
print("subdivided tris", ntri, "-> low tris", len(me.polygons), "verts", len(me.vertices), "| face-region tris", nface, "| head (z>0.2) tris", nhead)
bpy.ops.wm.save_as_mainfile(filepath=b("s1_low.blend"))
bpy.ops.export_scene.gltf(filepath=b("s1_low.glb"), export_format="GLB", export_materials="EXPORT")
