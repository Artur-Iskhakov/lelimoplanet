"""quick viewer for a numpy mesh: qview.py in.npz out.png cx cy cz dist yawdeg [res]  (npz has V (n,3) blender coords and F (m,3))"""
import sys, math, numpy as np, bpy
from mathutils import Vector
npz, out = sys.argv[1], sys.argv[2]
cx, cy, cz, dist, yaw = [float(a) for a in sys.argv[3:8]]
res = int(sys.argv[8]) if len(sys.argv) > 8 else 700
d = np.load(npz)
bpy.ops.wm.read_factory_settings(use_empty=True)
me = bpy.data.meshes.new("m"); me.from_pydata(d["V"].tolist(), [], d["F"].tolist()); me.update()
for p in me.polygons: p.use_smooth = True
ob = bpy.data.objects.new("m", me); bpy.context.scene.collection.objects.link(ob)
sc = bpy.context.scene
w = bpy.data.worlds.new("w"); sc.world = w; w.use_nodes = True
w.node_tree.nodes["Background"].inputs[0].default_value = (0.5, 0.5, 0.5, 1)
def light(loc, e):
    l = bpy.data.lights.new("l", "AREA"); l.energy = e; l.size = 3
    o = bpy.data.objects.new("l", l); sc.collection.objects.link(o); o.location = loc
    o.rotation_euler = (Vector((cx, cy, cz)) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
light((-2, -3, cz + 2), 150); light((3, -2, cz), 60)
cd = bpy.data.cameras.new("c"); cd.lens = 85
co = bpy.data.objects.new("c", cd); sc.collection.objects.link(co)
a = math.radians(yaw)
co.location = (cx + dist * math.sin(a), cy - dist * math.cos(a), cz)
co.rotation_euler = (Vector((cx, cy, cz)) - co.location).to_track_quat("-Z", "Y").to_euler()
sc.camera = co
sc.render.engine = "CYCLES"; sc.cycles.samples = 24; sc.cycles.device = "CPU"
sc.render.resolution_x = sc.render.resolution_y = res
sc.render.filepath = out; bpy.ops.render.render(write_still=True)
