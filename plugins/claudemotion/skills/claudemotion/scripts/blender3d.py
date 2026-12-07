"""Render photoreal 3D shots with Blender (Cycles or EEVEE) for Claudemotion.

A shot is a Python file written with the cmb library (scripts/blender/cmb.py, imported
as B). This script finds Blender, runs the shot headless and collects the result:

  python blender3d.py still  shots/hero.py --at 0 1.5 3 [--scale 50] [--engine eevee] [--samples 32]
  python blender3d.py render shots/hero.py --id hero [--samples 128] [--frames 1-90] [--resume]
  python blender3d.py blend  shots/hero.py                      (save shot.blend to open in Blender)
  python blender3d.py which                                      (show the Blender it uses)

still   JPEG stills at the given seconds into out/b3d/<shot>/ for review (fast: --scale 50)
render  the frame sequence into renders/<id>/, then renders/<id>.mp4 (near-lossless, the shot's
        fps), then `footage.py add` so an edit page can lay titles and graphics over it
        (--no-footage skips that). --resume continues an interrupted render.

Blender is found via --blender, $BLENDER, PATH, or the usual install folders.
"""
import argparse
import glob
import os
import shutil
import subprocess
import sys
import time
from pathlib import Path

HERE = Path(__file__).resolve().parent


def find_blender(explicit=None):
    cands = [explicit, os.environ.get("BLENDER"), shutil.which("blender")]
    if sys.platform == "win32":
        cands += sorted(glob.glob(r"C:\Program Files\Blender Foundation\Blender*\blender.exe"), reverse=True)
        cands += glob.glob(r"C:\Program Files (x86)\Steam\steamapps\common\Blender\blender.exe")
    elif sys.platform == "darwin":
        cands += ["/Applications/Blender.app/Contents/MacOS/Blender"]
    else:
        cands += sorted(glob.glob("/opt/blender*/blender"), reverse=True) + ["/snap/bin/blender"]
    for c in cands:
        if c and Path(c).exists():
            return str(c)
    raise SystemExit("Blender not found. Install Blender 4.2 or newer (https://www.blender.org/download/) "
                     "or pass --blender <path to blender executable>")


def run(blender, shot, env_extra, log_name):
    env = dict(os.environ, CMB_SHOT=str(Path(shot).resolve()), **env_extra)
    cmd = [blender, "-b", "--factory-startup", "-noaudio", "--python", str(HERE / "blender" / "run_shot.py")]
    t0 = time.time()
    p = subprocess.Popen(cmd, env=env, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, encoding="utf-8", errors="replace")
    log = []
    last = 0
    for line in p.stdout:
        log.append(line)
        if line.startswith("CMB ") or "Error" in line or "Traceback" in line:
            print(line.rstrip(), flush=True)
        elif "Fra:" in line and "Sample" not in line and time.time() - last > 10:
            last = time.time()
            print(line.strip()[:120], flush=True)
    p.wait()
    Path(log_name).parent.mkdir(parents=True, exist_ok=True)
    Path(log_name).write_text("".join(log), encoding="utf-8")
    if p.returncode != 0 or any("Traceback" in x for x in log):
        tail = "".join(log[-40:])
        raise SystemExit(f"Blender failed (log: {log_name}):\n{tail}")
    return time.time() - t0


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("mode", choices=["still", "render", "blend", "which"])
    ap.add_argument("shot", nargs="?")
    ap.add_argument("--at", nargs="*", type=float, default=[0.0])
    ap.add_argument("--scale", type=int, default=100, help="resolution percent")
    ap.add_argument("--engine", choices=["cycles", "eevee"])
    ap.add_argument("--samples", type=int)
    ap.add_argument("--frames", help="render: frame range a-b (frames start at 1)")
    ap.add_argument("--id", help="render: clip id (default: shot file name)")
    ap.add_argument("--resume", action="store_true")
    ap.add_argument("--no-footage", action="store_true")
    ap.add_argument("--project", default=".")
    ap.add_argument("--blender")
    a = ap.parse_args()
    blender = find_blender(a.blender)
    if a.mode == "which":
        print(blender)
        print(subprocess.run([blender, "-b", "--factory-startup", "--version"], capture_output=True, text=True).stdout.splitlines()[0])
        return
    if not a.shot:
        raise SystemExit("give the shot file")
    name = Path(a.shot).stem
    root = Path(a.project).resolve()
    env = {"CMB_SCALE": str(a.scale)}
    if a.engine:
        env["CMB_ENGINE"] = a.engine
    if a.samples:
        env["CMB_SAMPLES"] = str(a.samples)
        env.setdefault("CMB_ENGINE", "cycles")
    if a.mode == "still":
        out = root / "out" / "b3d" / name
        env.update(CMB_MODE="still", CMB_OUT=str(out), CMB_AT=" ".join(f"{x:g}" for x in a.at))
        dt = run(blender, a.shot, env, out / "blender.log")
        print(f"stills ok in {dt:.0f} s: {out}")
    elif a.mode == "blend":
        out = root / "out" / "b3d" / name
        env.update(CMB_MODE="blend", CMB_OUT=str(out))
        run(blender, a.shot, env, out / "blender.log")
    else:
        cid = a.id or name
        out = root / "renders" / cid
        if out.exists() and not a.resume:
            shutil.rmtree(out)
        env.update(CMB_MODE="render", CMB_OUT=str(out), CMB_RESUME="1" if a.resume else "0")
        if a.frames:
            env["CMB_FRAMES"] = a.frames
        dt = run(blender, a.shot, env, root / "renders" / f"{cid}.log")
        frames = sorted(out.glob("f*.png"))
        if not frames:
            raise SystemExit("no frames rendered")
        fps = None
        for line in (root / "renders" / f"{cid}.log").read_text(encoding="utf-8").splitlines():
            if line.startswith("CMB render frames"):
                fps = line.split(" at ")[1].split(" fps")[0]
        first = int(frames[0].stem[1:])
        mp4 = root / "renders" / f"{cid}.mp4"
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-framerate", fps or "30", "-start_number", str(first), "-i", str(out / "f%06d.png"),
                        "-c:v", "libx264", "-preset", "slow", "-crf", "10", "-pix_fmt", "yuv420p",
                        "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", str(mp4)], check=True)
        print(f"render ok: {len(frames)} frames in {dt:.0f} s ({dt / len(frames):.2f} s/frame) -> {mp4}")
        if not a.no_footage:
            subprocess.run([sys.executable, str(HERE / "footage.py"), "add", str(mp4), "--id", cid, "--project", str(root), "--quality", "2"], check=True)


if __name__ == "__main__":
    main()
