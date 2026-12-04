"""Потоковый ASR GigaAM v4 (640 мс) для ZESP: PCM 16 кГц → partial/final.

Два входа:
  TCP  STREAM_PORT (18096): [uint32 len][pcm s16le]…, len=0 — конец реплики.
       Ответ — JSON-строки: {"type":"partial","text":…,"ms":…}, затем {"type":"final",…}.
  WS   STREAM_WS_PORT (18097), путь /stream — то же для браузера/UI (бинарные чанки),
       плюс широковещательная рассылка partial всем подключённым (для субтитров).

GET /health — состояние модели и последняя задержка блока.

Модель: ai-babai/gigaam-v4-onnx, rnnt-streaming-640ms (INT8). Окружение:
  STREAM_MODEL_DIR  каталог rnnt-streaming-640ms (по умолчанию models/gigaam-v4-stream/…)
  STREAM_THREADS    потоков onnxruntime (0 — все ядра)
"""
import asyncio
import json
import os
import struct
import time

import numpy as np
import torch
from aiohttp import WSMsgType, web
from gigaam.onnx_utils import OnnxGigaAMStreaming, load_onnx

MODEL_DIR = os.environ.get("STREAM_MODEL_DIR",
                           os.path.join("models", "gigaam-v4-stream", "rnnt-streaming-640ms"))
PORT = int(os.environ.get("STREAM_PORT", "18096"))
WS_PORT = int(os.environ.get("STREAM_WS_PORT", "18097"))
PUBLIC_PORT = int(os.environ.get("STREAM_PUBLIC_PORT", "6021"))
PUBLIC_HOST = os.environ.get("STREAM_PUBLIC_HOST", "0.0.0.0")
THREADS = int(os.environ.get("STREAM_THREADS", "0"))
DEBUG = os.environ.get("STREAM_DEBUG", "").strip() in ("1", "true", "yes")
BLOCK = 10240  # сэмплов: 640 мс при 16 кГц — шаг модели


class Engine:
    def __init__(self):
        threads = THREADS or max(1, os.cpu_count() or 1)
        torch.set_num_threads(threads)
        started = time.perf_counter()
        sessions, cfg = load_onnx(MODEL_DIR, provider="CPUExecutionProvider", num_threads=threads)
        self.sessions, self.cfg = sessions, cfg
        self.blocks = 0
        self.last_ms = 0.0
        print("GigaAM v4 streaming готов за %.1f с" % (time.perf_counter() - started), flush=True)

    def new_stream(self):
        return OnnxGigaAMStreaming(self.cfg, self.sessions, future_context_ms=640)

    def feed(self, stream, pcm):
        samples = np.frombuffer(pcm, dtype="<i2").astype(np.float32) / 32768.0
        started = time.perf_counter()
        result = stream.transcribe_partial(torch.from_numpy(samples))
        self.blocks += 1
        self.last_ms = (time.perf_counter() - started) * 1000.0
        return result["e2e"].text

    def final(self, stream):
        return stream.flush()["e2e"].text


ENGINE = None
LOCK = asyncio.Lock()
WS_CLIENTS = set()    # отправители аудио (локальный /stream)
LISTENERS = set()     # только слушают (публичный /v1/audio/stream_transcriptions)


def health():
    return {"status": "ok", "engine": "gigaam-v4-stream", "model": "rnnt-streaming-640ms",
            "block_ms": 640, "blocks": ENGINE.blocks if ENGINE else 0,
            "last_ms": round(ENGINE.last_ms, 1) if ENGINE else 0.0,
            "rtf": round(ENGINE.last_ms / 640.0, 2) if ENGINE else 0.0}


async def send_json(writer, payload):
    writer.write((json.dumps(payload, ensure_ascii=False) + "\n").encode("utf-8"))
    await writer.drain()


async def broadcast(payload):
    if not WS_CLIENTS and not LISTENERS:
        return
    text = json.dumps(payload, ensure_ascii=False)
    for ws in list(WS_CLIENTS):
        try:
            await ws.send_str(text)
        except Exception:  # noqa: BLE001 — клиент отвалился
            WS_CLIENTS.discard(ws)
    for ws in list(LISTENERS):
        try:
            await ws.send_str(text)
        except Exception:  # noqa: BLE001
            LISTENERS.discard(ws)


async def handle_tcp(reader, writer):
    loop = asyncio.get_running_loop()
    stream = ENGINE.new_stream()
    buffer = bytearray()
    parts = []
    total = 0
    try:
        while True:
            head = await reader.readexactly(4)
            size = struct.unpack("<I", head)[0]
            if size == 0:
                if DEBUG:
                    print("stream: маркер конца, байт %d, блоков %d" % (total, len(parts)), flush=True)
                break
            total += size
            buffer.extend(await reader.readexactly(size))
            while len(buffer) >= BLOCK * 2:
                chunk = bytes(buffer[: BLOCK * 2])
                del buffer[: BLOCK * 2]
                async with LOCK:
                    delta = await loop.run_in_executor(None, ENGINE.feed, stream, chunk)
                parts.append(delta)
                if DEBUG:
                    print("stream: partial %r" % "".join(parts).strip()[:80], flush=True)
                await send_json(writer, {"type": "partial", "text": "".join(parts).strip(),
                                         "delta": delta, "ms": round(ENGINE.last_ms, 1)})
                await broadcast({"type": "partial", "text": "".join(parts).strip(), "delta": delta})
    except (asyncio.IncompleteReadError, ConnectionError, OSError):
        pass
    finally:
        # final и по маркеру, и по закрытию сокета: tap не читает ответы,
        # ему важен broadcast, а TCP-клиенту — строка final.
        try:
            if buffer:
                async with LOCK:
                    delta = await loop.run_in_executor(None, ENGINE.feed, stream, bytes(buffer))
                parts.append(delta)
            async with LOCK:
                parts.append(await loop.run_in_executor(None, ENGINE.final, stream))
            final = "".join(parts).strip()
            if DEBUG:
                print("stream: final %r (байт %d)" % (final[:60], total), flush=True)
            try:
                await send_json(writer, {"type": "final", "text": final})
            except (ConnectionError, OSError):
                pass
            await broadcast({"type": "final", "text": final})
        except Exception as exc:  # noqa: BLE001
            print("stream: final error:", exc, flush=True)
        writer.close()


async def handle_ws(request):
    ws = web.WebSocketResponse(heartbeat=30)
    await ws.prepare(request)
    WS_CLIENTS.add(ws)
    loop = asyncio.get_running_loop()
    stream = ENGINE.new_stream()
    buffer = bytearray()
    parts = []
    try:
        async for message in ws:
            if message.type == WSMsgType.BINARY:
                buffer.extend(message.data)
                while len(buffer) >= BLOCK * 2:
                    chunk = bytes(buffer[: BLOCK * 2])
                    del buffer[: BLOCK * 2]
                    async with LOCK:
                        delta = await loop.run_in_executor(None, ENGINE.feed, stream, chunk)
                    parts.append(delta)
                    await ws.send_json({"type": "partial", "text": "".join(parts).strip(),
                                        "delta": delta, "ms": round(ENGINE.last_ms, 1)})
            elif message.type == WSMsgType.TEXT and message.data == "end":
                if buffer:
                    async with LOCK:
                        delta = await loop.run_in_executor(None, ENGINE.feed, stream, bytes(buffer))
                    parts.append(delta)
                    await ws.send_json({"type": "partial", "text": "".join(parts).strip(),
                                        "delta": delta, "ms": round(ENGINE.last_ms, 1)})
                async with LOCK:
                    parts.append(await loop.run_in_executor(None, ENGINE.final, stream))
                await ws.send_json({"type": "final", "text": "".join(parts).strip()})
                buffer.clear()
                parts = []
                stream = ENGINE.new_stream()
            elif message.type == WSMsgType.ERROR:
                break
    finally:
        WS_CLIENTS.discard(ws)
    return ws


async def handle_public_ws(request):
    """Публичный WS: только слушает partial/final (режим «наблюдатель»).

    Аудио уже приходит из VAD-tap; клиенту (ZESP) нужен текст. Batch
    /v1/audio/transcriptions на :6020 при этом не меняется.
    """
    ws = web.WebSocketResponse(heartbeat=30)
    await ws.prepare(request)
    LISTENERS.add(ws)
    print("stream: клиент подключён (listeners=%d)" % len(LISTENERS), flush=True)
    await ws.send_json({"type": "hello", "mode": "listen", "model": "gigaam-v4-stream"})
    try:
        async for message in ws:
            if message.type == WSMsgType.TEXT and message.data.strip().lower() in ("close", "end"):
                break
            if message.type in (WSMsgType.ERROR, WSMsgType.CLOSE):
                break
    finally:
        LISTENERS.discard(ws)
        print("stream: клиент отключён (listeners=%d)" % len(LISTENERS), flush=True)
    return ws


async def handle_health(request):
    return web.json_response(health())


async def tcp_server():
    server = await asyncio.start_server(handle_tcp, "127.0.0.1", PORT)
    print("stream ASR TCP готов на порту", PORT, flush=True)
    async with server:
        await server.serve_forever()


async def ws_server():
    app = web.Application(client_max_size=4 * 1024 * 1024)
    app.router.add_get("/stream", handle_ws)
    app.router.add_get("/v1/audio/stream_transcriptions", handle_public_ws)
    app.router.add_get("/health", handle_health)
    runner = web.AppRunner(app)
    await runner.setup()
    local = web.TCPSite(runner, "127.0.0.1", WS_PORT)
    await local.start()
    print("stream ASR WS готов на порту", WS_PORT, flush=True)
    public = web.TCPSite(runner, PUBLIC_HOST, PUBLIC_PORT)
    await public.start()
    print("stream ASR публичный WS на %s:%d/v1/audio/stream_transcriptions" % (PUBLIC_HOST, PUBLIC_PORT),
          flush=True)


async def main():
    global ENGINE
    ENGINE = await asyncio.to_thread(Engine)
    await asyncio.gather(tcp_server(), ws_server())


if __name__ == "__main__":
    try:
        asyncio.run(main())
    except KeyboardInterrupt:
        pass
