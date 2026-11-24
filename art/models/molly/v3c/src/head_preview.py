"""quick face preview: python head_preview.py out.png pose [lod] [views=front,q,side]   (head only)"""
import os, sys, math
import numpy as np
import bpy
from mathutils import Vector
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import molly_atlas, molly_head as H
from molly_lib import MB
out, pose = sys.argv[1], sys.argv[2]
lod = int(sys.argv[3]) if len(sys.argv) > 3 else 0
views = (sys.argv[4] if len(sys.argv) > 4 else "front,q,side").split(",")
BUILD = os.path.join(HERE, "..", "build"); os.makedirs(BUILD, exist_ok=True)
molly_atlas.write_all(BUILD)
P = dict(H.NEUTRAL, **(H.POSES.get(pose, {})))
mb = MB()
def ADD(name, V, F, uv, w, mat=0, **kw): mb.add(name, V, F, uv, w, mat, **kw)
H.build_head(ADD, P, lod)
print("head tris", mb.tris())
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
img = bpy.data.images.load(os.path.join(BUILD, "molly_atlas_1024.png")); img.colorspace_settings.name = "sRGB"
orm = bpy.data.images.load(os.path.join(BUILD, "molly_orm_256.png")); orm.colorspace_settings.name = "Non-Color"
m = bpy.data.materials.new("m"); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear()
o_ = nt.nodes.new("ShaderNodeOutputMaterial"); b = nt.nodes.new("ShaderNodeBsdfPrincipled"); nt.links.new(b.outputs[0], o_.inputs[0])
t1 = nt.nodes.new("ShaderNodeTexImage"); t1.image = img; t1.extension = "EXTEND"
t2 = nt.nodes.new("ShaderNodeTexImage"); t2.image = orm; t2.extension = "EXTEND"
sep = nt.nodes.new("ShaderNodeSeparateColor")
nt.links.new(t1.outputs[0], b.inputs["Base Color"]); nt.links.new(t2.outputs[0], sep.inputs[0]); nt.links.new(sep.outputs[1], b.inputs["Roughness"])
m.use_backface_culling = True
me = bpy.data.meshes.new("h"); me.from_pydata([tuple(v) for v in mb.v], [], [tuple(f) for f in mb.f]); me.update()
me.materials.append(m)
me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))
uvl = me.uv_layers.new(name="UV"); vi = np.empty(len(me.loops), np.int32); me.loops.foreach_get("vertex_index", vi)
uvl.data.foreach_set("uv", np.array(mb.uv, np.float32)[vi].ravel())
ob = bpy.data.objects.new("h", me); sc.collection.objects.link(ob)
w = bpy.data.worlds.new("w"); sc.world = w; w.use_nodes = True
bg = w.node_tree.nodes["Background"]; bg.inputs[0].default_value = (0.55, 0.55, 0.55, 1)
def light(name, loc, energy, size):
    l = bpy.data.lights.new(name, "AREA"); l.energy = energy; l.size = size
    o = bpy.data.objects.new(name, l); sc.collection.objects.link(o); o.location = loc
    o.rotation_euler = (Vector((0, 0, 2.3)) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
light("key", (-2.2, -3.0, 3.6), 160, 2.5); light("fill", (3, -2.5, 2.2), 70, 3); light("rim", (1, 3, 3.5), 60, 2)
sc.render.engine = "CYCLES"; sc.cycles.samples = int(os.environ.get("SAMPLES", 24)); sc.cycles.device = "CPU"
sc.cycles.use_denoising = True
sc.view_settings.view_transform = "Standard"
RES = int(os.environ.get("RES", 600)); sc.render.resolution_x = sc.render.resolution_y = RES
from PIL import Image
paths = []
for v in views:
    ang = {"front": 0, "q": 36, "side": 90}[v]
    a = math.radians(ang)
    cd = bpy.data.cameras.new("c"); cd.lens = 190
    co = bpy.data.objects.new("c", cd); sc.collection.objects.link(co)
    co.location = (5.5 * math.sin(a), -5.5 * math.cos(a), 2.33)
    co.rotation_euler = (Vector((0, 0, 2.34)) - co.location).to_track_quat("-Z", "Y").to_euler(); sc.camera = co
    sc.render.filepath = out + f".{v}.png"; bpy.ops.render.render(write_still=True); paths.append(sc.render.filepath)
ims = [Image.open(p).convert("RGB") for p in paths]
sheet = Image.new("RGB", (RES * len(ims), RES))
for k, im in enumerate(ims): sheet.paste(im, (k * RES, 0))
sheet.save(out)
for p in paths: os.remove(p)
