"""The writers' room of anime mode: who can do what, who wins and why, and stories in which every scene changes something.

  python storyroom.py fight "Name A" "Name B"        writes anime/fight.json: two original figures, their powers, endings and beats
  python storyroom.py verdict "Name A" "Name B"      writes anime/verdict.json: "who would win" between known characters, researched
                                                     with sources. It is answered in words and tables and is never filmed
  python storyroom.py story "Title" [--seconds 90]   writes anime/story.json, a full story to fill in
  python storyroom.py check                          exit code 1 and what is missing, or "ready"
  python storyroom.py show                           the dossier or the story as tables for the user
  python storyroom.py film                           compares anime/plan.js with the beats or scenes (after the plan is written)

fight.json, what the check wants:
  fighters   original figures; every power with what it does, how it looks, its limit;
             "wall": true for a power that nothing normal gets through, with "opens": what does get through;
             "look": what makes the figure recognizable, invented for this film
  clash      power against power: who holds, and why
  favourite  the honest answer first
  outcomes   three or more endings; whoever beats the owner of a wall says how ("through") and it is marked "twist"
             if that key is not one of their own powers
  beats      the fight as turns: who acts, with which move, does it land, who is ahead afterwards
  finish     how it ends in plain sight: "blow" (the last one that lands, by the winner) and "down" (the loser, beaten, in
             the picture). No trick with the picture itself instead of a defeat.
  shouts     attack names written on the screen; false unless the user asked for them
verdict.json: the same dossier for known characters without look and beats; every power, weakness and way through has a "source"
  (a page that was really read) and "version" says which moment of the original is meant.
story.json: every scene goes from one state to another, and is joined to the one before by "but" or "therefore".
"""
import argparse
import json
import re
import sys
from pathlib import Path
from urllib.parse import urlparse

FIGHT, STORY, PLAN = Path("anime/fight.json"), Path("anime/story.json"), Path("anime/plan.js")
VERDICT = Path("anime/verdict.json")
CANON = ("likely", "possible", "twist")
LINKS = ("start", "but", "therefore", "meanwhile")


def slug(name):
    return re.sub(r"[^a-z0-9]+", "", name.lower().split()[0]) or "x"


# ---------- templates ----------
def new_fight(a, b):
    ia, ib = slug(a), slug(b)
    if ia == ib:
        ib += "2"
    def who(name):
        return {"name": name, "from": "", "owner": "", "version": "", "temper": "", "look": [],
                "powers": [{"id": "", "name": "", "does": "", "looks": "", "limit": "", "wall": False, "opens": [], "source": []}],
                "weak": [{"what": "", "source": []}]}
    return {"fighters": {ia: who(a), ib: who(b)},
            "clash": [{"a": f"{ia}.", "b": f"{ib}.", "holds": "", "why": ""}],
            "favourite": {"who": "", "how_clear": "sure | clear | close", "why": ""},
            "outcomes": [{"id": "a", "winner": "", "how": "", "with": [], "through": None, "canon": "likely", "feeling": ""}],
            "pick": "", "unconfirmed": [], "finish": {"blow": "", "down": ""}, "shouts": False,
            "beats": [{"id": "b1", "seconds": 3, "who": "", "move": "", "lands": False, "ahead": "", "what": ""}]}


def new_story(title, seconds):
    return {"title": title, "logline": "", "theme": "", "seconds": seconds, "rules": [],
            "cast": {"hero": {"name": "", "from": "", "want": "", "need": "", "flaw": "", "start": "", "end": ""}},
            "scenes": [{"id": "s1", "place": "", "time": "", "who": ["hero"], "seconds": 8, "link": "start", "want": "", "against": "",
                        "from": "", "to": "", "tension": 3, "low": False, "picture": "", "plants": [], "pays": [], "lines": [{"who": "hero", "text": ""}]}],
            "ending": {"image": "", "changed": ""}}


# ---------- helpers ----------
def links(x):
    return [u for u in (x if isinstance(x, list) else [x]) if isinstance(u, str) and re.match(r"https?://[^\s/]+\.[^\s/]+", u)]


def site(u):
    return ".".join(urlparse(u).netloc.lower().split(".")[-2:])


def powers(d):
    return {f"{w}.{p.get('id')}": p for w, f in d["fighters"].items() for p in f.get("powers", [])}


# ---------- the fight ----------
def fight_problems(d, known=False):
    """known: a verdict about existing characters, which needs sources but no look and no beats."""
    out, F, P = [], d.get("fighters", {}), powers(d)
    if len(F) < 2:
        return ["fighters: two or more are needed"]
    for w, f in F.items():
        if f.get("from") and not known:
            out.append(f"{w} comes from {f['from']}: a film needs an original with its own name, look and powers; known characters belong in verdict.json")
        for k in ("from", "version", "temper") if known else ("temper",):
            if not f.get(k):
                out.append(f"{w}: {k} is empty")
        if not known and len(f.get("look", [])) < 5:
            out.append(f"{w}: look needs five features that make the figure recognizable, as own words")
        ps, seen = f.get("powers", []), set()
        if len(ps) < 4:
            out.append(f"{w}: {len(ps)} powers; a fight needs at least four")
        for p in ps:
            n = p.get("id") or p.get("name") or "?"
            if n in seen:
                out.append(f"{w}.{n}: the id is used twice")
            seen.add(n)
            for k in ("id", "name", "does", "limit") + (() if known else ("looks",)):
                if not p.get(k):
                    out.append(f"{w}.{n}: {k} is empty")
            if known and not links(p.get("source")):
                out.append(f"{w}.{n}: no source; look it up, do not write it from memory")
            if p.get("wall"):
                if not p.get("opens"):
                    out.append(f"{w}.{n} is a wall: list what gets through it in the original (opens), or say \"nothing\" with a source")
                for o in p.get("opens", []):
                    if not o.get("by") or (known and not links(o.get("source"))):
                        out.append(f"{w}.{n}: every way through needs \"by\" and a source")
        if not f.get("weak") or not all(q.get("what") and (links(q.get("source")) or not known) for q in f["weak"]):
            out.append(f"{w}: a weakness" + (" with a source" if known else "") + " is missing")
        s = {site(u) for p in ps for u in links(p.get("source"))}
        if known and len(s) < 2:
            out.append(f"{w}: only {len(s)} site(s); two independent ones are needed")
    walls = {k: p for k, p in P.items() if p.get("wall")}
    clash = d.get("clash", [])
    if len(clash) < 3:
        out.append("clash: at least three pairs of powers, with who holds and why")
    for c in clash:
        for k in ("a", "b"):
            if c.get(k) not in P:
                out.append(f"clash: {c.get(k)!r} is not a power in the dossier")
        if c.get("holds") not in (c.get("a"), c.get("b"), "both") or not c.get("why"):
            out.append(f"clash {c.get('a')} / {c.get('b')}: holds (one of the two, or both) and why")
    for k in walls:
        if not any(k in (c.get("a"), c.get("b")) for c in clash):
            out.append(f"clash: nothing is tried against {k}")
    fav = d.get("favourite", {})
    if fav.get("who") not in list(F) + ["none"] or fav.get("how_clear") not in ("sure", "clear", "close") or not fav.get("why"):
        out.append("favourite: who, how_clear (sure, clear or close) and why")
    O = d.get("outcomes", [])
    if len(O) < 3:
        out.append(f"outcomes: {len(O)}; offer at least three endings")
    if len({o.get("winner") for o in O}) < 2:
        out.append("outcomes: they all end the same way")
    if fav.get("who") in F and not any(o.get("winner") == fav["who"] and o.get("canon") == "likely" for o in O):
        out.append("outcomes: the likely one, in which the favourite wins, is missing")
    for o in O:
        n = o.get("id", "?")
        if o.get("winner") not in list(F) + ["none"] or not o.get("how") or not o.get("feeling") or o.get("canon") not in CANON:
            out.append(f"outcome {n}: winner (a fighter or none), how, feeling, canon (likely, possible, twist)")
            continue
        for m in o.get("with", []):
            if m not in P:
                out.append(f"outcome {n}: {m!r} is not a power in the dossier")
        if o["winner"] == "none":
            continue
        if not o.get("with"):
            out.append(f"outcome {n}: with which power is it decided?")
        for k, p in walls.items():
            if k.split(".")[0] == o["winner"]:
                continue
            t = o.get("through") or {}
            ways = [q.get("by") for q in p.get("opens", [])]
            if t.get("wall") != k or t.get("by") not in ways:
                out.append(f"outcome {n}: {o['winner']} cannot win like this, {k} stops it. Name a documented way through ({', '.join(map(str, ways)) or 'none known'})")
            elif not t.get("own_power") and o["canon"] != "twist":
                out.append(f"outcome {n}: the way through is not a power of {o['winner']}, so it is a twist, not {o['canon']}")
            elif t.get("own_power") and t["own_power"] not in P:
                out.append(f"outcome {n}: {t['own_power']!r} is not in the dossier")
    if known:
        return out
    pick = next((o for o in O if o.get("id") == d.get("pick")), None)
    if not pick:
        out.append("pick: the ending the user chose (or, if they said that you decide, your recommendation)")
    B = d.get("beats", [])
    if len(B) < 6:
        out.append(f"beats: {len(B)}; a fight needs at least six turns")
    if pick and pick["winner"] in F:
        fin = d.get("finish") or {}
        if not fin.get("blow") or not fin.get("down"):
            out.append("finish: the blow that ends it, and how the loser is seen beaten (on the ground, cannot get up)")
        landed = [b for b in B if b.get("lands")]
        if landed and landed[-1].get("who") != pick["winner"]:
            out.append(f"beats: the last blow that lands has to come from {pick['winner']}, who wins")
    last = None
    for i, b in enumerate(B):
        n = b.get("id", i + 1)
        if b.get("who") not in F and b.get("who") != "none":
            out.append(f"beat {n}: who acts?")
            continue
        m = b.get("move")
        if m and m not in P and not str(m).startswith("body:"):
            out.append(f"beat {n}: {m!r} is not in the dossier (powers only from there; plain blows are \"body: ...\")")
        if m and m == last:
            out.append(f"beat {n}: the same move twice in a row")
        last = m or last
        if not b.get("what") or not b.get("seconds") or b.get("ahead") not in list(F) + ["none"]:
            out.append(f"beat {n}: seconds, what and ahead (who leads after it)")
        if b.get("lands"):
            for k, p in walls.items():
                if k.split(".")[0] != b["who"] and b["who"] in F and not b.get("through"):
                    out.append(f"beat {n}: {b['who']} lands a blow although {k} is up; it is stopped, or \"through\" says why not")
    if len(B) >= 6 and pick:
        lead = [b.get("ahead") for b in B if b.get("ahead") != "none"]
        if sum(x != y for x, y in zip(lead, lead[1:])) < 2:
            out.append("beats: the lead has to change at least twice; even a clear favourite can be surprised, cornered or slowed down")
        if pick["winner"] in F and B[-1].get("ahead") != pick["winner"] and not any(b.get("ahead") == pick["winner"] for b in B[-2:]):
            out.append("beats: the end does not fit the chosen outcome")
        fin = [m for m in pick.get("with", [])]
        used = [b.get("move") for b in B]
        if fin and fin[0] not in used:
            out.append(f"beats: the deciding power {fin[0]} is never used")
        elif fin and used.index(fin[0]) < len(used) * 0.55:
            out.append(f"beats: {fin[0]} decides the fight and is spent too early")
        for w in F:
            k = {b.get("move") for b in B if b.get("who") == w and b.get("move")}
            if len(k) < 3:
                out.append(f"beats: {w} shows only {len(k)} different moves; three or more, so that fans see what they came for")
    return out


# ---------- the story ----------
def story_problems(d):
    out, C, S = [], d.get("cast", {}), d.get("scenes", [])
    for k in ("title", "logline", "theme"):
        if not d.get(k):
            out.append(f"{k} is empty")
    for w, c in C.items():
        for k in ("name", "want", "need", "flaw", "start", "end"):
            if not c.get(k):
                out.append(f"cast {w}: {k} is empty")
        if c.get("from"):
            out.append(f"cast {w} comes from {c['from']}: write an original with its own name, look and past instead")
    if C and all(c.get("start") == c.get("end") for c in C.values()):
        out.append("cast: nobody is different at the end")
    total = sum(s.get("seconds", 0) for s in S)
    want = d.get("seconds", 0)
    least = 4 if want <= 45 else 6 if want <= 120 else 9
    if len(S) < least:
        out.append(f"scenes: {len(S)}; {want} seconds need at least {least}")
    if want and abs(total - want) > want * 0.1:
        out.append(f"scenes: {total} seconds together, {want} are planned")
    planted = {}
    for i, s in enumerate(S):
        n = s.get("id", i + 1)
        for k in ("place", "want", "against", "from", "to", "picture", "seconds"):
            if not s.get(k):
                out.append(f"scene {n}: {k} is empty")
        if s.get("from") and s.get("from") == s.get("to"):
            out.append(f"scene {n}: nothing changes in it; cut it or turn it")
        if s.get("link") not in LINKS or (i and s.get("link") == "start"):
            out.append(f"scene {n}: joined by but, therefore or meanwhile (\"and then\" is not a story)")
        for w in s.get("who", []):
            if w not in C:
                out.append(f"scene {n}: {w!r} is not in the cast")
        for p in s.get("pays", []):
            if p not in planted:
                out.append(f"scene {n}: pays off {p!r}, which was never planted before")
            else:
                planted[p] = True
        for p in s.get("plants", []):
            planted.setdefault(p, False)
        text = " ".join(q.get("text", "") for q in s.get("lines", []))
        cjk = bool(re.search(r"[\u3040-\u30ff\u4e00-\u9fff]", text))
        need = len(text) / (6.5 if cjk else 14)
        if s.get("seconds") and need > s["seconds"] * 0.8:
            out.append(f"scene {n}: about {need:.0f} s of speech in {s['seconds']} s; the pictures need room")
        if total and s.get("seconds", 0) > total * 0.4:
            out.append(f"scene {n}: longer than two fifths of the film")
    for p, paid in planted.items():
        if not paid:
            out.append(f"{p!r} is planted and never used again")
    if S:
        L = [s.get("link") for s in S[1:]]
        if L and sum(x in ("but", "therefore") for x in L) < len(L) * 0.7:
            out.append("scenes: too many only follow each other; most must be caused by the one before or work against it")
        if not any(not [q for q in s.get("lines", []) if q.get("text")] for s in S):
            out.append("scenes: one of them should tell itself without a word")
        t, low = 0, [i for i, s in enumerate(S) if s.get("low")]
        if not low:
            out.append("scenes: the lowest point (low: true) is missing")
        else:
            t = sum(s.get("seconds", 0) for s in S[:low[0]]) / max(1, total)
            if not 0.45 <= t <= 0.88:
                out.append(f"scenes: the lowest point comes at {t:.0%}; between 50 and 85 % it hurts most")
        T = [s.get("tension", 0) for s in S]
        if len(set(T)) < 3 or all(b >= a for a, b in zip(T, T[1:])):
            out.append("scenes: tension (1 to 10) has to rise and also let go once")
    e = d.get("ending", {})
    if not e.get("image") or not e.get("changed"):
        out.append("ending: the last picture, and what is different from the first scene")
    if not planted:
        out.append("scenes: plant at least one thing early (plants) that decides something later (pays)")
    return out


def problems(kind=None):
    """Used by brief.py: kind is 'fight' or 'story'."""
    out = []
    for k, f, fn in (("fight", FIGHT, fight_problems), ("story", STORY, story_problems), ("verdict", VERDICT, lambda d: fight_problems(d, True))):
        if kind == k and not f.exists():
            out.append(f"{f.name} is missing: storyroom.py {k} ...")
        elif f.exists() and kind in (None, k):
            try:
                out += [f"{k}: {m}" for m in fn(json.loads(f.read_text(encoding="utf-8")))]
            except (json.JSONDecodeError, KeyError, TypeError, AttributeError) as e:
                out.append(f"{f.name} cannot be read: {e}")
    return out


# ---------- against the finished plan ----------
def film_problems():
    if not PLAN.exists():
        return ["anime/plan.js is not written yet"]
    js = re.sub(r"/\*.*?\*/", "", PLAN.read_text(encoding="utf-8"), flags=re.S)
    refs, out = re.findall(r"beat:\s*(\[[^\]]*\]|['\"][^'\"]+['\"])", js), []
    seen = set(re.findall(r"['\"]([^'\"]+)['\"]", " ".join(refs)))
    asked = FIGHT.exists() and json.loads(FIGHT.read_text(encoding="utf-8")).get("shouts") is True
    scenes = PLAN.with_name("scenes.js")
    code = js + (re.sub(r"/\*.*?\*/", "", scenes.read_text(encoding="utf-8"), flags=re.S) if scenes.exists() else "")
    if not asked and re.search(r"\btext\.(attack|facts)\(", code):
        out.append("attack names or rules are written on the screen (text.attack, text.facts): the user finds that cheesy. Take them out, or set \"shouts\": true in fight.json if they asked for it")
    for f, key in ((FIGHT, "beats"), (STORY, "scenes")):
        if not f.exists():
            continue
        ids = [b["id"] for b in json.loads(f.read_text(encoding="utf-8"))[key]]
        out += [f"{i} ({f.name}) is in no shot: write beat: '{i}' into the shot that shows it" for i in ids if i not in seen]
        order = [i for r in refs for i in re.findall(r"['\"]([^'\"]+)['\"]", r) if i in ids]
        first = [order.index(i) for i in ids if i in order]
        if first != sorted(first):
            out.append(f"the shots tell {f.name} in another order than it is written")
    return out


# ---------- tables ----------
def table(head, rows):
    print("| " + " | ".join(head) + " |\n|" + "---|" * len(head))
    for r in rows:
        print("| " + " | ".join(str(x).replace("|", "/").replace("\n", " ") for x in r) + " |")
    print()


def show():
    for f in (VERDICT, FIGHT):
        if not f.exists():
            continue
        d = json.loads(f.read_text(encoding="utf-8"))
        num, src = {}, []
        def ref(x):
            for u in links(x):
                if u not in num:
                    num[u] = len(num) + 1
                    src.append(u)
            return " ".join(f"[{num[u]}]" for u in links(x))
        for w, f in d["fighters"].items():
            print(f"## {f['name']}" + (f" ({f['from']}), {f['version']}" if f.get("from") else "") + "\n")
            table(["Power", "Does", "Limit", "Source"], [[p["name"] + (" (wall)" if p.get("wall") else ""), p["does"], p["limit"], ref(p["source"])] for p in f["powers"]])
            for p in f["powers"]:
                if p.get("wall"):
                    print(f"What gets through {p['name']}: " + "; ".join(f"{o['by']} {ref(o['source'])}" for o in p["opens"]) + "\n")
            print("Weak: " + "; ".join(f"{q['what']} {ref(q['source'])}" for q in f["weak"]) + "\n")
        v = d["favourite"]
        name = lambda w: d["fighters"][w]["name"] if w in d["fighters"] else "nobody"
        print(f"**Favourite: {name(v['who'])} ({v['how_clear']}).** {v['why']}\n")
        table(["", "Ending", "Winner", "How", "Fits the original"], [[("> " if o["id"] == d.get("pick") else "") + o["id"], o["feeling"], name(o["winner"]), o["how"], o["canon"]] for o in d["outcomes"]])
        if d.get("beats") and f == FIGHT:
            table(["Beat", "s", "Who", "Move", "Lands", "Ahead", "What happens"], [[b["id"], b["seconds"], name(b["who"]), b.get("move") or "", "yes" if b.get("lands") else "", name(b["ahead"]), b["what"]] for b in d["beats"]])
        if d.get("unconfirmed"):
            print("Not confirmed by a page that was read: " + "; ".join(d["unconfirmed"]) + "\n")
        if src:
            print("Sources: " + "  ".join(f"[{i + 1}] {u}" for i, u in enumerate(src)) + "\n")
    if STORY.exists():
        d = json.loads(STORY.read_text(encoding="utf-8"))
        print(f"## {d['title']}\n\n{d['logline']}\n\nTheme: {d['theme']}\n")
        table(["Figure", "Wants", "Needs", "Flaw", "At the start", "At the end"], [[c["name"] + (f" ({c['from']})" if c.get("from") else ""), c["want"], c["need"], c["flaw"], c["start"], c["end"]] for c in d["cast"].values()])
        table(["Scene", "s", "Place", "Joined by", "From", "To", "Tension", "Picture", "Lines"], [[s["id"] + (" (lowest point)" if s.get("low") else ""), s["seconds"], s["place"], s["link"], s["from"], s["to"], s["tension"], s["picture"], " / ".join(q["text"] for q in s.get("lines", []) if q.get("text"))] for s in d["scenes"]])
        print(f"Last picture: {d['ending']['image']} Different now: {d['ending']['changed']}\n")


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sp = ap.add_subparsers(dest="cmd", required=True)
    p = sp.add_parser("fight"); p.add_argument("names", nargs=2)
    p = sp.add_parser("verdict"); p.add_argument("names", nargs=2)
    p = sp.add_parser("story"); p.add_argument("title"); p.add_argument("--seconds", type=int, default=90)
    for c in ("check", "show", "film"):
        sp.add_parser(c)
    a = ap.parse_args()
    if a.cmd in ("fight", "story", "verdict"):
        f = {"fight": FIGHT, "story": STORY, "verdict": VERDICT}[a.cmd]
        if f.exists():
            sys.exit(f"{f} already exists; edit it, or move it away for a new film")
        f.parent.mkdir(exist_ok=True)
        f.write_text(json.dumps(new_fight(*a.names) if a.cmd != "story" else new_story(a.title, a.seconds), indent=1, ensure_ascii=False), encoding="utf-8")
        print("written:", f, "- fill it in, then storyroom.py check")
        return
    if not any(f.exists() for f in (FIGHT, STORY, VERDICT)):
        sys.exit("nothing here yet: storyroom.py fight \"A\" \"B\" or storyroom.py story \"Title\"")
    if a.cmd == "show":
        show()
        return
    miss = problems() if a.cmd == "check" else film_problems()
    if Path("brief.json").exists():          # the hook reads the list of open points from the brief
        sys.path.insert(0, str(Path(__file__).resolve().parent))
        import brief
        brief.save(brief.load())
    print("ready" if not miss else "not ready:\n  - " + "\n  - ".join(miss))
    sys.exit(1 if miss else 0)


if __name__ == "__main__":
    main()
