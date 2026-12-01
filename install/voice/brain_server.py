#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""brain_server.py — отдельный «мозг» ZESP.

Зачем: локальная LLM сама по себе команды не шлёт. Нужен цикл
    модель -> tool_call -> MCP ZESP -> результат -> модель -> текст,
и этот цикл живёт здесь, в отдельном процессе, как STT/TTS/VAD.
ZESP и веб-ассистент ничего не знают о модели — им достаточно адреса.

Снаружи сервис притворяется opencode-сервером, поэтому в jsconfig.txt
меняется только адрес:

    Alice_BrainURL      = http://127.0.0.1:8090
    Alice_BrainModel    = local/<что угодно>   (реальная модель — в config.json)
    Brain.opencode_url  = http://127.0.0.1:8090
    Brain.opencode_model= local/<что угодно>

Эндпоинты:
    GET  /health                      состояние сервиса (без обращения к LLM)
    GET  /config/providers            список «провайдеров» для кнопок веба
    POST /mcp                         {name, config:{type:"remote", url}} — наш MCP
    POST /session                     -> {"id": "ses_..."}
    POST /session/{id}/message        {model:{providerID,modelID}, system, parts:[{text}]}
                                      -> {"parts":[{"type":"text","text":...}], "info":{}}
    POST /v1/chat/completions         OpenAI-совместимый вход (для provider=openai)
    GET  /v1/models                   список моделей в формате OpenAI

Запуск:
    python tools/brain/brain_server.py
    python tools/brain/brain_server.py --config D:\\brain\\config.json --port 8090

Только стандартная библиотека: pip не нужен.
"""
import argparse
import json
import os
import shlex
import shutil
import subprocess
import sys
import threading
import time
import uuid
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib import error as urlerror
from urllib import request as urlrequest

HERE = os.path.dirname(os.path.abspath(__file__))

DEFAULTS = {
    "host": "127.0.0.1",
    "port": 8090,
    "llm_url": "http://127.0.0.1:1234/v1",
    "llm_model": "",
    "llm_api_key": "",
    "llm_mode": "http",          # http — внешний сервер; llama — поднять свой llama-server
    "llama_bin": "",             # путь к llama-server.exe (пусто = из PATH)
    "llama_model": "",           # путь к .gguf
    "llama_port": 8091,
    "llama_ctx": 8192,
    "llama_ngl": 99,             # слоёв на GPU
    "llm_timeout": 90,
    "temperature": 0.2,
    "max_tokens": 700,
    "mcp_url": "http://127.0.0.1:8765/mcp",
    "max_steps": 4,
    "device_ttl": 30,
    "history": 12,
    "log_tools": True,
    "system_prompt": "Ты — мозг умного дома ZESP. Управляй устройствами только через инструменты MCP. Не придумывай obj: если не знаешь идентификатор, сначала вызови list_devices. Отвечай по-русски, коротко, без списков и разметки.",
}

ENV_MAP = {
    "port": "BRAIN_PORT",
    "host": "BRAIN_HOST",
    "llm_url": "BRAIN_LLM_URL",
    "llm_model": "BRAIN_LLM_MODEL",
    "mcp_url": "BRAIN_MCP_URL",
    # Всё ниже нужно установщику сервисов: он запускает brain_server без
    # аргументов и передаёт настройки только через env (service_manager.py).
    "llm_mode": "BRAIN_LLM_MODE",
    "llama_bin": "BRAIN_LLAMA_BIN",
    "llama_model": "BRAIN_LLAMA_MODEL",
    "llama_port": "BRAIN_LLAMA_PORT",
    "llama_ctx": "BRAIN_LLAMA_CTX",
    "llama_ngl": "BRAIN_LLAMA_NGL",
    "llama_args": "BRAIN_LLAMA_ARGS",
    "reasoning_effort": "BRAIN_REASONING_EFFORT",
    "temperature": "BRAIN_TEMPERATURE",
    "max_tokens": "BRAIN_MAX_TOKENS",
    "max_steps": "BRAIN_MAX_STEPS",
    "llm_timeout": "BRAIN_LLM_TIMEOUT",
    "system_prompt": "BRAIN_SYSTEM_PROMPT",
}

# stdout может быть занят, лог всегда в stderr
try:
    sys.stderr.reconfigure(encoding="utf-8", errors="replace")
except Exception:
    pass


def log(fmt, *a):
    sys.stderr.write(time.strftime("%H:%M:%S ") + (fmt % a) + "\n")
    sys.stderr.flush()


def load_config(path=None):
    cfg = dict(DEFAULTS)
    path = path or os.environ.get("BRAIN_CONFIG") or os.path.join(HERE, "config.json")
    try:
        with open(path, "r", encoding="utf-8") as f:
            cfg.update(json.load(f))
        log("config: %s", path)
    except FileNotFoundError:
        log("config: %s не найден — беру значения по умолчанию", path)
    except Exception as e:
        raise SystemExit("config %s: %s" % (path, e))
    for key, env in ENV_MAP.items():
        if os.environ.get(env):
            cfg[key] = os.environ[env]
    cfg["port"] = int(cfg["port"])
    cfg["max_steps"] = int(cfg["max_steps"])
    cfg["history"] = int(cfg["history"])
    cfg["max_tokens"] = int(cfg["max_tokens"])
    cfg["llm_timeout"] = int(cfg["llm_timeout"])
    cfg["device_ttl"] = int(cfg["device_ttl"])
    cfg["llama_port"] = int(cfg["llama_port"] or 8091)
    cfg["llama_ctx"] = int(cfg["llama_ctx"] or 8192)
    cfg["llama_ngl"] = int(cfg["llama_ngl"] or 0)
    return cfg


def http_json(url, payload, timeout, headers=None):
    data = None if payload is None else json.dumps(payload, ensure_ascii=False).encode("utf-8")
    req = urlrequest.Request(url, data=data, method="POST" if data is not None else "GET")
    req.add_header("Content-Type", "application/json; charset=utf-8")
    req.add_header("Accept", "application/json")
    for k, v in (headers or {}).items():
        req.add_header(k, v)
    with urlrequest.urlopen(req, timeout=timeout) as r:
        raw = r.read().decode("utf-8", "replace")
    raw = raw.strip()
    return json.loads(raw) if raw else {}


def err_text(e):
    """Достаёт читаемый текст из ошибки MCP/LLM."""
    if isinstance(e, dict):
        return str(e.get("message") or e.get("error") or e)
    return str(e)


def compact_devices(raw, limit=80, chans=3):
    """Сжимает список устройств для модели: имя/тип/локация + каналы (cmd, obj, label).

    Полный JSON от MCP — 20 КБ; в prompt это даёт 400 (Failed to process regex).
    Живые значения (v) и допустимые set не нужны: управление идёт по obj+cmd.
    """
    try:
        items = json.loads(raw)
    except Exception:
        return raw[:2000]
    out = []
    for d in items[:limit]:
        ch = []
        for c in (d.get("c") or [])[:chans]:
            if not c.get("obj"):
                continue
            one = {"cmd": c.get("cmd", ""), "obj": c.get("obj")}
            if c.get("label"):
                one["label"] = c["label"]
            ch.append(one)
        out.append({"n": d.get("n", ""), "t": d.get("t", ""), "r": d.get("r", ""), "c": ch})
    return json.dumps(out, ensure_ascii=False)


class Mcp:
    """Минимальный JSON-RPC клиент к MCP ZESP (:8765)."""

    def __init__(self, cfg):
        self.cfg = cfg
        self.url = cfg["mcp_url"]
        self._id = 0
        self._lock = threading.Lock()
        self._tools = None
        self._initialized = False
        self._devices = ""
        self._devices_ts = 0.0

    def set_url(self, url):
        if url and url != self.url:
            log("MCP: %s -> %s", self.url, url)
            self.url = url
            self._tools = None
            self._initialized = False
            self._devices = ""

    def _call(self, method, params, timeout=20):
        with self._lock:
            self._id += 1
            rid = self._id
        body = {"jsonrpc": "2.0", "id": rid, "method": method, "params": params or {}}
        try:
            out = http_json(self.url, body, timeout)
        except urlerror.HTTPError as e:
            raise RuntimeError("MCP %s: HTTP %s" % (method, e.code))
        except Exception as e:
            raise RuntimeError("MCP %s: %s" % (method, e))
        if out.get("error"):
            raise RuntimeError("MCP %s: %s" % (method, err_text(out["error"])))
        return out.get("result") or {}

    def tools(self):
        """Инструменты MCP в формате OpenAI tools (кэш на процесс)."""
        if self._tools is not None:
            return self._tools
        if not self._initialized:
            try:
                self._call("initialize", {
                    "protocolVersion": "2024-11-05",
                    "capabilities": {},
                    "clientInfo": {"name": "zesp-brain", "version": "1.0"},
                })
                self._initialized = True
            except Exception as e:
                log("MCP initialize: %s (продолжаю)", e)
        res = self._call("tools/list", {})
        tools = []
        for t in res.get("tools") or []:
            name = t.get("name") or ""
            if not name:
                continue
            tools.append({"type": "function", "function": {
                "name": name,
                "description": t.get("description") or name,
                "parameters": t.get("inputSchema") or {"type": "object", "properties": {}},
            }})
        self._tools = tools
        log("MCP: %d инструментов: %s", len(tools), ", ".join(t["function"]["name"] for t in tools))
        return tools

    def call(self, name, args):
        res = self._call("tools/call", {"name": name, "arguments": args or {}})
        parts = res.get("content") or []
        text = "\n".join(p.get("text", "") for p in parts if isinstance(p, dict) and p.get("type") == "text")
        if not text:
            text = json.dumps(res, ensure_ascii=False)
        # list_devices отдаёт ~20 КБ: в ответе модели это даёт 400 (Failed to process regex)
        if name == "list_devices":
            text = compact_devices(text)
        elif len(text) > 6000:
            text = text[:6000] + "…"
        return text

    def device_context(self):
        """Список устройств, чтобы модель не выдумывала obj (кэш device_ttl секунд)."""
        ttl = self.cfg["device_ttl"]
        now = time.time()
        if self._devices and ttl > 0 and now - self._devices_ts < ttl:
            return self._devices
        try:
            self._devices = self.call("list_devices", {})
            self._devices_ts = now
        except Exception as e:
            log("list_devices: %s", e)
        return self._devices


class Session:
    def __init__(self):
        self.lock = threading.Lock()
        self.messages = []
        self.created = time.time()
        self.used = time.time()


def keep_history(answer, limit=300):
    """Годится ли ответ для истории диалога.

    4B-модель склонна копировать собственный мусор: длинные перечни и списки
    в истории тянут следующие ответы в ту же сторону. Короткий ответ — норма.
    """
    a = (answer or "").strip()
    if not a or len(a) > limit or a.count("\n") > 1:
        return False
    if a.startswith(("1.", "2.", "-", "*", "•")) or "\n1." in a:
        return False
    return True


IMPERATIVE = ("включ", "выключ", "переключ", "открой", "закрой", "поставь", "убавь", "прибавь",
              "сделай", "запусти", "останови", "разреши", "запрети")


def is_imperative(text):
    """Просят действие, а не рассказ?"""
    low = (text or "").lower()
    return any(w in low for w in IMPERATIVE)


class Brain:
    def __init__(self, cfg):
        self.cfg = cfg
        self.mcp = Mcp(cfg)
        self.sessions = {}
        self._lock = threading.Lock()

    # ── сессии ───────────────────────────────────────────────────────────
    def new_session(self):
        sid = "ses_" + uuid.uuid4().hex
        with self._lock:
            self.sessions[sid] = Session()
        return sid

    def session(self, sid):
        with self._lock:
            s = self.sessions.get(sid)
            if s is None:
                s = self.sessions[sid] = Session()
            return s

    def drop_session(self, sid):
        with self._lock:
            self.sessions.pop(sid, None)

    # ── LLM ──────────────────────────────────────────────────────────────
    def model_name(self, requested=""):
        model = (self.cfg.get("llm_model") or "").strip()
        if model and model != "auto":
            return model
        gguf = (self.cfg.get("llama_model") or "").strip()
        if gguf:
            return os.path.splitext(os.path.basename(gguf))[0]
        return (requested or "").strip()

    def llm(self, messages, tools, model="", force_tool=False):
        url = self.cfg["llm_url"].rstrip("/") + "/chat/completions"
        body = {
            "model": self.model_name(model),
            "messages": messages,
            "temperature": self.cfg["temperature"],
            "max_tokens": self.cfg["max_tokens"],
            "stream": False,
        }
        if tools:
            body["tools"] = tools
            body["tool_choice"] = "required" if force_tool else "auto"
        # Inkling и др. принимают уровень рассуждений через chat_template_kwargs;
        # "none" — быстрее отвечает, токены reasoning всё равно короткие.
        effort = (self.cfg.get("reasoning_effort") or "").strip()
        if effort:
            body["chat_template_kwargs"] = {"reasoning_effort": effort}
        headers = {}
        if self.cfg.get("llm_api_key"):
            headers["Authorization"] = "Bearer " + self.cfg["llm_api_key"]
        # llama.cpp иногда отвечает 5xx на повторный запрос после tool_calls —
        # без ретрая колонка получала «Не получилось». Один повтор решает.
        attempt = 0
        while True:
            try:
                out = http_json(url, body, self.cfg["llm_timeout"], headers)
                break
            except urlerror.HTTPError as e:
                detail = ""
                try:
                    detail = e.read()[:300].decode("utf-8", "replace").replace("\n", " ")
                except Exception:
                    pass
                log("LLM HTTP %s: %s", e.code, detail)
                if attempt < 1 and e.code >= 500:
                    attempt += 1
                    log("LLM %s — повтор", e.code)
                    time.sleep(0.4)
                    continue
                raise RuntimeError("LLM: HTTP %s" % e.code)
            except Exception as e:
                if attempt < 1 and "timed out" in str(e).lower():
                    attempt += 1
                    log("LLM таймаут — повтор")
                    continue
                raise
        if out.get("error"):
            raise RuntimeError("LLM: %s" % err_text(out["error"]))
        choices = out.get("choices") or [{}]
        return choices[0].get("message") or {}

    # ── агентный цикл ────────────────────────────────────────────────────
    def run(self, system, text, history, model=""):
        tools = self.mcp.tools()
        prompt = (system or "").strip() or self.cfg["system_prompt"]
        # веб-ассистент сам подкладывает список устройств в system — второй раз не надо
        # список устройств в system не кладём: на 20 КБ llama.cpp отдаёт 400.
        # Модель получает его инструментом list_devices (кэш device_ttl).
        messages = [{"role": "system", "content": prompt}]
        messages += history
        messages.append({"role": "user", "content": text})

        steps = 0
        forced = False
        for _ in range(max(1, self.cfg["max_steps"])):
            msg = self.llm(messages, tools, model)
            calls = msg.get("tool_calls") or []
            # 4B-модель любит соврать «включил», не вызвав control. На императив
            # требуем вызов инструмента прямо (tool_choice=required).
            if not calls and not forced and steps == 0 and is_imperative(text):
                forced = True
                log("императив без tool_call — требую вызов")
                msg = self.llm(messages, tools, model, force_tool=True)
                calls = msg.get("tool_calls") or []
            if not calls:
                return (msg.get("content") or "").strip(), steps
            steps += 1
            messages.append({
                "role": "assistant",
                "content": msg.get("content") or "",
                "tool_calls": calls,
            })
            for c in calls:
                fn = c.get("function") or {}
                name = fn.get("name") or ""
                raw = fn.get("arguments") or "{}"
                try:
                    args = json.loads(raw) if isinstance(raw, str) else (raw or {})
                except Exception:
                    args = {}
                if self.cfg["log_tools"]:
                    log("tool %s %s", name, json.dumps(args, ensure_ascii=False)[:300])
                try:
                    result = self.mcp.call(name, args)
                except Exception as e:
                    result = "Ошибка инструмента: %s" % e
                if self.cfg["log_tools"]:
                    log("  -> %s", result.replace("\n", " ")[:300])
                messages.append({
                    "role": "tool",
                    "tool_call_id": c.get("id") or name,
                    "name": name,
                    "content": result,
                })
        # шаги кончились — просим короткий итог уже без инструментов
        messages.append({"role": "user", "content": "Сформулируй ответ пользователю одной короткой фразой по-русски."})
        msg = self.llm(messages, None, model)
        return (msg.get("content") or "").strip(), steps

    def ask(self, sid, system, text, model=""):
        s = self.session(sid)
        with s.lock:
            s.used = time.time()
            t0 = time.time()
            answer, steps = self.run(system, text, list(s.messages), model)
            if answer and steps > 0 and keep_history(answer):
                # в историю — только осмысленные ответы: мусорный текст
                # 4B-модель потом копирует в следующих ответах
                s.messages.append({"role": "user", "content": text})
                s.messages.append({"role": "assistant", "content": answer})
                keep = self.cfg["history"]
                if keep > 0 and len(s.messages) > keep:
                    s.messages = s.messages[-keep:]
            log("ask %s: %d шаг(ов), %.1f с, ответ %d симв.",
                sid[:12], steps, time.time() - t0, len(answer))
            return answer, steps


BRAIN = None  # заполняется в main()


class Handler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    server_version = "zesp-brain/1.0"

    # ── инфраструктура ───────────────────────────────────────────────────
    def log_message(self, fmt, *args):  # noqa: A003 — глушим стандартный лог
        pass

    def _cors(self):
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, Authorization")

    def _send(self, code, obj):
        data = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self._cors()
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def _body(self):
        try:
            length = int(self.headers.get("Content-Length") or 0)
        except ValueError:
            length = 0
        if length <= 0:
            return {}
        raw = self.rfile.read(length).decode("utf-8", "replace")
        if not raw.strip():
            return {}
        try:
            return json.loads(raw)
        except Exception:
            return {}

    def _path(self):
        return self.path.split("?", 1)[0].rstrip("/") or "/"

    def do_OPTIONS(self):  # noqa: N802
        self.send_response(200)
        self._cors()
        self.send_header("Content-Length", "0")
        self.end_headers()

    # ── GET ──────────────────────────────────────────────────────────────
    def do_GET(self):  # noqa: N802
        path = self._path()
        cfg = BRAIN.cfg
        if path == "/health":
            self._send(200, {
                "status": "ok",
                "service": "zesp-brain",
                "llm": cfg["llm_url"],
                "model": BRAIN.model_name(),
                "mcp": BRAIN.mcp.url,
                "tools": len(BRAIN.mcp._tools) if BRAIN.mcp._tools is not None else None,
                "sessions": len(BRAIN.sessions),
            })
            return
        if path == "/config/providers":
            model = BRAIN.model_name() or "local"
            self._send(200, {"providers": [{
                "id": "local",
                "name": "ZESP Brain (local)",
                "models": {model: {"name": model}},
            }]})
            return
        if path == "/v1/models":
            model = BRAIN.model_name() or "local"
            self._send(200, {"object": "list", "data": [{"id": model, "object": "model", "owned_by": "zesp-brain"}]})
            return
        if path.startswith("/session/"):
            sid = path.split("/")[2]
            s = BRAIN.sessions.get(sid)
            if not s:
                self._send(404, {"error": "нет такой сессии"})
                return
            self._send(200, {"id": sid, "messages": len(s.messages)})
            return
        self._send(404, {"error": "unknown path: " + path})

    # ── POST ─────────────────────────────────────────────────────────────
    def do_POST(self):  # noqa: N802
        path = self._path()
        body = self._body()
        try:
            if path == "/mcp":
                self._handle_mcp(body)
            elif path == "/session":
                self._send(200, {"id": BRAIN.new_session()})
            elif path.startswith("/session/"):
                parts = [p for p in path.split("/") if p]
                if len(parts) == 3 and parts[2] == "message":
                    self._handle_message(parts[1], body)
                else:
                    self._send(404, {"error": "unknown path: " + path})
            elif path in ("/v1/chat/completions", "/chat/completions"):
                self._handle_openai(body)
            elif path == "/reset":
                for sid in list(BRAIN.sessions):
                    BRAIN.drop_session(sid)
                self._send(200, {"ok": True})
            else:
                self._send(404, {"error": "unknown path: " + path})
        except Exception as e:
            log("ERROR %s: %s", path, e)
            self._send(200, {"error": str(e)})

    # ── DELETE ───────────────────────────────────────────────────────────
    def do_DELETE(self):  # noqa: N802
        path = self._path()
        if path.startswith("/session/"):
            BRAIN.drop_session(path.split("/")[2])
            self._send(200, {"ok": True})
            return
        self._send(404, {"error": "unknown path: " + path})

    # ── обработчики ──────────────────────────────────────────────────────
    def _handle_mcp(self, body):
        """Регистрация MCP по образцу opencode: {name, config:{type, url}}."""
        conf = body.get("config") or {}
        url = conf.get("url") or body.get("url") or ""
        BRAIN.mcp.set_url(url)
        tools = 0
        try:
            tools = len(BRAIN.mcp.tools())
        except Exception as e:
            log("MCP discovery: %s", e)
        self._send(200, {"ok": True, "name": body.get("name") or "zesp", "tools": tools})

    def _handle_message(self, sid, body):
        """Сообщение в формате opencode: {model, system, parts:[{type,text}]}."""
        model_obj = body.get("model") or {}
        model = ""
        if isinstance(model_obj, dict):
            model = model_obj.get("modelID") or ""
        text = ""
        for p in body.get("parts") or []:
            if isinstance(p, dict) and p.get("type") in (None, "text"):
                text += p.get("text") or ""
        text = (text or body.get("text") or "").strip()
        if not text:
            self._send(200, {"parts": [], "info": {"error": "пустой запрос"}})
            return
        try:
            answer, steps = BRAIN.ask(sid, body.get("system") or "", text, model)
            self._send(200, {
                "id": "msg_" + uuid.uuid4().hex,
                "sessionID": sid,
                "parts": [{"type": "text", "text": answer}],
                "info": {},
                "steps": steps,
            })
        except Exception as e:
            log("ask %s: %s", sid[:12], e)
            self._send(200, {
                "parts": [{"type": "text", "text": "Не получилось: %s" % e}],
                "info": {"error": str(e)},
            })

    def _handle_openai(self, body):
        """OpenAI-совместимый вход: ZESP умеет provider=openai (zc_askOpenAI)."""
        messages = body.get("messages") or []
        system = ""
        text = ""
        history = []
        for m in messages:
            role = m.get("role")
            content = m.get("content") or ""
            if role == "system":
                system += content + "\n"
            elif role == "user":
                if text:
                    history.append({"role": "user", "content": text})
                text = content
            elif role == "assistant" and content:
                history.append({"role": "assistant", "content": content})
        if not text:
            self._send(400, {"error": "пустой запрос"})
            return
        model = BRAIN.model_name(body.get("model") or "")
        t0 = time.time()
        answer, steps = BRAIN.run(system.strip(), text, history[-max(0, BRAIN.cfg["history"]):], model)
        self._send(200, {
            "id": "chatcmpl-" + uuid.uuid4().hex,
            "object": "chat.completion",
            "created": int(t0),
            "model": model,
            "choices": [{
                "index": 0,
                "message": {"role": "assistant", "content": answer},
                "finish_reason": "stop",
            }],
            "usage": {"prompt_tokens": 0, "completion_tokens": 0, "total_tokens": 0},
            "steps": steps,
        })


def health_ok(base_url):
    """GET /health -> {"status":"ok"} (llama.cpp)."""
    try:
        with urlrequest.urlopen(base_url.rstrip("/") + "/health", timeout=3) as r:
            return b'"ok"' in r.read()
    except Exception:
        return False


def _bundled_llama_bin():
    """llama-server рядом с brain_server.py: так его кладёт установщик сервисов."""
    names = ("llama-server.exe", "llama-server")
    root = os.path.join(HERE, "llama")
    for name in names:
        path = os.path.join(root, name)
        if os.path.isfile(path):
            return path
    for dirpath, _dirs, files in os.walk(root):
        for name in names:
            if name in files:
                return os.path.join(dirpath, name)
    return ""


def _bundled_llama_model():
    """Самый крупный .gguf из models/ рядом с brain_server.py (пакет brain.json)."""
    folder = os.path.join(HERE, "models")
    files = []
    for dirpath, _dirs, names in os.walk(folder):
        files.extend(os.path.join(dirpath, n) for n in names if n.lower().endswith(".gguf"))
    return max(files, key=os.path.getsize) if files else ""


def start_llama(cfg):
    """Поднимает свой llama-server (llm_mode=llama). Возвращает Popen или None.

    Так «мозг» не зависит от LM Studio и прочих приложений: достаточно
    llama-server.exe и .gguf-файла (пути в config.json).
    """
    if (cfg.get("llm_mode") or "http").lower() != "llama":
        return None
    port = int(cfg.get("llama_port") or 8091)
    base = "http://127.0.0.1:%d" % port
    if health_ok(base):
        log("llama: уже слушает %s", base)
        cfg["llm_url"] = base + "/v1"
        return None

    binp = cfg.get("llama_bin") or _bundled_llama_bin() or shutil.which("llama-server") or ""
    model = cfg.get("llama_model") or _bundled_llama_model()
    if not binp or not os.path.exists(binp):
        raise SystemExit("llm_mode=llama: не найден llama-server (llama_bin)")
    if not model or not os.path.exists(model):
        raise SystemExit("llm_mode=llama: не найден файл модели (llama_model)")

    args = [binp, "-m", model, "--host", "127.0.0.1", "--port", str(port),
            "-c", str(cfg.get("llama_ctx") or 8192), "-ngl", str(cfg.get("llama_ngl") or 0),
            "--jinja"]
    # Флаги под конкретную модель/карту (KV q8_0, -ub, -fa, --cache-ram) — из пакета.
    args.extend(shlex.split(cfg.get("llama_args") or ""))
    log("llama: запуск %s", " ".join(args))
    proc = subprocess.Popen(args, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                            creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
    for _ in range(180):
        time.sleep(1)
        if health_ok(base):
            log("llama: готов за %d с", _ + 1)
            cfg["llm_url"] = base + "/v1"
            return proc
        if proc.poll() is not None:
            raise SystemExit("llama-server упал (код %s) — проверьте модель/сборку" % proc.returncode)
    proc.terminate()
    raise SystemExit("llama-server не поднялся за 180 с")


def main():
    global BRAIN
    ap = argparse.ArgumentParser(description="ZESP brain: локальная LLM + MCP")
    ap.add_argument("--config", help="путь к config.json")
    ap.add_argument("--port", type=int, help="переопределить порт")
    ap.add_argument("--host", help="переопределить адрес прослушивания")
    ap.add_argument("--model", help="переопределить модель LLM")
    args = ap.parse_args()

    cfg = load_config(args.config)
    if args.port:
        cfg["port"] = args.port
    if args.host:
        cfg["host"] = args.host
    if args.model:
        cfg["llm_model"] = args.model

    llama_proc = start_llama(cfg)

    BRAIN = Brain(cfg)
    srv = ThreadingHTTPServer((cfg["host"], cfg["port"]), Handler)
    srv.daemon_threads = True

    log("zesp-brain на http://%s:%d", cfg["host"], cfg["port"])
    log("  LLM: %s (%s)", cfg["llm_url"], BRAIN.model_name() or "из запроса")
    log("  MCP: %s", cfg["mcp_url"])
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        log("остановлен")
    finally:
        srv.server_close()
        if llama_proc is not None:
            llama_proc.terminate()
            log("llama остановлен")


if __name__ == "__main__":
    main()
