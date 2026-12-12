"""Check everything Claudemotion needs. Prints one line per item and the
exact command to fix anything missing. Installs nothing by itself."""
import os
import importlib
import shutil
import subprocess
import sys

ok = True


def line(good, name, detail, fix=""):
    global ok
    ok &= good
    print(f"[{'ok' if good else 'MISSING'}] {name}: {detail}" + ("" if good else f"\n        fix: {fix}"))


line(sys.version_info >= (3, 9), "python", sys.version.split()[0], "install Python 3.9 or newer")
for mod, pip in [("numpy", "numpy"), ("PIL", "pillow"), ("playwright", "playwright")]:
    try:
        m = importlib.import_module(mod)
        line(True, mod, getattr(m, "__version__", "installed"))
    except ImportError:
        line(False, mod, "not installed", f"{sys.executable} -m pip install {pip}")
for tool in ["ffmpeg", "ffprobe"]:
    p = shutil.which(tool)
    line(bool(p), tool, p or "not on PATH", "install ffmpeg (winget install Gyan.FFmpeg) and reopen the terminal")
try:
    from playwright.sync_api import sync_playwright
    with sync_playwright() as pw:
        b = pw.chromium.launch()
        v = b.version
        b.close()
    line(True, "chromium", v)
except Exception as e:  # noqa: BLE001
    line(False, "chromium", str(e).splitlines()[0][:120], f"{sys.executable} -m playwright install chromium")
if shutil.which("ffmpeg"):
    enc = subprocess.run(["ffmpeg", "-hide_banner", "-encoders"], capture_output=True, text=True).stdout
    line("libx264" in enc, "libx264", "available" if "libx264" in enc else "missing", "use an ffmpeg build with libx264")
try:  # optional: word timestamps for captions in edit mode (scripts/transcribe.py)
    import faster_whisper
    print(f"[ok] faster-whisper (optional, captions): {getattr(faster_whisper, '__version__', 'installed')}")
except ImportError:
    print(f"[optional] faster-whisper: not installed, only needed for auto captions in edit mode\n"
          f"        install: {sys.executable} -m pip install faster-whisper")
try:  # optional: chess videos (scripts/chess_game.py; Stockfish is checked by `chess_game.py engines`)
    import chess
    print(f"[ok] python-chess (optional, chess videos): {chess.__version__}")
except ImportError:
    print(f"[optional] python-chess: not installed, only needed for chess videos\n        install: {sys.executable} -m pip install chess")
keys = [k for k in ("PEXELS", "PIXABAY") if os.environ.get(k + "_API_KEY")]
print(f"[ok] clip research: Wikimedia Commons, NASA{''.join(', ' + k.title() for k in keys)}"
      + ("" if keys else "  (more modern stock footage with a free PEXELS_API_KEY or PIXABAY_API_KEY)"))
try:  # optional: 3D. Blender for photoreal shots, WebGL on the GPU for three.js pages
    sys.path.insert(0, str(__import__("pathlib").Path(__file__).resolve().parent))
    from blender3d import find_blender
    bl = find_blender()
    ver = subprocess.run([bl, "-b", "--factory-startup", "--version"], capture_output=True, text=True, timeout=120).stdout.splitlines()[0]
    print(f"[ok] blender (optional, photoreal 3D): {ver} ({bl})")
except SystemExit:
    print("[optional] blender: not found, only needed for photoreal 3D product shots\n"
          "        install: https://www.blender.org/download/ (4.2 or newer), or winget install BlenderFoundation.Blender")
except Exception as e:  # noqa: BLE001
    print(f"[optional] blender: found but did not start ({str(e)[:80]})")
try:
    from playwright.sync_api import sync_playwright
    angle = {"win32": "d3d11", "darwin": "metal"}.get(sys.platform, "vulkan")
    with sync_playwright() as pw:
        b = pw.chromium.launch(args=["--enable-gpu", "--ignore-gpu-blocklist", f"--use-angle={angle}", "--enable-unsafe-swiftshader"])
        pg = b.new_page()
        gpu = pg.evaluate("""() => { const c = document.createElement('canvas').getContext('webgl2');
            if (!c) return 'none'; const e = c.getExtension('WEBGL_debug_renderer_info');
            return e ? c.getParameter(e.UNMASKED_RENDERER_WEBGL) : 'webgl2'; }""")
        b.close()
    soft = "SwiftShader" in gpu or gpu == "none"
    print(f"[{'optional' if soft else 'ok'}] webgl (three.js 3D pages): {gpu}" + ("  (software rendering: 3D pages render slowly)" if soft else ""))
except Exception as e:  # noqa: BLE001
    print(f"[optional] webgl: check failed ({str(e)[:80]})")
print("READY" if ok else "NOT READY")
sys.exit(0 if ok else 1)
