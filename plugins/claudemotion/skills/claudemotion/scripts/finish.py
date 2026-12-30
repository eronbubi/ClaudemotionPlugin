"""Everything after the page is done, in one command: render, sounds, mix, mux, small copy, check.

  python finish.py --page video.html --mode long --name My_Film --song audio/song.mp3 --beats audio/beats.json --start-beat 3
  python finish.py --page video.html --mode short --w 1080 --h 1920 --name My_Short --song science/song.mp4 --start 24.2
  python finish.py --page video.html --mode long --name My_Film --song ... --ultra

--ultra renders with film blur (up to 12 subframes where things move; full HD, 4K only with --scale 2: the user saw no gain in it), lets the song step back
under hits, puts every cue into one stereo room and keeps a high bitrate. --draft is a quick look (30 fps,
half size, no blur). Without --song the film has only its own sounds (--bed adds a WAV under them).

Needs about this much time: draft under a minute, normal 1 to 3 minutes, ultra up to 30 minutes for a
film of 30 to 60 seconds. The time left is printed while it renders and kept in <out>/progress.txt.

Writes <dest>/<name>.mp4, <dest>/<name>_klein.mp4 (under 28 MB, for phone and chat) and <out>/final.png
(frames of the finished file). Prints loudness, length, size and dead or black stretches.
"""
import argparse
import json
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent


def run(*cmd, quiet=False):
    r = subprocess.run([str(c) for c in cmd], capture_output=quiet, text=True, encoding="utf-8", errors="replace")
    if r.returncode:
        sys.exit(f"failed: {' '.join(str(c) for c in cmd[:3])} ...\n{(r.stderr or r.stdout or '')[-1500:] if quiet else ''}")
    return r


def probe(f):
    d = json.loads(run("ffprobe", "-v", "error", "-show_entries", "format=duration,size:stream=codec_type,width,height,avg_frame_rate", "-of", "json", f, quiet=True).stdout)
    v = next(s for s in d["streams"] if s["codec_type"] == "video")
    return float(d["format"]["duration"]), int(d["format"]["size"]), v["width"], v["height"], v["avg_frame_rate"]


def gate(a):
    """The full render waits until the questions are answered and the critique rounds are done (brief.py)."""
    if a.draft or a.audio_only:
        return
    if a.no_gate:
        print(f"GATE SKIPPED: {a.no_gate} (say this in the report)")
        return
    if not Path("brief.json").exists():
        sys.exit("no brief.json: run `brief.py start --kind ...` and settle the film first.\nAn older film that is only rendered again: --no-gate \"re-render of a finished film\".")
    r = subprocess.run([sys.executable, str(HERE / "brief.py"), "check", "render", "--page", a.page, "--out", a.out], capture_output=True, text=True, encoding="utf-8", errors="replace")
    if r.returncode:
        sys.exit(r.stdout.strip() + "\n--draft renders a quick look at any time.")


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--page", required=True)
    ap.add_argument("--name", required=True)
    ap.add_argument("--dest", default=str(Path.home() / "Downloads"))
    ap.add_argument("--mode", choices=["short", "long"], default="long")
    ap.add_argument("--w", type=int)
    ap.add_argument("--h", type=int)
    ap.add_argument("--query", default="")
    ap.add_argument("--out", default="out")
    ap.add_argument("--song")
    ap.add_argument("--bed", help="a finished WAV (voice, music) that stays as it is")
    ap.add_argument("--beats")
    ap.add_argument("--start-beat", type=int)
    ap.add_argument("--start", type=float)
    ap.add_argument("--snap", choices=["onset", "kick", "none"])
    ap.add_argument("--ultra", action="store_true")
    ap.add_argument("--scale", type=float, help="device pixels per CSS pixel for --ultra (default 1; 2 = 4K)")
    ap.add_argument("--draft", action="store_true")
    ap.add_argument("--workers", type=int)
    ap.add_argument("--fps", type=int, help="frames per second (default 60; anime pages 24, as they are drawn)")
    ap.add_argument("--ui-gain", type=float)
    ap.add_argument("--music-gain", type=float)
    ap.add_argument("--fade-out", type=float, default=1.2)
    ap.add_argument("--lufs", type=float, default=-14)
    ap.add_argument("--audio-only", action="store_true", help="keep the rendered picture, mix and mux again")
    ap.add_argument("--no-gate", metavar="REASON", help="render although brief.py is not satisfied; the reason goes into the report to the user")
    a = ap.parse_args()
    out = Path(a.out)
    gate(a)
    base = ["--page", a.page, "--mode", a.mode, "--out", a.out] + (["--w", a.w] if a.w else []) + (["--h", a.h] if a.h else []) + (["--query", a.query] if a.query else [])
    py = sys.executable
    run(py, HERE / "render.py", "events", *base)
    gpu = any(k in Path(a.page).read_text(encoding="utf-8", errors="ignore") for k in ("gpufilm.js", "chessedit.js"))   # the page blurs itself on the graphics card
    anime = "animestage.js" in Path(a.page).read_text(encoding="utf-8", errors="ignore")   # held drawings: 24 fps, no blur
    if not a.audio_only:
        if anime:
            look = ["--fps", a.fps or 24, "--sub", 1, "--workers", a.workers or 8, "--crf", 15] + (["--scale", 0.5, "--fast"] if a.draft else [])
        elif a.draft:
            look = ["--fps", 30, "--sub", 1, "--scale", 0.5, "--workers", a.workers or 6, "--fast"]
        elif gpu:
            look = ["--sub", 1, "--workers", a.workers or 4, "--crf", 15]
            q = f"{a.query}&blur={16 if a.ultra else 8}" if a.query else f"blur={16 if a.ultra else 8}"
            base = [x for i, x in enumerate(base) if x != "--query" and (i == 0 or base[i - 1] != "--query")] + ["--query", q]
        elif a.ultra:
            look = ["--scale", a.scale or 1, "--adaptive", "--sub", 12, "--workers", a.workers or 6, "--crf", 15]
        else:
            look = ["--adaptive", "--sub", 8, "--workers", a.workers or 8, "--crf", 15]
        if a.fps and not anime:
            look = [x for i, x in enumerate(look) if x != "--fps" and (i == 0 or look[i - 1] != "--fps")] + ["--fps", a.fps]
        run(py, HERE / "render.py", "full", *base, *look)
    mix = ["--events", out / "events.json", "--out", out / "mix.wav", "--ui-gain", a.ui_gain if a.ui_gain is not None else (1.0 if a.ultra else 0.85)]
    if a.ultra:
        mix += ["--duck", 0.35, "--space", 0.12]
    if a.bed:
        mix += ["--song", a.bed, "--start", 0, "--snap", "none", "--normalize", 0, "--music-gain", a.music_gain or 1, "--fade-out", 0]
    elif a.song:
        mix += ["--song", a.song, "--fade-out", a.fade_out] + (["--beats", a.beats] if a.beats else []) + (["--start-beat", a.start_beat] if a.start_beat is not None else ["--start", a.start or 0])
        mix += ["--snap", a.snap or ("onset" if a.beats and a.start_beat is not None else "none")] + (["--music-gain", a.music_gain] if a.music_gain else [])
    else:
        mix += ["--start", 0, "--snap", "none"]
    run(py, HERE / "mix.py", *mix)
    dest = Path(a.dest) / f"{a.name}.mp4"
    run(py, HERE / "mux.py", "--video", out / "video.mp4", "--audio", out / "mix.wav", "--timing", out / "timing.json", "--dest", dest, "--loudnorm", a.lufs, "--linear", quiet=True)
    dur, size, w, h, fps = probe(dest)
    small = dest.with_name(dest.stem + "_klein.mp4")
    kbit = int(min(6500, 27 * 8192 / dur - 200))
    side = 1080
    run("ffmpeg", "-v", "error", "-y", "-i", dest, "-vf", f"scale='if(gt(iw,ih),-2,min({side},iw))':'if(gt(iw,ih),min({side},ih),-2)':flags=lanczos", "-c:v", "libx264", "-preset", "slow", "-crf", 20,
        "-maxrate", f"{kbit}k", "-bufsize", f"{2 * kbit}k", "-pix_fmt", "yuv420p", "-c:a", "copy", "-movflags", "+faststart", small)
    cols = 6 if w > h else 9
    run("ffmpeg", "-v", "error", "-y", "-i", dest, "-vf", f"fps={5 * cols / dur:.4f},scale={1980 // cols}:-1,tile={cols}x5:padding=4", "-frames:v", 1, "-update", 1, out / "final.png")
    log = subprocess.run(["ffmpeg", "-hide_banner", "-i", str(dest), "-filter_complex", "[0:a]ebur128=peak=true[a];[0:v]blackdetect=d=0.4:pix_th=0.04[v]", "-map", "[a]", "-map", "[v]", "-f", "null", "-"],
                         capture_output=True, text=True, encoding="utf-8", errors="replace").stderr
    lufs = [ln.split()[1] for ln in log.splitlines() if ln.strip().startswith("I:")][-1:]
    peak = [ln.split()[1] for ln in log.splitlines() if ln.strip().startswith("Peak:")][-1:]
    black = [ln[ln.index("black_start"):] for ln in log.splitlines() if "black_start" in ln]
    print(f"\n{dest}\n  {w}x{h}, {fps} fps, {dur:.2f} s, {size / 1e6:.0f} MB, {(lufs or ['?'])[0]} LUFS, peak {(peak or ['?'])[0]} dBFS\n{small}\n  {small.stat().st_size / 1e6:.0f} MB")
    print("  black: " + "; ".join(black) if black else "  no black stretches")
    print(f"look at {out / 'final.png'} before you deliver")


if __name__ == "__main__":
    main()
