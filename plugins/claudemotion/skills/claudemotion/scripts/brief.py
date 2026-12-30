"""The contract of a video: what the user decided, what the film stands for, and how good it is by now.

Questions, direction, style frames and critique rounds are not advice. They are written into brief.json, a hook
refuses page code while a question is open, and finish.py refuses the full render while the film is not good enough.

  python brief.py start --kind new [--name "Film"] [--quick] [--auto-style] [--ultra]
  python brief.py show                                              what is still open, with the reason it matters
  python brief.py set style "paper, clay" --from user               one decision
  python brief.py set --file answers.json --from user               several: {"style": "...", "length": "30 s"}
  python brief.py direct --object "..." --rule "..." --peak "..." --ban "a; b; c" --signature "..." --technique swarm
  python brief.py plan --from user                                  the user saw the plan and agreed
  python brief.py frames out/look/a.png out/look/b.png out/look/c.png --pick 2 --why "..."
  python brief.py round --scores idea=7,first=8,composition=7,type=8,light=7,motion=6,alive=7,transitions=6,sound=8,original=8,ending=7
                        --weakest "shot 3: ...; shot 5: ...; ending: ..." --changed "rebuilt shot 3 as ..."
  python brief.py check build|render                                exit code 1 and the reasons, or "ready"

--from says who decided: user (answered a question, or said it in the request), file (stands in the material they gave)
or delegated (the user said that Claude decides: "entscheide du", "just do it", "egal"). "I assumed it" is none of them: ask.
--quick is for a draft the user asked for quickly: one critique round, no style frames. It needs the user's word too.
"""
import argparse
import datetime
import json
import sys
from pathlib import Path

FILE = Path("brief.json")
ASK = {
    "purpose": "what the video is for and what someone should do afterwards",
    "audience": "who sees it, where, with or without sound",
    "sentence": "the one sentence a viewer tells a friend (offer two or three written ones)",
    "format": "16:9, 9:16 or 1:1",
    "length": "seconds",
    "style": "its own question, never hidden inside the concept options: four looks that fit, the others named in the question",
    "mood": "calm and precious, dry and precise, loud and fast, funny",
    "reference": "a video, brand or film it should feel like, or none",
    "music": "their song, a free track (the download needs their OK) or only designed sound",
    "voice": "voice or no voice, and which one",
    "footage": "none, researched free clips, their own clips or real app recordings, both",
    "concept": "two or three contrasting ideas, one chosen",
    "words": "the exact lines on screen and their language",
    "must": "what has to be seen and what must never appear (secret names, competitors, dates)",
    "ending": "the last picture and what is written on it",
}
CORE = list(ASK)
KINDS = {   # what a format asks on top, and what its own material or workflow already answers
    "new": (CORE, {}), "long": (CORE, {}), "short": (CORE, {}),
    "3d": ([k for k in CORE if k != "style"], {"look": "dark or light studio, materials, one light", "product": "proportions, finishes, facts, a model or logo if there is one"}),
    "anime": ([k for k in CORE if k not in ("style", "footage")], {"figures": "figures as code or from the user's images", "world": "place, time of day, weather"}),
    "anime-fight": ([k for k in CORE if k not in ("style", "footage", "concept")], {
        "fighters": "who against whom, and which version of each (moment of the story, form)", "world": "place, time of day, what can be destroyed",
        "outcome": "the ending, chosen from the three or more that storyroom.py show lists, the honest favourite first",
        "cast": "the original figures that are drawn: names, silhouettes, colors, own power names"}),
    "anime-story": ([k for k in CORE if k not in ("style", "footage")], {
        "figures": "the original figures: names, looks, what binds them, from which two worlds they come if worlds collide", "world": "places, time of day, weather, the one rule of this world",
        "turn": "what the main figure believes at the start and no longer believes at the end"}),
    "edit": ([k for k in CORE if k != "reference"], {"cut": "what stays, what goes, pacing", "captions": "captions or none"}),
    "remake": (["purpose", "format", "length", "style", "music", "voice", "footage", "words", "must", "ending"], {"swap": "what replaces the product, names and facts of the reference"}),
    "science": (["purpose", "sentence", "format", "length", "music", "voice", "words", "must", "ending"], {"depth": "beat edit or serious explainer, how deep"}),
    "chess": (["format", "length", "music", "voice", "words", "ending"], {}),
    "chess-edit": (["music", "ending"], {"game": "the PGN and the names of both sides", "labels": "the list of all labels, with the moves the user sees differently", "drops": "which moves get a drop, and the picture before and on each"}),
    "neonplot": (["length", "style", "music", "voice", "words", "ending"], {}),
}
ROOM = {"anime-fight": "fight", "anime-story": "story"}   # kinds that need a dossier or a story before page code
DIRECT = {
    "object": "one thing that carries the film from the first to the last frame",
    "rule": "one visual law that is never broken",
    "peak": "the one moment everything builds up to, and the silence before it",
    "ban": "three things this film will not do, separated by ;",
    "signature": "the shot people send to a friend: what they see that they have not seen before",
    "technique": "how the signature is made (see references/ambition.md)",
}
SCORES = ["idea", "first", "composition", "type", "light", "motion", "alive", "transitions", "sound", "original", "ending"]
FROM = ("user", "file", "delegated")
NO_FRAMES = ("edit", "chess", "chess-edit", "neonplot", "remake")


def load():
    if not FILE.exists():
        sys.exit("no brief.json here: python brief.py start --kind new")
    return json.loads(FILE.read_text(encoding="utf-8"))


def wanted(b):
    core, extra = KINDS[b["kind"]]
    out = {**{k: ASK[k] for k in core}, **extra}
    if b.get("auto_style"):
        out.pop("style", None)
    return out


def open_build(b):
    """Everything that must be settled before page code is written."""
    miss = [f"ask: {k} - {why}" for k, why in wanted(b).items() if k not in b["answers"]]
    if not b.get("quick"):
        miss += [f"direct: {k} - {why}" for k, why in DIRECT.items() if not b["direction"].get(k)]
    if b["kind"] in ROOM:
        import storyroom
        miss += ["storyroom: " + m for m in storyroom.problems(ROOM[b["kind"]])]
    if not b.get("plan"):
        miss.append("plan: show the shot table and get the user's yes (brief.py plan --from user)")
    return miss


def rounds_needed(b):
    return 1 if b.get("quick") else 3 if b.get("ultra") else 2


def open_render(b, page=None, out="out"):
    """Everything that must be true before the full render."""
    miss = open_build(b)
    bar, need = (9 if b.get("ultra") else 8), rounds_needed(b)
    if not b.get("quick") and b["kind"] not in NO_FRAMES:
        f = b.get("frames") or {}
        if len(f.get("files", [])) < 3:
            miss.append("frames: three style frames in three directions, one chosen (brief.py frames)")
    r = b["rounds"]
    if len(r) < need:
        miss.append(f"rounds: {len(r)} of {need} critique rounds done; look at full-size frames, score, rebuild the weakest shots (brief.py round)")
    if r and len(r) < (5 if b.get("ultra") else 4) and not b.get("quick"):   # after that: deliver, and name what stayed low
        low = {k: v for k, v in r[-1]["scores"].items() if v < bar}
        if low:
            miss.append("scores: below " + str(bar) + " in the last round: " + ", ".join(f"{k} {v}" for k, v in low.items()) + "; rebuild those shots, then score again")
    if b["kind"] in ROOM:
        import storyroom
        miss += ["film: " + m for m in storyroom.film_problems()]
    crit = Path(out) / "critique.json"
    if not crit.exists():
        miss.append("critique: run scripts/critique.py on the page")
    else:
        if page and Path(page).exists() and Path(page).stat().st_mtime > crit.stat().st_mtime + 1:
            miss.append("critique: the page changed after the last critique.py run, run it again")
        bad = [q for q in json.loads(crit.read_text(encoding="utf-8")).get("findings", []) if q.get("level") == "must"]
        kept = b.get("kept", "")
        if bad and not kept:
            miss.append(f"critique: {len(bad)} \"must\" findings left; fix them, or name the deliberate ones: brief.py keep \"...\"")
    return miss


def save(b):
    b["open"] = open_build(b)          # the hook reads this list
    FILE.write_text(json.dumps(b, indent=1, ensure_ascii=False), encoding="utf-8")


def report(b):
    print(f"{b.get('name') or 'film'}: kind {b['kind']}" + "".join(f", {k}" for k in ("quick", "auto_style", "ultra") if b.get(k)))
    for k, v in b["answers"].items():
        print(f"  {k}: {v['value']}  [{v['from']}]")
    for k, v in b["direction"].items():
        print(f"  {k}: {v}")
    for r in b["rounds"]:
        print(f"  round {r['n']}: lowest {min(r['scores'].values())}, mean {sum(r['scores'].values()) / len(r['scores']):.1f}; weakest: {r['weakest']}; changed: {r.get('changed') or '-'}")
    left = open_build(b)
    print("\nopen before page code:" if left else "\nready to build")
    for m in left:
        print("  -", m)


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sp = ap.add_subparsers(dest="cmd", required=True)
    p = sp.add_parser("start"); p.add_argument("--kind", choices=list(KINDS), default="new"); p.add_argument("--name", default="")
    p.add_argument("--quick", action="store_true"); p.add_argument("--auto-style", action="store_true"); p.add_argument("--ultra", action="store_true"); p.add_argument("--again", action="store_true", help="a new film in the same folder: the old brief is kept as brief-<n>.json")
    sp.add_parser("show")
    p = sp.add_parser("set"); p.add_argument("key", nargs="?"); p.add_argument("value", nargs="?"); p.add_argument("--file"); p.add_argument("--from", dest="src", choices=FROM, required=True)
    p = sp.add_parser("direct")
    for k, why in DIRECT.items():
        p.add_argument("--" + k, help=why)
    p = sp.add_parser("plan"); p.add_argument("--from", dest="src", choices=("user", "delegated"), required=True)
    p = sp.add_parser("frames"); p.add_argument("files", nargs="+"); p.add_argument("--pick", type=int, required=True); p.add_argument("--why", required=True)
    p = sp.add_parser("round"); p.add_argument("--scores", required=True); p.add_argument("--weakest", required=True); p.add_argument("--changed", default="")
    p = sp.add_parser("keep"); p.add_argument("why")
    p = sp.add_parser("check"); p.add_argument("stage", choices=["build", "render"]); p.add_argument("--page"); p.add_argument("--out", default="out")
    a = ap.parse_args()

    if a.cmd == "start":
        if FILE.exists():
            old = load()
            if a.again:
                n = 1
                while Path(f"brief-{n}.json").exists():
                    n += 1
                FILE.rename(f"brief-{n}.json")
            elif old["answers"]:
                sys.exit("brief.json already holds decisions: go on with it (brief.py show), or start --again for a new film")
        b = dict(kind=a.kind, name=a.name, date=datetime.date.today().isoformat(), quick=a.quick, auto_style=a.auto_style, ultra=a.ultra, answers={}, direction={}, plan=None, frames=None, rounds=[])
        save(b); report(b); return
    b = load()
    if a.cmd == "show":
        report(b); return
    if a.cmd == "check":
        miss = open_build(b) if a.stage == "build" else open_render(b, a.page, a.out)
        print("ready" if not miss else f"not ready to {a.stage}:\n  - " + "\n  - ".join(miss)); sys.exit(1 if miss else 0)
    if a.cmd == "set":
        new = json.loads(Path(a.file).read_text(encoding="utf-8")) if a.file else {a.key: a.value}
        for k, v in new.items():
            if not k or v in (None, "", []):
                sys.exit("set needs a key and a value")
            if k not in ASK and k not in KINDS[b["kind"]][1]:
                sys.exit(f"unknown key {k!r}; known: {', '.join(wanted(b))}")
            b["answers"][k] = {"value": v, "from": a.src}
    elif a.cmd == "direct":
        for k in DIRECT:
            if getattr(a, k):
                b["direction"][k] = getattr(a, k)
        if a.ban and len([x for x in a.ban.split(";") if x.strip()]) < 3:
            sys.exit("--ban needs three things, separated by ;")
    elif a.cmd == "plan":
        if [m for m in open_build(b) if not m.startswith("plan")]:
            save(b); report(b); sys.exit("settle these first, then show the plan")
        b["plan"] = {"from": a.src, "date": datetime.date.today().isoformat()}
    elif a.cmd == "frames":
        gone = [f for f in a.files if not Path(f).exists()]
        if gone:
            sys.exit("not found: " + ", ".join(gone))
        if len(set(a.files)) < 3 or not 1 <= a.pick <= len(a.files):
            sys.exit("three different frames, and --pick is the number of one of them")
        b["frames"] = {"files": a.files, "pick": a.files[a.pick - 1], "why": a.why}
    elif a.cmd == "round":
        try:
            s = {k.strip(): int(v) for k, v in (q.split("=") for q in a.scores.split(","))}
        except ValueError:
            sys.exit("--scores idea=7,first=8,...")
        if set(s) != set(SCORES) or not all(1 <= v <= 10 for v in s.values()):
            sys.exit("score all of these, 1 to 10: " + ", ".join(SCORES))
        if len([x for x in a.weakest.split(";") if x.strip()]) < 3:
            sys.exit("--weakest names the three weakest shots and what is wrong with each, separated by ;")
        if b["rounds"] and not a.changed:
            sys.exit("--changed says what was rebuilt since the last round")
        if b["rounds"] and not b.get("quick") and Path("video.html").exists() and Path("video.html").stat().st_mtime < b["rounds"][-1].get("at", 0) and not any(p.stat().st_mtime > b["rounds"][-1].get("at", 0) for d in ("shots", "science", "anime", "director", "liquid", "footage") for p in Path(d).rglob("*") if p.is_file()):
            sys.exit("nothing in the film changed since the last round: rebuild the weakest shots first")
        b["rounds"].append(dict(n=len(b["rounds"]) + 1, scores=s, weakest=a.weakest, changed=a.changed, at=datetime.datetime.now().timestamp()))
    elif a.cmd == "keep":
        b["kept"] = a.why
    save(b)
    left = open_build(b)
    print("saved" + (f"; {len(left)} open before page code: " + ", ".join(m.split(" - ")[0] for m in left) if left else "; ready to build"))


if __name__ == "__main__":
    main()
