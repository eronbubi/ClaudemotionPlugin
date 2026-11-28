"""Chess games as Claudemotion videos: find Stockfish, analyse a PGN, write
the data the chess page plays back.

  python chess_game.py engines
  python chess_game.py analyze --pgn chess/game.pgn [--out chess/game.json]
                               [--engine PATH] [--depth 18] [--book-plies 8]
                               [--white NAME --black NAME]
  python chess_game.py finalize [--json chess/game.json]

engines   finds a Stockfish (native exe or the npm "stockfish" package run with
          node), prints its version and whether it is 17 or newer.
analyze   replays the PGN, lets Stockfish rate every move, classifies it
          (brilliant, great, best, excellent, good, book, inaccuracy, mistake,
          blunder), and writes game.json with one entry per move. Each entry
          has an empty "comment" for Claude to fill in.
finalize  writes chess/game.js (window.GAME) from game.json, after the
          comments are written.

Needs python-chess (pip install chess). Classification follows the usual
expected-points idea: the loss in winning chance of the mover against the
engine's best move (win% from centipawns as on lichess).
"""
import argparse
import json
import math
import os
import re
import shutil
import subprocess
from pathlib import Path

try:
    import chess
    import chess.engine
    import chess.pgn
except ImportError:  # pragma: no cover
    raise SystemExit("python-chess is missing: python -m pip install chess")

VALUE = {chess.PAWN: 1, chess.KNIGHT: 3, chess.BISHOP: 3, chess.ROOK: 5, chess.QUEEN: 9, chess.KING: 0}
MATE_CP = 10000


# ---------------- finding Stockfish ----------------

def _cmd_for(path):
    path = str(path)
    return ["node", path] if path.lower().endswith(".js") else [path]


def _npm_candidates(base):
    """stockfish-<ver>-single.js (full net, one thread) inside an npm package folder."""
    out = []
    b = Path(base) / "bin"
    if b.is_dir():
        for f in b.glob("stockfish-*-single.js"):
            if "lite" not in f.name:
                out.append(f)
        for f in b.glob("stockfish-*.js"):
            if re.fullmatch(r"stockfish-\d+(\.\d+)?\.js", f.name):
                out.append(f)
    return out


def candidates():
    seen = []
    def add(p):
        if p and str(p) not in [str(s) for s in seen] and Path(p).exists():
            seen.append(Path(p))
    if os.environ.get("STOCKFISH_PATH"):
        add(os.environ["STOCKFISH_PATH"])
    for name in ("stockfish", "stockfish.exe"):
        add(shutil.which(name))
    home = Path.home()
    for d in [Path(os.environ.get("LOCALAPPDATA", "")) / "Microsoft" / "WinGet" / "Links",
              Path("C:/Program Files"), Path("C:/Program Files (x86)"), home, home / "Downloads", home / "Desktop", home / "Documents"]:
        if d.is_dir():
            for f in list(d.glob("stockfish*.exe")) + list(d.glob("stockfish*/stockfish*.exe")) + list(d.glob("Stockfish*/stockfish*.exe")):
                add(f)
    try:
        root = subprocess.run(["npm", "root", "-g"], capture_output=True, text=True, timeout=20, shell=os.name == "nt").stdout.strip()
        for f in _npm_candidates(Path(root) / "stockfish"):
            add(f)
    except Exception:  # noqa: BLE001
        pass
    # npm "stockfish" packages inside projects: walk a few levels, never into node_modules trees
    for d in [home / "Desktop", home / "Documents", home / "Downloads", Path.cwd()]:
        if not d.is_dir():
            continue
        base_depth = len(d.parts)
        for root, dirs, _ in os.walk(d):
            if len(Path(root).parts) - base_depth >= 5:
                dirs[:] = []
                continue
            if "node_modules" in dirs:
                for f in _npm_candidates(Path(root) / "node_modules" / "stockfish"):
                    add(f)
            dirs[:] = [x for x in dirs if x not in ("node_modules", ".git", "__pycache__", "AppData") and not x.startswith(".")]
    return seen


def engine_version(cmd):
    """(name, major version) from the UCI id line, or (None, None)."""
    try:
        p = subprocess.Popen(cmd, stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, text=True, bufsize=1)
        p.stdin.write("uci\n"); p.stdin.flush()
        name = None
        for _ in range(400):
            line = p.stdout.readline()
            if not line:
                break
            line = line.strip()
            if line.startswith("id name"):
                name = line[8:].strip()
            if line == "uciok":
                break
        p.stdin.write("quit\n"); p.stdin.flush()
        p.wait(timeout=10)
    except Exception:  # noqa: BLE001
        return None, None
    m = re.search(r"Stockfish\s+(\d+)", name or "")
    return name, (int(m.group(1)) if m else None)


def find_engine(explicit=None):
    paths = [Path(explicit)] if explicit else candidates()
    best = None
    for p in paths:
        name, ver = engine_version(_cmd_for(p))
        if name and (best is None or (ver or 0) > (best[2] or 0)):
            best = (p, name, ver)
    return best


def cmd_engines(a):
    best = find_engine(a.engine)
    if not best:
        print("NO STOCKFISH FOUND")
        print("  install the newest:  winget install Stockfish.Stockfish   (or: npm install -g stockfish)")
        return
    p, name, ver = best
    print(f"engine: {name}  ({p})")
    if ver and ver >= 17:
        print("OK: Stockfish 17 or newer")
    else:
        print(f"OLD: Stockfish {ver} - recommend updating to the newest (winget upgrade Stockfish.Stockfish or npm install -g stockfish)")


# ---------------- analysis ----------------

def cp_of(score, pov):
    s = score.pov(pov)
    if s.is_mate():
        m = s.mate()
        return MATE_CP - abs(m) * 10 if m > 0 else -MATE_CP + abs(m) * 10
    return s.score()


def win(cp):
    return 50 + 50 * (2 / (1 + math.exp(-0.00368208 * max(-2000, min(2000, cp)))) - 1)


def is_sacrifice(board_after, move, mover, gain=0):
    """The moved piece can be taken and the mover loses material on the exchange.

    gain is the value of the piece the move captured: a trade (queen for queen,
    rook for rook, knight for bishop) is not a sacrifice."""
    sq = move.to_square
    piece = board_after.piece_at(sq)
    if not piece or piece.piece_type in (chess.PAWN, chess.KING):
        return False
    # only captures the opponent can legally play count (a double check leaves none)
    attackers = [m.from_square for m in board_after.legal_moves if m.to_square == sq]
    if not attackers:
        return False
    defenders = board_after.attackers(mover, sq)
    takers = [board_after.piece_at(s).piece_type for s in attackers]
    if defenders:   # a king cannot take a defended piece
        takers = [p for p in takers if p != chess.KING]
    if not takers:
        return False
    low = min(VALUE[p] if p != chess.KING else 0 for p in takers)
    lost = VALUE[piece.piece_type] - (low if defenders else 0)   # net loss when the piece is taken
    return lost - gain >= 2


def classify(loss, best, second_loss, sac, win_before, ply, book_plies):
    if ply < book_plies and loss <= 3:
        return "book"
    if loss <= 2 and sac and win_before >= 15:   # a sound sacrifice, not a desperate one in a lost position
        return "brilliant"
    if loss <= 2 and second_loss is not None and second_loss >= 15 and win_before < 90:
        return "great"
    if loss <= 1 and best:
        return "best"
    if loss <= 3:
        return "excellent"
    if loss <= 6:
        return "good"
    if loss <= 12:
        return "inaccuracy"
    if loss <= 22:
        return "mistake"
    return "blunder"


def board_list(board):
    out = []
    for sq in chess.SQUARES:
        p = board.piece_at(sq)
        out.append(("w" if p.color else "b") + p.symbol().upper() if p else "")
    return out


def cmd_analyze(a):
    game = chess.pgn.read_game(open(a.pgn, encoding="utf-8-sig"))
    if game is None:
        raise SystemExit("no game in the PGN")
    best = find_engine(a.engine)
    if not best:
        raise SystemExit("NO STOCKFISH FOUND - install it first (see: chess_game.py engines)")
    path, ename, ever = best
    print(f"engine: {ename}  depth {a.depth}")
    eng = chess.engine.SimpleEngine.popen_uci(_cmd_for(path))
    limit = chess.engine.Limit(depth=a.depth)
    board = game.board()
    start = board_list(board)
    moves = []
    info0 = eng.analyse(board, limit, multipv=2)
    for ply, move in enumerate(game.mainline_moves()):
        mover = board.turn
        cand = info0 if isinstance(info0, list) else [info0]
        best_move = cand[0]["pv"][0] if cand and cand[0].get("pv") else None
        best_cp = cp_of(cand[0]["score"], mover)
        second_cp = cp_of(cand[1]["score"], mover) if len(cand) > 1 else None
        san = board.san(move)
        best_san = board.san(best_move) if best_move is not None and best_move in board.legal_moves else None
        piece = board.piece_at(move.from_square)
        captured = board.piece_at(move.to_square)
        ep = board.is_en_passant(move)
        castle = board.is_castling(move)
        rook = None
        if castle:
            kingside = chess.square_file(move.to_square) > chess.square_file(move.from_square)
            rank = chess.square_rank(move.from_square)
            rook = [chess.square_name(chess.square(7 if kingside else 0, rank)), chess.square_name(chess.square(5 if kingside else 3, rank))]
        before = board_list(board)
        board.push(move)
        info1 = eng.analyse(board, limit, multipv=2) if not board.is_game_over() else None
        if info1:
            cand1 = info1 if isinstance(info1, list) else [info1]
            after_cp = -cp_of(cand1[0]["score"], board.turn)    # mover's view
        else:
            after_cp = MATE_CP if board.is_checkmate() else 0
        w_best, w_after = win(best_cp), win(after_cp)
        loss = max(0.0, w_best - w_after)
        second_loss = (w_best - win(second_cp)) if second_cp is not None else None
        sac = is_sacrifice(board, move, mover, VALUE[captured.piece_type] if captured else 0) or (captured is not None and VALUE[piece.piece_type] > VALUE[captured.piece_type] + 1
                                                  and board.is_attacked_by(not mover, move.to_square))
        cls = classify(loss, move == best_move, second_loss, sac, w_best, ply, a.book_plies)
        white_cp = after_cp if mover == chess.WHITE else -after_cp
        moves.append({
            "ply": ply, "no": ply // 2 + 1, "color": "w" if mover == chess.WHITE else "b",
            "san": san, "uci": move.uci(), "from": chess.square_name(move.from_square), "to": chess.square_name(move.to_square),
            "piece": piece.symbol().upper(), "captured": (captured.symbol().upper() if captured else ("P" if ep else None)),
            "ep": chess.square_name(chess.square(chess.square_file(move.to_square), chess.square_rank(move.from_square))) if ep else None,
            "castle": rook, "promotion": chess.piece_symbol(move.promotion).upper() if move.promotion else None,
            "check": board.is_check(), "mate": board.is_checkmate(),
            "cls": cls, "loss": round(loss, 1), "bestSan": best_san, "evalWhite": white_cp,
            "winWhite": round(win(white_cp), 1), "before": before, "comment": "",
        })
        info0 = info1
        print(f"{ply // 2 + 1}{'.' if mover else '...'} {san:8s} {cls:10s} loss {loss:5.1f}  white win {win(white_cp):5.1f}%")
    eng.quit()
    data = {
        "white": a.white or game.headers.get("White", "White"), "black": a.black or game.headers.get("Black", "Black"),
        "event": game.headers.get("Event", ""), "date": game.headers.get("Date", ""), "result": game.headers.get("Result", "*"),
        "engine": ename, "engineMajor": ever, "ratedBy": ("Moves rated by Stockfish 17 or newer" if (ever or 0) >= 17 else f"Moves rated by {ename}"),
        "depth": a.depth, "start": start, "final": board_list(board), "moves": moves,
        "colors": {"w": "#FFFFFF", "b": "#1F1F1F"},
    }
    out = Path(a.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    if out.exists():   # keep comments and colors written earlier
        old = json.loads(out.read_text(encoding="utf-8"))
        data["colors"] = old.get("colors", data["colors"])
        for m, o in zip(data["moves"], old.get("moves", [])):
            if o.get("san") == m["san"] and o.get("comment"):
                m["comment"] = o["comment"]
    out.write_text(json.dumps(data, indent=1), encoding="utf-8")
    counts = {}
    for m in moves:
        counts[m["cls"]] = counts.get(m["cls"], 0) + 1
    print(f"wrote {out}: {len(moves)} moves, result {data['result']}, " + ", ".join(f"{k} {v}" for k, v in sorted(counts.items())))
    write_js(out)


def write_js(json_path):
    data = json.loads(Path(json_path).read_text(encoding="utf-8"))
    js = Path(json_path).with_suffix(".js")
    js.write_text("window.GAME = " + json.dumps(data) + ";\n", encoding="utf-8")
    missing = sum(1 for m in data["moves"] if not m.get("comment"))
    print(f"wrote {js}" + (f" ({missing} moves still without a comment)" if missing else ""))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("cmd", choices=["engines", "analyze", "finalize"])
    ap.add_argument("--pgn")
    ap.add_argument("--out", default="chess/game.json")
    ap.add_argument("--json", default="chess/game.json")
    ap.add_argument("--engine")
    ap.add_argument("--depth", type=int, default=18)
    ap.add_argument("--book-plies", type=int, default=8)
    ap.add_argument("--white")
    ap.add_argument("--black")
    a = ap.parse_args()
    if a.cmd == "engines":
        cmd_engines(a)
    elif a.cmd == "analyze":
        if not a.pgn:
            raise SystemExit("analyze needs --pgn")
        cmd_analyze(a)
    else:
        write_js(a.json)


if __name__ == "__main__":
    main()
