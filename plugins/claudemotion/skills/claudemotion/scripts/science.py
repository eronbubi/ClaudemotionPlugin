"""Super Science: plans for templates/science.html.

  python science.py aura <package.aura.zip | folder> [--from S] [--to S] [--topic ai|physics|math]
                         [--format 9:16|16:9|1:1|4:5] [--every N] [--intro-every N] [--seed N]
      Edit style. Unpacks an Edit Aura package (song + arrows) into science/, measures the beat grid,
      and writes science/plan.js: a change on every arrow inside the range, more changes on the beat
      grid where arrows are far apart, grouped into chapters of 2-3 changes. Inside a chapter the camera
      glides from point to point; chapters change with a dip to white, the lens, a pull-back or a
      zoom-through, as in the reference. Every chapter gets a placeholder scene from the kit (shuffled,
      seeded; --seed fixes it); the real work is a new scene for each chapter's idea in
      science/scenes.js, written for the topic. It prints the chapter table.
      Without a path it takes the newest *.aura.zip in the current folder, else in Downloads.

  python science.py serious --script science/script.json [--format 16:9] [--voice]
      Serious style. script.json is a list of {"text", "scene", "args", "label", "trans", "hold"}.
      Without --voice every line gets reading time (about 0.33 s a word, at least 2.2 s) and the
      text becomes a subtitle. With --voice the lines are spoken first (science/voice.json must exist,
      see `voice`) and every shot lasts as long as its line.

  python science.py voice [--lines science/voice.json] [--gap 0.35]
      Speaks the lines with Qwen3-TTS through neonplot.py (writes science/voice/, science/voice.js
      with window.SCI_VOICE, science/voice.wav for edit_audio.py --voice).

  python science.py scenes
      Lists the scenes of the kit.
"""
import argparse
import glob
import json
import os
import random
import shutil
import subprocess
import sys
import zipfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
SIZES = {"9:16": (1080, 1920), "16:9": (1920, 1080), "1:1": (1080, 1080), "4:5": (1080, 1350)}
SCENES = ["lattice", "spin", "ising", "magnet", "neuron", "weight", "network", "flood", "orbit", "wave", "loss", "matrix", "particles", "formula", "letters"]
CHAINS = {
    "ai": ["lattice", "spin", "ising", "magnet", "neuron", "weight", "network", "loss", "matrix", "flood"],
    "physics": ["orbit", "lattice", "spin", "magnet", "wave", "particles", "formula", "ising"],
    "math": ["formula", "matrix", "flood", "loss", "wave", "network", "particles"],
}
ARGS = {  # first use of a scene in a chain; later uses get variations below
    "spin": [{}, {"pair": True}, {"pair": True, "flip": True}],
    "ising": [{}, {"box": 640}, {"cell": 14}],
    "magnet": [{"fill": "ising"}, {"poles": True}, {}],
    "weight": [{"values": ["+1", "0", "-1"]}, {"values": ["-1", "+1"]}],
    "network": [{}, {"letters": ["A", "B"], "outputs": ["0.97", "0.03"], "weights": True}],
    "lattice": [{"focus": True}, {"spins": True}],
    "formula": [{"tex": ["E(s) = -½ Σ wᵢⱼ sᵢ sⱼ"]}, {"tex": ["f(x) = σ( Σ wᵢ xᵢ + b )"]}],
}
KEYWORDS = [  # words in an arrow description (German or English) -> scene
    (("atom", "kern", "nucleus", "electron", "elektron"), "orbit"), (("gitter", "lattice", "kristall", "crystal"), "lattice"),
    (("spin",), "spin"), (("ising", "domän", "domain"), "ising"), (("magnet",), "magnet"), (("neuron",), "neuron"),
    (("gewicht", "weight", "+1", "-1"), "weight"), (("netz", "network", "layer", "schicht"), "network"),
    (("welle", "wave", "licht", "light", "schall", "sound"), "wave"), (("teilchen", "particle", "gas", "wärme", "heat", "temperatur"), "particles"),
    (("matrix", "multipl", "rechnen", "compute"), "matrix"), (("formel", "formula", "gleichung", "equation"), "formula"),
    (("loss", "fehler", "lernen", "learn", "training", "gradient"), "loss"), (("zahl", "number", "problem", "summe", "sum", "1+1"), "flood"),
    (("wort", "word", "buchstab", "letter"), "letters"),
]


def find_package(path):
    if path:
        return Path(path)
    for base in (Path.cwd(), Path.home() / "Downloads"):
        c = sorted(glob.glob(str(base / "*.aura.zip")) + [d for d in glob.glob(str(base / "*.aura")) if os.path.isdir(d)], key=os.path.getmtime)
        if c:
            return Path(c[-1])
    sys.exit("No *.aura.zip found here or in Downloads. Export one in Edit Aura ('An Claude schicken').")


def unpack(pkg, out):
    out.mkdir(parents=True, exist_ok=True)
    if pkg.is_dir():
        for f in ([] if pkg.resolve() == out.resolve() else pkg.iterdir()):   # re-planning an unpacked package
            if f.is_file():
                shutil.copy2(f, out / f.name)
    else:
        with zipfile.ZipFile(pkg) as z:
            for n in z.namelist():
                if n.endswith("/") or ".." in n or n.startswith("/"):
                    continue
                (out / Path(n).name).write_bytes(z.read(n))
    meta = json.loads((out / "aura.json").read_text(encoding="utf-8"))
    return meta


def scene_for(desc, chain, used, rng=None):
    """A placeholder from the kit: the arrow's description if it names one, else the next unused scene
    of the topic chain (shuffled by the video's seed). Claude replaces these with scenes written for the topic."""
    d = (desc or "").lower()
    for words, sc in KEYWORDS:
        if any(w in d for w in words):
            return sc
    order = used.get("_order")
    if order is None:
        order = list(chain)
        if rng:   # keep the simple-to-complex arc roughly, but never the same order twice
            for i in range(len(order) - 1):
                if rng.random() < 0.45:
                    order[i], order[i + 1] = order[i + 1], order[i]
        used["_order"] = order
    i = used.get("_i", 0)
    used["_i"] = i + 1
    return order[i % len(order)]


def args_for(sc, used):
    n = used.get(sc, 0)
    used[sc] = n + 1
    v = ARGS.get(sc, [{}])
    return dict(v[n % len(v)])


def cmd_aura(a):
    pkg = find_package(a.package)
    out = Path("science")
    meta = unpack(pkg, out)
    song = out / meta["song"]["file"]
    rng = meta.get("range") or {}
    frm = a.frm if a.frm is not None else float(rng.get("start", 0))
    to = a.to if a.to is not None else float(rng.get("end", meta["song"]["duration"]))
    subprocess.run([sys.executable, str(HERE / "analyze.py"), str(song), str(out / "beats.json")], check=True, stdout=subprocess.DEVNULL)
    bj = json.loads((out / "beats.json").read_text())
    beat = bj["beat_s"]
    beats = [b - frm for b in bj["beats"] if frm - 0.01 <= b <= to + 0.01]
    marks = sorted([m for m in meta.get("markers", []) if frm <= m["time"] < to - 0.25], key=lambda m: m["time"])
    drop = next((m["time"] for m in marks if m["type"] == "drop"), None)
    # cut points: the range start, every arrow, and beat fillers in long gaps
    cuts = [{"t": 0.0, "m": None}]
    for m in marks:
        t = m["time"] - frm
        if t - cuts[-1]["t"] < 0.28:
            if m["type"] == "drop":
                cuts[-1] = {"t": cuts[-1]["t"], "m": m}
            continue
        cuts.append({"t": t, "m": m})
    filled = []
    for i, c in enumerate(cuts):
        filled.append(c)
        end = cuts[i + 1]["t"] if i + 1 < len(cuts) else to - frm
        every = (a.intro_every if drop is None or c["t"] + frm < drop else a.every) * beat
        nxt = c["t"] + every
        while end - nxt > 0.6 * every:
            bt = min(beats, key=lambda b: abs(b - nxt)) if beats else nxt
            if bt - filled[-1]["t"] > 0.3 and end - bt > 0.3:
                filled.append({"t": bt, "m": None})
            nxt += every
    chain = CHAINS.get(a.topic, CHAINS["ai"])
    seed = a.seed if a.seed is not None else int.from_bytes(os.urandom(2), "little") % 10000
    rng = random.Random(seed)
    # Like the reference, most beats are no cut: a scene holds for a few arrows ("chapter") and the camera
    # glides between its points of interest; chapters change with a dip to white, the lens, a pull-back or a zoom-through.
    used, shots, last = {}, [], None
    between, ch_len, ch_n, ch_i = ["dip", "lens", "pull", "dip", "zoom", "lens", "dip", "pull"], 2, 0, 0
    for i, c in enumerate(filled):
        m = c["m"] or {}
        typ, tr, desc = m.get("type"), m.get("transition", "auto"), m.get("description") or ""
        prev_len = c["t"] - filled[i - 1]["t"] if i else 9
        after_drop = drop is not None and c["t"] + frm >= drop
        new_ch = i == 0 or typ == "drop" or tr == "cut" or bool(desc.strip()) or ch_n >= ch_len
        if new_ch:
            sc = scene_for(desc, chain, used, rng)
            if sc == last and len(chain) > 1:
                sc = scene_for("", chain, used, rng)
            last, ch_n = sc, 0
            s = {"t": round(c["t"], 3), "scene": sc, "args": {**args_for(sc, used), "seed": rng.randint(1, 99999)}, "trans": "cut", "idea": ""}
            if i:
                if typ == "drop" or tr == "flash":
                    s["trans"] = "dip"
                elif tr in ("cut", "lens", "zoom", "pull", "dip"):
                    s["trans"] = tr if tr != "zoom" else between[ch_i % len(between)]
                else:
                    s["trans"] = between[ch_i % len(between)]
                if s["trans"] == "lens" and prev_len < 0.22:   # the lens needs 0.16 s of the shot before
                    s["trans"] = "dip"
                ch_i += 1
            ch_len = (3 if ch_i % 2 else 2) if after_drop else 2
        else:
            s = {"t": round(c["t"], 3), "trans": "glide"}   # continues the chapter's scene
        ch_n += 1
        if typ == "drop":
            s["drop"] = True
        fx = [f for f in m.get("effects", []) if f in ("shake", "invert")]
        if typ == "effect":
            fx.append("invert")
        if fx and new_ch:
            s["fx"] = sorted(set(fx))
        sp = m.get("speed")
        if new_ch and (typ == "slowmo" or sp in ("slow", "slow_in")):
            s["speed"] = 0.4
        elif new_ch and (typ == "speedup" or sp in ("fast", "velocity")):
            s["speed"] = 1.8
        if m.get("text"):
            s["label"] = m["text"]
        if desc:
            s["note"] = desc
        shots.append(s)
    w, h = SIZES[a.format]
    plan = {"mode": "edit", "w": w, "h": h, "dur": round(to - frm, 3), "beat": round(beat, 5), "beats": [round(b, 3) for b in beats],
            "song": song.as_posix(), "songStart": round(frm, 3), "topic": a.topic, "seed": seed, "notes": meta.get("notes", ""), "fadeOut": 0.5, "shots": shots}
    write_plan(plan)
    chapters = [x for x in shots if x["trans"] != "glide"]
    print(json.dumps({"package": str(pkg), "song": song.as_posix(), "bpm": meta["song"].get("bpm"), "range": [frm, to], "dur": plan["dur"],
                      "arrows": len(marks), "changes": len(shots), "chapters": len(chapters), "drop": drop, "seed": seed, "notes": meta.get("notes", ""),
                      "plan": "science/plan.js"}, indent=1, ensure_ascii=False))
    print("\nchapters (one idea each; the scene is a placeholder from the kit until you write one for the topic):")
    for ci, c in enumerate(chapters):
        end = chapters[ci + 1]["t"] if ci + 1 < len(chapters) else plan["dur"]
        n = sum(1 for x in shots if c["t"] <= x["t"] < end)
        print(f"  {c['t']:6.2f}-{end:6.2f} s  {n} beat(s)  {c['trans']:5s}  {'DROP ' if c.get('drop') else ''}{c['scene']}  {c.get('note', '')}")

def write_plan(plan):
    Path("science").mkdir(exist_ok=True)
    Path("science/plan.js").write_text("window.SCIENCE = " + json.dumps(plan, indent=1, ensure_ascii=False) + ";\n", encoding="utf-8")


def cmd_serious(a):
    lines = json.loads(Path(a.script).read_text(encoding="utf-8"))
    voice = None
    if a.voice:
        vj = Path("science/voice.js")
        if not vj.exists():
            sys.exit("Run `science.py voice` first (it needs science/voice.json).")
        voice = {v["id"]: v for v in json.loads(vj.read_text(encoding="utf-8").split("=", 1)[1].rstrip().rstrip(";"))}
    t, shots, subs = a.intro, [], []
    for i, ln in enumerate(lines):
        words = len(ln.get("text", "").split())
        if voice and ln.get("id") in voice:
            v = voice[ln["id"]]
            t = max(t, v["start"] - 0.25)
            d = v["seconds"] + a.gap + ln.get("hold", 0)
        else:
            d = max(2.2, 0.33 * words + 0.8) + ln.get("hold", 0)
            if ln.get("text"):
                subs.append({"t": round(t + 0.15, 3), "d": round(d - 0.3, 3), "text": ln["text"]})
        s = {"t": round(t, 3), "scene": ln.get("scene", "lattice"), "args": ln.get("args", {}), "trans": ln.get("trans", "cut" if i == 0 else "lens" if i % 3 == 1 else "flash")}
        for k in ("label", "caption", "push", "pull", "zoom", "tilt", "focus", "fx", "speed"):
            if k in ln:
                s[k] = ln[k]
        shots.append(s)
        t += d
    w, h = SIZES[a.format]
    plan = {"mode": "serious", "w": w, "h": h, "dur": round(t + a.outro, 3), "fadeOut": 1.0, "labelSize": 64, "shots": shots}
    if subs:
        plan["subs"] = subs
    write_plan(plan)
    print(json.dumps({"dur": plan["dur"], "shots": len(shots), "voice": bool(voice), "plan": "science/plan.js"}, indent=1))


def cmd_voice(a):
    subprocess.run([sys.executable, str(HERE / "neonplot.py"), "voice", "--lines", a.lines, "--dir", "science", "--var", "SCI_VOICE", "--gap", str(a.gap), "--start", str(a.start)], check=True)


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    ap = argparse.ArgumentParser()
    sub = ap.add_subparsers(dest="cmd", required=True)
    p = sub.add_parser("aura")
    p.add_argument("package", nargs="?")
    p.add_argument("--from", dest="frm", type=float)
    p.add_argument("--to", type=float)
    p.add_argument("--topic", default="ai")
    p.add_argument("--format", default="9:16", choices=list(SIZES))
    p.add_argument("--every", type=float, default=2, help="beats per filler cut after the drop")
    p.add_argument("--intro-every", type=float, default=4, help="beats per filler cut before the drop")
    p.add_argument("--seed", type=int, help="fixes the random choices (default: new every run)")
    p = sub.add_parser("serious")
    p.add_argument("--script", default="science/script.json")
    p.add_argument("--format", default="16:9", choices=list(SIZES))
    p.add_argument("--voice", action="store_true")
    p.add_argument("--intro", type=float, default=0.0)
    p.add_argument("--outro", type=float, default=1.6)
    p.add_argument("--gap", type=float, default=0.35)
    p = sub.add_parser("voice")
    p.add_argument("--lines", default="science/voice.json")
    p.add_argument("--gap", type=float, default=0.35)
    p.add_argument("--start", type=float, default=0.4)
    sub.add_parser("scenes")
    a = ap.parse_args()
    if a.cmd == "scenes":
        print("\n".join(SCENES))
        return
    {"aura": cmd_aura, "serious": cmd_serious, "voice": cmd_voice}[a.cmd](a)


if __name__ == "__main__":
    main()
