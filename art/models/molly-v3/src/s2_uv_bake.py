"""Stage 2: star badge mesh, new UV atlas, texture transfer from the raw TRELLIS mesh.
  s1_low.blend -> + star (second material) -> face chart (front projection, x2.2 texel density) + angle-based unwrap of the rest
  -> own UV-space projection bake (each texel: point on the low mesh -> nearest / ray hit on the raw mesh -> raw texture)
  -> s2_uv.blend, bake.png, maps.npz (per-texel triangle, position, normal: used by the paint stage)
Run: python s2_uv_bake.py
"""
import bpy, bmesh, numpy as np, sys, os, math
from mathutils import Vector
from mathutils.bvhtree import BVHTree
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
from PIL import Image

bpy.ops.wm.open_mainfile(filepath=b("s1_low.blend"))
ob = bpy.data.objects["Molly_LOD0"]
me = ob.data
hi = np.load(b("hi.npz"))
HV, HT, HUV = hi["V"], hi["T"], hi["UV"]
bvh_hi = BVHTree.FromPolygons([tuple(v) for v in HV], [tuple(t) for t in HT])

# ---------------- materials ----------------
for m in list(bpy.data.materials): bpy.data.materials.remove(m)
me.materials.clear()
def mk(name):
    m = bpy.data.materials.new(name); m.use_nodes = True; m.use_backface_culling = True
    return m
m_body, m_glow, m_mouth = mk("Molly_Body"), mk("Molly_Glow"), mk("Molly_MouthTmp")   # the third slot only tags the mouth strip until s4
me.materials.append(m_body); me.materials.append(m_glow); me.materials.append(m_mouth)

# ---------------- star badge (own geometry) ----------------
# concept: the star sits on the lapel on the VIEWER'S LEFT (her right, -X); centre from the concept pixel (446, 356)
SX, SZ, SR = STAR_XZ[0], STAR_XZ[1], STAR_R
hit = bvh_hi.ray_cast(Vector((SX, -1.0, SZ)), Vector((0, 1, 0)))
c0 = np.array(hit[0]); n0 = np.array(hit[1]); n0 = n0 / np.linalg.norm(n0)
nrm = n0 * 0.5 + np.array([0, -1, 0]) * 0.5; nrm /= np.linalg.norm(nrm)     # face mostly forward, a little along the lapel
up = np.array([0, 0, 1.0]); up = up - nrm * (up @ nrm); up /= np.linalg.norm(up)
right = np.cross(up, nrm)     # viewer's right when looking at the star from the front
print("star centre", c0.round(4), "normal", nrm.round(3))
outline = []
for k in range(5):
    a = math.radians(90 + 72 * k); ai = a + math.radians(36)
    outline.append((math.cos(a), math.sin(a)))
    outline.append((math.cos(ai) * 0.52, math.sin(ai) * 0.52))
P = lambda u, v, h: c0 + (right * u + up * v) * SR + nrm * h * SR
# centre (raised) -> bevel ring -> rim -> wall sunk into the coat: 10 + 20 + 20 = 50 triangles
sv = [P(0, 0, 0.45)] + [P(u * 0.80, v * 0.80, 0.30) for u, v in outline] + [P(u, v, 0.12) for u, v in outline] + [P(u, v, -0.30) for u, v in outline]
NO = len(outline)
sf = []
for i in range(NO):
    j = (i + 1) % NO
    sf.append((0, 1 + i, 1 + j))
    for r0 in (1, 1 + NO):
        sf.append((r0 + i, r0 + NO + i, r0 + NO + j)); sf.append((r0 + i, r0 + NO + j, r0 + j))
bm = bmesh.new(); bm.from_mesh(me)
nbody = len(bm.faces)
bvs = [bm.verts.new(tuple(p)) for p in sv]
star_faces = []
for f in sf:
    fc = bm.faces.new([bvs[i] for i in f]); fc.material_index = 1; fc.smooth = True; star_faces.append(fc)
bmesh.ops.recalc_face_normals(bm, faces=star_faces)
# make sure the star faces outward (front normal has -Y component)
if star_faces[0].normal.dot(Vector(tuple(nrm))) < 0:
    bmesh.ops.reverse_faces(bm, faces=star_faces)
bm.to_mesh(me); bm.free()
print("star tris", len(sf))

# ---------- back hair hem: tuck the jagged TRELLIS tips away and add a smooth sheet with a rounded hem ----------
def raw_colour(p):
    loc, _, idx, _ = bvh_hi.find_nearest(Vector(tuple(p)))
    a, b_, c = HV[HT[idx]]
    v0, v1, v2 = b_ - a, c - a, np.array(loc) - a
    d00, d01, d11, d20, d21 = v0 @ v0, v0 @ v1, v1 @ v1, v2 @ v0, v2 @ v1
    den = d00 * d11 - d01 * d01 + 1e-20
    bv = (d11 * d20 - d01 * d21) / den; bw = (d00 * d21 - d01 * d20) / den
    uv = HUV[idx][0] * (1 - bv - bw) + HUV[idx][1] * bv + HUV[idx][2] * bw
    return RAWTEX[int(np.clip((1 - uv[1]) * RAWTEX.shape[0], 0, RAWTEX.shape[0] - 1)), int(np.clip(uv[0] * RAWTEX.shape[1], 0, RAWTEX.shape[1] - 1))]
from paintlib import classify, HAIR, SKIN
RAWTEX = np.asarray(Image.open(b("raw_tex.png")).convert("RGB")).astype(np.float32) / 255.0
bm = bmesh.new(); bm.from_mesh(me)
ntuck = 0
for v in bm.verts:
    x_, y_, z_ = v.co
    if y_ < 0.0 or z_ > 0.21 or z_ < -0.05: continue
    if abs(x_) > HEM_XW + 0.02: continue                  # arms and hands are never touched
    inpanel = abs(x_) < HEM_XW
    behind = y_ > 0.078                                   # behind the coat's back surface: certainly hair
    if not behind:
        if abs(x_) < 0.095: continue                      # the coat back itself
        if classify(raw_colour(v.co)[None, :], 0.104)[0] != HAIR: continue    # sleeves stay; blonde locks lying on them go
        if y_ < 0.025: continue
    zh = float(hem_z(x_)) + 0.012
    if z_ < zh:
        v.co.z = zh + (z_ - zh) * 0.08; ntuck += 1         # lift the tip above the hem line (flattened)
    if inpanel and v.co.z < 0.150:
        lim = float(hem_y(x_, max(v.co.z, HEM_Z0))) - 0.007
        if v.co.y > lim: v.co.y = max(lim, float(coat_back_y(x_)) + 0.002)
    elif not inpanel and v.co.z < 0.13 and behind is False:
        v.co.y = min(v.co.y, 0.050)
NXH, NZH = 10, 7
bm.verts.ensure_lookup_table(); bm.faces.ensure_lookup_table()
bvh_tip = BVHTree.FromBMesh(bm)
def hair_surface_y(x_, z_):
    hit = bvh_tip.ray_cast(Vector((x_, 0.4, z_)), Vector((0, -1, 0)))
    return hit[0].y if hit[0] is not None else None
pv = []
for i in range(NXH + 1):
    x_ = -HEM_XW + 2 * HEM_XW * i / NXH
    zb = float(hem_z(x_))
    col = []
    for j in range(NZH + 1):
        t = j / NZH                                       # 0 top .. 1 hem
        z_ = HEM_TOP + (zb - HEM_TOP) * (1 - (1 - t) ** 1.25)
        off = -0.005 + 0.009 * min(1.0, t / 0.35)          # starts inside the hair, then just outside it
        y_ = float(hem_y(x_, z_)) + off
        hs = hair_surface_y(x_, z_)
        if hs is not None and abs(hs - float(hem_y(x_, z_))) < 0.02:      # upper rows lie on the real hair, so no step shows where the panel starts
            k_ = float(smoothstep(0.128, 0.156, z_))
            y_ = y_ * (1 - k_) + (hs + 0.0035 * min(1.0, t / 0.15) - 0.002) * k_
        round_ = max(0.0, (t - 0.72) / 0.28)               # the last rows curl in toward the coat: a soft rounded hem
        y_ -= (y_ - (float(coat_back_y(x_)) + 0.012)) * (round_ ** 2) * 0.55
        edge = abs(x_) / HEM_XW
        y_ -= (y_ - (float(coat_back_y(x_)) + 0.010)) * max(0.0, (edge - 0.8) / 0.2) ** 2 * 0.6
        col.append(bm.verts.new((x_, y_, z_)))
    col.append(bm.verts.new((x_, float(coat_back_y(x_)) - 0.004, zb + 0.006)))      # wrap: the hem turns in and ends inside the coat
    pv.append(col)
hem_faces = []
for i in range(NXH):
    for j in range(NZH + 1):
        a, b_, c, d = pv[i][j], pv[i + 1][j], pv[i + 1][j + 1], pv[i][j + 1]
        for tri in ((a, d, c), (a, c, b_)):
            f = bm.faces.new(tri); f.material_index = 0; f.smooth = True; hem_faces.append(f)
# nothing of the old hair may poke through the panel: push it under the panel's surface
pset = {v for col in pv for v in col}
bvh_p = BVHTree.FromPolygons([tuple(v.co) for col in pv for v in col], [(i * (NZH + 2) + j, (i + 1) * (NZH + 2) + j, (i + 1) * (NZH + 2) + j + 1, i * (NZH + 2) + j + 1) for i in range(NXH) for j in range(NZH + 1)])
npush = 0
for v in bm.verts:
    if v in pset or v.co.y < 0.03 or abs(v.co.x) > HEM_XW or v.co.z > HEM_TOP - 0.004: continue
    hit = bvh_p.ray_cast(Vector((v.co.x, 0.4, v.co.z)), Vector((0, -1, 0)))
    if hit[0] is not None and v.co.y > hit[0].y - 0.004:
        v.co.y = hit[0].y - 0.004; npush += 1
print("old hair vertices pushed under the panel:", npush)
bm.normal_update()
if sum(f.normal.y for f in hem_faces) < 0: bmesh.ops.reverse_faces(bm, faces=hem_faces)
bm.to_mesh(me); bm.free()
print("back hair hem: %d tips tucked, panel %d triangles" % (ntuck, len(hem_faces)))

# ---------- mouth slit: a zero-area strip of "mouth interior" along the lip line, opened by the morph targets ----------
def pxy(co):
    return CON_X0 + co.x * CON_S, CON_Y0 + (0.5 - float(warp_z(co.z))) * CON_S
bm = bmesh.new(); bm.from_mesh(me)
bm.normal_update()
line = []
for v in bm.verts:
    px, py = pxy(v.co)
    if v.co.y < -0.035 and v.normal.y < 0 and MOUTH["lx"] - 2.5 <= px <= MOUTH["rx"] + 2.5 and abs(py - float(mouth_line(px))) < 0.03:
        line.append((px, v))
line.sort(key=lambda t: t[0]); line = [v for _, v in line]
ledges = []
for a, c in zip(line[:-1], line[1:]):
    e = bm.edges.get((a, c))
    if e is None: print("WARNING: lip line broken between", pxy(a.co), pxy(c.co))
    else: ledges.append(e)
inner = line[1:-1]
key = lambda v: (round(v.co.x, 6), round(v.co.y, 6), round(v.co.z, 6))
bmesh.ops.split_edges(bm, edges=ledges, verts=inner, use_verts=True)
bm.verts.ensure_lookup_table()
groups = {}
for v in bm.verts:
    px, py = pxy(v.co)
    if v.co.y < -0.035 and MOUTH["lx"] - 2.5 <= px <= MOUTH["rx"] + 2.5 and abs(py - float(mouth_line(px))) < 0.03:
        groups.setdefault(key(v), []).append(v)
def is_lower(v):
    cs = [pxy(f.calc_center_median()) for f in v.link_faces]
    return np.mean([py - float(mouth_line(px)) for px, py in cs]) > 0
pairs = []                                   # (upper vertex, lower vertex) along the line; the two corner vertices are their own pair
for k_, vs in groups.items():
    if len(vs) == 2:
        lo = vs[0] if is_lower(vs[0]) else vs[1]; up = vs[1] if lo is vs[0] else vs[0]
        pairs.append((up, lo))
    elif len(vs) == 1: pairs.append((vs[0], vs[0]))
pairs.sort(key=lambda p: p[0].co.x)
mouth_up = [p[0] for p in pairs if p[0] is not p[1]]; mouth_lo = [p[1] for p in pairs if p[0] is not p[1]]
nstrip = 0
for (a, a2), (c, c2) in zip(pairs[:-1], pairs[1:]):
    for tri in ((a, c2, c), (a, a2, c2)):          # wound to face the viewer once the lower lip drops
        if len(set(tri)) == 3:
            f = bm.faces.new(tri); f.material_index = 2; f.smooth = True; nstrip += 1
bm.verts.index_update()
up_idx = [v.index for v in mouth_up]; lo_idx = [v.index for v in mouth_lo]
bm.to_mesh(me); bm.free()
for nm, idx in (("mouth_up", up_idx), ("mouth_lo", lo_idx)):
    vg = ob.vertex_groups.new(name=nm); vg.add(idx, 1.0, "REPLACE")
print("mouth slit: %d line vertices, %d duplicated, %d strip triangles" % (len(line), len(lo_idx), nstrip))
print("total tris", len(me.polygons))

# ---------------- UVs ----------------
n = len(me.vertices)
co = np.empty(n * 3, np.float32); me.vertices.foreach_get("co", co); co = co.reshape(-1, 3)
vn = np.empty(n * 3, np.float32); me.vertices.foreach_get("normal", vn); vn = vn.reshape(-1, 3)
fd = np.sqrt(((co[:, 0] - FACE_C[0]) / FACE_R[0]) ** 2 + ((co[:, 2] - FACE_C[1]) / FACE_R[1]) ** 2)
infront = (fd < 0.93) & (co[:, 1] < -0.035) & (vn[:, 1] < -0.30)
while len(me.uv_layers): me.uv_layers.remove(me.uv_layers[0])
uvl = me.uv_layers.new(name="UVMap")
bpy.context.view_layer.objects.active = ob; ob.select_set(True)
bpy.ops.object.mode_set(mode="EDIT")
bm = bmesh.from_edit_mesh(me)
bm.faces.ensure_lookup_table(); bm.verts.ensure_lookup_table()
facef = [f for f in bm.faces if f.material_index == 0 and all(infront[v.index] for v in f.verts)]
# keep the largest connected patch only
fs = set(facef); best = []
while fs:
    f0 = fs.pop(); comp = [f0]; st = [f0]
    while st:
        f = st.pop()
        for e in f.edges:
            for g in e.link_faces:
                if g in fs:
                    fs.remove(g); comp.append(g); st.append(g)
    if len(comp) > len(best): best = comp
facef = set(best)
print("face chart tris", len(facef))
for f in bm.faces: f.select = (f not in facef) and f.material_index != 2
bmesh.update_edit_mesh(me)
bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.0, area_weight=0.0, correct_aspect=True, scale_to_bounds=False)
bpy.ops.uv.seams_from_islands(mark_seams=True, mark_sharp=False)
bpy.ops.uv.unwrap(method="ANGLE_BASED", margin=0.001)
bm = bmesh.from_edit_mesh(me)
uvlay = bm.loops.layers.uv.verify()
facef = set(f for f in bm.faces if not f.select and f.material_index != 2)
for f in facef:
    for l in f.loops:
        l[uvlay].uv = (l.vert.co.x, l.vert.co.z)
for f in bm.faces: f.select = f.material_index != 2
bmesh.update_edit_mesh(me)
bpy.ops.uv.select_all(action="SELECT")
bpy.ops.uv.average_islands_scale()
bm = bmesh.from_edit_mesh(me)
uvlay = bm.loops.layers.uv.verify()
def scale_faces(faces, k):
    loops = [l for f in faces for l in f.loops]
    c = np.mean([tuple(l[uvlay].uv) for l in loops], axis=0)
    for l in loops:
        u = np.array(l[uvlay].uv); l[uvlay].uv = tuple(c + (u - c) * k)
facef = set(f for f in bm.faces if f.material_index == 0 and all(infront[v.index] for v in f.verts) and abs(f.loops[0][uvlay].uv.x) < 9)
# the face chart is the island that contains the nose-tip face: find it by flood fill over UV-connected faces
def islands():
    seen = set(); out = []
    for f in bm.faces:
        if f in seen: continue
        comp = [f]; seen.add(f); st = [f]
        while st:
            g = st.pop()
            for l in g.loops:
                for l2 in l.vert.link_loops:
                    h = l2.face
                    if h not in seen and (l2[uvlay].uv - l[uvlay].uv).length < 1e-6:
                        seen.add(h); comp.append(h); st.append(h)
        out.append(comp)
    return out
isl = [c_ for c_ in islands() if c_[0].material_index != 2]
print("uv islands", len(isl))
face_density = None
for comp in isl:
    cz = np.mean([f.calc_center_median().z for f in comp]); cx = np.mean([abs(f.calc_center_median().x) for f in comp])
    cy = np.mean([f.calc_center_median().y for f in comp])
    nface = sum(1 for f in comp if f in facef)
    if nface > 0.8 * len(comp) and len(comp) > 500:
        scale_faces(comp, FACE_TEXEL_BOOST); print("  face island", len(comp))
        a3 = sum(f.calc_area() for f in comp)
        a2 = sum(abs((f.loops[1][uvlay].uv - f.loops[0][uvlay].uv).cross(f.loops[2][uvlay].uv - f.loops[0][uvlay].uv)) / 2 for f in comp)
        face_density = math.sqrt(a2 / a3)
    elif comp[0].material_index == 1:
        scale_faces(comp, 1.0)
    elif cz > 0.2:
        scale_faces(comp, 1.25)          # hair, bow, ears
    elif cx > 0.17 and cz < 0.0:
        scale_faces(comp, 1.25)          # hands
# triangles the unwrap folded over their neighbours (mirrored in the atlas, so they share texels with another place: they show as
# colour smears, e.g. on the flat shoe tops) or squashed to a sliver become their own little island at the common texel density
ed = []
for f in bm.faces:
    if f.material_index == 2: continue
    for l in f.loops:
        d3 = (l.link_loop_next.vert.co - l.vert.co).length
        if d3 > 1e-5: ed.append((l.link_loop_next[uvlay].uv - l[uvlay].uv).length / d3)
d0 = float(np.median(ed)); nfix = 0
def sarea(f):
    a_, b_, c_ = (l[uvlay].uv for l in f.loops)
    return (b_ - a_).cross(c_ - a_) / 2
for comp in isl:
    if comp[0].material_index != 0 or len(comp) < 2: continue
    sgn = 1.0 if sum(sarea(f) for f in comp) > 0 else -1.0
    for f in comp:
        ls = list(f.loops)
        sc = [(l.link_loop_next[uvlay].uv - l[uvlay].uv).length / max((l.link_loop_next.vert.co - l.vert.co).length, 1e-6) for l in ls]
        if f.calc_area() < 2e-6 or (sarea(f) * sgn > 0 and min(sc) > 0.42 * d0): continue
        p0, p1, p2 = (l.vert.co.copy() for l in ls)
        ex = (p1 - p0).normalized(); nz = ex.cross(p2 - p0).normalized(); ey = nz.cross(ex)
        k = d0 * (FACE_TEXEL_BOOST if f in facef else 1.25 if f.calc_center_median().z > 0.2 else 1.0)
        for l, p in zip(ls, (p0, p1, p2)):
            l[uvlay].uv = (20.0 + nfix * 0.5 + (p - p0).dot(ex) * k, 20.0 + (p - p0).dot(ey) * k)
        nfix += 1
print("folded / squashed triangles re-laid as own islands:", nfix, "| common density", round(d0, 3))
# mouth strip: its own little rectangle (u along the mouth, v from the upper lip edge to the lower), same texel density as the face
dl = bm.verts.layers.deform.verify(); gi_lo = ob.vertex_groups["mouth_lo"].index
mw = (MOUTH["rx"] - MOUTH["lx"]) / CON_S * face_density
for f in bm.faces:
    f.select = True
    if f.material_index == 2:
        for l in f.loops:
            sx = (CON_X0 + l.vert.co.x * CON_S - MOUTH["lx"]) / (MOUTH["rx"] - MOUTH["lx"])
            l[uvlay].uv = (5.0 + sx * mw, 5.0 + (0.0 if gi_lo in l.vert[dl] else 0.42 * mw))
bmesh.update_edit_mesh(me)
bpy.ops.uv.pack_islands(rotate=True, margin_method="FRACTION", margin=0.0035, shape_method="CONCAVE")
bpy.ops.object.mode_set(mode="OBJECT")

# ---------------- rasterise the low mesh in UV space ----------------
S = ATLAS
me.calc_loop_triangles()
nt = len(me.loop_triangles)
T = np.empty(nt * 3, np.int32); me.loop_triangles.foreach_get("vertices", T); T = T.reshape(-1, 3)
TL = np.empty(nt * 3, np.int32); me.loop_triangles.foreach_get("loops", TL); TL = TL.reshape(-1, 3)
TM = np.empty(nt, np.int32); me.loop_triangles.foreach_get("material_index", TM)
UV = np.empty(len(me.loops) * 2, np.float32); me.uv_layers[0].data.foreach_get("uv", UV); UV = UV.reshape(-1, 2)
n = len(me.vertices)
co = np.empty(n * 3, np.float32); me.vertices.foreach_get("co", co); co = co.reshape(-1, 3)
vn = np.empty(n * 3, np.float32); me.vertices.foreach_get("normal", vn); vn = vn.reshape(-1, 3)
tri_uv = UV[TL] * S                      # pixel coords, v up
tri_uv[:, :, 1] = S - tri_uv[:, :, 1]    # image rows go down
tid = -np.ones((S, S), np.int32)
bary = np.zeros((S, S, 3), np.float32)
dist_out = np.full((S, S), 1e9, np.float32)   # 0 inside; else distance outside (texels just outside an island get the nearest triangle)
PAD = 1.5
for t in range(nt):
    a, b_, c = tri_uv[t]
    x0 = max(int(math.floor(min(a[0], b_[0], c[0]) - PAD)), 0); x1 = min(int(math.ceil(max(a[0], b_[0], c[0]) + PAD)), S - 1)
    y0 = max(int(math.floor(min(a[1], b_[1], c[1]) - PAD)), 0); y1 = min(int(math.ceil(max(a[1], b_[1], c[1]) + PAD)), S - 1)
    if x1 < x0 or y1 < y0: continue
    xs, ys = np.meshgrid(np.arange(x0, x1 + 1) + 0.5, np.arange(y0, y1 + 1) + 0.5)
    d = (b_[1] - c[1]) * (a[0] - c[0]) + (c[0] - b_[0]) * (a[1] - c[1])
    if abs(d) < 1e-9: continue
    w0 = ((b_[1] - c[1]) * (xs - c[0]) + (c[0] - b_[0]) * (ys - c[1])) / d
    w1 = ((c[1] - a[1]) * (xs - c[0]) + (a[0] - c[0]) * (ys - c[1])) / d
    w2 = 1 - w0 - w1
    wmin = np.minimum(np.minimum(w0, w1), w2)
    # outside measure in pixels (approx): negative barycentric times the triangle height
    hpx = abs(d) / max(np.linalg.norm(b_ - c), np.linalg.norm(a - c), np.linalg.norm(a - b_), 1e-6)
    do = np.maximum(-wmin, 0) * hpx
    sub = dist_out[y0:y1 + 1, x0:x1 + 1]
    m = (do < sub) & (do <= PAD)
    if not m.any(): continue
    sub[m] = do[m]
    tid[y0:y1 + 1, x0:x1 + 1][m] = t
    bb = np.stack([w0, w1, w2], -1)[m]
    bary[y0:y1 + 1, x0:x1 + 1][m] = bb
valid = tid >= 0
inside = dist_out <= 0
print("atlas coverage inside %.1f %% (+pad %.1f %%)" % (inside.mean() * 100, valid.mean() * 100))
bc = np.clip(bary[valid], 0, 1); bc /= bc.sum(1, keepdims=True)
tv = T[tid[valid]]
pos = (co[tv] * bc[:, :, None]).sum(1)
nor = (vn[tv] * bc[:, :, None]).sum(1); nor /= np.linalg.norm(nor, axis=1, keepdims=True) + 1e-9
mat = TM[tid[valid]]

# ---------------- transfer colour from the raw mesh ----------------
raw = np.asarray(Image.open(b("raw_tex.png")).convert("RGB")).astype(np.float32) / 255.0
RH, RW = raw.shape[:2]
hn = np.cross(HV[HT[:, 1]] - HV[HT[:, 0]], HV[HT[:, 2]] - HV[HT[:, 0]]); hn /= np.linalg.norm(hn, axis=1, keepdims=True) + 1e-12
hit_i = np.zeros(len(pos), np.int64); hit_p = np.zeros((len(pos), 3))
nflip = 0
for i in range(len(pos)):
    p = Vector(pos[i].tolist()); nn = Vector(nor[i].tolist())
    loc, _, idx, dist = bvh_hi.find_nearest(p)
    if hn[idx] @ nor[i] < 0.0:
        # the nearest raw face looks the other way (thin part or inner shell): look along the normal instead
        best = None
        for org, dr in ((p + nn * 0.012, -nn), (p - nn * 0.004, nn)):
            l2, n2, i2, d2 = bvh_hi.ray_cast(org, dr, 0.03)
            if l2 is not None and hn[i2] @ nor[i] > 0.2:
                dd = (l2 - p).length
                if best is None or dd < best[0]: best = (dd, l2, i2)
        if best is not None:
            loc, idx = best[1], best[2]; nflip += 1
    hit_i[i] = idx; hit_p[i] = loc
print("texels", len(pos), "re-aimed by ray", nflip)
A, B, C = HV[HT[hit_i, 0]], HV[HT[hit_i, 1]], HV[HT[hit_i, 2]]
v0, v1, v2 = B - A, C - A, hit_p - A
d00 = (v0 * v0).sum(1); d01 = (v0 * v1).sum(1); d11 = (v1 * v1).sum(1); d20 = (v2 * v0).sum(1); d21 = (v2 * v1).sum(1)
den = d00 * d11 - d01 * d01 + 1e-20
bv = (d11 * d20 - d01 * d21) / den; bw = (d00 * d21 - d01 * d20) / den; bu = 1 - bv - bw
hb = np.clip(np.stack([bu, bv, bw], 1), 0, 1); hb /= hb.sum(1, keepdims=True)
huv = HUV[hit_i]                                   # (N,3,2)
uvp = (huv * hb[:, :, None]).sum(1)
# stay 0.75 raw texel inside the raw triangle, so bilinear sampling does not pick the neighbouring chart (the visible seams of the raw file)
cen = huv.mean(1)
dpx = np.linalg.norm((uvp - cen) * RW, axis=1) + 1e-9
k = np.clip((dpx - 0.75) / dpx, 0, 1)
uvp = cen + (uvp - cen) * k[:, None]
fx = uvp[:, 0] * RW - 0.5; fy = (1 - uvp[:, 1]) * RH - 0.5
x0 = np.clip(np.floor(fx).astype(int), 0, RW - 1); y0 = np.clip(np.floor(fy).astype(int), 0, RH - 1)
x1 = np.clip(x0 + 1, 0, RW - 1); y1 = np.clip(y0 + 1, 0, RH - 1)
tx = np.clip(fx - x0, 0, 1)[:, None]; ty = np.clip(fy - y0, 0, 1)[:, None]
col = (raw[y0, x0] * (1 - tx) + raw[y0, x1] * tx) * (1 - ty) + (raw[y1, x0] * (1 - tx) + raw[y1, x1] * tx) * ty
img = np.zeros((S, S, 3), np.float32); img[valid] = col
Image.fromarray((np.clip(img, 0, 1) * 255 + 0.5).astype(np.uint8)).save(b("bake.png"))
P = np.zeros((S, S, 3), np.float32); P[valid] = pos
N = np.zeros((S, S, 3), np.float32); N[valid] = nor
M = -np.ones((S, S), np.int8); M[valid] = mat
vflag = np.zeros(n, np.int8)
for v in me.vertices:
    for g_ in v.groups:
        if g_.group == ob.vertex_groups["mouth_lo"].index: vflag[v.index] = 1
BARY = np.zeros((S, S, 3), np.float16); BARY[valid] = bc
np.savez_compressed(b("maps.npz"), bary=BARY, vflag=vflag, tid=tid, pos=P, nor=N, mat=M, inside=inside, co=co, T=T, TM=TM, TUV=UV[TL])
bpy.ops.wm.save_as_mainfile(filepath=b("s2_uv.blend"))
print("saved")
