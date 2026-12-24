"""GigaEdge TTS (Python): text -> WAV 24 kHz, ONNX Runtime on CPU (Windows/Linux)."""
from __future__ import annotations

import re
from pathlib import Path

import numpy as np

from .acoustic import Acoustic
from .textnorm import TextNorm

SENTENCE_RE = re.compile(r"[^.!?…]+[.!?…]*", re.UNICODE)


class GigaEdgeTTS:
    def __init__(self, model_dir: str | Path, threads: int = 4, speaker: int = 0, speed: float = 1.0,
                 noise_scale: float | None = None, noise_scale_w: float | None = None, gain_db: float = 0.0,
                 sentence_pause_ms: int = 200):
        self.model_dir = Path(model_dir)
        self.threads = int(threads)
        self.speaker = int(speaker)
        self.speed = float(speed)
        self.noise_scale = noise_scale
        self.noise_scale_w = noise_scale_w
        self.gain_db = float(gain_db)
        self.sentence_pause_ms = int(sentence_pause_ms)
        self.ac = Acoustic(self.model_dir, threads=self.threads, speed=self.speed,
                           noise_scale=noise_scale, noise_scale_w=noise_scale_w, gain_db=gain_db)
        self.tn = TextNorm(self.model_dir / "text" / "ru", alphabet=self.ac.alphabet)

    @property
    def sample_rate(self) -> int:
        return self.ac.sample_rate

    def sentences(self, text: str) -> list[str]:
        return [m.group(0).strip() for m in SENTENCE_RE.finditer(text) if m.group(0).strip()]

    def synthesize(self, text: str) -> np.ndarray:
        parts = []
        silence = np.zeros(int(self.sample_rate * self.sentence_pause_ms / 1000), dtype=np.float32)
        for sent in self.sentences(text):
            plain, marked = self.tn.sentence(sent)
            if not any(c.isalpha() for c in plain):
                continue
            wav = self.ac.synth(plain, marked, speaker=self.speaker)
            if len(wav) == 0:
                continue
            if parts:
                parts.append(silence)
            parts.append(wav)
        return np.concatenate(parts) if parts else np.zeros(0, dtype=np.float32)
