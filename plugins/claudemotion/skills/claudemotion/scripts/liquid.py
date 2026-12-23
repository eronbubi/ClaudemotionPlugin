"""A real 2D liquid for a film: runs a fluid simulation once and stores it for templates/engine/liquidkit.js.

  python liquid.py run liquid/scene.json          -> liquid/scene.bin, scene.sdf.bin, scene.js   (20 to 60 s for 6 s of film)
  python liquid.py example liquid/scene.json      writes a small scene to start from

The scene (all lengths in page pixels, y points down, times in seconds):
  { "w": 1080, "h": 1920, "seconds": 5, "spacing": 6, "gravity": 1800, "walls": "lrb",
    "emit":    [ { "t": 0, "circle": [540, 300, 160], "v": [0, 200] }, { "t": 1.0, "rect": [100, 100, 300, 80] },
                 { "from": 1.2, "to": 2.6, "jet": [540, -40, 46], "v": [0, 1500] }, { "t": 0, "text": "FALL", "size": 300, "at": [540, 500] } ],
    "solids":  [ { "circle": [300, 1100, 120] }, { "box": [760, 1200, 420, 40], "deg": 20, "spin": 1.5 }, { "text": "NO", "size": 420, "at": [540, 1500] } ],
    "targets": [ { "t": 2.6, "text": "FLOW", "size": 360, "at": [540, 960] }, { "t": 3.9, "mask": "logo.png" } ] }

emit     liquid that appears; "jet" keeps pouring from a circle between "from" and "to".
solids   things in the way (at most 12 circles and boxes, plus words and masks). "spin" turns a box, radians per second.
targets  from this moment the whole liquid runs into this word or picture (white or opaque = inside); "free": true lets it fall again.
Words use "font" (a .ttf/.otf path; default a bold system font). Masks are PNG files next to the scene, the size of the page.

Traps: thin splashes look like sand if "spacing" is too large (5 to 7 is right for 1080 wide); a target needs enough
liquid to fill it, the kit scales the volume, but below about 60 % of the area it looks thin. Needs numba and scipy.
"""
import argparse
import json
import sys
import time
from pathlib import Path

import numpy as np

EXAMPLE = {"w": 1080, "h": 1920, "seconds": 4.5, "spacing": 5.5, "gravity": 1800, "walls": "lrb",
           "emit": [{"t": 0, "circle": [540, 260, 230], "v": [0, 300]}],
           "solids": [{"box": [540, 1000, 420, 44], "deg": 0, "spin": 2.2}],
           "targets": [{"t": 2.2, "text": "FLOW", "size": 310, "at": [540, 960]}]}
FONTS = ["C:/Windows/Fonts/ariblk.ttf", "C:/Windows/Fonts/arialbd.ttf", "/System/Library/Fonts/Supplemental/Arial Black.ttf", "/System/Library/Fonts/Supplemental/Arial Bold.ttf", "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"]

try:
    from numba import njit, prange, set_num_threads, get_num_threads
    from scipy.ndimage import distance_transform_edt as edt
    from scipy.spatial import cKDTree
except ImportError:
    sys.exit("liquid.py needs numba and scipy: python -m pip install numba scipy (ask the user before installing)")


@njit(fastmath=True)
def samp(D, x, y):
    x = min(max(x, 0.0), D.shape[1] - 1.001); y = min(max(y, 0.0), D.shape[0] - 1.001)
    i = int(x); j = int(y); u = x - i; v = y - j
    return (D[j, i] * (1 - u) + D[j, i + 1] * u) * (1 - v) + (D[j + 1, i] * (1 - u) + D[j + 1, i + 1] * u) * v


@njit(fastmath=True)
def solid(x, y, t, P, D, has):
    """Distance to the nearest solid (negative inside) and its speed there. P: kind, cx, cy, a, b, angle, spin."""
    d = 1e9; vx = 0.0; vy = 0.0
    for k in range(P.shape[0]):
        dx = x - P[k, 1]; dy = y - P[k, 2]
        if P[k, 0] == 0:
            q = np.sqrt(dx * dx + dy * dy) - P[k, 3]
        else:
            a = P[k, 5] + P[k, 6] * t; c = np.cos(a); s = np.sin(a)
            u = abs(dx * c + dy * s) - P[k, 3] / 2; v = abs(-dx * s + dy * c) - P[k, 4] / 2
            q = np.sqrt(max(u, 0.0) ** 2 + max(v, 0.0) ** 2) + min(max(u, v), 0.0)
        if q < d:
            d = q; vx = -P[k, 6] * dy; vy = P[k, 6] * dx
    if has:
        q = samp(D, x / 2, y / 2)
        if q < d:
            d = q; vx = 0.0; vy = 0.0
    return d, vx, vy


@njit(fastmath=True, parallel=True)
def grid_op(gm, gv, dt, g, dx, ox, oy, t, P, D, has, wl, wr, wb, damp):
    nx, ny = gm.shape
    for i in prange(nx):
        for j in range(ny):
            m = gm[i, j]
            if m <= 0:
                continue
            vx = gv[i, j, 0] / m * damp; vy = (gv[i, j, 1] / m + g * dt) * damp; x = ox + i * dx; y = oy + j * dx
            if has or P.shape[0]:
                d, wx, wy = solid(x, y, t, P, D, has)
                if d < 6:
                    e = 3.0
                    ax = solid(x + e, y, t, P, D, has)[0] - solid(x - e, y, t, P, D, has)[0]
                    ay = solid(x, y + e, t, P, D, has)[0] - solid(x, y - e, t, P, D, has)[0]
                    ln = np.sqrt(ax * ax + ay * ay) + 1e-6; ax /= ln; ay /= ln
                    rx = vx - wx; ry = vy - wy; vn = rx * ax + ry * ay
                    if vn < 0:
                        rx -= vn * ax; ry -= vn * ay
                    if d < -8 and vn < 200:
                        rx += ax * 200; ry += ay * 200
                    vx = rx + wx; vy = ry + wy
            if x < wl and vx < 0: vx = 0
            if x > wr and vx > 0: vx = 0
            if y > wb and vy > 0: vy = 0
            gv[i, j, 0] = vx; gv[i, j, 1] = vy


@njit(fastmath=True)
def p2g(x, v, C, J, act, gm, gv, dx, ox, oy, dt, c2):
    gm[:] = 0; gv[:] = 0; nx, ny = gm.shape; inv = 1 / dx
    for p in range(x.shape[0]):
        if act[p] != 1:
            continue
        bx = (x[p, 0] - ox) * inv; by = (x[p, 1] - oy) * inv; i = int(bx - 0.5); j = int(by - 0.5)
        if not (i >= 1 and j >= 1 and i <= nx - 4 and j <= ny - 4):
            act[p] = 2; continue
        fx = bx - i; fy = by - j
        wx = (0.5 * (1.5 - fx) ** 2, 0.75 - (fx - 1) ** 2, 0.5 * (fx - 0.5) ** 2)
        wy = (0.5 * (1.5 - fy) ** 2, 0.75 - (fy - 1) ** 2, 0.5 * (fy - 0.5) ** 2)
        s = -dt * 4 * inv * inv * c2 * (J[p] - 1); a00 = s + C[p, 0, 0]; a11 = s + C[p, 1, 1]
        for a in range(3):
            for b in range(3):
                qx = (a - fx) * dx; qy = (b - fy) * dx; w = wx[a] * wy[b]
                gm[i + a, j + b] += w
                gv[i + a, j + b, 0] += w * (v[p, 0] + a00 * qx + C[p, 0, 1] * qy)
                gv[i + a, j + b, 1] += w * (v[p, 1] + C[p, 1, 0] * qx + a11 * qy)


@njit(fastmath=True, parallel=True)
def g2p(x, v, C, J, act, gv, dx, ox, oy, dt, tgt, ks, kd, jmax):
    inv = 1 / dx
    for p in prange(x.shape[0]):
        if act[p] != 1:
            continue
        bx = (x[p, 0] - ox) * inv; by = (x[p, 1] - oy) * inv; i = int(bx - 0.5); j = int(by - 0.5); fx = bx - i; fy = by - j
        wx = (0.5 * (1.5 - fx) ** 2, 0.75 - (fx - 1) ** 2, 0.5 * (fx - 0.5) ** 2)
        wy = (0.5 * (1.5 - fy) ** 2, 0.75 - (fy - 1) ** 2, 0.5 * (fy - 0.5) ** 2)
        vx = 0.0; vy = 0.0; a = 0.0; b = 0.0; c = 0.0; d = 0.0
        for m in range(3):
            for n in range(3):
                w = wx[m] * wy[n]; gx = gv[i + m, j + n, 0]; gy = gv[i + m, j + n, 1]; vx += w * gx; vy += w * gy
                q = 4 * inv * w; a += q * gx * (m - fx); b += q * gx * (n - fy); c += q * gy * (m - fx); d += q * gy * (n - fy)
        if ks > 0:
            vx += (ks * (tgt[p, 0] - x[p, 0]) - kd * vx) * dt; vy += (ks * (tgt[p, 1] - x[p, 1]) - kd * vy) * dt
        C[p, 0, 0] = a; C[p, 0, 1] = b; C[p, 1, 0] = c; C[p, 1, 1] = d
        J[p] = min(max(J[p] * (1 + dt * (a + d)), 0.6), jmax)
        v[p, 0] = vx; v[p, 1] = vy; x[p, 0] += vx * dt; x[p, 1] += vy * dt


def picture(q, S, root):
    """The mask of a word or a PNG as a bool array the size of the page."""
    from PIL import Image, ImageDraw, ImageFont
    w, h = S["w"], S["h"]
    if "mask" in q:
        im = Image.open(root / q["mask"]); im = im.getchannel("A") if im.mode == "RGBA" and im.getchannel("A").getextrema()[0] < 255 else im.convert("L")
        return np.asarray(im.resize((w, h), Image.BOX)) > 127
    im = Image.new("L", (w, h)); path = q.get("font") or next((f for f in FONTS if Path(f).exists()), None)
    if not path:
        sys.exit('no bold font found: give "font": "<path to .ttf>"')
    p = root / path if (root / path).exists() else Path(path)
    ImageDraw.Draw(im).multiline_text(tuple(q.get("at", [w / 2, h / 2])), q["text"], fill=255, font=ImageFont.truetype(str(p), q.get("size", 300)), anchor="mm", align="center", spacing=q.get("line", 0))
    a = np.asarray(im) > 127
    if not a.any():
        sys.exit(f"nothing visible: {q}")
    if a[:, 0].any() or a[:, -1].any() or a[0].any() or a[-1].any():
        print(f"note: {q.get('text')!r} touches the edge of the frame, use a smaller size", flush=True)
    return a


def sdf(a):
    d = np.where(a, -(edt(a) - 0.5), edt(~a) - 0.5); h, w = d.shape
    return d[: h // 2 * 2, : w // 2 * 2].reshape(h // 2, 2, w // 2, 2).mean((1, 3))


def hexfill(inside, box, sp, rng):
    x0, y0, x1, y1 = box
    rows = [np.stack([xs := np.arange(x0 + (k % 2) * sp / 2, x1, sp), np.full_like(xs, y)], 1) for k, y in enumerate(np.arange(y0, y1, sp * 0.866))]
    q = np.concatenate(rows).astype(np.float64); q += rng.uniform(-0.12, 0.12, q.shape) * sp
    return q[inside(q)]


def in_mask(a):
    return lambda R: a[np.clip(R[:, 1].astype(int), 0, a.shape[0] - 1), np.clip(R[:, 0].astype(int), 0, a.shape[1] - 1)]


def emitters(S, root, rng):
    sp, X, V, T = S["spacing"], [], [], []
    for e in S["emit"]:
        v = np.array(e.get("v", [0, 0]), float)
        if "jet" in e:
            x, y, r = e["jet"]; speed = max(50.0, float(np.hypot(*v))); n = v / speed; side = np.array([-n[1], n[0]]); row = sp * 0.866
            for k, ts in enumerate(np.arange(e["from"], e["to"], row / speed)):
                s = np.arange(-r + (k % 2) * sp / 2, r, sp); X.append(np.array([x, y]) + s[:, None] * side); V.append(np.tile(v * rng.uniform(0.98, 1.02), (len(s), 1))); T.append(np.full(len(s), ts))
            continue
        if "circle" in e:
            x, y, r = e["circle"]; q = hexfill(lambda R: np.hypot(R[:, 0] - x, R[:, 1] - y) < r, (x - r, y - r, x + r, y + r), sp, rng)
        elif "rect" in e:
            x, y, w, h = e["rect"]; q = hexfill(lambda R: np.ones(len(R), bool), (x, y, x + w, y + h), sp, rng)
        else:
            q = hexfill(in_mask(picture(e, S, root)), (0, 0, S["w"], S["h"]), sp, rng)
        X.append(q); V.append(np.tile(v, (len(q), 1))); T.append(np.full(len(q), e.get("t", 0)))
    return np.concatenate(X), np.concatenate(V), np.concatenate(T)


def assign(x, Y, rng):
    """Every particle gets its own place in Y; neighbours stay neighbours and the ways are short."""
    n = len(x); src = x.copy()
    for _ in range(90):
        th = rng.uniform(0, np.pi); d = np.array([np.cos(th), np.sin(th)]); a, b = np.argsort(src @ d), np.argsort(Y @ d)
        src[a] += ((Y @ d)[b] - (src @ d)[a])[:, None] * d * 0.9
    free, out, todo = np.ones(n, bool), np.full(n, -1), np.arange(n)
    while len(todo):
        fi = np.where(free)[0]; _, j = cKDTree(Y[fi]).query(src[todo]); u, k = np.unique(j, return_index=True)
        out[todo[k]] = fi[u]; free[fi[u]] = False; todo = np.delete(todo, k)
    return Y[out]


def simulate(path):
    root = path.parent; S = json.loads(path.read_text(encoding="utf-8")); S = {**{"w": 1080, "h": 1920, "seconds": 5, "spacing": 6, "gravity": 1800, "walls": "lrb", "emit": [], "solids": [], "targets": [], "seed": 1}, **S}
    set_num_threads(min(6, get_num_threads())); rng = np.random.default_rng(S["seed"]); W, H, sp = S["w"], S["h"], float(S["spacing"])
    if not S["emit"]:
        sys.exit("the scene has no liquid: add something to emit")
    P = np.array([[0, *q["circle"], 0, 0, 0] if "circle" in q else [1, *q["box"], np.radians(q.get("deg", 0)), q.get("spin", 0)] for q in S["solids"] if "circle" in q or "box" in q], float).reshape(-1, 7)
    if len(P) > 12:
        sys.exit("at most 12 circles and boxes")
    words = [picture(q, S, root) for q in S["solids"] if "text" in q or "mask" in q]; has = bool(words); D = sdf(np.any(words, 0)) if has else np.zeros((2, 2))
    x, v, T0 = emitters(S, root, rng); n = len(x); C = np.zeros((n, 2, 2)); J = np.ones(n); act = np.zeros(n, np.int64); vol = cell = sp * sp * 0.866
    dx = max(8.0, sp * 1.7); m = 300.0; ox, oy = -m, -m; gm = np.zeros((int((W + 2 * m) / dx) + 4, int((H + 2 * m) / dx) + 4)); gv = np.zeros((*gm.shape, 2)); far = 1e9
    wl, wr, wb = (3.0 if "l" in S["walls"] else -far), (W - 3.0 if "r" in S["walls"] else far), (H - 3.0 if "b" in S["walls"] else far)
    targets = sorted(S["targets"], key=lambda q: q["t"]); layers = []; areas = []
    for q in targets:
        a = None if q.get("free") else picture(q, S, root); layers.append(a); areas.append(0 if a is None else int(a.sum()))
    fps, sub = 60, 44; dt = 1 / fps / sub; c2 = float(S.get("stiff", 7500)) ** 2; tg = np.zeros((n, 2)); si, ks, ts, F, VO = -1, 0.0, 0.0, [], []; t = 0.0; w0 = time.time()
    print(f"{n} particles, {int(S['seconds'] * fps)} frames", flush=True)
    if n > 60000:
        print("that is a lot: raise spacing if it takes too long", flush=True)
    for f in range(int(S["seconds"] * fps)):
        act[(act == 0) & (T0 <= t + 1e-6)] = 1; q = np.clip((x + 400) * 10, 0, 65534).round(); q[act != 1] = 65535; F.append(q.astype("<u2")); VO.append(round(float(vol), 3))
        if si + 1 < len(targets) and t >= targets[si + 1]["t"] - 1e-6:
            si += 1; ts = t
            if layers[si] is not None:
                live = np.where(act == 1)[0]; a = layers[si]; k = len(live); s1 = np.sqrt(areas[si] / k / 0.866) * 0.985
                Y = hexfill(in_mask(a), (0, 0, W, H), s1, rng); Y = Y[rng.permutation(len(Y))]; Y = Y[:k] if len(Y) >= k else np.concatenate([Y, Y[rng.integers(0, len(Y), k - len(Y))] + rng.uniform(-1, 1, (k - len(Y), 2))])
                tg[live] = assign(x[live], Y, rng); e = tg[live] - x[live]
                v[live] += np.stack([-e[:, 1], e[:, 0]], 1) * 1.4 * np.sin(x[live][:, :1] * 0.012 + si) + rng.normal(0, 50, e.shape)
        on = si >= 0 and layers[si] is not None
        if on:
            u = min(1, max(0, (t - ts - 0.02) / 0.32)); ks = 60 + 560 * u * u; kd = (0.55 + 0.45 * u) * 2 * np.sqrt(ks); goal = areas[si] / max(1, int((act == 1).sum()))
        else:
            ks = kd = 0.0; goal = cell if si >= 0 else vol
        nv = vol + (goal - vol) * 0.09; J *= vol / nv; vol = nv
        for _ in range(sub):
            p2g(x, v, C, J, act, gm, gv, dx, ox, oy, dt, c2); grid_op(gm, gv, dt, 300.0 if on else S["gravity"], dx, ox, oy, t, P[:0] if on else P, D, has and not on, wl, wr, wb, 0.9999); g2p(x, v, C, J, act, gv, dx, ox, oy, dt, tg, ks, kd, 1.02 if on else 1.003); t += dt
        if not np.isfinite(x[act == 1]).all():
            sys.exit(f"the simulation blew up at {t:.2f} s: lower the speeds or \"stiff\" (default 7500)")
        if f % 60 == 59:
            print(f"  {t:.1f} s of film, {time.time() - w0:.0f} s gone, {int((act == 1).sum())} in motion, fastest {int(np.abs(v[act == 1]).max())} px/s", flush=True)
    np.stack(F).tofile(path.with_suffix(".bin")); L = [-sdf(a) if a is not None else np.full((H // 2, W // 2), -99.0) for a in layers] + ([-D] if has else [])
    if L:
        np.clip(np.stack(L), -200, 200).astype("<f2").tofile(path.with_suffix(".sdf.bin"))
    info = {"name": path.stem, "w": W, "h": H, "fps": fps, "frames": len(F), "n": n, "spacing": sp, "vol": VO, "layers": len(L), "solidLayer": len(layers) if has else -1, "solids": P.round(4).tolist(), "targets": [{"t": q["t"], "free": bool(q.get("free"))} for q in targets]}
    path.with_suffix(".js").write_text(f"(window.LIQUID = window.LIQUID || {{}})[{json.dumps(path.stem)}] = {json.dumps(info)};\n", encoding="utf-8")
    print(f"liquid ok: {len(F)} frames, {n} particles, {path.with_suffix('.bin').stat().st_size / 1e6:.0f} MB in {time.time() - w0:.0f} s -> {path.with_suffix('.js')}")


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("cmd", choices=["run", "example"]); ap.add_argument("scene"); a = ap.parse_args(); p = Path(a.scene)
    if a.cmd == "example":
        if p.exists():
            sys.exit(f"{p} exists already")
        p.parent.mkdir(parents=True, exist_ok=True); p.write_text(json.dumps(EXAMPLE, indent=1), encoding="utf-8"); print("written:", p)
    else:
        simulate(p)
