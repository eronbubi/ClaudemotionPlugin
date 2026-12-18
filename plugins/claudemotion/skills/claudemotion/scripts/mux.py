"""Put picture and sound together and write the deliverable.

  python mux.py --video out/video.mp4 --audio out/mix.wav --timing out/timing.json --dest "%USERPROFILE%/Downloads/Name.mp4"

If the video was time-scaled to a round length (loop pages), the audio is
stretched by the same factor with atempo so they stay in sync.
"""
import argparse
import json
import os
import subprocess
from pathlib import Path


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--video", required=True)
    ap.add_argument("--audio")
    ap.add_argument("--timing", required=True)
    ap.add_argument("--dest", required=True)
    ap.add_argument("--loudnorm", type=float, help="normalize the sound to this loudness in LUFS, e.g. -16 for voice videos")
    ap.add_argument("--linear", action="store_true", help="reach --loudnorm with one gain and a peak limiter: keeps quiet and loud parts apart (music, film)")
    a = ap.parse_args()
    tm = json.loads(Path(a.timing).read_text())
    dest = Path(os.path.expandvars(os.path.expanduser(a.dest)))
    dest.parent.mkdir(parents=True, exist_ok=True)
    cmd = ["ffmpeg", "-v", "error", "-y", "-i", a.video]
    if a.audio:
        f = tm["T"] / tm["seconds"] if tm["loop"] else 1.0
        cmd += ["-i", a.audio, "-map", "0:v", "-map", "1:a"]
        af = []
        if abs(f - 1) > 1e-6:
            af.append(f"atempo={f:.8f}")
        if a.loudnorm is not None and a.linear:
            log = subprocess.run(["ffmpeg", "-hide_banner", "-i", a.audio, "-af", "ebur128", "-f", "null", "-"], capture_output=True, text=True, encoding="utf-8", errors="replace").stderr
            now = [float(ln.split()[1]) for ln in log.splitlines() if ln.strip().startswith("I:")][-1]
            af += [f"volume={a.loudnorm - now:.2f}dB", "aresample=192000", "alimiter=limit=0.86:attack=4:release=60:level=disabled", "aresample=48000"]
        elif a.loudnorm is not None:
            af += [f"loudnorm=I={a.loudnorm:g}:TP=-1.5:LRA=11", "aresample=48000"]
        if af:
            cmd += ["-af", ",".join(af)]
        cmd += ["-c:a", "aac", "-b:a", "320k"]
    cmd += ["-c:v", "copy", "-t", f"{tm['seconds']:.4f}", "-movflags", "+faststart", str(dest)]
    subprocess.run(cmd, check=True)
    probe = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration,size:stream=codec_type,width,height,nb_frames",
                            "-of", "compact", str(dest)], capture_output=True, text=True).stdout
    print(probe.strip())
    print("saved:", dest)


if __name__ == "__main__":
    main()
