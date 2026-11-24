"""Load the MakeHuman base mesh (CC0, makehumancommunity/makehuman, commit a8bc2d54), apply the caucasian-female-child macro target, write npz.
Reads from a read-only clone; nothing in the clone is modified (see ../mh_source/CC0_NOTICE.md). Output: build/mh_child.npz."""
import os
import numpy as np

MH = "/tmp/claude-0/mh/makehuman/data"
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "build", "mh_child.npz")
NBODY = 13380


def load_obj():
    v, vt, faces, cur = [], [], [], None
    for ln in open(os.path.join(MH, "3dobjs/base.obj")):
        if ln.startswith("v "): v.append([float(x) for x in ln.split()[1:4]])
        elif ln.startswith("vt "): vt.append([float(x) for x in ln.split()[1:3]])
        elif ln.startswith("g "): cur = ln.split()[1]
        elif ln.startswith("f ") and cur == "body":
            faces.append([[int(i) - 1 for i in tok.split("/")] for tok in ln.split()[1:]])
    return np.array(v), np.array(vt), faces


def load_target(name, n=NBODY):
    d = np.zeros((n, 3))
    for ln in open(os.path.join(MH, "targets", name)):
        if ln.startswith("#") or not ln.strip(): continue
        p = ln.split()
        i = int(p[0])
        if i < n: d[i] = [float(x) for x in p[1:4]]
    return d


def joints():
    V, out, cur = [], {}, None
    lines = open(os.path.join(MH, "3dobjs/base.obj")).readlines()
    for ln in lines:
        if ln.startswith("v "): V.append([float(x) for x in ln.split()[1:4]])
    V = np.array(V)
    for ln in lines:
        if ln.startswith("g "): cur = ln.split()[1]
        elif ln.startswith("f ") and cur and cur.startswith("joint-"):
            out.setdefault(cur, set()).update(int(t.split("/")[0]) - 1 for t in ln.split()[1:])
    return {k: V[sorted(s)].mean(axis=0) for k, s in out.items()}, V


if __name__ == "__main__":
    v, vt, faces = load_obj()
    J, Vall = joints()
    P0 = v[:NBODY]
    P = P0 + load_target("macrodetails/caucasian-female-child.target")
    np.savez(OUT, P=P, P0=P0, vt=vt, fv=np.array([[a[0] for a in f] for f in faces]), ft=np.array([[a[1] for a in f] for f in faces]))
    print("child bbox", P.min(0), P.max(0), "| base bbox", P0.min(0), P0.max(0))
    for k in ("joint-l-eye", "joint-r-eye", "joint-pelvis", "joint-l-ankle"):
        print(k, J[k])
