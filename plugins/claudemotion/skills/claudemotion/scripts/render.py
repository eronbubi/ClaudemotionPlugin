"""Render a Claudemotion page with Playwright.

The page must expose: window.ready (Promise<bool>, fonts loaded), seek(t),
T (timeline seconds), B (seconds per unit), LOOP (bool) and, for audio,
soundEvents().

Modes
  sheet      one frame per unit (beat or second) plus 4x4 contact sheets
  at         frames at the given units:   at 12.5 30 41.25
  times      frames at the given seconds: times 3.2 10
  events     write events.json (sound cues, and the edit segments of edit pages) and print T
  loopcheck  compare frame 0 with frame T and the cursor at both ends
  full       final video: FPS, SUB subframes per frame, blended with tmix

Examples
  python render.py sheet --page video.html --out out --query "style=glass&beat=0.4687"
  python render.py full  --page video.html --out out --seconds 30 --workers 4
  python render.py full  --page long.html --out out --mode long --fps 60
  python render.py full  --page film.html --out out --mode long --scale 2 --adaptive --sub 16 --workers 8   (4K, film blur)

--adaptive takes only as many subframes as the motion of each frame needs (1 to --sub) and averages
them in linear light, like film: bright things streak bright. Still frames cost one capture.
Progress and the time left are printed and kept in <out>/progress.txt.
"""
import argparse
import base64
import io
import json
import math
import os
import re
import subprocess
import time
from multiprocessing import Process, Value
from pathlib import Path

from playwright.sync_api import sync_playwright


def args_():
    ap = argparse.ArgumentParser()
    ap.add_argument("mode", choices=["sheet", "at", "times", "events", "loopcheck", "full"])
    ap.add_argument("values", nargs="*", type=float)
    ap.add_argument("--page", required=True)
    ap.add_argument("--out", default="out")
    ap.add_argument("--mode", dest="fmt", choices=["short", "long"], default="short",
                    help="short = 1440x1440 loop, long = 1920x1080 no loop")
    ap.add_argument("--w", type=int)
    ap.add_argument("--h", type=int)
    ap.add_argument("--query", default="", help="extra query string, e.g. 'style=drawn&beat=0.5'")
    ap.add_argument("--fps", type=int, default=60)
    ap.add_argument("--sub", type=int, default=4, help="subframes per frame for motion blur")
    ap.add_argument("--adaptive", action="store_true", help="film blur: 1 to --sub subframes per frame, as many as its motion needs, averaged in linear light")
    ap.add_argument("--scale", type=float, default=1.0, help="device pixels per CSS pixel: 2 renders a 1920x1080 page in 4K (canvas pages must honour devicePixelRatio, else pass a larger --w/--h)")
    ap.add_argument("--seconds", type=float, help="video length; loop pages are time-scaled to fit exactly")
    ap.add_argument("--workers", type=int, default=4)
    ap.add_argument("--step", type=float, default=1.0, help="sheet: units between frames")
    ap.add_argument("--crf", type=int, default=12)
    ap.add_argument("--fast", action="store_true", help="JPEG frames and a fast x264 preset: several times quicker, far less memory; for charts and flat UI")
    ap.add_argument("--gl", choices=["auto", "gpu", "cpu"], default="auto",
                    help="auto = GPU for 3D pages (three.bundle.js) and the pixel style, cpu = SwiftShader")
    return ap.parse_args()


A = None


def size():
    w = A.w or (1920 if A.fmt == "long" else 1440)
    h = A.h or (1080 if A.fmt == "long" else 1440)
    return w, h


def wants_gpu():
    """3D pages and Liquid Glass need WebGL, and the pixel style's mosaic filter is about 25 times faster on the GPU."""
    try:
        html = Path(A.page).read_text(encoding="utf-8", errors="ignore")
    except OSError:
        return False
    if "three.bundle.js" in html or "glass.stage(" in html or "director.js" in html or "gpufilm.js" in html:
        return True
    m = re.search(r"(?:^|&)style=([\w-]+)", A.query or "") or re.search(r"<html[^>]*data-style=[\"']([\w-]+)", html)
    return bool(m and m.group(1) in ("pixel", "liquidglass", "liquid-glass"))


def gl_args():
    """Chromium flags for the GPU. Other 2D pages keep the plain software path they were tuned on."""
    mode = getattr(A, "gl", "auto")
    if mode == "auto":
        mode = "gpu" if wants_gpu() else "off"
    if mode == "gpu":
        import sys
        angle = {"win32": "d3d11", "darwin": "metal"}.get(sys.platform, "vulkan")
        return ["--enable-gpu", "--ignore-gpu-blocklist", f"--use-angle={angle}", "--enable-unsafe-swiftshader"]
    if mode == "cpu":
        return ["--enable-unsafe-swiftshader"]
    return []


def file_args():
    """The looks of edit.js read the pixels of footage frames, a director page drives other pages in frames and
    liquidkit.js reads its simulation; Chromium blocks all three for file:// by default."""
    try:
        html = Path(A.page).read_text(encoding="utf-8", errors="ignore")
        return ["--allow-file-access-from-files"] if any(k in html for k in ("footage/footage.js", "director.js", "liquidkit.js")) else []
    except OSError:
        return []


def open_page(p):
    w, h = size()
    browser = p.chromium.launch(args=["--force-color-profile=srgb", "--disable-lcd-text", "--font-render-hinting=none"] + gl_args() + file_args())
    page = browser.new_page(viewport={"width": w, "height": h}, device_scale_factor=getattr(A, "scale", 1.0))
    q = f"mode={A.fmt}&w={w}&h={h}" + (("&" + A.query) if A.query else "")
    page.goto(Path(A.page).resolve().as_uri() + "?" + q, wait_until="networkidle")
    if not page.evaluate("window.ready"):
        raise SystemExit("Fonts did not load (check the network and the font family name)")
    if getattr(A, "fast", False):
        CDP[id(page)] = page.context.new_cdp_session(page)
    return browser, page


CDP = {}


def value(page, name):
    """window.T, window.B or window.LOOP. Read from window first: a page helper declared as
    `const T = ...` would shadow the timeline length."""
    return page.evaluate(f"typeof window.{name} === 'undefined' ? {name} : window.{name}")


def shot(page, t):
    page.evaluate(f"seek({t:.6f})")
    # edit pages: wait until the footage frames set by seek() are decoded
    page.evaluate("window.CM && CM.settle ? CM.settle() : 0")
    if getattr(A, "fast", False) and id(page) in CDP:
        # CDP capture with optimizeForSpeed: skips Playwright's screenshot bookkeeping
        data = CDP[id(page)].send("Page.captureScreenshot", {"format": "jpeg", "quality": 94, "optimizeForSpeed": True})["data"]
        return base64.b64decode(data)
    return page.screenshot(type="png")


def out_dir(*parts):
    d = Path(A.out, *parts)
    d.mkdir(parents=True, exist_ok=True)
    return d


def contact_sheets(d, pattern, n, w, h):
    tw = 360
    th = round(tw * h / w)
    for s in range(math.ceil(n / 16)):
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-start_number", str(s * 16), "-i", str(d / pattern),
                        "-frames:v", "16", "-vf", f"scale={tw}:{th},tile=4x4", "-frames:v", "1",
                        str(d / f"sheet{s}.png")], check=True)


def render_sheet():
    d = out_dir("sheet")
    for f in d.glob("*.png"):
        f.unlink()
    with sync_playwright() as p:
        browser, page = open_page(p)
        T, B = value(page, "T"), value(page, "B")
        units = T / B
        n = int(math.floor(units / A.step + 1e-6))
        for i in range(n):
            (d / f"u{i:03d}.png").write_bytes(shot(page, i * A.step * B))
        browser.close()
    contact_sheets(d, "u%03d.png", n, *size())
    print(f"sheet ok: {n} frames, step {A.step} units, sheets in {d}")


def render_at(seconds):
    d = out_dir("at")
    with sync_playwright() as p:
        browser, page = open_page(p)
        B = value(page, "B")
        for v in A.values:
            t = v if seconds else v * B
            (d / f"{'s' if seconds else 'u'}{v:g}.png").write_bytes(shot(page, t))
        browser.close()
    print("at ok:", d)


def export_events():
    with sync_playwright() as p:
        browser, page = open_page(p)
        ev = page.evaluate("typeof soundEvents === 'function' ? soundEvents() : []")
        clips = page.evaluate("typeof editAudio === 'function' ? editAudio() : null")
        T, loop = value(page, "T"), value(page, "LOOP")
        browser.close()
    d = out_dir()
    data = {"T": T, "loop": loop, "events": ev}
    if clips is not None:
        data["clips"] = clips
    (d / "events.json").write_text(json.dumps(data, indent=1))
    print(len(ev), "events, T =", T, "loop =", loop, f"| {len(clips)} edit segments" if clips is not None else "")


def loopcheck():
    import numpy as np
    from PIL import Image
    with sync_playwright() as p:
        browser, page = open_page(p)
        T = value(page, "T")
        img = lambda t: np.asarray(Image.open(io.BytesIO(shot(page, t))).convert("RGB")).astype(int)
        a, b = img(0.0), img(T - 1e-9)
        print("frame 0 vs T: max diff", int(np.abs(a - b).max()))
        if page.evaluate("typeof curX === 'function'"):
            cur = page.evaluate(f"[curX(0), curY(0), curX({T}-1e-9), curY({T}-1e-9), (curX(1e-4)-curX(0))/1e-4, (curX({T}-1e-9)-curX({T}-1e-4-1e-9))/1e-4]")
            print("cursor x,y at 0 | x,y at T | vx at 0 | vx at T:", [round(c, 3) for c in cur])
        browser.close()


def encoder_args():
    # CM_NVENC=1: encode on an NVIDIA GPU, which leaves the CPU to the browser workers
    return (["-c:v", "h264_nvenc", "-preset", "p4", "-rc", "vbr", "-cq", "17", "-b:v", "0"] if os.environ.get("CM_NVENC") else
            ["-c:v", "libx264", "-preset", "veryfast" if A.fast else "slow", "-crf", str(max(A.crf, 18) if A.fast else A.crf)])


COLOR = ["-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709"]


class FilmBlur:
    """One frame as film sees it: samples across the open shutter, added in linear light. Starts with the
    two ends of the shutter and halves the steps until neighbours hardly differ, at most `limit` samples."""

    def __init__(self, limit, threshold=34.0):
        import numpy as np
        self.np, self.limit, self.threshold = np, max(2, limit), threshold
        x = np.arange(256) / 255.0
        self.to = np.where(x <= 0.04045, x / 12.92, ((x + 0.055) / 1.055) ** 2.4).astype(np.float32)
        y = np.arange(16384) / 16383.0
        self.back = np.round(255 * np.where(y <= 0.0031308, y * 12.92, 1.055 * y ** (1 / 2.4) - 0.055)).astype(np.uint8)

    def load(self, data):
        from PIL import Image
        im = Image.open(io.BytesIO(data)).convert("RGB")
        return self.np.asarray(im), self.np.asarray(im.convert("L").reduce(max(4, round(min(im.size) / 135)))).astype(self.np.int16)

    def __call__(self, grab):
        """grab(u) returns the encoded picture at u in 0..1 of the shutter. Returns (rgb array, samples)."""
        np = self.np
        pics = {0.0: self.load(grab(0.0)), 1.0: self.load(grab(1.0))}
        while True:
            us = sorted(pics)
            worst = max(float(np.percentile(np.abs(pics[p][1] - pics[q][1]), 99.7)) for p, q in zip(us, us[1:]))
            if worst < 1.0 and len(us) == 2:
                return pics[0.0][0], 1
            if worst <= self.threshold or 2 * len(us) - 1 > self.limit + 1:
                break
            for p, q in zip(us, us[1:]):
                pics[(p + q) / 2] = self.load(grab((p + q) / 2))
        n = len(us)
        acc = np.zeros(pics[0.0][0].shape, np.float32)
        for i, u in enumerate(us):
            acc += self.to[pics[u][0]] * ((0.5 if i in (0, n - 1) else 1.0) / (n - 1))
        return self.back[(acc * 16383 + 0.5).astype(np.uint16)], n


def worker(a, idx, k0, k1, scale, T, loop, done=None):
    global A
    A = a  # Windows spawns fresh interpreters: hand the parsed args over explicitly
    out = Path(A.out, "chunks", f"c{idx}.mp4")
    offs = [(j - (A.sub - 1) / 2) / A.sub * 0.5 for j in range(A.sub)]  # 180-degree shutter
    film = FilmBlur(A.sub) if A.adaptive else None
    ff, used = None, 0
    if not film:
        blur = (f"tmix=frames={A.sub},select='eq(mod(n\\,{A.sub})\\,{A.sub - 1})',setpts=N/({A.fps}*TB),") if A.sub > 1 else ""
        ff = subprocess.Popen([
            "ffmpeg", "-v", "error", "-y", "-f", "image2pipe", "-framerate", str(A.fps * A.sub), "-c:v", "mjpeg" if A.fast else "png", "-i", "-",
            "-vf", blur + "scale=out_color_matrix=bt709:out_range=tv,format=yuv420p", "-r", str(A.fps), *encoder_args(), *COLOR, str(out)], stdin=subprocess.PIPE)
    with sync_playwright() as p:
        browser, page = open_page(p)
        # a steady style (pixel) only changes on its time steps: capture every step once
        steady = page.evaluate("!!(window.CM && CM.style && CM.style.steady && CM.style.timeStep)")
        key, png = None, None
        at = lambda k: (lambda t: t % T if loop else min(max(t, 0.0), T))(k / A.fps * scale)
        for k in range(k0, k1):
            if film:
                rgb, n = film(lambda u: shot(page, at(k + (u - 0.5) * 0.5)))
                used += n
                if ff is None:
                    h, w = rgb.shape[:2]
                    ff = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{w}x{h}", "-framerate", str(A.fps), "-i", "-",
                                           "-vf", "scale=out_color_matrix=bt709:out_range=tv,format=yuv420p", *encoder_args(), *COLOR, str(out)], stdin=subprocess.PIPE)
                ff.stdin.write(rgb.tobytes())
            else:
                for off in offs:
                    t = at(k + off)
                    now = page.evaluate(f"CM.time({t:.6f})") if steady else None
                    if png is None or not steady or now != key:
                        key, png = now, shot(page, t)
                    ff.stdin.write(png)
            if done is not None:
                with done.get_lock():
                    done.value += 1
        browser.close()
    ff.stdin.close()
    ff.wait()
    if film:
        print(f"[w{idx}] {used / max(1, k1 - k0):.1f} subframes per frame on average", flush=True)


def clock(s):
    return f"{int(s) // 60}:{int(s) % 60:02d}"


def watch(procs, done, frames):
    """Print and store the progress with the time left while the workers run."""
    note, t0, last = Path(A.out, "progress.txt"), time.time(), 0.0
    while any(pr.is_alive() for _, pr in procs):
        time.sleep(0.5)
        if time.time() - last < 5 or not done.value:
            continue
        last = time.time()
        spent, n = last - t0, done.value
        left = spent / n * (frames - n)
        line = f"{100 * n / frames:.0f} % | frame {n}/{frames} | {clock(spent)} gone | about {clock(left)} left"
        print(line, flush=True)
        note.write_text(line)
    note.write_text(f"frames done in {clock(time.time() - t0)}")


def render_full():
    out_dir("chunks")
    with sync_playwright() as p:
        browser, page = open_page(p)
        T, loop = value(page, "T"), value(page, "LOOP")
        browser.close()
    seconds = A.seconds or T
    scale = T / seconds if loop else 1.0
    frames = int(round(A.fps * seconds))
    per = math.ceil(frames / A.workers)
    procs, done = [], Value("i", 0)
    for i in range(A.workers):
        k0, k1 = i * per, min(frames, (i + 1) * per)
        if k0 >= k1:
            continue
        pr = Process(target=worker, args=(A, i, k0, k1, scale, T, loop, done))
        pr.start()
        procs.append((i, pr))
    watch(procs, done, frames)
    for _, pr in procs:
        pr.join()
    # a worker can die (for example the encoder runs out of memory); check every
    # chunk and render broken ones again, one at a time
    def chunk_ok(i, frames_expected):
        f = Path(A.out, "chunks", f"c{i}.mp4")
        if not f.exists() or f.stat().st_size == 0:
            return False
        r = subprocess.run(["ffprobe", "-v", "error", "-count_packets", "-select_streams", "v:0", "-show_entries",
                            "stream=nb_read_packets", "-of", "csv=p=0", str(f)], capture_output=True, text=True)
        try:
            return int(r.stdout.strip().split(",")[0]) == frames_expected
        except ValueError:
            return False
    for i, _ in procs:
        k0, k1 = i * per, min(frames, (i + 1) * per)
        for attempt in range(2):
            if chunk_ok(i, k1 - k0):
                break
            print(f"chunk {i} is broken or incomplete, rendering it again (attempt {attempt + 1})", flush=True)
            pr = Process(target=worker, args=(A, i, k0, k1, scale, T, loop))
            pr.start()
            pr.join()
        if not chunk_ok(i, k1 - k0):
            raise SystemExit(f"chunk {i} failed twice - lower --workers (memory) and run again")
    lst = Path(A.out, "chunks", "list.txt")
    lst.write_text("".join(f"file 'c{i}.mp4'\n" for i, _ in procs))
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", str(lst),
                    "-c", "copy", str(Path(A.out, "video.mp4"))], check=True)
    (Path(A.out) / "timing.json").write_text(json.dumps({"T": T, "seconds": seconds, "loop": loop, "frames": frames, "fps": A.fps}))
    print(f"video ok: {frames} frames, {seconds:.3f} s, timeline T = {T:.4f} s, loop = {loop}")


if __name__ == "__main__":
    A = args_()
    {"sheet": render_sheet, "at": lambda: render_at(False), "times": lambda: render_at(True),
     "events": export_events, "loopcheck": loopcheck, "full": render_full}[A.mode]()
