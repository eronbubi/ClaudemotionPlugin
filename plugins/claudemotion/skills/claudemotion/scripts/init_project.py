"""Set up a folder as a Claudemotion video project.

  python init_project.py [folder] [--style <look>] [--format short|long|edit|3d|anime|anime-fight|anime-story|chess|chess-edit] [--output ~/Downloads]

Creates (never overwrites existing files):
  claudemotion.json   project settings read by the session hook
  engine/             copy of the engine and all styles
  audio/  out/        song files and render output
  footage/            edit format only: clips unpacked by scripts/footage.py
  video.html          an empty sheet (templates/start.html); edit.html for the edit format
  brief.json          the open questions of the film (scripts/brief.py); page code waits until they are settled
  3d format: video.html from templates/3d-film.html (Blender shots cut with titles),
             3d.html (the three.js example), shots/ renders/ footage/ assets3d/
  anime-fight, anime-story: the same project, but brief.json also asks for the dossier or the story (scripts/storyroom.py)
  anime format: video.html from templates/anime.html, anime/ with the example film (cast, scenes, plan, voice, sound)
"""
import argparse
import json
import shutil
from pathlib import Path

SKILL = Path(__file__).resolve().parent.parent
STYLES = sorted(p.stem for p in (SKILL / "templates" / "engine" / "styles").glob("*.js"))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("folder", nargs="?", default=".")
    ap.add_argument("--style", choices=STYLES, help="only if the user named one; otherwise the style is asked for every film")
    ap.add_argument("--format", default="short", choices=["short", "long", "edit", "chess", "chess-edit", "3d", "anime", "anime-fight", "anime-story"])
    ap.add_argument("--output", default=str(Path.home() / "Downloads"))
    a = ap.parse_args()
    kind, a.format = a.format, "anime" if a.format.startswith("anime") else a.format
    root = Path(a.folder).resolve()
    root.mkdir(parents=True, exist_ok=True)
    cfg = root / "claudemotion.json"
    if cfg.exists():
        print("exists:", cfg)
    else:
        cfg.write_text(json.dumps({"style": a.style, "format": a.format, "output": a.output,
                                   "fps": 24 if a.format == "anime" else 60, "size": [1080, 1920] if a.format == "chess-edit" else [1920, 1080] if a.format in ("long", "edit", "chess", "3d", "anime") else [1440, 1440]}, indent=2))
        print("created:", cfg)
    eng = root / "engine"
    if eng.exists():
        print("exists:", eng, "(left as is; delete it to get a fresh copy)")
    else:
        shutil.copytree(SKILL / "templates" / "engine", eng)
        print("copied:", eng)
    extra = {"edit": ["footage"], "chess": ["chess"], "chess-edit": ["chess", "aura"], "3d": ["footage", "shots", "renders", "assets3d"]}.get(a.format, [])
    for d in ["audio", "out"] + extra:
        (root / d).mkdir(exist_ok=True)
    src, name = {"edit": ("edit.html", "edit.html"), "chess": ("chess.html", "video.html"), "chess-edit": ("chess-edit.html", "video.html"),
                 "3d": ("3d-film.html", "video.html"), "anime": ("anime.html", "video.html")}.get(a.format, ("start.html", "video.html"))
    page = root / name
    if not page.exists():
        shutil.copy(SKILL / "templates" / src, page)
        print("copied:", page)
    if a.format == "3d" and not (root / "3d.html").exists():
        shutil.copy(SKILL / "templates" / "3d.html", root / "3d.html")
        print("copied:", root / "3d.html")
    if a.format == "anime" and not (root / "anime").exists():
        shutil.copytree(SKILL / "templates" / "anime-examples" / "first-light", root / "anime")
        print("copied:", root / "anime")
    if not (root / "brief.json").exists():
        import subprocess
        import sys
        subprocess.run([sys.executable, str(Path(__file__).resolve().parent / "brief.py"), "start", "--kind", kind], cwd=root, check=True)
    print("project ready:", root)


if __name__ == "__main__":
    main()
