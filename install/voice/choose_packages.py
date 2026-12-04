"""Интерактивный выбор движков для install.sh (Linux): стрелки, Space, Enter.

Читает рецепты из packages/*.json, показывает список в псевдографике (curses),
записывает выбранные id в файл --out (через пробел). Возвращает 0 при выборе,
1 при отмене (Esc/Q). Если curses недоступен, install.sh уходит на ввод номерами.
"""
import argparse
import curses
import json
import os
import sys

KIND_TITLE = {"tts": "TTS", "asr": "ASR", "vad": "VAD", "llm": "LLM"}
KIND_ORDER = {"tts": 0, "asr": 1, "vad": 2, "llm": 3}
DEFAULT_IDS = ("gigaam", "vosk", "silero", "piper", "silero-vad")


def load_packages(folder):
    items = []
    if not os.path.isdir(folder):
        return items
    for name in sorted(os.listdir(folder)):
        if not name.endswith(".json"):
            continue
        try:
            with open(os.path.join(folder, name), encoding="utf-8-sig") as handle:
                pkg = json.load(handle)
        except (OSError, ValueError):
            continue
        platforms = pkg.get("platforms") or []
        if platforms and "linux" not in platforms:
            continue
        items.append(pkg)
    items.sort(key=lambda p: (KIND_ORDER.get(p.get("kind"), 9), p.get("title", p.get("id", ""))))
    return items


def put(screen, y, x, text, attr=0, max_len=None):
    """Безопасная строка: не выходит за границы окна и не роняет curses."""
    height, width = screen.getmaxyx()
    if y < 0 or y >= height or x < 0 or x >= width:
        return
    limit = width - x - 1
    if max_len is not None:
        limit = min(limit, max_len)
    if limit <= 0:
        return
    try:
        screen.addnstr(y, x, text, limit, attr)
    except curses.error:
        pass


def draw(screen, items, checked, pos, offset, base_dir, message):
    screen.erase()
    height, width = screen.getmaxyx()
    box = min(width - 1, 74)
    colors = curses.has_colors()
    head = (curses.color_pair(1) if colors else 0) | curses.A_BOLD
    mark = curses.color_pair(2) if colors else 0

    put(screen, 0, 0, "+" + "-" * max(0, box - 2) + "+", head)
    put(screen, 1, 0, "| ZESP voice - голосовые сервисы (Linux)", head)
    put(screen, 2, 0, "| Каталог: " + base_dir)
    put(screen, 3, 0, "+" + "-" * max(0, box - 2) + "+", head)
    put(screen, 5, 0, "  ↑/↓ выбор   Space галочка   A все   N ничего   Enter установить   Esc отмена",
        curses.A_DIM)

    top = 7
    visible = max(1, height - top - 3)
    if pos < offset:
        offset = pos
    if pos >= offset + visible:
        offset = pos - visible + 1

    for row, index in enumerate(range(offset, min(len(items), offset + visible))):
        pkg = items[index]
        kind = KIND_TITLE.get(pkg.get("kind"), str(pkg.get("kind", "")).upper())
        line = "%s [%s] %-3s %s" % (">" if index == pos else " ", "x" if checked[index] else " ", kind,
                                    pkg.get("title", pkg.get("id", "")))
        note = pkg.get("note")
        if note:
            line += "  —  " + str(note)
        attr = curses.A_REVERSE if index == pos else 0
        if index == pos and checked[index]:
            attr |= curses.A_BOLD
        elif checked[index]:
            attr |= mark
        put(screen, top + row, 0, line, attr)

    if len(items) > visible:
        put(screen, top + visible, 0, "  (ещё %d — прокрутка стрелками)" % (len(items) - visible), curses.A_DIM)

    chosen = sum(1 for value in checked if value)
    status = "  Выбрано: %d из %d" % (chosen, len(items))
    if message:
        status += "   " + message
    put(screen, height - 2, 0, status, (mark | curses.A_BOLD) if chosen else curses.A_DIM)
    screen.refresh()
    return offset


def run(screen, items, base_dir):
    try:
        curses.curs_set(0)
    except curses.error:
        pass
    screen.keypad(True)
    try:
        curses.start_color()
        curses.use_default_colors()
        curses.init_pair(1, curses.COLOR_CYAN, -1)
        curses.init_pair(2, curses.COLOR_GREEN, -1)
    except curses.error:
        pass
    checked = [pkg.get("id") in DEFAULT_IDS for pkg in items]
    pos, offset, message = 0, 0, ""
    while True:
        offset = draw(screen, items, checked, pos, offset, base_dir, message)
        message = ""
        key = screen.getch()
        if key in (curses.KEY_UP, ord("k")):
            pos = (pos - 1) % max(1, len(items))
        elif key in (curses.KEY_DOWN, ord("j")):
            pos = (pos + 1) % max(1, len(items))
        elif key in (curses.KEY_HOME, ord("g")):
            pos = 0
        elif key in (curses.KEY_END, ord("G")):
            pos = len(items) - 1
        elif key == ord(" "):
            checked[pos] = not checked[pos]
        elif key in (ord("a"), ord("A")):
            checked = [True] * len(items)
        elif key in (ord("n"), ord("N")):
            checked = [False] * len(items)
        elif key in (10, 13, curses.KEY_ENTER):
            if any(checked):
                return [pkg["id"] for pkg, on in zip(items, checked) if on]
            message = "ничего не выбрано"
        elif key in (27, ord("q"), ord("Q")):
            return None
        if not items:
            return []


def main():
    parser = argparse.ArgumentParser(description="Выбор движков ZESP voice (TUI)")
    parser.add_argument("--packages", default=os.path.join(os.path.dirname(os.path.abspath(__file__)), "packages"))
    parser.add_argument("--dir", default="", help="каталог установки (для заголовка)")
    parser.add_argument("--out", required=True, help="файл, куда записать выбранные id")
    args = parser.parse_args()

    items = load_packages(args.packages)
    if not items:
        print("Нет рецептов движков в " + args.packages, file=sys.stderr)
        return 2

    try:
        selected = curses.wrapper(run, items, args.dir or "(по умолчанию)")
    except curses.error as exc:
        print("curses: " + str(exc), file=sys.stderr)
        return 3

    if selected is None:
        try:
            os.remove(args.out)
        except OSError:
            pass
        return 1
    with open(args.out, "w", encoding="utf-8") as handle:
        handle.write(" ".join(selected) + "\n")
    return 0


if __name__ == "__main__":
    sys.exit(main())
