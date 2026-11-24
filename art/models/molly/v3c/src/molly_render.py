"""Review renders of the SHIPPED glb (re-imported into a clean Blender scene).
usage: python molly_render.py <glb> <outdir> <mode> [lod]
modes: turntable | emotions | silhouette | poses | all
"""
import os, sys, math
import numpy as np
import bpy
from mathutils import Vector, Matrix

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

glb, outdir, mode = sys.argv[1], sys.argv[2], sys.argv[3]
LOD = int(sys.argv[4]) if len(sys.argv) > 4 else 0
os.makedirs(outdir, exist_ok=True)
SAMPLES = int(os.environ.get("SAMPLES", "40"))


def fresh():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=glb)
    sc = bpy.context.scene
    for o in bpy.data.objects:
        if o.type == "MESH":
            o.hide_render = not (o.name == f"Molly_LOD{LOD}" or o.name == "Molly_Goggles")
            o.hide_viewport = o.hide_render
    return sc


def world(sc, grey=0.5):
    w = bpy.data.worlds.new("w"); sc.world = w; w.use_nodes = True
    bg = w.node_tree.nodes["Background"]; bg.inputs[0].default_value = (grey, grey, grey, 1); bg.inputs[1].default_value = 1.0


def light(name, kind, loc, target, energy, size=2.0, color=(1, 1, 1)):
    l = bpy.data.lights.new(name, kind); l.energy = energy
    if kind == "AREA": l.size = size
    if kind == "SUN": l.angle = math.radians(8)
    l.color = color
    o = bpy.data.objects.new(name, l); bpy.context.scene.collection.objects.link(o)
    o.location = loc
    d = Vector(target) - Vector(loc)
    o.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()
    return o


def lights(center=(0, 0, 1.0)):
    light("key", "AREA", (-3.0, -4.0, 4.0), center, 230, 3.0, (1.0, 0.96, 0.9))
    light("fill", "AREA", (4.0, -3.5, 2.0), center, 90, 4.0, (0.9, 0.95, 1.0))
    light("rim", "AREA", (1.5, 4.0, 3.5), center, 110, 3.0)


def camera(loc, target, lens=70, ortho=None):
    cd = bpy.data.cameras.new("cam"); cd.lens = lens; cd.clip_end = 100
    if ortho:
        cd.type = "ORTHO"; cd.ortho_scale = ortho
    o = bpy.data.objects.new("cam", cd); bpy.context.scene.collection.objects.link(o)
    o.location = loc
    o.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    bpy.context.scene.camera = o
    return o


def setup_cycles(sc, w, h, samples=SAMPLES):
    sc.render.engine = "CYCLES"
    sc.cycles.device = "CPU"; sc.cycles.samples = samples
    sc.cycles.use_denoising = True
    try:
        sc.cycles.denoiser = "OPENIMAGEDENOISE"
    except Exception:
        pass
    sc.cycles.max_bounces = 6
    sc.cycles.transparent_max_bounces = 12
    sc.render.resolution_x, sc.render.resolution_y = w, h
    sc.render.resolution_percentage = 100
    sc.view_settings.view_transform = "Standard"
    sc.render.image_settings.file_format = "PNG"


def render(sc, path):
    sc.render.filepath = path
    bpy.ops.render.render(write_still=True)


def set_pose(action_name, frame):
    arm = [o for o in bpy.data.objects if o.type == "ARMATURE"][0]
    act = bpy.data.actions[action_name]
    ad = arm.animation_data or arm.animation_data_create()
    ad.action = act
    if hasattr(ad, "action_slot") and len(act.slots):
        ad.action_slot = act.slots[0]
    bpy.context.scene.frame_set(frame)


def reset_pose():
    arm = [o for o in bpy.data.objects if o.type == "ARMATURE"][0]
    if arm.animation_data: arm.animation_data.action = None
    for pb in arm.pose.bones:
        pb.rotation_mode = "QUATERNION"; pb.rotation_quaternion = (1, 0, 0, 0); pb.location = (0, 0, 0)


def set_emotion(name):
    """shape key + shift of the emissive decal UVs to the emotion's cell (what the game does with texture.offset)"""
    ob = bpy.data.objects["Molly_LOD0"]
    keys = ob.data.shape_keys.key_blocks
    for k in keys:
        if k.name != "Basis": k.value = 0.0
    idx = ["happy", "laugh", "surprised", "thinking", "sad", "determined"].index(name) if name in ["happy", "laugh", "surprised", "thinking", "sad", "determined"] else None
    if name in keys: keys[name].value = 1.0
    ob.data.update()


def tile(paths, out, labels=None, bg=(190, 190, 190)):
    from PIL import Image, ImageDraw
    ims = [Image.open(p).convert("RGB") for p in paths]
    W = sum(i.width for i in ims); H = max(i.height for i in ims)
    sheet = Image.new("RGB", (W, H), bg)
    x = 0
    d = ImageDraw.Draw(sheet)
    for k, i in enumerate(ims):
        sheet.paste(i, (x, 0))
        if labels: d.text((x + 8, 6), labels[k], fill=(20, 20, 20))
        x += i.width
    sheet.save(out)


def do_turntable():
    sc = fresh(); world(sc); lights((0, 0, 1.4))
    setup_cycles(sc, 560, 900)
    reset_pose()
    set_emotion("neutral")
    outs = []
    for name, ang in (("front", 0), ("three_quarter", 38), ("side", 90), ("back", 180)):
        a = math.radians(ang)
        camera((7.5 * math.sin(a), -7.5 * math.cos(a), 1.45), (0, 0, 1.38), lens=75)
        p = os.path.join(outdir, f"_tt_{name}.png"); render(sc, p); outs.append(p)
    tile(outs, os.path.join(outdir, f"molly_turntable_lod{LOD}.png"), ["front", "3/4", "side", "back"])
    for p in outs: os.remove(p)


def do_face():
    """face close-ups (neutral): front + 3/4, each 800 x 900"""
    from PIL import Image
    sc = fresh(); world(sc); lights((0, 0, 2.3))
    setup_cycles(sc, 800, 900, SAMPLES + 24)
    reset_pose()
    set_emotion(os.environ.get("EMO", "neutral"))
    outs = []
    for name, ang in (("front", 0), ("q", 34)):
        a = math.radians(ang)
        camera((4.6 * math.sin(a), -4.6 * math.cos(a), 2.42), (0, 0, 2.40), lens=130)
        p = os.path.join(outdir, f"molly_face_{name}.png"); render(sc, p); outs.append(p)
        for o in [o for o in bpy.data.objects if o.type == "CAMERA"]: bpy.data.objects.remove(o)


def do_emotions():
    sc = fresh(); world(sc); lights((0, 0, 2.3))
    setup_cycles(sc, 520, 520, SAMPLES + 24)
    reset_pose()
    outs = []
    names = ["happy", "laugh", "surprised", "thinking", "sad", "determined"]
    camera((0.0, -3.3, 2.42), (0, 0, 2.40), lens=100)
    for n in names:
        set_emotion(n)
        p = os.path.join(outdir, f"_em_{n}.png"); render(sc, p); outs.append(p)
    from PIL import Image
    ims = [Image.open(p).convert("RGB") for p in outs]
    sheet = Image.new("RGB", (520 * 3, 520 * 2))
    for k, im in enumerate(ims): sheet.paste(im, ((k % 3) * 520, (k // 3) * 520))
    sheet.save(os.path.join(outdir, "molly_emotions_6.png"))
    # extra: neutral + the two spare morphs, for completeness
    for p in outs: os.remove(p)
    outs = []
    for n in ("blink", "mouth_open"):
        set_emotion(n)
        p = os.path.join(outdir, f"_em_{n}.png"); render(sc, p); outs.append(p)
    tile(outs, os.path.join(outdir, "molly_emotions_spare.png"), ["blink", "mouth_open"])
    for p in outs: os.remove(p)


def do_px64():
    """character exactly 64 px tall (ortho), 6 emotions side by side, plus a x5 nearest-neighbour copy and a greyscale copy"""
    from PIL import Image
    sc = fresh(); world(sc); lights((0, 0, 1.4))
    reset_pose()
    PX = int(os.environ.get('PX', '64')); FR = int(PX * 1.5)
    setup_cycles(sc, FR, FR, 48)
    camera((0, -9.0, 1.38), (0, 0, 1.38), ortho=2.9 * FR / PX)
    names = ["happy", "laugh", "surprised", "thinking", "sad", "determined"]
    row = Image.new("RGB", (FR * 6, FR))
    for k, n in enumerate(names):
        set_emotion(n)
        p = os.path.join(outdir, f"_s_{n}.png"); render(sc, p)
        row.paste(Image.open(p).convert("RGB"), (k * FR, 0)); os.remove(p)
    z = 4 if PX <= 64 else 2
    row.save(os.path.join(outdir, f"molly_emotions_{PX}px_check.png"))
    row.resize((row.width * z, row.height * z), Image.NEAREST).save(os.path.join(outdir, f"molly_emotions_{PX}px_check_x{z}.png"))
    row.convert("L").resize((row.width * z, row.height * z), Image.NEAREST).save(os.path.join(outdir, f"molly_emotions_{PX}px_check_x{z}_grey.png"))


def do_silhouette():
    from PIL import Image
    sc = fresh()
    reset_pose()
    w = bpy.data.worlds.new("w"); sc.world = w; w.use_nodes = True
    bg = w.node_tree.nodes["Background"]; bg.inputs[0].default_value = (1, 1, 1, 1); bg.inputs[1].default_value = 1.0
    mat = bpy.data.materials.new("black"); mat.use_nodes = True
    nt = mat.node_tree; nt.nodes.clear()
    em = nt.nodes.new("ShaderNodeEmission"); em.inputs[0].default_value = (0, 0, 0, 1)
    out = nt.nodes.new("ShaderNodeOutputMaterial"); nt.links.new(em.outputs[0], out.inputs[0])
    bpy.context.view_layer.material_override = mat
    setup_cycles(sc, 64, 64, 24)
    sc.cycles.use_denoising = False
    sc.cycles.filter_width = 1.0
    outs = []
    for name, ang in (("front", 0), ("three_quarter", 38), ("side", 90)):
        a = math.radians(ang)
        camera((10 * math.sin(a), -10 * math.cos(a), 1.38), (0, 0, 1.38), ortho=2.9)
        p = os.path.join(outdir, f"_sil_{name}.png"); render(sc, p); outs.append(p)
        for o in [o for o in bpy.data.objects if o.type == "CAMERA"]: bpy.data.objects.remove(o)
    ims = [Image.open(p).convert("L") for p in outs]
    row = Image.new("L", (64 * len(ims), 64), 255)
    for k, im in enumerate(ims): row.paste(im, (k * 64, 0))
    row.save(os.path.join(outdir, f"molly_silhouette_64px_lod{LOD}.png"))
    row.resize((row.width * 6, row.height * 6), Image.NEAREST).save(os.path.join(outdir, f"molly_silhouette_64px_x6_lod{LOD}.png"))
    for p in outs: os.remove(p)



def do_walk():
    """retargeted Walk next to the Quaternius original (decoded copy), side view, 6 frames"""
    from PIL import Image
    sc = fresh(); world(sc); lights((0, 0, 1.3))
    before = set(bpy.data.objects)
    qa_before = set(bpy.data.actions)
    bpy.ops.import_scene.gltf(filepath=os.path.join(os.path.dirname(glb), "build", "astro_frog_plain.glb"))
    newobjs = [o for o in bpy.data.objects if o not in before]
    newacts = [a for a in bpy.data.actions if a not in qa_before]
    q_arm = [o for o in newobjs if o.type == "ARMATURE"][0]
    q_root = [o for o in newobjs if o.parent is None][0]
    q_root.location.y = 3.0
    f_arm = [o for o in before if o.type == "ARMATURE"][0]
    sc.render.resolution_x, sc.render.resolution_y = 560, 520
    setup_cycles(sc, 700, 560, 24)
    fa = bpy.data.actions["Walk"]
    qa = [a for a in newacts if a.name.startswith("Walk")][0]
    for ob, act in ((f_arm, fa), (q_arm, qa)):
        ad = ob.animation_data or ob.animation_data_create(); ad.action = act
        if hasattr(ad, "action_slot") and len(act.slots): ad.action_slot = act.slots[0]
    outs = []
    for k, t in enumerate((0.0, 0.2, 0.4, 0.5, 0.7, 0.9)):
        sc.frame_set(int(round(t * 30)))
        for o in [o for o in bpy.data.objects if o.type == "CAMERA"]: bpy.data.objects.remove(o)
        camera((12.0, 1.5, 1.4), (0, 1.5, 1.35), lens=70)
        p = os.path.join(outdir, f"_w{k}.png"); render(sc, p); outs.append(p)
    ims = [Image.open(p).convert("RGB") for p in outs]
    sheet = Image.new("RGB", (700 * 3, 560 * 2))
    for k, im in enumerate(ims): sheet.paste(im, ((k % 3) * 700, (k // 3) * 560))
    sheet.save(os.path.join(outdir, "molly_walk_retarget_vs_quaternius.png"))
    for p in outs: os.remove(p)


def do_poses():
    sc = fresh(); world(sc); lights((0, 0, 1.3))
    setup_cycles(sc, 420, 700, max(24, SAMPLES - 8))
    set_emotion("happy")
    outs, labels = [], []
    for act, fr in (("Idle", 0), ("Walk", 0), ("Walk", 22), ("Run", 5), ("Jump_Idle", 10), ("Wave", 9), ("Punch", 4), ("Death", 36)):
        set_pose(act, fr)
        camera((6.0, -9.0, 1.4), (0, 0, 1.3), lens=70)
        p = os.path.join(outdir, f"_po_{act}_{fr}.png"); render(sc, p); outs.append(p); labels.append(f"{act} f{fr}")
        for o in [o for o in bpy.data.objects if o.type == "CAMERA"]: bpy.data.objects.remove(o)
    from PIL import Image
    ims = [Image.open(p).convert("RGB") for p in outs]
    sheet = Image.new("RGB", (420 * 4, 700 * 2))
    for k, im in enumerate(ims): sheet.paste(im, ((k % 4) * 420, (k // 4) * 700))
    sheet.save(os.path.join(outdir, "molly_poses.png"))
    for p in outs: os.remove(p)


def do_chest():
    """clothes + plaits close-ups: front, 3/4 and back at chest height, 700 x 900, then a mid-body 3/4 for skirt / shoes"""
    sc = fresh(); world(sc); lights((0, 0, 1.6))
    setup_cycles(sc, 700, 900, SAMPLES + 14)
    reset_pose()
    set_emotion("neutral")
    outs = []
    for name, ang, z, tz, dist, lens in (("front", 0, 1.80, 1.78, 5.5, 110), ("q", 38, 1.80, 1.78, 5.5, 110), ("back", 180, 1.90, 1.88, 5.5, 100),
                                         ("low", 30, 0.95, 0.85, 7.0, 90)):
        a = math.radians(ang)
        camera((dist * math.sin(a), -dist * math.cos(a), z), (0, 0, tz), lens=lens)
        p = os.path.join(outdir, f"molly_closeup_{name}.png"); render(sc, p); outs.append(p)
        for o in [o for o in bpy.data.objects if o.type == "CAMERA"]: bpy.data.objects.remove(o)
    tile(outs, os.path.join(outdir, "molly_closeups.png"), ["front", "3/4", "back", "legs 3/4"])


{"turntable": do_turntable, "chest": do_chest, "face": do_face, "emotions": do_emotions, "px64": do_px64, "walk": do_walk, "silhouette": do_silhouette, "poses": do_poses}[mode]()
print("done", mode)
