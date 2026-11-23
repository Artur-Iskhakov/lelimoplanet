"""Post-process the raw Blender export: glTF material fixes Blender cannot express, extras for the game.
usage: python barbara_patch.py in.glb out.glb"""
import json, struct, sys

src, dst = sys.argv[1], sys.argv[2]
f = open(src, "rb").read()
n = struct.unpack("<I", f[12:16])[0]
j = json.loads(f[20:20 + n])
rest = f[20 + n:]          # BIN chunk (header + data)

tex_by_img = {}
for i, t in enumerate(j["textures"]):
    tex_by_img.setdefault(t["source"], i)
img_idx = {im["name"]: i for i, im in enumerate(j["images"])}
atlas = tex_by_img[img_idx["barbara_atlas_1024"]]
emote = tex_by_img[[i for i, im in enumerate(j["images"]) if im["name"].startswith("barbara_emote")][0]]
for m in j["materials"]:
    m["doubleSided"] = False
    pbr = m["pbrMetallicRoughness"]
    if m["name"] == "Barbara_Body":
        m["alphaMode"] = "OPAQUE"
        pbr["baseColorTexture"] = {"index": atlas}
    elif m["name"] == "Barbara_Visor":
        m["alphaMode"] = "BLEND"          # 16 % tint, one highlight sprite, no transmission
        pbr["baseColorTexture"] = {"index": atlas}
        pbr["metallicFactor"] = 0.0
        pbr["roughnessFactor"] = 0.05
    elif m["name"] == "Barbara_Emote":
        m["alphaMode"] = "BLEND"
        pbr["baseColorFactor"] = [0, 0, 0, 1]
        pbr["baseColorTexture"] = {"index": emote}
        m["emissiveTexture"] = {"index": emote}
        m["emissiveFactor"] = [1, 1, 1]
        m["extras"] = {
            "emotionAtlas": "3 x 2 cells; cell = emotion index; select with texture.offset=(col/3, row/2), texture.repeat=(1/3,1/2) on emissiveMap AND map",
            "emotionOrder": ["happy", "laugh", "surprised", "thinking", "sad", "determined"],
            "neutral": "hide the Barbara_Emote primitive (material.visible=false)",
        }
for m in j["meshes"]:
    if m["name"] == "Barbara_LOD0":
        m["extras"] = {"targetNames": m.get("extras", {}).get("targetNames", [])}
j["asset"]["extras"] = {"generator": "Leo Planet art/models/barbara/src (Blender 5.3 bpy, scripted)", "license": "own work, no third-party assets"}

jb = json.dumps(j, separators=(",", ":")).encode()
jb += b" " * ((4 - len(jb) % 4) % 4)
out = b"glTF" + struct.pack("<II", 2, 12 + 8 + len(jb) + len(rest)) + struct.pack("<I", len(jb)) + b"JSON" + jb + rest
open(dst, "wb").write(out)
print("patched ->", dst, len(out))
