"""Take a reference video apart so it can be remade shot by shot with the user's product.

  python remake.py analyze <video> [--project .] [--threshold 0.3] [--every 0.5] [--min-shot 0.25]
  python remake.py frames  <t0> <t1> [--every 0.1] [--project .]
  python remake.py compare <new video> [--project .] [--out remake/compare.mp4]

analyze  finds every cut, then per shot: start, end, length, keyframes every --every s,
         a contact strip, the 5 main colors, brightness, and the camera motion measured
         from the pixels (static, pan, tilt, push in, pull out, fast/handheld, or content
         that moves inside a still frame). Also extracts the sound (remake/audio.wav).
         Writes remake/ref.json, remake/shots/sNN_*.jpg, remake/strips/sNN.jpg and
         remake/overview.jpg (the first frame of every shot with its number and time).
frames   dense frames of one moment (frame-by-frame look at a fast transition)
compare  the reference and the remake side by side (remake/compare.mp4) plus a sheet with
         both at the middle of every reference shot (remake/compare.jpg)

The reference is a blueprint for timing, shot sizes, camera moves, composition and pacing.
Its footage, logos, product, slogans, music and voice are never copied into the remake.
"""
import argparse
import json
import re
import subprocess
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont


def probe(path):
    out = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "stream=codec_type,width,height,avg_frame_rate,duration:format=duration",
                          "-of", "json", str(path)], capture_output=True, text=True, check=True).stdout
    j = json.loads(out)
    v = next(s for s in j["streams"] if s["codec_type"] == "video")
    n, d = v.get("avg_frame_rate", "30/1").split("/")
    fps = float(n) / float(d) if float(d) else 30.0
    # the picture can end before the sound: use the video stream's own length when known
    dur = float(v.get("duration") or j["format"]["duration"])
    return {"w": int(v["width"]), "h": int(v["height"]), "fps": round(fps, 3), "duration": dur,
            "audio": any(s["codec_type"] == "audio" for s in j["streams"])}


def cuts(path, threshold, fps):
    """Cut times. Two detectors, merged: ffmpeg's scene score (photographic footage) and
    a spike detector on the frame-to-frame pixel change of a small gray copy, which also
    finds hard cuts in motion graphics where both shots share one background color.
    A cut is a single-frame spike well above the change around it; morphs, fades and
    camera moves rise gradually and are not cuts."""
    r = subprocess.run(["ffmpeg", "-hide_banner", "-i", str(path), "-vf", f"select='gt(scene,{threshold})',showinfo", "-an", "-f", "null", "-"],
                       capture_output=True, text=True)
    found = [float(m.group(1)) for m in re.finditer(r"pts_time:([0-9.]+)", r.stderr)]
    rate = min(60.0, fps or 30.0)
    w, h = 96, 54
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(path), "-vf", f"fps={rate},scale={w}:{h},format=gray", "-f", "rawvideo", "-"],
                         capture_output=True, check=True).stdout
    fr = np.frombuffer(raw, dtype=np.uint8).reshape(-1, h, w).astype(np.int16)
    if len(fr) > 2:
        d = np.abs(np.diff(fr, axis=0)).mean(axis=(1, 2))      # change from frame k to k+1
        win = max(3, int(rate * 0.4))
        for k in range(len(d)):
            lo, hi = max(0, k - win), min(len(d), k + win + 1)
            around = np.concatenate([d[lo:k], d[k + 1:hi]])
            base = float(np.median(around)) if len(around) else 0.0
            if d[k] >= 6.0 and d[k] > 4.0 * base + 2.0 and d[k] == d[lo:hi].max():
                found.append((k + 1) / rate)
    found.sort()
    merged = []
    for t in found:
        if not merged or t - merged[-1] > 0.12:
            merged.append(t)
    return merged


def grab(path, t, w=None):
    from io import BytesIO
    vf = ["-vf", f"scale={w}:-2"] if w else []
    for back in (0, 0.1, 0.25, 0.5, 1.0):   # near the end a seek can land past the last frame
        raw = subprocess.run(["ffmpeg", "-v", "error", "-ss", f"{max(0, t - back):.3f}", "-i", str(path), "-frames:v", "1", *vf, "-f", "image2pipe", "-c:v", "png", "-"],
                             capture_output=True, check=True).stdout
        if raw:
            return Image.open(BytesIO(raw)).convert("RGB")
    raise RuntimeError(f"no frame at {t:.2f} s in {path}")


def shift(a, b):
    """global translation between two gray images by phase correlation (pixels)"""
    A, B = np.fft.fft2(a), np.fft.fft2(b)
    R = A * np.conj(B)
    R /= np.abs(R) + 1e-9
    r = np.abs(np.fft.ifft2(R))
    y, x = np.unravel_index(np.argmax(r), r.shape)
    h, w = a.shape
    if y > h // 2:
        y -= h
    if x > w // 2:
        x -= w
    return float(x), float(y), float(r.max())


def gray(im, size=(192, 108)):
    g = np.asarray(im.convert("L").resize(size, Image.BILINEAR), dtype=np.float64)
    g -= g.mean()
    win = np.outer(np.hanning(size[1]), np.hanning(size[0]))
    return g * win


def motion(path, t0, t1):
    """camera motion inside a shot from frames 0.1 s apart (in % of the frame per second)"""
    n = max(2, min(12, int((t1 - t0) / 0.1)))
    ts = np.linspace(t0 + 0.03, t1 - 0.03, n)
    ims = [grab(path, t, 384) for t in ts]
    dx = dy = div = change = 0.0
    k = 0
    for a, b, ta, tb in zip(ims, ims[1:], ts, ts[1:]):
        ga, gb = gray(a), gray(b)
        x, y, _ = shift(ga, gb)
        # zoom: the left and right halves move apart (push in) or together (pull out)
        h, w = ga.shape
        xl, _, _ = shift(ga[:, : w // 2], gb[:, : w // 2])
        xr, _, _ = shift(ga[:, w // 2:], gb[:, w // 2:])
        dt = tb - ta
        dx += -x / w * 100 / dt
        dy += -y / h * 100 / dt
        div += (xl - xr) / w * 100 / dt
        change += float(np.abs(np.asarray(a, dtype=np.int16) - np.asarray(b, dtype=np.int16)).mean()) / dt
        k += 1
    dx, dy, div, change = dx / k, dy / k, div / k, change / k
    label = []
    if abs(div) > 2.5:
        label.append("push in" if div > 0 else "pull out")
    if abs(dx) > 3:
        label.append("pan right" if dx > 0 else "pan left")
    if abs(dy) > 3:
        label.append("tilt down" if dy > 0 else "tilt up")
    if not label:
        label.append("static" if change < 25 else "content moves in a still frame")
    if max(abs(dx), abs(dy)) > 40:
        label.append("fast")
    return {"pan_x_pct_s": round(dx, 1), "pan_y_pct_s": round(dy, 1), "zoom_pct_s": round(div, 1), "change": round(change, 1), "label": ", ".join(label)}


def palette(im, n=5):
    q = im.resize((160, 90)).quantize(colors=n, method=Image.Quantize.MEDIANCUT)
    pal = q.getpalette()[: n * 3]
    counts = sorted(q.getcolors(), reverse=True)
    return ["#%02X%02X%02X" % tuple(pal[i * 3: i * 3 + 3]) for _, i in counts]


def font(size):
    for f in ("C:/Windows/Fonts/segoeuib.ttf", "/System/Library/Fonts/Helvetica.ttc", "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"):
        try:
            return ImageFont.truetype(f, size)
        except OSError:
            continue
    return ImageFont.load_default()


def analyze(a):
    root = Path(a.project).resolve() / "remake"
    for sub in ("shots", "strips"):
        (root / sub).mkdir(parents=True, exist_ok=True)
        for f in (root / sub).glob("*.jpg"):
            f.unlink()
    src = Path(a.video).resolve()
    info = probe(src)
    T = info["duration"]
    cs = [c for c in cuts(src, a.threshold, info['fps']) if 0.05 < c < T - 0.05]
    bounds = [0.0]
    for c in cs:
        if c - bounds[-1] >= a.min_shot:
            bounds.append(c)
    bounds.append(T)
    shots = []
    for i, (t0, t1) in enumerate(zip(bounds, bounds[1:]), 1):
        ts = [t0 + 0.04]
        t = t0 + a.every
        while t < t1 - 0.08:
            ts.append(t)
            t += a.every
        ts.append(max(t0 + 0.04, t1 - 0.06))
        files = []
        ims = []
        for k, t in enumerate(ts):
            im = grab(src, t, 960)
            f = root / "shots" / f"s{i:02d}_{k:02d}.jpg"
            im.save(f, quality=88)
            files.append(str(f.relative_to(root.parent)).replace("\\", "/"))
            ims.append(im)
        strip_ims = ims if len(ims) <= 6 else [ims[round(j * (len(ims) - 1) / 5)] for j in range(6)]
        th = [x.resize((320, round(320 * x.height / x.width))) for x in strip_ims]
        strip = Image.new("RGB", (sum(x.width for x in th), th[0].height))
        xo = 0
        for x in th:
            strip.paste(x, (xo, 0))
            xo += x.width
        strip.save(root / "strips" / f"s{i:02d}.jpg", quality=85)
        mid = ims[len(ims) // 2]
        shots.append({
            "shot": i, "start": round(t0, 3), "end": round(t1, 3), "dur": round(t1 - t0, 3),
            "frames": files, "strip": f"remake/strips/s{i:02d}.jpg",
            "colors": palette(mid), "brightness": round(float(np.asarray(mid.convert("L")).mean()) / 255, 3),
            "motion": motion(src, t0, t1) if t1 - t0 > 0.25 else {"label": "too short to measure"},
            "notes": "", "remake": "",
        })
        print(f"shot {i:2d}  {t0:6.2f}-{t1:6.2f} s  ({t1 - t0:4.2f} s)  {shots[-1]['motion']['label']}", flush=True)
    if info["audio"]:
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(src), "-vn", "-ac", "2", "-ar", "48000", str(root / "audio.wav")], check=True)
    # overview: first frame of every shot with number and time
    cols = 6
    tw, thh = 320, 180
    rows = (len(shots) + cols - 1) // cols
    ov = Image.new("RGB", (cols * tw, rows * (thh + 34)), (16, 16, 16))
    d = ImageDraw.Draw(ov)
    fnt = font(20)
    for j, s in enumerate(shots):
        im = Image.open(root.parent / s["frames"][0]).resize((tw, thh))
        x, y = (j % cols) * tw, (j // cols) * (thh + 34)
        ov.paste(im, (x, y))
        d.text((x + 8, y + thh + 6), f"#{s['shot']}  {s['start']:.2f}s  {s['dur']:.2f}s", fill=(235, 235, 235), font=fnt)
    ov.save(root / "overview.jpg", quality=88)
    cuts_per_min = 60 * (len(shots) - 1) / T if T else 0
    ref = {"file": str(src), **info, "shots": shots, "cut_count": len(shots) - 1,
           "avg_shot": round(T / len(shots), 3), "cuts_per_minute": round(cuts_per_min, 1)}
    (root / "ref.json").write_text(json.dumps(ref, indent=1), encoding="utf-8")
    print(f"\n{len(shots)} shots in {T:.2f} s, average {ref['avg_shot']:.2f} s, {info['w']}x{info['h']} @ {info['fps']:g} fps, "
          f"sound {'yes (remake/audio.wav)' if info['audio'] else 'no'}")
    print(f"look at remake/overview.jpg and remake/strips/sNN.jpg; details in remake/ref.json")


def frames(a):
    root = Path(a.project).resolve() / "remake"
    ref = json.loads((root / "ref.json").read_text(encoding="utf-8"))
    out = root / "dense"
    out.mkdir(parents=True, exist_ok=True)
    t = a.t0
    n = 0
    tiles = []
    while t <= a.t1 + 1e-6:
        im = grab(Path(ref["file"]), t, 640)
        im.save(out / f"t{t:07.3f}.jpg", quality=88)
        tiles.append((t, im))
        t += a.every
        n += 1
    cols = 4
    tw, th = 480, round(480 * tiles[0][1].height / tiles[0][1].width)
    rows = (len(tiles) + cols - 1) // cols
    sheet = Image.new("RGB", (cols * tw, rows * (th + 30)), (16, 16, 16))
    d = ImageDraw.Draw(sheet)
    for j, (tt, im) in enumerate(tiles):
        x, y = (j % cols) * tw, (j // cols) * (th + 30)
        sheet.paste(im.resize((tw, th)), (x, y))
        d.text((x + 6, y + th + 4), f"{tt:.3f} s", fill=(230, 230, 230), font=font(18))
    sheet.save(root / f"dense_{a.t0:.2f}-{a.t1:.2f}.jpg", quality=88)
    print(f"{n} frames -> {out}, sheet remake/dense_{a.t0:.2f}-{a.t1:.2f}.jpg")


def compare(a):
    root = Path(a.project).resolve() / "remake"
    ref = json.loads((root / "ref.json").read_text(encoding="utf-8"))
    new = Path(a.video).resolve()
    out = Path(a.out) if a.out else root / "compare.mp4"
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", ref["file"], "-i", str(new), "-filter_complex",
                    "[0:v]scale=960:540:force_original_aspect_ratio=decrease,pad=960:540:(ow-iw)/2:(oh-ih)/2,fps=30,setsar=1[a];"
                    "[1:v]scale=960:540:force_original_aspect_ratio=decrease,pad=960:540:(ow-iw)/2:(oh-ih)/2,fps=30,setsar=1[b];"
                    "[a][b]hstack=shortest=1[v]", "-map", "[v]", "-c:v", "libx264", "-crf", "20", "-preset", "veryfast", str(out)], check=True)
    rows = []
    for s in ref["shots"]:
        t = (s["start"] + s["end"]) / 2
        A = grab(Path(ref["file"]), t, 480)
        try:
            Bm = grab(new, t, 480)
        except subprocess.CalledProcessError:
            Bm = Image.new("RGB", A.size)
        row = Image.new("RGB", (960, A.height + 26), (16, 16, 16))
        row.paste(A, (0, 26))
        row.paste(Bm.resize(A.size), (480, 26))
        ImageDraw.Draw(row).text((8, 3), f"#{s['shot']}  {t:.2f} s   reference | remake", fill=(230, 230, 230), font=font(18))
        rows.append(row)
    sheet = Image.new("RGB", (960, sum(r.height for r in rows)))
    y = 0
    for r in rows:
        sheet.paste(r, (0, y))
        y += r.height
    sheet.save(root / "compare.jpg", quality=86)
    print(f"side by side -> {out}; sheet -> {root / 'compare.jpg'}")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("cmd", choices=["analyze", "frames", "compare"])
    ap.add_argument("args", nargs="*")
    ap.add_argument("--project", default=".")
    ap.add_argument("--threshold", type=float, default=0.3, help="scene-change score for a cut (lower finds more cuts)")
    ap.add_argument("--every", type=float, help="seconds between keyframes (analyze 0.5, frames 0.1)")
    ap.add_argument("--min-shot", type=float, default=0.25)
    ap.add_argument("--out")
    a = ap.parse_args()
    if a.cmd == "analyze":
        if len(a.args) != 1:
            raise SystemExit("analyze <video>")
        a.video, a.every = a.args[0], a.every or 0.5
        analyze(a)
    elif a.cmd == "frames":
        if len(a.args) != 2:
            raise SystemExit("frames <t0> <t1>")
        a.t0, a.t1, a.every = float(a.args[0]), float(a.args[1]), a.every or 0.1
        frames(a)
    else:
        if len(a.args) != 1:
            raise SystemExit("compare <new video>")
        a.video = a.args[0]
        compare(a)


if __name__ == "__main__":
    main()
