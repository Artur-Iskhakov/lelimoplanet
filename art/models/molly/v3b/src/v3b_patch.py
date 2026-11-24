"""Post-process the raw Blender export: glTF material fixes Blender cannot express. usage: python molly_patch.py in.glb out.glb"""
import json, struct, sys

src, dst = sys.argv[1], sys.argv[2]
f = open(src, "rb").read()
n = struct.unpack("<I", f[12:16])[0]
j = json.loads(f[20:20 + n])
rest = f[20 + n:]
tex_by_img = {}
for i, t in enumerate(j["textures"]):
    tex_by_img.setdefault(t["source"], i)
img_idx = {im["name"]: i for i, im in enumerate(j["images"])}
atlas = tex_by_img[img_idx["molly_atlas_1024"]]
for m in j["materials"]:
    m["doubleSided"] = False
    pbr = m["pbrMetallicRoughness"]
    pbr["baseColorTexture"] = {"index": atlas}
    if m["name"] == "Molly_Body":
        m["alphaMode"] = "OPAQUE"
    elif m["name"] == "Molly_Glass":
        m["alphaMode"] = "BLEND"
        pbr["metallicFactor"] = 0.0
        pbr["roughnessFactor"] = 0.08
        m["extras"] = {"note": "goggles: frame/strap cells are opaque, lens cell alpha 15 %; separate mesh Molly_Goggles (toggle visible)"}
    elif m["name"] == "Molly_Glow":
        m["alphaMode"] = "OPAQUE"
        m["emissiveTexture"] = {"index": atlas}
        m["emissiveFactor"] = [1, 1, 1]
        pbr["metallicFactor"] = 0.0
for m in j["meshes"]:
    if m["name"] == "Molly_LOD0":
        m["extras"] = {"targetNames": m.get("extras", {}).get("targetNames", [])}
j["asset"]["extras"] = {"generator": "Leo Planet art/models/molly/v3b/src (Blender 5.3 bpy, scripted)", "license": "geometry from MakeHuman base mesh (CC0) + procedural; clips retargeted from Quaternius CC0"}
jb = json.dumps(j, separators=(",", ":")).encode()
jb += b" " * ((4 - len(jb) % 4) % 4)
out = b"glTF" + struct.pack("<II", 2, 12 + 8 + len(jb) + len(rest)) + struct.pack("<I", len(jb)) + b"JSON" + jb + rest
open(dst, "wb").write(out)
print("patched ->", dst, len(out))
