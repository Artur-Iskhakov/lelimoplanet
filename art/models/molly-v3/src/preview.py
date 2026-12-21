"""Debug helper: export a build .blend with a given base colour texture to a GLB for render.cjs.  python preview.py in.blend tex.png out.glb"""
import bpy, sys, os
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import warp
src, tex, out = sys.argv[1:4]
bpy.ops.wm.open_mainfile(filepath=src)
img = bpy.data.images.load(tex)
for m in bpy.data.materials:
    nt = m.node_tree; bs = [n for n in nt.nodes if n.type == "BSDF_PRINCIPLED"][0]
    t = nt.nodes.new("ShaderNodeTexImage"); t.image = img
    nt.links.new(t.outputs["Color"], bs.inputs["Base Color"]); bs.inputs["Roughness"].default_value = 0.8
for o in bpy.data.objects:
    if o.type == "MESH" and not os.environ.get("NOWARP"):
        me = o.data; n = len(me.vertices)
        co = np.empty(n * 3, np.float32); me.vertices.foreach_get("co", co)
        me.vertices.foreach_set("co", warp(co.reshape(-1, 3)).astype(np.float32).ravel()); me.update()
bpy.ops.export_scene.gltf(filepath=out, export_format="GLB", export_materials="EXPORT")
