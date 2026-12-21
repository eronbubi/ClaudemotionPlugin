"""Auto-style: which look plays at which moment of one video.

  python autostyle.py moments audio/beats.json [--start-beat N] [--dur S] [--max 6]
      Reads the beat file of analyze.py and prints the moments where a change of style can land: the
      drop, breaks, builds and section starts, each on a downbeat, with the energy before and after.
      Without a song, pass --dur S --even N to get N evenly spaced moments.

  python autostyle.py looks
      The character of every style: light or dark, energy, what it is good at. The choice itself is made
      by reading references/auto-style.md and the content, never by taking the list in order.

  python autostyle.py check [director/plan.js]
      Checks a director plan: segments long enough to read, changes on the beat, neighbours that differ,
      transitions not repeated, a reason written for every segment.

  python autostyle.py report [director/plan.js]
      The table for the final report: time, style, transition, reason.
"""
import argparse
import json
import re
import sys
from pathlib import Path

# tone 0 dark .. 1 light; energy 0 calm .. 1 wild; material: what the eye believes it sees
LOOKS = {
    "liquidglass": dict(tone=0.5, energy=0.4, material="glass", good="product reveals, interfaces, names and logos, anything that should feel expensive"),
    "standard": dict(tone=0.9, energy=0.4, material="paper-white UI", good="app flows, features, clear explanations"),
    "glass": dict(tone=0.2, energy=0.3, material="frosted panels", good="calm overviews, music, assistants"),
    "drawn": dict(tone=0.9, energy=0.5, material="pencil on paper", good="the idea stage, human moments, sketches that become real"),
    "funny": dict(tone=0.9, energy=0.95, material="cartoon", good="jokes, fails, the problem told with a wink"),
    "pixel": dict(tone=0.2, energy=0.85, material="8-bit pixels", good="nostalgia, gaming, scores, drops"),
    "paper": dict(tone=0.85, energy=0.3, material="cut paper", good="stories, history, quotes, statements"),
    "terminal": dict(tone=0.05, energy=0.6, material="CRT phosphor", good="commands, code, installing, hacking the problem"),
    "neon": dict(tone=0.05, energy=0.9, material="light tubes", good="nightlife energy, one word on a drop"),
    "blueprint": dict(tone=0.25, energy=0.4, material="technical drawing", good="architecture, hardware, how it is built"),
    "ascii": dict(tone=0.05, energy=0.7, material="characters", good="code as image, logos, transitions into tech"),
    "science": dict(tone=0.0, energy=0.75, material="light on black", good="how it works, models, maths, systems"),
    "anime": dict(tone=0.6, energy=0.8, material="painted cel", good="characters, feelings, a fight, a story told by people"),
    "film": dict(tone=0.1, energy=0.5, material="photographic light", good="the hero moment, big type, 3D and real footage"),
}
ALIAS = {"liquid-glass": "liquidglass", "3d": "film", "blender": "film", "footage": "film", "kinetic": "film"}


def load_plan(path):
    txt = Path(path).read_text(encoding="utf-8")
    body = txt[txt.index("{"):txt.rindex("}") + 1]
    try:
        return json.loads(body)
    except json.JSONDecodeError:
        # plain JS object literal: quote the keys, drop comments and trailing commas
        body = re.sub(r"/\*.*?\*/", "", body, flags=re.S)
        body = re.sub(r"(^|[\s,{])//[^\n]*", r"\1", body)
        body = re.sub(r"([{,]\s*)([A-Za-z_]\w*)\s*:", r'\1"\2":', body)
        body = re.sub(r"'((?:[^'\\]|\\.)*)'", lambda m: json.dumps(m.group(1).replace("\\'", "'")), body)
        return json.loads(re.sub(r",(\s*[}\]])", r"\1", body))


def cmd_moments(a):
    if a.beats is None:
        if not (a.dur and a.even):
            sys.exit("Without a beat file pass --dur S and --even N.")
        for i in range(1, a.even + 1):
            print(f"{a.dur * i / (a.even + 1):7.2f} s")
        return
    import numpy as np
    b = json.loads(Path(a.beats).read_text())
    beats, rms = np.array(b["beats"]), np.array(b["beat_rms"])
    n = min(len(beats), len(rms))
    beats, rms = beats[:n], rms[:n] / max(1e-9, float(np.percentile(rms[:n], 97)))
    i0 = a.start_beat if a.start_beat is not None else b.get("first_music_beat", 0)
    t0 = beats[i0]
    end = t0 + a.dur if a.dur else beats[-1]
    off = b.get("downbeat_offset", 0)
    downs = [i for i in range(i0 + 1, n - 4) if (i - off) % 4 == 0 and beats[i] < end - 1.2]
    rows = []
    for i in downs:
        before, after = float(rms[max(i0, i - 8):i].mean()), float(rms[i:i + 8].mean())
        near = abs(float(rms[i:i + 4].mean() - rms[max(0, i - 4):i].mean()))
        rows.append((abs(after - before) + 0.6 * near, i, before, after))
    picked = []
    for score, i, bf, af in sorted(rows, reverse=True):
        if all(abs(i - j) >= 8 for _, j, _, _ in picked) and beats[i] - t0 > 1.5:
            picked.append((score, i, bf, af))
        if len(picked) >= a.max:
            break
    top = max((af - bf for _, _, bf, af in picked), default=0)
    print(f"song second {t0:.2f} is video second 0, beat {b['beat_s']:.4f} s")
    print(f"{'video s':>8} {'beat':>5}  energy        what")
    for _, i, bf, af in sorted(picked, key=lambda r: r[1]):
        d = af - bf
        kind = "DROP" if d > 0.18 and d >= 0.8 * top else "rise" if d > 0.08 else "break" if d < -0.08 else "new section"
        print(f"{beats[i] - t0:8.3f} {i - i0:5d}  {bf:.2f} -> {af:.2f}  {kind}")


def cmd_looks(_):
    print(f"{'style':12} {'tone':5} {'energy':6} {'material':20} good at")
    for k, v in LOOKS.items():
        tone = "light" if v["tone"] > 0.6 else "dark" if v["tone"] < 0.3 else "mid"
        print(f"{k:12} {tone:5} {v['energy']:<6} {v['material']:20} {v['good']}")


def segs_of(plan):
    s = sorted(plan["segments"], key=lambda x: x["t"])
    for i, x in enumerate(s):
        x["end"] = s[i + 1]["t"] if i + 1 < len(s) else plan["dur"]
        st = x.get("style") or (re.search(r"style=([\w-]+)", x.get("query", "")) or [None, "?"])[1]
        x["style"] = ALIAS.get(st, st)
    return s


def cmd_check(a):
    plan = load_plan(a.plan)
    s, bad = segs_of(plan), []
    beats = plan.get("beats") or []
    for i, x in enumerate(s):
        n, tag = x["end"] - x["t"], f"{x['t']:.2f} s {x['style']}"
        if n < 1.2:
            bad.append(f"{tag}: only {n:.2f} s, nobody can enter a new look that fast (1.2 s at least, 2 s with text)")
        if not x.get("why"):
            bad.append(f"{tag}: no reason (why). A change of style without a reason is decoration")
        if i:
            p = s[i - 1]
            if p["style"] == x["style"] and x.get("query") == p.get("query"):
                bad.append(f"{tag}: same look as before; make it one segment or change the palette")
            if x.get("trans", "cut") != "cut" and x.get("trans") == p.get("trans"):
                bad.append(f"{tag}: transition '{x['trans']}' twice in a row")
            la, lb = LOOKS.get(p["style"]), LOOKS.get(x["style"])
            if la and lb and p["style"] != x["style"] and abs(la["tone"] - lb["tone"]) < 0.12 and abs(la["energy"] - lb["energy"]) < 0.15:
                bad.append(f"{tag}: hard to tell from {p['style']} (same tone and energy); the change will not be felt")
            if beats and min(abs(b - x["t"]) for b in beats) > 0.045:
                bad.append(f"{tag}: not on a beat")
    styles = list(dict.fromkeys(x["style"] for x in s))
    print(f"{len(s)} segments, {len(styles)} styles: {', '.join(styles)}")
    print("\n".join("- " + b for b in bad) if bad else "ok")
    return 1 if bad else 0


def cmd_report(a):
    print("| time | style | comes in with | why |\n|---|---|---|---|")
    for i, x in enumerate(segs_of(load_plan(a.plan))):
        print(f"| {x['t']:.1f}-{x['end']:.1f} s | {x['style']} | {x.get('trans', 'cut') if i else 'opening'} | {x.get('why', '')} |")


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)
    p = sub.add_parser("moments")
    p.add_argument("beats", nargs="?")
    p.add_argument("--start-beat", type=int)
    p.add_argument("--dur", type=float)
    p.add_argument("--max", type=int, default=6)
    p.add_argument("--even", type=int)
    sub.add_parser("looks")
    for c in ("check", "report"):
        p = sub.add_parser(c)
        p.add_argument("plan", nargs="?", default="director/plan.js")
    a = ap.parse_args()
    sys.exit({"moments": cmd_moments, "looks": cmd_looks, "check": cmd_check, "report": cmd_report}[a.cmd](a) or 0)


if __name__ == "__main__":
    main()
