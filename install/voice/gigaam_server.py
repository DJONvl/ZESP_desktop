"""GigaAM (Сбер): OpenAI Audio API /v1/audio/transcriptions на onnx-asr.

Модель задаёт ASR_MODEL (gigaam-v4-e2e-rnnt, gigaam-v3-e2e-rnnt, …); если он не задан,
берётся v3 с вариантом из ASR_MODEL_VARIANT: e2e-rnnt (пунктуация и нормализация чисел,
по умолчанию), e2e-ctc, rnnt, ctc. Остальное окружение — onnx_asr_server.py.
"""
import os

import onnx_asr_server

if __name__ == "__main__":
    variant = os.environ.get("ASR_MODEL_VARIANT", "").strip() or "e2e-rnnt"
    model = os.environ.get("ASR_MODEL", "").strip() or "gigaam-v3-" + variant
    title = os.environ.get("ASR_TITLE", "").strip() or ("GigaAM v4" if "-v4" in model else "GigaAM v3")
    onnx_asr_server.main(model, title, 5015)
