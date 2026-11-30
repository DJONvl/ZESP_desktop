"""Piper TTS (русский): OpenAI Speech API /v1/audio/speech, float32 PCM потоком по предложениям.

Формат запросов и ответов — speech_common.py. Окружение (пакет voice/packages/piper.json):
  PIPER_MODEL_PATH    файл модели *.onnx (рядом *.onnx.json; скачивается при установке пакета)
  PIPER_CONFIG_PATH   отдельный путь к *.onnx.json, если он лежит не рядом с моделью
  PIPER_VOICE         имя голоса для манифеста и поля voice (по умолчанию irina)
  PIPER_LENGTH_SCALE  темп речи: 1.0 — обычный, меньше — быстрее (по умолчанию как у модели)
  PIPER_NOISE_SCALE / PIPER_NOISE_W_SCALE  вариативность интонации (по умолчанию как у модели)
  PIPER_CUDA          1 — onnxruntime-gpu и видеокарта NVIDIA (по умолчанию CPU)
  PIPER_WORKERS       параллельных запросов; piper не потокобезопасен (по умолчанию 1)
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


def chunk_samples(chunk):
    """AudioChunk → float32 моно (piper ≥1.7 отдаёт массив, старые версии — int16)."""
    samples = getattr(chunk, "audio_float_array", None)
    if samples is not None:
        return np.asarray(samples, dtype=np.float32).reshape(-1)
    return np.frombuffer(chunk.audio_int16_bytes, dtype=np.int16).astype(np.float32) / 32768.0


class Engine:
    def __init__(self, model, name):
        self.model = model
        self.name = name or "irina"
        self.rate = int(getattr(getattr(model, "config", None), "sample_rate", 22050) or 22050)
        self.cuda = common.env_flag("PIPER_CUDA", False)
        self.settings = {}
        for key, env_name in (("length_scale", "PIPER_LENGTH_SCALE"),
                              ("noise_scale", "PIPER_NOISE_SCALE"),
                              ("noise_w_scale", "PIPER_NOISE_W_SCALE")):
            value = common.env_float(env_name, 0.0)
            if value > 0:
                self.settings[key] = value
        self.config = None
        if self.settings:
            from piper import SynthesisConfig
            self.config = SynthesisConfig(**self.settings)

    def pick(self, voice):
        voice = (voice or self.name).strip()
        if voice.lower() != self.name.lower():
            raise common.UserError("Неизвестный голос «%s». Доступен: %s" % (voice, self.name))
        return self.name

    def sentence(self, text, voice):
        self.pick(voice)
        chunks = []
        for chunk in self.model.synthesize(text, syn_config=self.config):
            chunks.append(chunk_samples(chunk))
        return np.concatenate(chunks) if chunks else np.zeros(0, dtype=np.float32)

    def stream(self, text, voice=None):
        voice = self.pick(voice)
        for sentence in split_text(text):
            yield self.sentence(sentence, voice)

    def synth(self, text, voice=None):
        chunks = list(self.stream(text, voice))
        return np.concatenate(chunks) if chunks else np.zeros(0, dtype=np.float32)

    def info(self):
        return {"engine": "piper", "model": os.path.basename(common.env("PIPER_MODEL_PATH", "piper")),
                "device": "cuda" if self.cuda else "cpu", "voice": self.name, "voices": [self.name],
                "state": {"model_loaded": True, "voice_mode": "preset", **self.settings}}


def load_engine():
    from piper import PiperVoice
    path = common.env("PIPER_MODEL_PATH")
    if not path or not os.path.isfile(path):
        raise SystemExit("Не найден голос Piper: PIPER_MODEL_PATH=" + (path or "не задан"))
    use_cuda = common.env_flag("PIPER_CUDA", False)
    print("Загрузка модели", path, "cuda" if use_cuda else "cpu", flush=True)
    model = PiperVoice.load(path, config_path=common.env("PIPER_CONFIG_PATH") or None, use_cuda=use_cuda)
    return Engine(model, common.env("PIPER_VOICE", "irina"))


def build_app(engine):
    return common.tts_app(engine.synth, engine.rate, engine.info, stream=engine.stream,
                          capacity=common.env_int("PIPER_WORKERS", 1))


if __name__ == "__main__":
    common.run(lambda: build_app(load_engine()), 5017, "Piper")
