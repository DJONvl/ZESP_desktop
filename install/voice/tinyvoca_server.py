"""tiny-voca-ru TTS (русский): OpenAI Speech API /v1/audio/speech, float32 PCM потоком по предложениям.

Лёгкая модель на 4,5 млн параметров (ONNX Runtime, CPU), два голоса: F (женский) и M (мужской).
Формат запросов и ответов — speech_common.py. Окружение (пакет voice/packages/tinyvoca.json):
  TINYVOCA_MODEL_DIR  каталог модели: model.onnx + model.json (скачиваются при установке пакета)
  TINYVOCA_VOICE      голос по умолчанию для манифеста и поля voice: F или M
  TINYVOCA_SPEED      темп речи: 1.0 — обычный, больше — быстрее (0.25..4.0)
  TINYVOCA_PITCH_SHIFT  сдвиг тона, лог-F0 (0.058 ≈ +1 полутон)
  TINYVOCA_PITCH_RANGE  диапазон интонации (0.0..3.0)
  TINYVOCA_STRESS     lite | full | none — постановка ударений; full использует omograph.onnx рядом с моделью
  TINYVOCA_WORKERS    параллельных запросов (по умолчанию 1)
  TINYVOCA_SEED       зерно шума (по умолчанию 0 — воспроизводимо)
"""
import os
import re

import numpy as np

import speech_common as common

SENTENCE_LIMIT = 350  # символов на предложение: короткие куски звучат ровнее и уходят в поток раньше
SPLIT = re.compile(r"(?<=[.!?…])\s+|\n+")


def split_text(text, limit=SENTENCE_LIMIT):
    """Текст → предложения не длиннее limit (длинные режутся по запятым и пробелам)."""
    parts = []
    for sentence in SPLIT.split(text):
        sentence = sentence.strip()
        while len(sentence) > limit:
            cut = max(sentence.rfind(mark, 0, limit) for mark in (", ", "; ", ": ", " "))
            cut = cut if cut > limit // 3 else limit
            parts.append(sentence[:cut + 1].strip())
            sentence = sentence[cut + 1:].strip()
        if sentence:
            parts.append(sentence)
    return parts


class Engine:
    def __init__(self, synth, stress):
        self.model = synth
        self.rate = int(getattr(synth, "sample_rate", 24000) or 24000)
        self.voices = [str(v) for v in (getattr(synth, "voices", ()) or ())] or ["F"]
        default = common.env("TINYVOCA_VOICE", self.voices[0])
        self.name = next((v for v in self.voices if v.lower() == default.lower()), self.voices[0])
        self.speed = common.env_float("TINYVOCA_SPEED", 1.0)
        self.pitch_shift = common.env_float("TINYVOCA_PITCH_SHIFT", 0.0)
        self.pitch_range = common.env_float("TINYVOCA_PITCH_RANGE", 1.0)
        self.seed = common.env_int("TINYVOCA_SEED", 0)
        self.stress = stress

    def pick(self, voice):
        voice = (voice or self.name).strip()
        for name in self.voices:
            if name.lower() == voice.lower():
                return name
        raise common.UserError("Неизвестный голос «%s». Доступны: %s" % (voice, ", ".join(self.voices)))

    def sentence(self, text, voice):
        from tiny_voca_ru.frontend import NothingToPronounce

        try:
            result = self.model.synthesize(
                text,
                voice=self.pick(voice),
                speed=self.speed,
                pitch_shift=self.pitch_shift,
                pitch_range=self.pitch_range,
                seed=self.seed,
                stress=self.stress,
            )
        except NothingToPronounce as exc:
            raise common.UserError("В тексте нет произносимых слов") from exc
        return np.asarray(result.audio, dtype=np.float32).reshape(-1)

    def stream(self, text, voice=None):
        voice = self.pick(voice)
        for sentence in split_text(text):
            yield self.sentence(sentence, voice)

    def synth(self, text, voice=None):
        chunks = list(self.stream(text, voice))
        return np.concatenate(chunks) if chunks else np.zeros(0, dtype=np.float32)

    def info(self):
        return {"engine": "tiny-voca-ru", "model": "tiny-voca-ru", "device": "cpu",
                "voice": self.name, "voices": self.voices,
                "state": {"model_loaded": True, "voice_mode": "preset", "stress": _stress_name(self.stress),
                          "speed": self.speed}}


def _stress_name(stress):
    return getattr(stress, "name", None) or str(stress or "lite")


def load_engine():
    from tiny_voca_ru import Synthesizer

    path = common.env("TINYVOCA_MODEL_DIR")
    if not path or not os.path.isfile(os.path.join(path, "model.onnx")):
        raise SystemExit("Не найдена модель tiny-voca-ru: TINYVOCA_MODEL_DIR=" + (path or "не задан"))
    print("Загрузка модели tiny-voca-ru", path, "onnx/cpu", flush=True)
    synth = Synthesizer(path, backend="onnx")

    stress = common.env("TINYVOCA_STRESS", "lite").lower()
    provider = stress
    if stress == "full":
        omograph = os.path.join(path, "omograph.onnx")
        if os.path.isfile(omograph):
            from tiny_voca_ru.frontend import FullStress

            provider = FullStress(model_path=omograph)
        else:
            print("omograph.onnx не найден — ударения lite", flush=True)
            provider = "lite"
    return Engine(synth, provider)


def build_app(engine):
    return common.tts_app(engine.synth, engine.rate, engine.info, stream=engine.stream,
                          capacity=common.env_int("TINYVOCA_WORKERS", 1))


if __name__ == "__main__":
    common.run(lambda: build_app(load_engine()), 5019, "tiny-voca-ru")
