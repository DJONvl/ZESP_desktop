"""GigaEdge TTS (русский): OpenAI Speech API /v1/audio/speech, 24 кГц, голоса voice_1/voice_2.

Модель ai-sage/GigaEdge-Models tts/model (ONNX Runtime, CPU) — чистый Python-порт
(нормализация + акустика), без C++/exe. Окружение:
  GIGAEDGE_MODEL_DIR  каталог модели: models/ + text/ru/
  GIGAEDGE_VOICE      голос по умолчанию: voice_1 (женский) | voice_2 (мужской)
  GIGAEDGE_THREADS    потоков ONNX Runtime (по умолчанию 2)
  GIGAEDGE_SPEED      темп речи (1.0)
  GIGAEDGE_GAIN_DB    усиление, дБ (0)
  GIGAEDGE_SENTENCE_PAUSE_MS  пауза между предложениями (200)
  GIGAEDGE_WORKERS    параллельных запросов (1)
"""
import os

import numpy as np

import speech_common as common
from gigaedge_tts import GigaEdgeTTS

VOICES = {"voice_1": 0, "voice_2": 1}
ALIASES = {"female": "voice_1", "male": "voice_2", "f": "voice_1", "m": "voice_2"}


class Engine:
    def __init__(self, tts):
        self.tts = tts
        self.rate = tts.sample_rate
        self.voices = ["voice_1", "voice_2"]
        self.name = self.pick(common.env("GIGAEDGE_VOICE", "voice_1"), quiet=True)

    def pick(self, voice, quiet=False):
        v = (voice or self.name or "voice_1").strip().lower()
        v = ALIASES.get(v, v)
        if v not in VOICES:
            if quiet:
                return "voice_1"
            raise common.UserError(
                "Неизвестный голос «%s». Доступны: voice_1 (женский), voice_2 (мужской)" % voice
            )
        return v

    def stream(self, text, voice=None):
        speaker = VOICES[self.pick(voice)]
        for sentence in self.tts.sentences(text):
            plain, marked = self.tts.tn.sentence(sentence)
            if not any(c.isalpha() for c in plain):
                continue
            wav = self.tts.ac.synth(plain, marked, speaker=speaker)
            if len(wav):
                yield wav

    def synth(self, text, voice=None):
        chunks = list(self.stream(text, voice))
        return np.concatenate(chunks) if chunks else np.zeros(0, dtype=np.float32)

    def info(self):
        return {"engine": "gigaedge-tts", "model": "tts.oss.1.0.0", "device": "cpu",
                "voice": self.name, "voices": self.voices,
                "state": {"model_loaded": True, "voice_mode": "preset", "speed": self.tts.speed}}


def load_engine():
    path = common.env("GIGAEDGE_MODEL_DIR")
    if not path or not os.path.isfile(os.path.join(path, "models", "voice.json")):
        raise SystemExit("Не найдена модель GigaEdge TTS: GIGAEDGE_MODEL_DIR=" + (path or "не задан"))
    print("Загрузка GigaEdge TTS", path, "onnx/cpu", flush=True)
    tts = GigaEdgeTTS(
        path,
        threads=common.env_int("GIGAEDGE_THREADS", 2),
        speed=common.env_float("GIGAEDGE_SPEED", 1.0),
        gain_db=common.env_float("GIGAEDGE_GAIN_DB", 0.0),
        sentence_pause_ms=common.env_int("GIGAEDGE_SENTENCE_PAUSE_MS", 200),
    )
    return Engine(tts)


def build_app(engine):
    return common.tts_app(engine.synth, engine.rate, engine.info, stream=engine.stream,
                          capacity=common.env_int("GIGAEDGE_WORKERS", 1))


if __name__ == "__main__":
    common.run(lambda: build_app(load_engine()), int(os.environ.get("PORT", "5018")), "gigaedge-tts")
