"""(Copied unchanged from Molly v2, art/models/molly/src/molly_retarget.py.)
Retarget the Quaternius UAL clips of client/public/models/astro_frog.glb (CC0, Ultimate Space Kit) onto Molly's skeleton.

Why a retarget and not the same skeleton: the Quaternius rest pose is a crouched frog (bent knees, tilted hips, arms at ~45 deg) with 44 bones
(finger chains, IK foot/pole targets, Body above Hips). Molly is an upright, slim character with a 20-bone skeleton; the same bone NAMES are kept
where the bone exists, so the game's clip names and the `Head` bone still work.

Method (world-space delta retarget, 'rest-pose correction' = the Quaternius Idle frame 0):
  D_b(t) = G_q_b(t) * G_q_b(idle0)^-1                  world rotation delta of the source bone from its own neutral pose
  G_f_b(t) = D_b(t) * G_f_b(rest)                       the same delta applied to Molly's bone in Molly's rest pose
  local basis Q_b = Rrel_b^-1 * G_f_parent(t)^-1 * G_f_b(t)
  hinge joints (knee, elbow): reduced to a single bend about the world X axis and clamped to the human range, so the straight Molly rest pose
  never hyper-extends. Hips translation = Quaternius Hips world displacement from idle0, scaled by the hip-height ratio.
Pure numpy; bpy is only used by the caller (molly_build.py) to write the keys.
"""
import json, struct, math
import numpy as np

C = np.array([[1, 0, 0], [0, 0, -1], [0, 1, 0]], float)   # glTF (Y up, +Z forward) -> Blender (Z up, -Y forward)


def quat_mat(q):
    x, y, z, w = q
    return np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
                     [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
                     [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])


def slerp(a, b, t):
    a = np.asarray(a, float); b = np.asarray(b, float)
    d = float(np.dot(a, b))
    if d < 0: b = -b; d = -d
    if d > 0.9995:
        r = a + (b - a) * t
        return r / np.linalg.norm(r)
    th = math.acos(d)
    return (math.sin((1 - t) * th) * a + math.sin(t * th) * b) / math.sin(th)


class Source:
    def __init__(self, path):
        f = open(path, "rb").read()
        n = struct.unpack("<I", f[12:16])[0]
        self.j = json.loads(f[20:20 + n])
        self.blob = f[20 + n + 8:]
        self.nodes = self.j["nodes"]
        self.name = {nd["name"]: i for i, nd in enumerate(self.nodes)}
        self.parent = {}
        for i, nd in enumerate(self.nodes):
            for c in nd.get("children", []):
                self.parent[c] = i
        self.order = []
        roots = [i for i in range(len(self.nodes)) if i not in self.parent]
        stack = list(roots)
        while stack:
            i = stack.pop(0); self.order.append(i); stack += self.nodes[i].get("children", [])
        self.anims = {}
        for a in self.j["animations"]:
            ch = {}
            for c in a["channels"]:
                s = a["samplers"][c["sampler"]]
                ch[(c["target"]["node"], c["target"]["path"])] = (self.acc(s["input"]).ravel(), self.acc(s["output"]))
            self.anims[a["name"]] = ch

    def acc(self, i):
        a = self.j["accessors"][i]; bv = self.j["bufferViews"][a["bufferView"]]
        nc = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4}[a["type"]]
        off = bv.get("byteOffset", 0) + a.get("byteOffset", 0)
        return np.frombuffer(self.blob, dtype="<f4", count=a["count"] * nc, offset=off).reshape(a["count"], nc).astype(float)

    def times(self, anim):
        ch = self.anims[anim]
        t = np.unique(np.concatenate([v[0] for v in ch.values()]))
        return t

    def fk(self, anim, t):
        """world (R 3x3 Blender frame, position Blender frame) per node name at time t of clip `anim`"""
        ch = self.anims[anim]
        W = {}
        for i in self.order:
            nd = self.nodes[i]
            R = quat_mat(nd.get("rotation", [0, 0, 0, 1])); tr = np.array(nd.get("translation", [0, 0, 0]), float)
            k = (i, "rotation")
            if k in ch:
                times, val = ch[k]
                idx = int(np.clip(np.searchsorted(times, t) - 1, 0, len(times) - 1)); j2 = min(idx + 1, len(times) - 1)
                u = 0.0 if j2 == idx else float(np.clip((t - times[idx]) / (times[j2] - times[idx]), 0, 1))
                R = quat_mat(slerp(val[idx], val[j2], u))
            k = (i, "translation")
            if k in ch:
                times, val = ch[k]
                tr = np.array([np.interp(t, times, val[:, c]) for c in range(3)])
            if i in self.parent:
                Rp, pp = W[self.parent[i]]
                W[i] = (Rp @ R, pp + Rp @ tr)
            else:
                W[i] = (R, tr)
        out = {}
        for nm, i in self.name.items():
            R, p = W[i]
            out[nm] = (C @ R @ C.T, C @ p)
        return out


SRC_OF = {"Hand.L": "Middle1.L", "Hand.R": "Middle1.R"}   # Molly has a Hand bone, the source has finger chains: use the middle finger root
HINGE = {"LowerLeg.L": +1, "LowerLeg.R": +1, "LowerArm.L": -1, "LowerArm.R": -1}   # +1: positive X rotation bends (knee back), -1 elbow forward


def rot_x(a):
    c, s = math.cos(a), math.sin(a)
    return np.array([[1, 0, 0], [0, c, -s], [0, s, c]])


def retarget_clip(src, clip, bones, rest, parent, hips_height, fps=30.0, hinge_gain=1.0, ref_clip="Idle"):
    """bones: ordered list (parents first); rest: name -> Molly rest rotation (3x3, armature space); parent: name -> parent name or None.
    Returns (frames, {frame: {bone: (quat wxyz, loc xyz or None)}})"""
    ref = src.fk(ref_clip, 0.0)
    times = src.times(clip)
    q_hips0 = ref["Hips"][1]
    # source hips height (world y of the glTF Y-up = Blender z) at rest, for the translation scale
    k_loc = hips_height / max(0.2, q_hips0[2])
    res = {}
    for t in times:
        cur = src.fk(clip, float(t))
        G = {}
        keys = {}
        for b in bones:
            sn = SRC_OF.get(b, b)
            D = cur[sn][0] @ ref[sn][0].T
            Gt = D @ rest[b]
            p = parent[b]
            Rrel = rest[b] if p is None else rest[p].T @ rest[b]
            Gp = np.eye(3) if p is None else G[p]
            Q = Rrel.T @ Gp.T @ Gt
            if b in HINGE:
                Qw = rest[b] @ Q @ rest[b].T
                ax = math.atan2(Qw[2, 1], Qw[2, 2])
                ax = max(0.0, ax * HINGE[b]) * HINGE[b] * hinge_gain
                Q = rest[b].T @ rot_x(ax) @ rest[b]
            G[b] = Gp @ Rrel @ Q
            loc = None
            if b == "Hips":
                d = (cur["Hips"][1] - q_hips0) * k_loc
                loc = rest[b].T @ d
            keys[b] = (mat_to_quat(Q), loc)
        res[float(t)] = keys
    return res


def mat_to_quat(R):
    t = np.trace(R)
    if t > 0:
        s = math.sqrt(t + 1) * 2; w = 0.25 * s
        x = (R[2, 1] - R[1, 2]) / s; y = (R[0, 2] - R[2, 0]) / s; z = (R[1, 0] - R[0, 1]) / s
    elif R[0, 0] > R[1, 1] and R[0, 0] > R[2, 2]:
        s = math.sqrt(1 + R[0, 0] - R[1, 1] - R[2, 2]) * 2; w = (R[2, 1] - R[1, 2]) / s; x = 0.25 * s
        y = (R[0, 1] + R[1, 0]) / s; z = (R[0, 2] + R[2, 0]) / s
    elif R[1, 1] > R[2, 2]:
        s = math.sqrt(1 + R[1, 1] - R[0, 0] - R[2, 2]) * 2; w = (R[0, 2] - R[2, 0]) / s; x = (R[0, 1] + R[1, 0]) / s
        y = 0.25 * s; z = (R[1, 2] + R[2, 1]) / s
    else:
        s = math.sqrt(1 + R[2, 2] - R[0, 0] - R[1, 1]) * 2; w = (R[1, 0] - R[0, 1]) / s; x = (R[0, 2] + R[2, 0]) / s
        y = (R[1, 2] + R[2, 1]) / s; z = 0.25 * s
    q = np.array([w, x, y, z])
    return q / np.linalg.norm(q)
