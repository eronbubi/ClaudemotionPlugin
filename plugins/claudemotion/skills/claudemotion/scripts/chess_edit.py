"""Chess edits: a whole game as a short, hard music edit. No Stockfish.

  python chess_edit.py rate  --pgn chess/game.pgn        a first rating of every move by a small own search
  python chess_edit.py build [--plan chess/plan.json]    chess/edit.js (moves on the beat) and chess/bed.wav (the song, rearranged)

rate   looks a few plies ahead (material, checks, mates), prints a table and writes chess/rating.json. It sees hung
       pieces, forks and mates; it does not understand plans. Claude decides the final label of every move that
       matters (plan.json "rating") and shows the list to the user before rendering. Never call them chess.com ratings.
build  reads the plan: parts of the film, each with the piece of song under it and the beat of every move.
       Calm moves run over the part of the song before its drop; a special move starts the drop; when the game goes
       quiet the song jumps back, on the beat, to a calm part. The joints are crossfaded.

plan.json
  {"beats_json": "aura/beats.json", "song": "aura/song.wav", "calm": [1, 33], "drop": [33, 65],
   "rating": {"2w": "brilliant", "6w": "tricky"},
   "parts": [{"id": "intro", "kind": "calm", "song": [[1, 4], [25, 8]], "moves": {"1w": 5, "1b": 6}, "hush": [7.5, 12, "fire"]}]}
  song   [first beat of the song (0 = first entry of beats_json), number of beats], one or more pieces
  moves  move number and colour : beat inside the part
  hush   [from, to, name]: the picture before a special move; the song sinks under it

Labels: brilliant !!  great !  best  excellent  good  book  tricky !?  inaccuracy ?!  mistake ?  miss  blunder ??
"""
import argparse
import json
import sys
from multiprocessing import Pool
from pathlib import Path

import numpy as np

try:
    import chess
    import chess.pgn
except ImportError:  # pragma: no cover
    raise SystemExit("python-chess is missing: python -m pip install chess")

LABELS = ["brilliant", "great", "best", "excellent", "good", "book", "tricky", "inaccuracy", "mistake", "miss", "blunder"]
V = {1: 100, 2: 310, 3: 320, 4: 500, 5: 900, 6: 0}
MATE = 100000
ply_name = lambda i: f"{i // 2 + 1}{'wb'[i % 2]}"


# ---------------- a small search: material, passed pawns, checks and mates ----------------
def worth(b):
    s = 0
    for q, p in b.piece_map().items():
        v = V[p.piece_type]
        if p.piece_type == 1:
            r = chess.square_rank(q) if p.color else 7 - chess.square_rank(q)
            v += [0, 0, 4, 10, 25, 60, 150, 0][r]
        elif p.piece_type in (2, 3):
            v += 10 - 3 * int(abs(chess.square_file(q) - 3.5) + abs(chess.square_rank(q) - 3.5))
        s += v if p.color else -v
    return s if b.turn else -s


def order(b, m):
    v, a = b.piece_at(m.to_square), b.piece_at(m.from_square)
    return -(V[v.piece_type] * 10 - V[a.piece_type] if v else 0) - (8000 if m.promotion else 0)


def quiet(b, lo, hi, d=0):
    if b.is_check():
        moves = list(b.legal_moves)
        if not moves:
            return -MATE + 1000
        if d > 5:
            return worth(b)
    else:
        e = worth(b)
        if e >= hi or d > 6:
            return e
        lo = max(lo, e)
        moves = [m for m in b.legal_moves if b.is_capture(m) or m.promotion]
        if not moves and not any(b.legal_moves):
            return 0
    for m in sorted(moves, key=lambda m: order(b, m)):
        b.push(m)
        s = -quiet(b, -hi, -lo, d + 1)
        b.pop()
        if s >= hi:
            return s
        lo = max(lo, s)
    return lo


def search(b, d, lo, hi):
    if d == 0:
        return quiet(b, lo, hi)
    moves = sorted(b.legal_moves, key=lambda m: order(b, m))
    if not moves:
        return -MATE - d if b.is_check() else 0
    for m in moves:
        b.push(m)
        s = -search(b, d - 1, -hi, -lo)
        b.pop()
        if s >= hi:
            return s
        lo = max(lo, s)
    return lo


def look(job):
    i, fen, uci, depth = job
    b, mv = chess.Board(fen), chess.Move.from_uci(uci)
    r = {}
    for m in sorted(b.legal_moves, key=lambda m: order(b, m)):
        b.push(m)
        top = sorted(r.values())[-2:]
        cut = top[0] - 60 if len(top) == 2 and m != mv else -1e9   # the best two and the move that was played are exact
        r[m] = -search(b, depth, -1e9, -cut)
        b.pop()
    best = max(r, key=r.get)
    second = sorted(r.values())[-2] if len(r) > 1 else None
    b.push(mv)
    mates = []
    b.pop()
    for m in b.legal_moves:
        b.push(m)
        if b.is_checkmate():
            mates.append(m)
        b.pop()
    return {"i": i, "san": b.san(mv), "value": r[mv], "best": b.san(best), "bestValue": r[best], "second": second,
            "mates": [b.san(m) for m in mates], "mateUci": [m.uci() for m in mates]}


def label(d, prev, b, mv):
    loss = min(20.0, (d["bestValue"] - d["value"]) / 100)
    if d["mates"] and d["san"] not in d["mates"]:
        return "blunder" if d["value"] < 300 else "miss"
    if d["i"] < 2 and loss < 0.4:
        return "book"
    if prev and prev["cls"] in ("blunder", "miss", "mistake") and loss >= 2.5 and d["value"] > -200:
        return "miss" if d["value"] > 150 else "blunder"
    if loss >= 2.8:
        return "blunder"
    if loss >= 1.5:
        return "mistake"
    if loss >= 0.8:
        return "inaccuracy"
    if loss < 0.25:
        only = d["second"] is not None and d["bestValue"] - d["second"] >= 250
        cap, me = b.piece_at(mv.to_square), b.piece_at(mv.from_square)
        after = b.copy()
        after.push(mv)
        gives = after.is_attacked_by(not b.turn, mv.to_square) and V[me.piece_type] - (V[cap.piece_type] if cap else 0) >= 200
        if only and gives and d["value"] > -100:
            return "brilliant"
        return "great" if only and not cap else "best"
    return "excellent" if loss < 0.45 else "good"


def read(pgn):
    g = chess.pgn.read_game(open(pgn, encoding="utf-8-sig"))
    if g is None or g.errors:
        sys.exit(f"The PGN cannot be read: {g.errors if g else 'no game in it'}")
    return g


def cmd_rate(a):
    g = read(a.pgn)
    b, jobs, boards = g.board(), [], []
    for i, m in enumerate(g.mainline_moves()):
        jobs.append((i, b.fen(), m.uci(), a.depth))
        boards.append((b.copy(), m))
        b.push(m)
    out, prev = [], None
    with Pool(a.workers) as p:
        for d in p.imap(look, jobs):
            d["cls"] = label(d, prev, *boards[d["i"]])
            d["ply"] = ply_name(d["i"])
            out.append(d)
            prev = d
            more = f"  mate in one: {', '.join(d['mates'])}" if d["mates"] else ""
            print(f"{d['ply']:>4s} {d['san']:8s} {d['cls']:10s} loses {min(99, (d['bestValue'] - d['value']) / 100):5.1f}   best {d['best']}{more}", flush=True)
    if b.is_stalemate():
        print(f"The game ends in STALEMATE after {out[-1]['san']}.")
    Path(a.pgn).with_name("rating.json").write_text(json.dumps(out, indent=1), encoding="utf-8")
    print("wrote", Path(a.pgn).with_name("rating.json"))


# ---------------- the game as pieces that move at times ----------------
def track(g, times, cls):
    b = g.board()
    ids, pieces, moves = {}, [], []
    for q, p in b.piece_map().items():
        ids[q] = len(pieces)
        pieces.append({"type": p.symbol().upper(), "color": "w" if p.color else "b", "sq": chess.square_name(q)})
    for i, m in enumerate(g.mainline_moves()):
        n, mover = ply_name(i), b.turn
        cap_sq = m.to_square
        if b.is_en_passant(m):
            cap_sq = chess.square(chess.square_file(m.to_square), chess.square_rank(m.from_square))
        steps = [[ids[m.from_square], chess.square_name(m.from_square), chess.square_name(m.to_square)]]
        cap = ids.pop(cap_sq, None)
        if b.is_castling(m):
            r, k = chess.square_rank(m.from_square), chess.square_file(m.to_square) > 4
            f, t = chess.square(7 if k else 0, r), chess.square(5 if k else 3, r)
            steps.append([ids[f], chess.square_name(f), chess.square_name(t)])
            ids[t] = ids.pop(f)
        san = b.san(m)
        ids[m.to_square] = ids.pop(m.from_square)
        b.push(m)
        moves.append({"n": n, "san": san, "color": "w" if mover else "b", "t": round(times[n], 4), "cls": cls[n], "from": steps[0][1], "to": steps[0][2],
                      "steps": steps, "cap": cap, "capSq": chess.square_name(cap_sq) if cap is not None else None,
                      "promo": chess.piece_symbol(m.promotion).upper() if m.promotion else None, "check": b.is_check(), "mate": b.is_checkmate(),
                      "stale": b.is_stalemate(), "king": chess.square_name(b.king(b.turn))})
    return pieces, moves


def song_bed(plan, beats, out):
    import soundfile as sf
    x, sr = sf.read(plan["song"], always_2d=True)
    x = np.repeat(x, 2, 1) if x.shape[1] == 1 else x[:, :2]
    beat = float(np.median(np.diff(beats)))
    grid = list(beats) + [beats[-1] + beat * k for k in range(1, 5)]
    total = sum(n for p in plan["parts"] for _, n in p["song"])
    y = np.zeros((int((total * beat + 1.2) * sr), 2))
    lead, tail = int(0.012 * sr), int(0.03 * sr)
    u, prev = 0.0, None
    for p in plan["parts"]:
        for s, n in p["song"]:
            joined = prev is not None and s == prev     # the song simply runs on: no seam
            a, b_ = int(grid[s] * sr), int(grid[min(len(grid) - 1, s + n)] * sr)
            seg = x[max(0, a - lead): b_ + tail].copy()
            seg[:2 * lead] *= np.sin(np.linspace(0, np.pi / 2, 2 * lead))[:, None] if not joined else np.linspace(0, 1, 2 * lead)[:, None]
            seg[-tail:] *= np.cos(np.linspace(0, np.pi / 2, tail))[:, None]
            at = max(0, int(u * beat * sr) - lead)
            y[at:at + len(seg)] += seg[: len(y) - at]
            u, prev = u + n, s + n
    # the song sinks under every hush and is back on the beat
    env, t = np.ones(len(y)), np.arange(len(y)) / sr
    u = 0.0
    low = None
    for p in plan["parts"]:
        n = sum(k for _, k in p["song"])
        if p.get("hush"):
            f, to = (u + p["hush"][0]) * beat, (u + p["hush"][1]) * beat
            k = np.clip((t - f) / (1.2 * beat), 0, 1) * np.clip((to - t) / 0.012, 0, 1)
            depth = p.get("sink", 0.8)
            gap = np.clip((t - (to - 0.5 * beat)) / 0.03, 0, 1) * np.clip((to - t) / 0.012, 0, 1)   # half a beat of nothing before the hit
            env *= 1 - np.maximum(depth * k * 0.75, 0.97 * gap)
            low = k if low is None else np.maximum(low, k)
        u += n
    if low is not None:
        from scipy.signal import butter, sosfilt
        dull = sosfilt(butter(2, 420, "low", fs=sr, output="sos"), y, axis=0) * 1.5
        y = y * (1 - 0.85 * low[:, None]) + dull * (0.85 * low[:, None])
    y *= env[:, None]
    end = plan.get("fadeOut", 1.6)
    y = y[: int(total * beat * sr)]
    y[-int(end * sr):] *= np.linspace(1, 0, int(end * sr))[:, None] ** 1.5
    sf.write(out, y / max(1, np.abs(y).max() / 0.97), sr)
    return beat, total


def cmd_build(a):
    plan = json.loads(Path(a.plan).read_text(encoding="utf-8"))
    home = Path(a.plan).parent
    beats = json.loads(Path(plan["beats_json"]).read_text(encoding="utf-8"))["beats"]
    g = read(home / "game.pgn")
    n = sum(1 for _ in g.mainline_moves())
    names = [ply_name(i) for i in range(n)]
    planned = [k for p in plan["parts"] for k in p["moves"]]
    if planned != names:
        miss = [k for k in names if k not in planned]
        sys.exit(f"The plan and the game differ. Missing moves: {miss or 'none'}; order or extra moves: {[k for k in planned if k not in names] or 'check the order'}")
    rating = {d["ply"]: d for d in json.loads((home / "rating.json").read_text(encoding="utf-8"))} if (home / "rating.json").exists() else {}
    cls = {k: plan.get("rating", {}).get(k) or (rating.get(k) or {}).get("cls") or "good" for k in names}
    if set(cls.values()) - set(LABELS):
        sys.exit(f"Unknown label {set(cls.values()) - set(LABELS)}. Allowed: {', '.join(LABELS)}")
    lo, hi = plan["calm"], plan["drop"]
    for p in plan["parts"]:
        s = p["song"][0][0]
        if p["kind"] == "drop" and not hi[0] <= s < hi[1]:
            sys.exit(f"part {p['id']}: a drop has to start inside the drop of the song (beats {hi[0]} to {hi[1]}), not on beat {s}")
        if p["kind"] == "calm" and p["song"][0][0] >= hi[0] and p["song"][0][0] < hi[1]:
            sys.exit(f"part {p['id']}: a calm part may not start inside the drop")
        if any(v >= sum(k for _, k in p["song"]) for v in p["moves"].values()):
            sys.exit(f"part {p['id']}: a move lies after the end of the part")
    beat, total = song_bed(plan, beats, home / "bed.wav")
    times, parts, u = {}, [], 0.0
    for p in plan["parts"]:
        L = sum(k for _, k in p["song"])
        times.update({k: (u + v) * beat for k, v in p["moves"].items()})
        parts.append({"id": p["id"], "kind": p["kind"], "t0": round(u * beat, 4), "t1": round((u + L) * beat, 4), "beats": L, "fx": p.get("fx"),
                      "hush": [round((u + p["hush"][0]) * beat, 4), round((u + p["hush"][1]) * beat, 4), p["hush"][2]] if p.get("hush") else None})
        u += L
    pieces, moves = track(g, times, cls)
    mates = {k: d["mateUci"] for k, d in rating.items() if d.get("mateUci")}
    data = {"beat": beat, "T": round(total * beat, 4), "white": g.headers.get("White", "White"), "black": g.headers.get("Black", "Black"),
            "result": g.headers.get("Result", "*"), "pieces": pieces, "moves": moves, "parts": parts, "mates": mates}
    (home / "edit.js").write_text("window.EDIT = " + json.dumps(data, separators=(",", ":")) + ";\n", encoding="utf-8")
    c = {k: list(cls.values()).count(k) for k in LABELS if k in cls.values()}
    print(f"{n} moves, {len(parts)} parts, {data['T']:.1f} s, {60 / beat:.1f} BPM, drops: {sum(p['kind'] == 'drop' for p in parts)}\nlabels: {c}\nwrote {home / 'edit.js'} and {home / 'bed.wav'}")


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    s = ap.add_subparsers(dest="cmd", required=True)
    r = s.add_parser("rate")
    r.add_argument("--pgn", default="chess/game.pgn")
    r.add_argument("--depth", type=int, default=2, help="plies after the move before only captures count (3 is far slower)")
    r.add_argument("--workers", type=int, default=8)
    b = s.add_parser("build")
    b.add_argument("--plan", default="chess/plan.json")
    a = ap.parse_args()
    cmd_rate(a) if a.cmd == "rate" else cmd_build(a)


if __name__ == "__main__":
    main()
