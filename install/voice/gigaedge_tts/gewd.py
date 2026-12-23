"""GEWD word dictionaries of GigaEdge TTS (stress.dict, yo.dict, homographs.dict)."""
from __future__ import annotations

import struct


def letter_code(ch: str) -> int:
    if ch == "-":
        return 1
    if "а" <= ch <= "е":
        return 2 + (ord(ch) - ord("а"))
    if ch in "ёЁ":
        return 8
    if "ж" <= ch <= "я":
        return 9 + (ord(ch) - ord("ж"))
    return 0


class Gewd:
    def __init__(self, path: str):
        b = open(path, "rb").read()
        if b[:4] != b"GEWD":
            raise ValueError("not GEWD: " + path)
        version, words, blocks, block_words, data_size = struct.unpack_from("<5I", b, 4)
        if version != 1:
            raise ValueError("GEWD version " + str(version))
        self.words = words
        self.blocks = blocks
        self.offsets = struct.unpack_from("<%dI" % blocks, b, 24)
        start = 24 + 4 * blocks
        self.data = b[start:start + data_size]

    def _block(self, i: int):
        b0 = self.offsets[i]
        b1 = self.offsets[i + 1] if i + 1 < self.blocks else len(self.data)
        return self.data[b0:b1]

    def _first_word(self, block: bytes):
        # shared, rest, letters
        rest = block[1]
        return block[2:2 + rest]

    def _key(self, word: str):
        key = []
        for ch in word:
            c = letter_code(ch)
            if c == 0 or len(key) >= 127:
                return None
            key.append(c)
        return bytes(key)

    def find(self, word: str):
        """Bitmask of marked letter positions (int) or None."""
        key = self._key(word)
        if key is None:
            return None
        lo, hi = 0, self.blocks
        while lo < hi:
            mid = (lo + hi) // 2
            blk = self._block(mid)
            if len(blk) < 2 or blk[1] > len(blk) - 2:
                return None
            first = self._first_word(blk)
            if first <= key:
                lo = mid + 1
            else:
                hi = mid
        if lo == 0:
            return None
        blk = self._block(lo - 1)
        cur = bytearray()
        pos = 0
        n = len(blk)
        while n - pos >= 2:
            shared = blk[pos]
            rest = blk[pos + 1]
            pos += 2
            if shared > len(cur) or shared + rest > 127 or rest >= n - pos:
                return None
            cur = cur[:shared] + bytearray(blk[pos:pos + rest])
            pos += rest
            marks = 0
            more = True
            while more:
                if pos >= n:
                    return None
                byte = blk[pos]
                pos += 1
                marks |= 1 << (byte & 0x7F)
                more = bool(byte & 0x80)
            if bytes(cur) == key:
                return marks
            if bytes(cur) > key:
                return None
        return None


if __name__ == "__main__":
    import sys
    base = r"C:\AI-Robot\.cache\models\gigaedge\tts\model\text\ru"
    stress = Gewd(base + r"\stress.dict")
    yo = Gewd(base + r"\yo.dict")
    for w in ["встреча", "назначена", "двадцать", "пятое", "ноября", "четырнадцать", "тридцать", "включи", "свет", "спальне", "пожалуйста", "еще", "все", "её"]:
        print(w, "stress", stress.find(w), "yo", yo.find(w))
