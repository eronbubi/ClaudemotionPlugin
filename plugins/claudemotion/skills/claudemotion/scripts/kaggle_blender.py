"""Render long Blender films on Kaggle's free GPUs (two T4 per notebook, about 30 GPU hours a week).

  python kaggle_blender.py push  film-a shots/a1.py shots/a2.py [--samples 96] [--frames 1-24] [--user <kaggle name>]
  python kaggle_blender.py status film-a
  python kaggle_blender.py fetch  film-a            clips into renders/, checked frame by frame, then footage.py add
  python kaggle_blender.py local-check shots/a1.py  one small frame with the same runner on this computer

push packs the shots folder and the cmb library into one PRIVATE script notebook and starts it. Each GPU takes one
shot after the other. The first minutes go into installing Blender and the OptiX files of the driver.
Always push a timing run first (--frames 1-3 of every shot): it costs a few minutes and gives the real seconds per
frame. Then split the film over two notebooks. Reference: 113 s in 1080p at 24 fps took 2.5 hours and 4.8 GPU hours.
Test every shot locally with `blender3d.py still` before anything is pushed: a broken shot costs quota.

Needs the Kaggle command line tool (pip install kaggle) and the user's own login, which only the user sets up.
Ask the user before the first push: it uses their quota and creates a notebook in their account. Never print the token.
"""
import argparse
import base64
import io
import json
import os
import re
import shutil
import subprocess
import sys
import zipfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
WORKER = r'''
import glob, os, re, subprocess, threading, time, zipfile, io, base64
T0 = time.time(); LIMIT = 8.5 * 3600; OUT = "/kaggle/working"
def sh(c, show=True):
    r = subprocess.run(c, shell=True, text=True, stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
    if show: print("$", c[:140], "\n", r.stdout[-1500:], flush=True)
    return r.stdout
zipfile.ZipFile(io.BytesIO(base64.b64decode(PACK))).extractall("/tmp/film")
sh("apt-get update -qq; apt-get install -y -qq libxi6 libxxf86vm1 libxfixes3 libxrender1 libgl1 libegl1 libxkbcommon0 libsm6 libice6 xz-utils ffmpeg 2>&1 | tail -1")
S = ".".join(BLENDER.split(".")[:2])
sh(f"cd /tmp && curl -sSLO https://download.blender.org/release/Blender{S}/blender-{BLENDER}-linux-x64.tar.xz && tar xf blender-{BLENDER}-linux-x64.tar.xz")
B = f"/tmp/blender-{BLENDER}-linux-x64/blender"; L = "/usr/lib/x86_64-linux-gnu"
drv = sh("nvidia-smi --query-gpu=driver_version --format=csv,noheader | head -1").strip()
if not glob.glob(L + "/libnvoptix*"):     # the image has CUDA but not the ray tracing files of the driver
    sh(f"cd /tmp && (curl -fsSLO https://us.download.nvidia.com/tesla/{drv}/NVIDIA-Linux-x86_64-{drv}.run || curl -fsSLO https://us.download.nvidia.com/XFree86/Linux-x86_64/{drv}/NVIDIA-Linux-x86_64-{drv}.run); sh NVIDIA-Linux-x86_64-{drv}.run -x --target /tmp/nv >/dev/null 2>&1; cd /tmp/nv && cp libnvoptix.so.{drv} libnvidia-rtcore.so.{drv} libnvidia-gpucomp.so.{drv} {L}/; mkdir -p /usr/share/nvidia && cp nvoptix.bin /usr/share/nvidia/; ln -sf libnvoptix.so.{drv} {L}/libnvoptix.so.1; ldconfig")
n = max(1, len([x for x in sh("nvidia-smi -L").splitlines() if x.startswith("GPU")]))
print("SETUP", round(time.time() - T0), "s, GPUs", n, flush=True)
lock = threading.Lock(); queue = list(JOBS)
def run(g):
    while True:
        with lock:
            if not queue or time.time() - T0 > LIMIT: return
            shot = queue.pop(0)
        tag = os.path.splitext(os.path.basename(shot))[0]; d = f"/tmp/r/{tag}"; os.makedirs(d, exist_ok=True); t = time.time(); fps = "24"
        env = f"CUDA_VISIBLE_DEVICES={g} CMB_SHOT=/tmp/film/{shot} CMB_MODE=render CMB_DEPTH=16 CMB_OUT={d}" + (f" CMB_ENGINE=cycles CMB_SAMPLES={SAMPLES}" if SAMPLES else "") + (f" CMB_FRAMES={FRAMES}" if FRAMES else "")
        for k in range(2):                # a second go picks up only the missing frames
            o = sh(f"cd /tmp/film && {env} CMB_RESUME={k} timeout 14000 {B} -b --factory-startup -noaudio --python cm/run_shot.py 2>&1", False)
            open(f"{OUT}/{tag}.txt", "w").write("\n".join(x for x in o.splitlines() if x.startswith("CMB") or "rror" in x or "Traceback" in x)); m = re.search(r"at ([\d.]+) fps", o); fps = m.group(1) if m else fps
            if "Traceback" not in o and "CMB done" in o: break
            print("PROBLEM", tag, o[-900:], flush=True)
        fr = sorted(p for p in glob.glob(d + "/f*.png") if os.path.getsize(p) > 0)
        if fr:
            a = int(os.path.basename(fr[0])[1:-4]); sh(f"ffmpeg -v error -y -framerate {fps} -start_number {a} -i {d}/f%06d.png -vf format=yuv444p10le -c:v libx264 -preset medium -crf 7 {OUT}/{tag}.mkv")
            c = sh(f"ffprobe -v error -count_packets -select_streams v -show_entries stream=nb_read_packets -of csv=p=0 {OUT}/{tag}.mkv", False).strip()
            print("SHOT", tag, "frames", len(fr), "encoded", c, "seconds per frame", round((time.time() - t) / len(fr), 1), "at", round(time.time() - T0), "s", flush=True)
        else: print("SHOT", tag, "frames 0", flush=True)
th = [threading.Thread(target=run, args=(g,)) for g in range(n)]; [x.start() for x in th]; [x.join() for x in th]
print("LEFT", queue, "TOTAL", round(time.time() - T0), "s", flush=True)
'''


def cli():
    c = shutil.which("kaggle") or next((str(p) for p in (Path("kaggle/.venv/Scripts/kaggle.exe"), Path("kaggle/.venv/bin/kaggle")) if p.exists()), None)
    if not c:
        sys.exit("the kaggle command was not found: python -m pip install kaggle (ask the user first), then the user logs in themselves")
    return c


def kaggle(*args):
    r = subprocess.run([cli(), *args], capture_output=True, text=True, encoding="utf-8", errors="replace", env=dict(os.environ, PYTHONUTF8="1"))
    if r.returncode:
        sys.exit((r.stderr or r.stdout)[-600:])
    return r.stdout


def user(given):
    u = given or os.environ.get("KAGGLE_USERNAME")
    if not u:
        m = re.search(r"username:\s*(\S+)", kaggle("config", "view"))
        u = m.group(1) if m and m.group(1) != "None" else None
    return u or sys.exit("which Kaggle account? pass --user <name>")


def pack(shots):
    b = io.BytesIO()
    with zipfile.ZipFile(b, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as z:
        for f in ("cmb.py", "run_shot.py"):
            z.write(HERE / "blender" / f, "cm/" + f)
        done = set()
        for d in {Path(s).parent for s in shots} | ({Path("assets3d")} if Path("assets3d").exists() else set()):
            for p in d.rglob("*"):
                if p.is_file() and "__pycache__" not in p.parts and p.suffix.lower() not in (".mp4", ".mkv", ".blend1") and p not in done:
                    done.add(p); z.write(p, p.as_posix())
    return b.getvalue()


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("cmd", choices=["push", "build", "status", "fetch", "local-check"]); ap.add_argument("name"); ap.add_argument("shots", nargs="*")
    ap.add_argument("--samples", type=int); ap.add_argument("--frames"); ap.add_argument("--user"); ap.add_argument("--blender", default="5.2.1", help="version to install there; use the one the shots were tested with"); ap.add_argument("--no-footage", action="store_true")
    a = ap.parse_args(); home = Path("kaggle") / a.name
    if a.cmd == "local-check":
        subprocess.run([sys.executable, HERE / "blender3d.py", "still", a.name, "--at", "0.5", "--scale", "25", "--samples", "8"], check=True); return
    if a.cmd in ("push", "build"):
        bad = [s for s in a.shots if not Path(s).exists() or Path(s).is_absolute()]
        if not a.shots or bad:
            sys.exit("give the shot files, relative to the project folder" + (f"; not usable: {bad}" if bad else ""))
        data = pack(a.shots); home.mkdir(parents=True, exist_ok=True)
        head = f"JOBS = {[Path(s).as_posix() for s in a.shots]!r}\nSAMPLES = {a.samples!r}\nFRAMES = {a.frames!r}\nBLENDER = {a.blender!r}\nPACK = {base64.b64encode(data).decode()!r}\n"
        (home / "film.py").write_text(head + WORKER, encoding="utf-8", newline="\n"); size = (home / "film.py").stat().st_size / 1e6
        if size > 45:
            sys.exit(f"{size:.0f} MB is too large for a script notebook: move big models and textures into a private Kaggle dataset")
        if a.cmd == "build":
            print(f"built {home / 'film.py'} ({size:.1f} MB), nothing sent"); return
        (home / "kernel-metadata.json").write_text(json.dumps({"id": f"{user(a.user)}/{a.name}", "title": a.name, "code_file": "film.py", "language": "python", "kernel_type": "script", "is_private": True, "enable_gpu": True, "enable_internet": True, "dataset_sources": [], "competition_sources": [], "kernel_sources": [], "model_sources": []}), encoding="utf-8")
        print(kaggle("kernels", "push", "-p", str(home), "--accelerator", "NvidiaTeslaT4").strip()); return
    ref = json.loads((home / "kernel-metadata.json").read_text(encoding="utf-8"))["id"]
    if a.cmd == "status":
        print(kaggle("kernels", "status", ref).strip()); return
    raw = home / "out"; raw.mkdir(exist_ok=True); kaggle("kernels", "output", ref, "-p", str(raw), "-o"); clips = sorted(raw.glob("*.mkv"))
    for log in raw.glob("*.log"):
        for line in re.findall(r"(?:SHOT|PROBLEM|LEFT)[^\\\"]*", log.read_text(encoding="utf-8", errors="replace")):
            print(line)
    if not clips:
        sys.exit("no clips came back: read the log in " + str(raw))
    Path("renders").mkdir(exist_ok=True)
    for c in clips:
        n = subprocess.run(["ffprobe", "-v", "error", "-count_frames", "-select_streams", "v", "-show_entries", "stream=nb_read_frames", "-of", "csv=p=0", str(c)], capture_output=True, text=True).stdout.strip()
        shutil.copy(c, Path("renders") / c.name); print(f"{c.stem}: {n} frames")
        if not a.no_footage:
            subprocess.run([sys.executable, str(HERE / "footage.py"), "add", str(Path("renders") / c.name), "--id", c.stem, "--project", ".", "--quality", "2"], check=True)


if __name__ == "__main__":
    main()
