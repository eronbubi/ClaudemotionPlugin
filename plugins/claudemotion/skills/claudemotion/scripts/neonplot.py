"""NeonPlot packages (.neonplot.json from NeonPlot Studio's "Für Claude" button) as Claudemotion videos.

  python neonplot.py load <package.json | ->
      Reads the package (a file, or the pasted text on stdin with "-"), writes
        neonplot/package.json   the package without the engine source
        neonplot/data.js        window.NP = {summary, brief, project, cfg}
        neonplot/voice.json     a first split of the voiceover script into timed lines (edit it)
      and prints a summary.
  python neonplot.py voice [--lines neonplot/voice.json]
      Speaks every line with Qwen3-TTS (local GPU), writes neonplot/voice/<id>.wav,
      neonplot/voice.js (window.NP_VOICE with real durations and start times) and
      neonplot/voice.wav (all lines placed on the timeline, for edit_audio.py --voice).
  python neonplot.py setup-tts
      Creates the Qwen3-TTS environment in ~/.claudemotion/qwen-tts (asks nothing; run it only after the user agreed).

The Qwen Python is found in $CLAUDEMOTION_QWEN_PYTHON, ~/.claudemotion/qwen-tts/.venv, or
~/Desktop/ClaudeCodePluginsCoding/tts-qwen/.venv (first that exists).
"""
import argparse
import json
import os
import re
import subprocess
import sys
import wave
from pathlib import Path

QWEN_MODEL = "Qwen/Qwen3-TTS-12Hz-1.7B-CustomVoice"
SPEAKERS = ["aiden", "dylan", "eric", "ono_anna", "ryan", "serena", "sohee", "uncle_fu", "vivian"]
def parse_time(mark):
    m = re.fullmatch(r"\[(\d{1,2}):(\d{2}(?:\.\d+)?)\]", mark)
    return int(m.group(1)) * 60 + float(m.group(2)) if m else None


def split_script(script, brief):
    """Lines with an optional [m:ss] mark; long unmarked paragraphs split into sentences."""
    lines = []
    for raw in script.splitlines():
        raw = raw.strip()
        if not raw:
            continue
        m = re.match(r"(\[\d{1,2}:\d{2}(?:\.\d+)?\])\s*(.*)", raw)
        at, text = (parse_time(m.group(1)), m.group(2)) if m else (None, raw)
        parts = [p.strip() for p in re.split(r"(?<=[.!?…])\s+", text) if p.strip()] if at is None else [text]
        for i, part in enumerate(parts):
            lines.append({"at": at if i == 0 else None, "text": part})
    voice = (brief.get("voice") or "").lower()
    return [{"id": f"l{i + 1:02d}", "at": ln["at"], "text": ln["text"], "speaker": voice, "language": brief.get("language", "German"),
             "instruct": brief.get("tone", "")} for i, ln in enumerate(lines)]


def cmd_load(a):
    raw = sys.stdin.read() if a.package == "-" else Path(a.package).read_text(encoding="utf-8")
    pkg = json.loads(raw[raw.index("{"):])
    if pkg.get("format") != "neonplot-claude":
        pkg = {"format": "neonplot-claude", "version": 1, "project": pkg, "brief": pkg.get("brief", {}), "summary": {}}
    pkg.pop("engine", None)  # older exports carried NeonPlot's renderer; charts are pure code now
    out = Path("neonplot")
    out.mkdir(exist_ok=True)
    (out / "package.json").write_text(json.dumps(pkg, ensure_ascii=False, indent=2), encoding="utf-8")
    brief = pkg.get("brief") or {}
    voice_path = out / "voice.json"
    if not voice_path.exists() or a.force:
        voice_path.write_text(json.dumps(split_script(brief.get("script", ""), brief), ensure_ascii=False, indent=2), encoding="utf-8")
    write_data(pkg)
    s = pkg.get("summary") or {}
    print(json.dumps({
        "title": s.get("title"), "chart": s.get("chartLabel") or s.get("chart"), "format": s.get("format"),
        "chartSeconds": s.get("durationSeconds"), "series": [x.get("name") for x in s.get("series", [])],
        "events": s.get("events"), "brief": {k: v for k, v in brief.items() if k != "script"},
        "voiceLines": len(json.loads(voice_path.read_text(encoding="utf-8"))),
    }, ensure_ascii=False, indent=2))


def write_data(pkg):
    data = {k: pkg.get(k) for k in ("summary", "brief", "project")}
    Path("neonplot/data.js").write_text("window.NP = " + json.dumps(data, ensure_ascii=False) + ";\n", encoding="utf-8")


def qwen_python():
    cands = [os.environ.get("CLAUDEMOTION_QWEN_PYTHON")]
    for base in (Path.home() / ".claudemotion/qwen-tts", Path.home() / "Desktop/ClaudeCodePluginsCoding/tts-qwen"):
        cands.append(str(base / (".venv/Scripts/python.exe" if os.name == "nt" else ".venv/bin/python")))
    for c in cands:
        if c and Path(c).exists():
            return c
    sys.exit("Qwen3-TTS is not set up. Ask the user, then run: python neonplot.py setup-tts")


TTS_WORKER = r'''
import json, sys, torch, soundfile as sf
from qwen_tts import Qwen3TTSModel
items, outdir, model_id = json.load(open(sys.argv[1], encoding="utf-8")), sys.argv[2], sys.argv[3]
model = Qwen3TTSModel.from_pretrained(model_id, device_map="cuda:0" if torch.cuda.is_available() else "cpu",
                                      dtype=torch.bfloat16 if torch.cuda.is_available() else torch.float32)
res = []
for it in items:
    wavs, sr = model.generate_custom_voice(text=it["text"], language=it.get("language") or "Auto",
                                           speaker=it["speaker"], instruct=it.get("instruct") or None)
    path = f"{outdir}/{it['id']}.wav"
    sf.write(path, wavs[0], sr)
    res.append({"id": it["id"], "file": path, "seconds": round(len(wavs[0]) / sr, 3)})
    print(it["id"], res[-1]["seconds"], file=sys.stderr, flush=True)
json.dump(res, open(f"{outdir}/_durations.json", "w"), indent=1)
'''


def cmd_voice(a):
    lines = json.loads(Path(a.lines).read_text(encoding="utf-8"))
    todo = [ln for ln in lines if ln.get("text", "").strip() and ln.get("speaker")]
    if not todo:
        sys.exit("No spoken lines (empty script or no voice chosen).")
    for ln in todo:
        if ln["speaker"].lower() not in SPEAKERS:
            sys.exit(f"Unknown speaker {ln['speaker']!r}; use one of {SPEAKERS}")
    base = Path(a.dir)
    outdir = base / "voice"
    outdir.mkdir(parents=True, exist_ok=True)
    job = outdir / "_job.json"
    job.write_text(json.dumps(todo, ensure_ascii=False), encoding="utf-8")
    worker = outdir / "_worker.py"
    worker.write_text(TTS_WORKER, encoding="utf-8")
    subprocess.run([qwen_python(), "-I", str(worker), str(job), outdir.as_posix(), a.model], check=True)
    durs = {d["id"]: d["seconds"] for d in json.loads((outdir / "_durations.json").read_text())}
    # place lines: a marked line starts at its mark (shifted by the intro), the rest follow with a gap
    t, placed = 0.0, []   # a line may start inside the intro (negative 'at')
    for ln in lines:
        if ln["id"] not in durs:
            continue
        start = a.start + ln["at"] * a.stretch if ln.get("at") is not None else t
        start = max(start, t)
        placed.append({**ln, "start": round(start, 3), "seconds": durs[ln["id"]]})
        t = start + durs[ln["id"]] + a.gap
    (base / "voice.js").write_text(f"window.{a.var} = " + json.dumps(placed, ensure_ascii=False) + ";\n", encoding="utf-8")
    build_track(placed, base / "voice.wav", outdir)
    print(json.dumps({"lines": len(placed), "voiceEnds": round(t - a.gap, 2), "track": (base / "voice.wav").as_posix(),
                      "placed": [[p["id"], p["start"], p["seconds"]] for p in placed]}, indent=1))


def build_track(placed, out, voice_dir=Path("neonplot/voice")):
    import numpy as np
    sr = 48000
    end = max(p["start"] + p["seconds"] for p in placed) + 0.5
    track = np.zeros(int(end * sr) + 1, dtype=np.float32)
    for p in placed:
        pcm = subprocess.run(["ffmpeg", "-v", "error", "-i", str(Path(voice_dir) / f"{p['id']}.wav"), "-f", "f32le", "-ac", "1", "-ar", str(sr), "-"],
                             capture_output=True, check=True).stdout
        x = np.frombuffer(pcm, dtype=np.float32)
        i = int(p["start"] * sr)
        track[i:i + len(x)] += x[:len(track) - i]
    track /= max(1.0, float(np.max(np.abs(track))) / 0.95)
    with wave.open(str(out), "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sr)
        wf.writeframes((track * 32767).astype("<i2").tobytes())


def cmd_setup(a):
    base = Path.home() / ".claudemotion/qwen-tts"
    base.mkdir(parents=True, exist_ok=True)
    py = str(base / (".venv/Scripts/python.exe" if os.name == "nt" else ".venv/bin/python"))
    run = lambda *c: subprocess.run(list(c), check=True)
    run("uv", "venv", "--python", "3.12", str(base / ".venv"))
    run("uv", "pip", "install", "--python", py, "qwen-tts", "soundfile")
    # qwen-tts pulls a CPU-only torch from PyPI on Windows; replace it with the CUDA build
    run("uv", "pip", "install", "--python", py, "--reinstall", "torch==2.8.0", "torchaudio==2.8.0",
        "--index-url", "https://download.pytorch.org/whl/cu128")
    run(py, "-c", "import torch; print('cuda', torch.cuda.is_available())")


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    ap = argparse.ArgumentParser()
    sub = ap.add_subparsers(dest="cmd", required=True)
    p = sub.add_parser("load")
    p.add_argument("package")
    p.add_argument("--force", action="store_true", help="rewrite neonplot/voice.json from the script")
    p = sub.add_parser("voice")
    p.add_argument("--lines", default="neonplot/voice.json")
    p.add_argument("--start", type=float, default=0.0, help="video time where chart second 0 is (the intro length)")
    p.add_argument("--stretch", type=float, default=1.0, help="video seconds per chart second")
    p.add_argument("--gap", type=float, default=0.35)
    p.add_argument("--model", default=QWEN_MODEL)
    p.add_argument("--dir", default="neonplot", help="project subfolder for voice/, voice.js and voice.wav (science.py uses 'science')")
    p.add_argument("--var", default="NP_VOICE", help="global name in voice.js")
    sub.add_parser("setup-tts")
    a = ap.parse_args()
    {"load": cmd_load, "voice": cmd_voice, "setup-tts": cmd_setup}[a.cmd](a)


if __name__ == "__main__":
    main()
