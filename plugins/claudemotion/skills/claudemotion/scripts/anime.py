"""Anime mode: voices with lip sync, the user's drawings as layers, and the sound bed.

  python anime.py voice  [--lines anime/voice.json] [--start 0] [--model ID_OR_FOLDER]
      speaks the lines (Qwen3-TTS, set up by neonplot.py setup-tts) and measures the mouth of every line.
      voice.json: [{"id", "who", "text", "sub", "speaker", "language", "instruct", "at", "loud"}]
        who = character in anime/cast.js, sub = subtitle (another language is fine), at = film second or null
      writes anime/voice/*.wav, anime/voice.wav and anime/voice.js (window.ANIME_VOICE)
  python anime.py lips   [--dir anime]
      measures the mouths again, for example after the user replaced a WAV in anime/voice/ with their own recording
  python anime.py check  [--dir anime]
      listens to the lines (faster-whisper, only a model that is already on this computer) and compares them with the
      text: the voice sometimes laughs or sighs instead of speaking. Say a marked line again with another instruct.
  python anime.py layers <image> --name hero [--part eyes_closed] [--cut auto|none] [--tolerance 26] [--height 1600]
      prepares a drawing: removes a plain background, trims it, and adds it to anime/layers.js (window.ANIME_LAYERS).
      The first image of a name is the base picture. Parts (--part eyes_closed, mouth_a, mouth_open, arm ...) must be
      drawn on the same canvas as the base; only the area that differs from the base is kept.
  python anime.py bed    [--sound anime/sound.json] --dur S --out out/bed.wav
      music, voice and ambience in one WAV for finish.py --bed.
      sound.json: {"music": {"file", "start", "level", "fadeIn", "fadeOut", "gaps": [[from, to]]},
                   "ambience": [{"kind", "from", "to", "level"}]}
      kinds: wind, rain, waves, cicadas, night, city, train, rumble, room
"""
import argparse
import json
import os
import subprocess
import sys
import wave
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
SR = 48000


# ---------- voice and lips ----------
def decode(path, rate, channels=1, start=0.0, dur=None):
    cmd = ["ffmpeg", "-v", "error"] + (["-ss", f"{start:.4f}"] if start else []) + (["-t", f"{dur:.4f}"] if dur else [])
    cmd += ["-i", str(path), "-ac", str(channels), "-ar", str(rate), "-f", "f32le", "-"]
    x = np.frombuffer(subprocess.run(cmd, capture_output=True, check=True).stdout, dtype=np.float32).astype(np.float64)
    return x if channels == 1 else x.reshape(-1, channels)


def mouths(path, rate=16000, fps=12):
    """One digit for every drawing at 12 a second: 0 closed, 1 i, 2 e, 3 a, 4 o, 5 u.
    Loudness opens the mouth, the first two formant regions choose its shape."""
    x = decode(path, rate)
    n = int(rate / fps)
    k = int(np.ceil(len(x) / n))
    x = np.pad(x, (0, k * n - len(x)))
    win = np.hanning(n)
    f = np.fft.rfftfreq(n, 1 / rate)
    rms, low, mid, high = [], [], [], []
    for i in range(k):
        s = x[i * n:(i + 1) * n]
        p = np.abs(np.fft.rfft(s * win)) ** 2
        rms.append(np.sqrt(np.mean(s ** 2)))
        low.append(p[(f > 200) & (f < 480)].sum())
        mid.append(p[(f > 600) & (f < 1300)].sum())
        high.append(p[(f > 1800) & (f < 3200)].sum())
    rms = np.array(rms)
    loud = rms / max(1e-6, np.percentile(rms, 92))
    out = []
    for i in range(k):
        tot = low[i] + mid[i] + high[i] + 1e-12
        a, b, c = low[i] / tot, mid[i] / tot, high[i] / tot
        if loud[i] < 0.16:
            m = 0
        elif b > 0.5 and loud[i] > 0.55:
            m = 3
        elif c > 0.16:
            m = 1 if a > 0.62 or loud[i] < 0.5 else 2
        elif b > 0.3:
            m = 4 if loud[i] > 0.45 else 2
        else:
            m = 5 if loud[i] < 0.75 else 4
        # a mouth that stays the same for three drawings looks frozen
        if len(out) > 1 and out[-1] == out[-2] == m and m:
            m = {3: 2, 4: 5, 2: 1, 1: 2, 5: 4}[m]
        out.append(m)
    if out:
        out[-1] = 0
    return "".join(str(m) for m in out)


def model_folder(name):
    """The downloaded copy of a model, so that speaking works offline."""
    hub = Path(os.environ.get("HF_HOME", Path.home() / ".cache/huggingface")) / "hub" / ("models--" + name.replace("/", "--")) / "snapshots"
    snaps = sorted(hub.glob("*"), key=lambda p: p.stat().st_mtime) if hub.exists() else []
    return snaps[-1] if snaps else None


def cmd_voice(a):
    sys.path.insert(0, str(HERE))
    from neonplot import QWEN_MODEL
    env = dict(os.environ)
    model = a.model or QWEN_MODEL
    if not Path(model).exists() and model_folder(model):
        model, env["HF_HUB_OFFLINE"] = model_folder(model).as_posix(), "1"
    r = subprocess.run([sys.executable, str(HERE / "neonplot.py"), "voice", "--lines", a.lines, "--dir", a.dir, "--var", "ANIME_VOICE",
                        "--start", str(a.start), "--gap", str(a.gap), "--model", model], env=env)
    if r.returncode:
        sys.exit(r.returncode)
    cmd_lips(a)


def cmd_lips(a):
    base = Path(a.dir)
    js = base / "voice.js"
    if not js.exists():
        sys.exit(f"{js} not found: run 'anime.py voice' first")
    lines = json.loads(js.read_text(encoding="utf-8").split("=", 1)[1].rsplit(";", 1)[0])
    for ln in lines:
        wav = base / "voice" / f"{ln['id']}.wav"
        ln["seconds"] = round(len(decode(wav, 16000)) / 16000, 3)
        ln["mouth"] = mouths(wav)
    for p, q in zip(lines, lines[1:]):
        if q["start"] < p["start"] + p["seconds"]:
            print(f"warning: {q['id']} starts at {q['start']} before {p['id']} ends at {p['start'] + p['seconds']:.2f}")
    js.write_text("window.ANIME_VOICE = " + json.dumps(lines, ensure_ascii=False, indent=1) + ";\n", encoding="utf-8")
    sys.path.insert(0, str(HERE))
    from neonplot import build_track
    build_track(lines, base / "voice.wav", base / "voice")
    for ln in lines:
        print(f"{ln['id']:>10}  {ln['start']:7.2f} s  {ln['seconds']:5.2f} s  {ln['mouth']}")


def cmd_check(a):
    import difflib
    import re
    os.environ["HF_HUB_OFFLINE"] = "1"
    try:
        from faster_whisper import WhisperModel
    except ImportError:
        sys.exit("faster-whisper is not installed: listen to the lines yourself")
    order = ("large-v3-turbo", "large-v3", "medium", "small", "base")
    folder = next((f for f in (model_folder(f"{o}/faster-whisper-{m}") for m in order for o in ("Systran", "mobiuslabsgmbh")) if f), None)
    if not folder:
        sys.exit("no multilingual whisper model on this computer: listen to the lines yourself, or ask the user before downloading one")
    w = WhisperModel(str(folder), device="cpu", compute_type="int8")
    code = {"Japanese": "ja", "English": "en", "German": "de", "French": "fr", "Spanish": "es", "Italian": "it", "Korean": "ko", "Chinese": "zh", "Portuguese": "pt", "Russian": "ru"}
    src = Path(a.lines)
    lang = {q["id"]: q.get("language") for q in json.loads(src.read_text(encoding="utf-8"))} if src.exists() else {}
    clean = lambda q: re.sub(r"[\W_]+", "", q.lower())
    bad = 0
    for ln in json.loads((Path(a.dir) / "voice.js").read_text(encoding="utf-8").split("=", 1)[1].rsplit(";", 1)[0]):
        segs, _ = w.transcribe(str(Path(a.dir) / "voice" / f"{ln['id']}.wav"), language=code.get(lang.get(ln["id"])))
        heard = "".join(q.text for q in segs).strip()
        r = difflib.SequenceMatcher(None, clean(ln["text"]), clean(heard)).ratio()
        bad += r < 0.5
        print(f"{'ok   ' if r >= 0.5 else 'CHECK'} {ln['id']:>8}  {r:.2f}  wanted: {ln['text']}  heard: {heard}")
    print(f"{bad} line(s) to listen to" if bad else "all lines are spoken as written")


# ---------- the user's drawings ----------
def cut_out(im, tol):
    """Makes a plain background transparent: everything of the border color that is connected to the border."""
    from PIL import ImageFilter, Image
    px = np.asarray(im.convert("RGBA")).astype(np.int16)
    if (px[..., 3] < 250).mean() > 0.02:
        return im.convert("RGBA"), "has its own transparency"
    h, w = px.shape[:2]
    rim = np.concatenate([px[0, :, :3], px[-1, :, :3], px[:, 0, :3], px[:, -1, :3]])
    bg = np.median(rim, axis=0)
    if np.mean(np.abs(rim - bg).max(axis=1) < tol) < 0.6:
        return im.convert("RGBA"), "background is not plain: left as it is (use a cut-out PNG for a figure)"
    near = np.abs(px[..., :3] - bg).max(axis=2) < tol
    seen = np.zeros((h, w), bool)
    seen[0], seen[-1], seen[:, 0], seen[:, -1] = near[0], near[-1], near[:, 0], near[:, -1]
    while True:   # grow from the border along rows and columns until nothing changes
        old = seen.sum()
        for axis, rev in ((0, 0), (0, 1), (1, 0), (1, 1)):
            s = seen if axis == 0 else seen.T
            m = near if axis == 0 else near.T
            rows = range(1, s.shape[0]) if not rev else range(s.shape[0] - 2, -1, -1)
            for y in rows:
                s[y] |= s[y - 1 if not rev else y + 1] & m[y]
        if seen.sum() == old:
            break
    alpha = Image.fromarray(np.where(seen, 0, 255).astype(np.uint8)).filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(0.8))
    out = im.convert("RGBA")
    out.putalpha(alpha)
    return out, "plain background removed"


def cmd_layers(a):
    from PIL import Image
    base = Path(a.dir)
    folder = base / "layers" / a.name
    folder.mkdir(parents=True, exist_ok=True)
    js = base / "layers.js"
    data = json.loads(js.read_text(encoding="utf-8").split("=", 1)[1].rsplit(";", 1)[0]) if js.exists() else {}
    im = Image.open(a.image)
    if not a.part:
        out, note = cut_out(im, a.tolerance) if a.cut == "auto" else (im.convert("RGBA"), "kept as it is")
        box = out.getchannel("A").point(lambda v: 255 if v > 8 else 0).getbbox() or (0, 0, *out.size)
        full = out.size
        out = out.crop(box)
        if out.height > a.height:
            out = out.resize((round(out.width * a.height / out.height), a.height), Image.LANCZOS)
        out.save(folder / "base.png")
        old = data.get(a.name, {})
        data[a.name] = {**{"breath": 0.004, "sway": [], "head": None, "px": 0.5, "py": 1}, **{k: v for k, v in old.items() if k not in ("files", "parts")},
                        "base": f"{a.name}/base", "files": {f"{a.name}/base": f"{a.dir}/layers/{a.name}/base.png"}, "parts": {}, "source": {"size": full, "box": box}}
        print(f"{a.name}: {out.width}x{out.height}, {note}")
        print("next: look at the picture, then set 'sway' areas (hair, skirt, ribbons) and 'head' in anime/layers.js, numbers are shares of the picture")
    else:
        if a.name not in data:
            sys.exit("add the base picture first (without --part)")
        d = data[a.name]
        full, box = d["source"]["size"], d["source"]["box"]
        if list(im.size) != list(full):
            sys.exit(f"the part is {im.size}, the base was {tuple(full)}: export both from the same canvas")
        rgba = im.convert("RGBA").crop(box)
        ref = Image.open(folder / "base.png").convert("RGBA").resize(rgba.size, Image.LANCZOS)
        p, q = np.asarray(rgba).astype(np.int16), np.asarray(ref).astype(np.int16)
        own = (p[..., 3] < 250).mean() > 0.5   # a layer with only the part on it
        mask = p[..., 3] > 8 if own else (np.abs(p[..., :3] - q[..., :3]).max(axis=2) > 30) & (q[..., 3] > 40)
        ys, xs = np.where(mask)
        if not len(ys):
            sys.exit("the part does not differ from the base picture")
        x0, y0, x1, y1 = np.percentile(xs, 0.5), np.percentile(ys, 0.5), np.percentile(xs, 99.5), np.percentile(ys, 99.5)
        m = 6
        b = (max(0, int(x0) - m), max(0, int(y0) - m), min(rgba.width, int(x1) + m + 1), min(rgba.height, int(y1) + m + 1))
        cut = rgba.crop(b)
        k = d_h = a.height / rgba.height if rgba.height > a.height else 1
        if k != 1:
            cut = cut.resize((max(1, round(cut.width * k)), max(1, round(cut.height * d_h))), Image.LANCZOS)
        if not own:   # soft edge, so that the patch does not show
            al = np.asarray(cut.getchannel("A")).astype(float)
            h, w = al.shape
            e = np.minimum.outer(np.minimum(np.arange(h), np.arange(h)[::-1]), np.full(w, 1e9))
            e = np.minimum(e, np.minimum(np.arange(w), np.arange(w)[::-1])[None, :])
            cut.putalpha(Image.fromarray((al * np.clip(e / 5, 0, 1)).astype(np.uint8)))
        cut.save(folder / f"{a.part}.png")
        key = f"{a.name}/{a.part}"
        d["files"][key] = f"{a.dir}/layers/{a.name}/{a.part}.png"
        d["parts"][a.part] = {"src": key, "x": round(b[0] / rgba.width, 5), "y": round(b[1] / rgba.height, 5), "w": round((b[2] - b[0]) / rgba.width, 5), "h": round((b[3] - b[1]) / rgba.height, 5)}
        print(f"{key}: {cut.width}x{cut.height} at {d['parts'][a.part]}")
    js.write_text("window.ANIME_LAYERS = " + json.dumps(data, ensure_ascii=False, indent=1) + ";\n", encoding="utf-8")


# ---------- the sound bed ----------
def band(x, lo, hi, slope=2):
    n = len(x)
    f = np.maximum(np.fft.rfftfreq(n, 1 / SR), 1)
    return np.fft.irfft(np.fft.rfft(x) / (1 + (lo / f) ** (2 * slope)) ** 0.5 / (1 + (f / hi) ** (2 * slope)) ** 0.5, n)


def slow(n, r, speed, lo=0.0):
    """a smooth random curve between lo and 1"""
    k = max(4, int(n / SR * speed) + 3)
    y = np.interp(np.linspace(0, k - 3, n), np.arange(k), r.random(k))
    return lo + (1 - lo) * y


def ambience(kind, n, seed=1):
    r = np.random.default_rng(seed)
    N = lambda: r.normal(size=n)
    t = np.arange(n) / SR
    if kind == "wind":
        x = band(N(), 120, 700) * slow(n, r, 0.6, 0.25) + 0.35 * band(N(), 700, 2600) * slow(n, r, 0.9) ** 2
    elif kind == "rain":
        x = 0.8 * band(N(), 900, 9000, 1) + 0.3 * band(N(), 200, 900)
        hits = np.zeros(n)
        hits[r.integers(0, n, int(n / SR * 90))] = r.uniform(2, 9, int(n / SR * 90))
        x += band(hits, 1500, 7000) * 6
    elif kind == "waves":
        x = band(N(), 150, 2400) * (0.18 + (0.5 + 0.5 * np.sin(2 * np.pi * t / 6.4)) ** 2.4) + 0.4 * band(N(), 2400, 8000) * (0.5 + 0.5 * np.sin(2 * np.pi * t / 6.4 - 0.7)) ** 5
    elif kind == "cicadas":
        x = band(N(), 4200, 6400, 4) * (0.5 + 0.5 * np.sign(np.sin(2 * np.pi * 42 * t))) * slow(n, r, 0.35, 0.3) + 0.5 * band(N(), 5200, 7600, 4) * (0.5 + 0.5 * np.sin(2 * np.pi * 27 * t)) * slow(n, r, 0.5)
    elif kind == "night":
        gate = (np.sin(2 * np.pi * 2.1 * t) > 0.35) * (0.5 + 0.5 * np.sin(2 * np.pi * 33 * t))
        x = band(N(), 4300, 4900, 5) * gate * 0.8 + 0.35 * band(N(), 120, 500) * slow(n, r, 0.4, 0.4)
    elif kind == "city":
        x = band(N(), 60, 420) * slow(n, r, 0.5, 0.5) + 0.25 * band(N(), 500, 1800) * slow(n, r, 0.7) ** 2
    elif kind == "train":
        x = band(N(), 60, 360) * 0.9 + 0.2 * band(N(), 600, 2200)
        for b in np.arange(0.2, n / SR, 1.15):
            for d in (0, 0.16):
                i = int((b + d) * SR)
                k = min(n - i, int(0.12 * SR))
                if k > 0:
                    x[i:i + k] += band(r.normal(size=k), 90, 700) * np.exp(-np.arange(k) / SR / 0.025) * 5
    elif kind == "rumble":
        x = band(N(), 28, 120) * slow(n, r, 0.8, 0.4) * 1.6 + 0.12 * band(N(), 200, 900) * slow(n, r, 0.6)
    elif kind == "room":
        x = band(N(), 90, 600) * 0.6
    else:
        sys.exit(f"unknown ambience {kind!r}")
    return x / max(1e-9, np.percentile(np.abs(x), 99.5))


def envelope(x, attack=0.03, release=0.45):
    blk = int(0.01 * SR)
    k = len(x) // blk + 1
    lvl = np.pad(np.abs(x), (0, k * blk - len(x))).reshape(k, blk).max(axis=1)
    out, v = np.zeros(k), 0.0
    for i, q in enumerate(lvl):
        c = np.exp(-0.01 / (attack if q > v else release))
        v = c * v + (1 - c) * q
        out[i] = v
    return np.repeat(out, blk)[:len(x)]


def cmd_bed(a):
    n = int(a.dur * SR)
    cfg = json.loads(Path(a.sound).read_text(encoding="utf-8")) if Path(a.sound).exists() else {}
    voice = np.zeros(n)
    vf = Path(a.dir) / "voice.wav"
    if vf.exists():
        v = decode(vf, SR)[:n]
        voice[:len(v)] = v / max(1e-6, np.abs(v).max()) * 0.86
    duck = np.clip(envelope(voice) / 0.3, 0, 1)
    out = np.zeros((n, 2))
    t = np.arange(n) / SR
    m = cfg.get("music")
    if m:
        x = decode(m["file"], SR, 2, m.get("start", 0), a.dur)
        x = np.pad(x[:n], ((0, max(0, n - len(x))), (0, 0)))
        x = x / max(1e-6, np.abs(x).max()) * m.get("level", 0.6)
        g = np.clip(t / max(0.01, m.get("fadeIn", 0.02)), 0, 1) * np.clip((a.dur - t) / max(0.01, m.get("fadeOut", 1.5)), 0, 1)
        for lo, hi in m.get("gaps", []):   # the music holds its breath before a hit
            g *= 1 - np.clip((t - lo) / 0.12, 0, 1) * np.clip((hi - t) / 0.02, 0, 1)
        out += x * (g * (1 - 0.6 * duck))[:, None]
    for i, amb in enumerate(cfg.get("ambience", [])):
        i0, i1 = int(amb.get("from", 0) * SR), min(n, int(amb.get("to", a.dur) * SR))
        if i1 <= i0:
            continue
        k = i1 - i0
        e = np.clip(np.arange(k) / SR / 0.35, 0, 1) * np.clip((k - np.arange(k)) / SR / 0.35, 0, 1) * amb.get("level", 0.12) * (1 - 0.35 * duck[i0:i1])
        for ch in (0, 1):
            out[i0:i1, ch] += ambience(amb["kind"], k, 11 * i + ch + 1) * e
    out += voice[:, None]
    peak = np.abs(out).max()
    if peak > 0.97:
        out *= 0.97 / peak
    Path(a.out).parent.mkdir(parents=True, exist_ok=True)
    with wave.open(a.out, "wb") as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes((out * 32767).astype("<i2").tobytes())
    print(f"{a.out}: {a.dur:.2f} s, music {'yes' if m else 'no'}, voice {'yes' if vf.exists() else 'no'}, ambience {len(cfg.get('ambience', []))}")


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)
    p = sub.add_parser("voice")
    p.add_argument("--lines", default="anime/voice.json")
    p.add_argument("--start", type=float, default=0.0)
    p.add_argument("--gap", type=float, default=0.35)
    p.add_argument("--model")
    p.add_argument("--dir", default="anime")
    p = sub.add_parser("lips")
    p.add_argument("--dir", default="anime")
    p = sub.add_parser("check")
    p.add_argument("--dir", default="anime")
    p.add_argument("--lines", default="anime/voice.json")
    p = sub.add_parser("layers")
    p.add_argument("image")
    p.add_argument("--name", required=True)
    p.add_argument("--part")
    p.add_argument("--cut", choices=["auto", "none"], default="auto")
    p.add_argument("--tolerance", type=int, default=26)
    p.add_argument("--height", type=int, default=1600)
    p.add_argument("--dir", default="anime")
    p = sub.add_parser("bed")
    p.add_argument("--sound", default="anime/sound.json")
    p.add_argument("--dur", type=float, required=True)
    p.add_argument("--out", default="out/bed.wav")
    p.add_argument("--dir", default="anime")
    a = ap.parse_args()
    {"voice": cmd_voice, "lips": cmd_lips, "check": cmd_check, "layers": cmd_layers, "bed": cmd_bed}[a.cmd](a)


if __name__ == "__main__":
    main()
