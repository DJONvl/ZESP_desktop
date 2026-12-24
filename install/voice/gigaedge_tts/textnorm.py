"""GigaEdge TTS text normalizer (Python MVP): plain + marked (stressed capitals + ^ pauses)."""
from __future__ import annotations

import re
import unicodedata
from pathlib import Path

from .gewd import Gewd

UNITS = ["ноль", "один", "два", "три", "четыре", "пять", "шесть", "семь", "восемь", "девять"]
TEN = ["десять", "одиннадцать", "двенадцать", "тринадцать", "четырнадцать", "пятнадцать",
       "шестнадцать", "семнадцать", "восемнадцать", "девятнадцать"]
TENS = ["", "", "двадцать", "тридцать", "сорок", "пятьдесят", "шестьдесят", "семьдесят",
        "восемьдесят", "девяносто"]
HUND = ["", "сто", "двести", "триста", "четыреста", "пятьсот", "шестьсот", "семьсот",
        "восемьсот", "девятьсот"]
SCALES = [(10 ** 9, "миллиард", "m"), (10 ** 6, "миллион", "m"), (1000, "тысяча", "f")]

ORD_STEM = {
    0: "нулев", 1: "перв", 2: "втор", 3: "трет", 4: "четвёрт", 5: "пят", 6: "шест", 7: "седьм",
    8: "восьм", 9: "девят", 10: "десят", 11: "одиннадцат", 12: "двенадцат", 13: "тринадцат",
    14: "четырнадцат", 15: "пятнадцат", 16: "шестнадцат", 17: "семнадцат", 18: "восемнадцат",
    19: "девятнадцат", 20: "двадцат", 30: "тридцат", 40: "сороков", 50: "пятидесят",
    60: "шестидесят", 70: "семидесят", 80: "восьмидесят", 90: "девяност", 100: "сот",
    200: "двухсот", 300: "трёхсот", 400: "четырёхсот", 500: "пятисот", 600: "шестисот",
    700: "семисот", 800: "восьмисот", 900: "девятисот",
}
ORD_OY = {2, 6, 7, 8, 40}
ORD_END = {
    "y": {"m": {"nom": "ый", "gen": "ого", "dat": "ому", "acc": "ый", "ins": "ым", "prep": "ом"},
          "n": {"nom": "ое", "gen": "ого", "dat": "ому", "acc": "ое", "ins": "ым", "prep": "ом"},
          "f": {"nom": "ая", "gen": "ой", "dat": "ой", "acc": "ую", "ins": "ой", "prep": "ой"}},
    "oy": {"m": {"nom": "ой", "gen": "ого", "dat": "ому", "acc": "ой", "ins": "ым", "prep": "ом"},
           "n": {"nom": "ое", "gen": "ого", "dat": "ому", "acc": "ое", "ins": "ым", "prep": "ом"},
           "f": {"nom": "ая", "gen": "ой", "dat": "ой", "acc": "ую", "ins": "ой", "prep": "ой"}},
    "3": {"m": {"nom": "ий", "gen": "ьего", "dat": "ьему", "acc": "ий", "ins": "ьим", "prep": "ьем"},
          "n": {"nom": "ье", "gen": "ьего", "dat": "ьему", "acc": "ье", "ins": "ьим", "prep": "ьем"},
          "f": {"nom": "ья", "gen": "ьей", "dat": "ьей", "acc": "ью", "ins": "ьей", "prep": "ьей"}},
}

MALE_UNITS = {"кг": ("килограмм", "килограмма", "килограммов"), "г": ("грамм", "грамма", "граммов"),
              "л": ("литр", "литра", "литров"), "мл": ("миллилитр", "миллилитра", "миллилитров"),
              "км": ("километр", "километра", "километров"), "м": ("метр", "метра", "метров"),
              "см": ("сантиметр", "сантиметра", "сантиметров"), "мм": ("миллиметр", "миллиметра", "миллиметров"),
              "ч": ("час", "часа", "часов"), "мин": ("минута", "минуты", "минут"),
              "с": ("секунда", "секунды", "секунд")}
FEM_UNITS = {"мин", "с"}

MONTHS = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа",
          "сентября", "октября", "ноября", "декабря"]

# Алфавит голоса (voice.json -> supported_characters), если не передан явно.
DEFAULT_ALPHABET = '_ ~*.,;:?!-()"абвгдеёжзийклмнопрстуфхцчшщъыьэюяАЯОЁУЮЫИЭЕ^'

# Латиница для слов, которых нет в readings.tsv (порт SDK latin.cpp):
# заглавные аббревиатуры до 3 букв и слова без гласных — по названиям букв,
# остальные — по правилам транслитерации.
LATIN_NAMES = {
    "a": "эй", "b": "би", "c": "си", "d": "ди", "e": "и", "f": "эф", "g": "джи",
    "h": "эйч", "i": "ай", "j": "джей", "k": "кей", "l": "эл", "m": "эм", "n": "эн",
    "o": "оу", "p": "пи", "q": "кью", "r": "ар", "s": "эс", "t": "ти", "u": "ю",
    "v": "ви", "w": "дабл-ю", "x": "икс", "y": "уай", "z": "зэд",
}
TRANSLIT_RULES = [
    ("tch", "ч"), ("sch", "ш"), ("igh", "ай"), ("ough", "оу"),
    ("sh", "ш"), ("ch", "ч"), ("zh", "ж"), ("kh", "х"),
    ("ph", "ф"), ("th", "т"), ("ck", "к"), ("qu", "кв"),
    ("wh", "у"), ("gh", "г"), ("ee", "и"), ("oo", "у"),
    ("ea", "и"), ("ou", "ау"), ("ai", "эй"), ("ay", "эй"),
    ("ey", "эй"), ("ei", "ай"), ("oy", "ой"), ("oi", "ой"),
    ("au", "о"), ("aw", "о"), ("ie", "и"), ("x", "кс"),
    ("j", "дж"), ("w", "у"), ("q", "к"), ("h", "х"),
    ("a", "а"), ("b", "б"), ("c", "к"), ("d", "д"), ("e", "е"),
    ("f", "ф"), ("g", "г"), ("i", "и"), ("k", "к"), ("l", "л"),
    ("m", "м"), ("n", "н"), ("o", "о"), ("p", "п"), ("r", "р"),
    ("s", "с"), ("t", "т"), ("u", "у"), ("v", "в"), ("z", "з"),
]
# Знаки, которые SDK пропускает в акустику (IsContractSymbol с пробелом).
CONTRACT_PUNCT = set(' .,;:?!-()"')

# Знаки вне supported_characters -> допустимые аналоги/слова.
# '^' из текста — разделитель (как в SDK): паузы ставит сам движок.
CHAR_REPLACE = str.maketrans({
    "…": ".", "—": "-", "–": "-", "‒": "-", "―": "-", "−": "-",
    "«": '"', "»": '"', "„": '"', "“": '"', "”": '"', "‟": '"',
    "‘": '"', "’": '"', "‚": '"', "‛": '"',
    "№": " номер ", "%": " процент ", "+": " плюс ", "&": " и ", "^": " ",
    "\u00ad": "", "\u200b": "", "\u200c": "", "\u200d": "", "\ufeff": "",
})
CYR_FIX = str.maketrans({
    "і": "и", "ї": "и", "є": "е", "ґ": "г", "ў": "у",
    "І": "И", "Ї": "И", "Є": "Е", "Ґ": "Г", "Ў": "У",
})


def plural(n: int, forms) -> str:
    if isinstance(forms, tuple):
        one, few, many = forms
    else:
        one, few, many = forms + "а", forms + "ы", forms
    n100, n10 = n % 100, n % 10
    if 11 <= n100 <= 14:
        return many
    if n10 == 1:
        return one
    if 2 <= n10 <= 4:
        return few
    return many


def cardinal(n: int, gender: str = "m") -> str:
    if n == 0:
        return "ноль"
    parts = []
    for scale, name, g in SCALES:
        q, n = divmod(n, scale)
        if q:
            parts.append(cardinal(q, g) + " " + plural(q, (name, name + "а", name + "ов")))
    h, n = divmod(n, 100)
    if h:
        parts.append(HUND[h])
    if n >= 20:
        parts.append(TENS[n // 10])
        n %= 10
    elif n >= 10:
        parts.append(TEN[n - 10])
        n = 0
    if n:
        if n == 1:
            parts.append({"m": "один", "f": "одна", "n": "одно"}[gender])
        elif n == 2:
            parts.append("две" if gender == "f" else "два")
        else:
            parts.append(UNITS[n])
    return " ".join(parts)


def ordinal(n: int, gender: str = "m", case: str = "nom") -> str:
    if n == 0:
        return ORD_STEM[0] + ORD_END["oy"][gender][case]
    parts = []
    if n >= 1000:
        q, rem = divmod(n, 1000)
        parts.append(cardinal(q, "f") + " " + plural(q, ("тысяча", "тысячи", "тысяч")))
        n = rem
        if n == 0:
            return " ".join(parts)
    if n >= 100:
        h, n = divmod(n, 100)
        parts.append(HUND[h])
    last = 0
    if n >= 20:
        t, n = divmod(n, 10)
        if n == 0:
            last = t * 10
        else:
            parts.append(TENS[t])
            last = n
    elif 10 <= n <= 19:
        last = n
    elif n > 0:
        last = n
    if last:
        stem = ORD_STEM[last]
        if last == 3:
            kind = "3"
        elif last in ORD_OY:
            kind = "oy"
        else:
            kind = "y"
        parts.append(stem + ORD_END[kind][gender][case])
    return " ".join(parts)


class TextNorm:
    def __init__(self, text_dir: str | Path, alphabet: str | None = None):
        d = Path(text_dir)
        self.alphabet = set(alphabet) if alphabet else set(DEFAULT_ALPHABET)
        self.stress = Gewd(str(d / "stress.dict"))
        self.yo = Gewd(str(d / "yo.dict"))
        self.overrides = self._tsv(d / "stress_overrides.tsv")
        self.yo_extra = self._tsv(d / "yo_extra.tsv")
        self.readings = self._tsv(d / "readings.tsv")
        self.priors = {}
        for k, v, *_ in self._rows(d / "homographs_priors.tsv"):
            self.priors[k] = v
        self.no_pause = set()
        p = d / "no_pause_words.txt"
        if p.exists():
            for line in p.read_text(encoding="utf-8").splitlines():
                line = line.strip()
                if line and not line.startswith("#"):
                    self.no_pause.add(line.split()[0].lower())
        self.unit_map = {}
        for k, forms in MALE_UNITS.items():
            self.unit_map[k] = k
            for f in forms:
                self.unit_map[f.lower()] = k

    @staticmethod
    def _rows(path: Path):
        if not path.exists():
            return []
        return [l.rstrip("\n").split("\t") for l in path.read_text(encoding="utf-8").splitlines()
                if l and not l.startswith("#")]

    def _tsv(self, path: Path):
        return {r[0].lower(): r[1] for r in self._rows(path) if len(r) >= 2}

    # ---- words: stress marks ----
    def stress_word(self, word: str) -> str:
        w = word.lower()
        if w in self.overrides:
            return self.overrides[w]
        if w in self.yo_extra:
            w = self.yo_extra[w]
        # Latin words: readings.tsv (with '+'), else transliterate to Cyrillic
        if re.search(r"[a-z]", w):
            if w in self.readings:
                return self.readings[w]
            w = self._translit_latin(word).lower()
            if w in self.readings:
                return self.readings[w]
        if w in self.priors:
            return self.priors[w]
        yo = self.yo.find(w)
        if yo:
            w = "".join(("ё" if (yo >> i) & 1 else c) for i, c in enumerate(w))
        marks = self.stress.find(w)
        if marks:
            for i, c in enumerate(w):
                if (marks >> i) & 1 and c in "аеёиоуыэюя":
                    return w[:i] + "+" + w[i:]
            for i, c in enumerate(w):
                if (marks >> i) & 1:
                    return w[:i] + "+" + w[i:]
        if "ё" in w:
            return w
        return self._fallback_stress(w)

    @staticmethod
    def _spell_latin(seq: str) -> str:
        return "-".join(LATIN_NAMES[ch.lower()] for ch in seq if ch.lower() in LATIN_NAMES)

    @staticmethod
    def _transliterate(seq: str) -> str:
        lower = seq.lower()
        out = []
        pos = 0
        n = len(lower)
        vowels = "aeiouy"
        while pos < n:
            ch = lower[pos]
            nxt = lower[pos + 1] if pos + 1 < n else ""
            if ch == "y":
                consonant = pos == 0 or (pos + 1 < n and nxt in vowels)
                out.append("й" if consonant else "и")
                pos += 1
                continue
            if ch == "c" and pos + 1 < n and nxt in "eiy":
                out.append("с")
                pos += 1
                continue
            if ch == "e" and pos + 1 == n and n > 3 and lower[pos - 1] not in vowels:
                pos += 1
                continue
            if ch == "e" and (pos == 0 or (pos + 2 == n and nxt == "r")):
                out.append("э")
                pos += 1
                continue
            for latin, russian in TRANSLIT_RULES:
                if lower.startswith(latin, pos):
                    out.append(russian)
                    pos += len(latin)
                    break
            else:
                pos += 1
        return "".join(out)

    def _translit_latin(self, word: str) -> str:
        def repl(m):
            seq = m.group(0)
            lower = seq.lower()
            capitals = sum(1 for c in seq if "A" <= c <= "Z")
            vowels = sum(1 for c in lower if c in "aeiouy")
            all_capitals = capitals == len(seq)
            if (len(seq) == 1 or vowels == 0
                    or (all_capitals and (len(seq) <= 3 or (len(seq) == 4 and vowels <= 1)))):
                return self._spell_latin(seq)
            return self._transliterate(seq)
        return re.sub(r"[A-Za-z]+", repl, word)

    @staticmethod
    def _fallback_stress(w: str) -> str:
        for i, c in enumerate(w):
            if c in "аеёиоуыэюяaeiouy":
                return w[:i] + "+" + w[i:]
        return w

    def _sanitize(self, text: str) -> str:
        """Привести текст к контракту SDK (supported_characters голоса): знаки вне
        алфавита -> аналоги/пробел, цифры -> слова, латиница -> кириллица в stress_word."""
        text = text.translate(CYR_FIX).translate(CHAR_REPLACE)
        text = re.sub(r"\d+", lambda m: " " + cardinal(int(m.group(0))) + " ", text)
        out = []
        for ch in text:
            if (ch in CONTRACT_PUNCT or "a" <= ch <= "z" or "A" <= ch <= "Z"
                    or "а" <= ch <= "я" or "А" <= ch <= "Я" or ch in "ёЁ"):
                out.append(ch)
            elif ch.isalpha() and ord(ch) >= 0x80:
                # Латинские буквы с диакритикой: é -> e (SDK PlainLatin).
                out.append(unicodedata.normalize("NFKD", ch).encode("ascii", "ignore").decode())
            else:
                out.append(" ")
        text = re.sub(r"\s+", " ", "".join(out)).strip()
        # Пробелы перед знаками и после открывающей скобки (SDK KeepAlphabet).
        text = re.sub(r" +([.,;:?!\)])", r"\1", text)
        text = re.sub(r"\( +", "(", text)
        return text

    @staticmethod
    def _marked_word(stressed: str) -> str:
        out = []
        up = False
        for c in stressed:
            if c == "+":
                up = True
                continue
            if c == "ё":
                out.append("Ё")
                up = False
                continue
            out.append(c.upper() if up else c)
            up = False
        return "".join(out)

    # ---- numbers / dates / time ----
    def _time(self, m):
        h, mn = int(m.group(1)), int(m.group(2))
        if 0 <= h <= 23 and 0 <= mn <= 59:
            if mn < 10:
                mins = "ноль " + cardinal(mn)
            else:
                mins = cardinal(mn)
            return cardinal(h) + " " + mins
        return m.group(0)

    def _unit(self, m):
        num, unit = m.group(1), m.group(2)
        forms = MALE_UNITS[unit]
        if num == "1":
            form = forms[0]
        elif num in ("2", "3", "4") or (num.isdigit() and num[-1] in "234" and not num.endswith(("12", "13", "14"))):
            form = forms[1]
        else:
            form = forms[2]
        return cardinal(int(num)) + " " + form

    def _decimal(self, m):
        num = m.group(1).replace(",", ".")
        word = m.group(2)
        key = self.unit_map.get(word.lower())
        if not key:
            return m.group(0)
        forms = MALE_UNITS[key]
        if num == "1.5":
            return ("полторы " if key in FEM_UNITS else "полтора ") + forms[1]
        return cardinal(int(float(num))) + " " + forms[2]

    def _unit_word(self, m):
        n = int(m.group(1))
        key = self.unit_map.get(m.group(2).lower())
        if not key:
            return m.group(0)
        forms = MALE_UNITS[key]
        if n % 100 in (11, 12, 13, 14):
            form = forms[2]
        elif n % 10 == 1:
            form = forms[0]
        elif 2 <= n % 10 <= 4:
            form = forms[1]
        else:
            form = forms[2]
        return cardinal(n) + " " + form

    def _year(self, m):
        n = int(m.group(1))
        tail = m.group(2) or ""
        t = tail[3:] if tail.startswith("год") else ""
        case = {"у": "prep", "е": "prep", "ом": "prep", "а": "gen"}.get(t, "nom")
        return ordinal(n, "m", case) + " год" + t

    def _date(self, m, prev_word: str):
        day = int(m.group(1))
        month = m.group(2)
        case = "nom" if prev_word in ("на", "в", "во", "к") else "gen"
        gender = "n" if case == "nom" else "m"
        return ordinal(day, gender, case) + " " + month

    def normalize_numbers(self, text: str) -> str:
        # time HH:MM
        text = re.sub(r"\b(\d{1,2}):(\d{2})\b", self._time, text)
        # decimal + unit (1.5 литра / 1,5 кг)
        text = re.sub(r"\b(\d+[.,]\d+)\s*(кг|г|л|мл|км|м|см|мм|ч|мин|с)\b", self._decimal, text)
        text = re.sub(r"\b(\d+[.,]\d+)\s+([А-Яа-яЁё]+)", self._decimal, text)
        # year: 2026 год/году/года/годе
        text = re.sub(r"\b(\d{4})\s*(год\w*)?", self._year, text)
        # date: 25 ноября / 1 января (with the word before for the case)
        def date_repl(m):
            start = m.start()
            before = text[:start].rstrip()
            prev = before.split()[-1].lower() if before.split() else ""
            return self._date(m, prev)
        text = re.sub(r"\b(\d{1,2})\s+(января|февраля|марта|апреля|мая|июня|июля|августа|сентября|октября|ноября|декабря)\b", date_repl, text)
        # integer + unit (abbreviation or full word)
        text = re.sub(r"\b(\d+)\s*(кг|г|л|мл|км|м|см|мм|ч|мин|с)\b", self._unit, text)
        text = re.sub(r"\b(\d+)\s+([А-Яа-яЁё]+)", self._unit_word, text)
        # percent
        def pct(m):
            n = int(m.group(1))
            return cardinal(n) + " " + plural(n, ("процент", "процента", "процентов"))
        text = re.sub(r"\b(\d+)\s*%", pct, text)
        # rubles (word already present: "100 рублей" -> "сто рублей")
        def rub(m):
            n = int(m.group(1))
            return cardinal(n) + " " + plural(n, ("рубль", "рубля", "рублей"))
        text = re.sub(r"\b(\d+)\s*(руб\.?|рублей|рубля|рубль)\b", rub, text)
        # remaining integers
        text = re.sub(r"\b(\d+)\b", lambda m: cardinal(int(m.group(1))), text)
        return text

    # ---- sentence: plain + marked ----
    def sentence(self, text: str) -> tuple[str, str]:
        text = text.strip()
        norm = self.normalize_numbers(text)
        norm = self._sanitize(norm)
        # tokens: words | whitespace | punctuation
        toks = re.findall(r"[A-Za-zА-Яа-яЁё]+(?:-[A-Za-zА-Яа-яЁё]+)*|\s+|[^\w\s]", norm)
        plain_parts = []
        marked_parts = []
        for t in toks:
            if re.fullmatch(r"[A-Za-zА-Яа-яЁё]+(?:-[A-Za-zА-Яа-яЁё]+)*", t):
                st = self.stress_word(t)
                plain_parts.append(st.replace("+", ""))
                marked_parts.append(self._marked_word(st))
            else:
                plain_parts.append(t)
                marked_parts.append(t)
        plain = "".join(plain_parts)
        marked = self._add_pauses("".join(marked_parts))
        # Страховка: в acoustic.encode_text допустимы только символы алфавита.
        plain = "".join(c for c in plain if c in self.alphabet)
        marked = "".join(c for c in marked if c in self.alphabet)
        return plain, marked

    def _add_pauses(self, text: str) -> str:
        toks = re.findall(r"[A-Za-zА-Яа-яЁё]+(?:-[A-Za-zА-Яа-яЁё]+)*|\s+|.", text)
        # find words indices
        word_idx = [i for i, t in enumerate(toks) if re.fullmatch(r"[A-Za-zА-Яа-яЁё]+(?:-[A-Za-zА-Яа-яЁё]+)*", t)]
        last_word = word_idx[-1] if word_idx else -1
        out = []
        def add_pause():
            if out and out[-1] != "^":
                out.append("^")
        for i, t in enumerate(toks):
            dash = t == "-" and i > 0 and i + 1 < len(toks) and toks[i - 1].isspace() and toks[i + 1].isspace()
            if t in ",:;" or (t == ")" and i < last_word):
                add_pause()
                out.append(t)
            elif dash:
                sp = out.pop() if out else ""
                add_pause()
                out.append(sp)
                out.append(t)
            else:
                out.append(t)
                if t in ".?!" and i + 1 < len(toks) and toks[i + 1] not in ".?!":
                    add_pause()
        res = "".join(out)
        # DropPausesAtPhrases: a comma-pause next to a no-pause word takes no pause
        def drop(m):
            nxt = m.group(2)
            if nxt.lower() in self.no_pause:
                return "," + m.group(1) + nxt
            return m.group(0)
        res = re.sub(r"\^,(\s*)([A-Za-zА-Яа-яЁё]+)", drop, res)
        res = res.rstrip("^")
        return res
