"""Собирает services.json для announce.py из выбранных пакетов.

Использование: python gen_services.py gigaam vosk silero piper > services.json
"""
import json
import os
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
BASE = json.loads((HERE / "services.json").read_text(encoding="utf-8"))
# В кластере провайдеры различаются по id: две машины с шаблонным pc-master
# выглядят одной, и вторая молча исчезает. install.sh задаёт id хоста.
_identity = BASE.get("identity") or {}
BASE["identity"] = {
    "id": os.environ.get("ZESP_SERVICE_ID") or _identity.get("id") or "pc-master",
    "name": os.environ.get("ZESP_SERVICE_NAME") or _identity.get("name") or "ZESP voice",
}

VOICE_LABELS = {
    "aidar": {"label": "Айдар", "gender": "m", "lang": "ru"},
    "baya": {"label": "Бая", "gender": "f", "lang": "ru"},
    "kseniya": {"label": "Ксения", "gender": "f", "lang": "ru"},
    "xenia": {"label": "Ксения", "gender": "f", "lang": "ru"},
    "eugene": {"label": "Юджин", "gender": "m", "lang": "ru"},
}


def service(pkg):
    kind = pkg["kind"]
    if kind == "stream":
        # Внутренний стример: в манифест не публикуется, но виден приложению.
        port = int(pkg["port"])
        return {
            "id": pkg["id"],
            "kind": "stream",
            "healthUrl": "http://127.0.0.1:%d/health" % port,
            "target": "127.0.0.1:%d" % port,
        }
    if kind == "vad":
        port = int(pkg["port"])
        return {
            "id": pkg["id"],
            "kind": "vad",
            "adapter": "tcp",
            "healthMode": "tcp",
            "healthUrl": "tcp:127.0.0.1:%d" % port,
            "target": "127.0.0.1:%d" % port,
            "listen": {"host": "0.0.0.0", "port": int(pkg["publicPort"])},
            "priority": 10,
        }
    svc = {
        "id": pkg["id"],
        "kind": kind,
        "adapter": "openai",
        "healthUrl": "http://127.0.0.1:%d/health" % int(pkg["port"]),
        "target": "127.0.0.1:%d" % int(pkg["port"]),
        "listen": {"host": "0.0.0.0", "port": int(pkg["publicPort"])},
        "path": {"tts": "/v1/audio/speech",
                 "asr": "/v1/audio/transcriptions",
                 "llm": "/v1/chat/completions"}.get(kind, "/"),
        "priority": 10,
    }
    if kind in ("tts", "asr"):
        svc["httpMode"] = kind
    if kind == "tts":
        svc["sampleRate"] = 24000
        if pkg["id"] == "silero":
            svc["voiceLabels"] = VOICE_LABELS
    # Пакет может переопределить поля манифеста (свой sampleRate, подписи голосов и т. п.).
    svc.update(pkg.get("service") or {})
    return svc


def main():
    argv = sys.argv[1:]
    out = None
    if "--out" in argv:
        pos = argv.index("--out")
        if pos + 1 >= len(argv):
            raise SystemExit("--out требует путь")
        out = argv[pos + 1]
        argv = argv[:pos] + argv[pos + 2:]
    ids = argv
    if not ids:
        raise SystemExit("укажите id пакетов: gigaam vosk silero")
    services = []
    for sid in ids:
        path = HERE / "packages" / (sid + ".json")
        if not path.is_file():
            raise SystemExit("нет пакета " + sid)
        pkg = json.loads(path.read_text(encoding="utf-8"))
        # Потоковый ASR — внутренний сервис: в приложении виден, в манифест
        # и кластер не публикуется (WS идёт через порт batch-ASR).
        if pkg.get("kind") not in ("tts", "asr", "vad", "stream"):
            continue
        services.append(service(pkg))
    BASE["services"] = services
    text = json.dumps(BASE, ensure_ascii=False, indent=2) + "\n"
    if out:
        Path(out).write_text(text, encoding="utf-8")
    else:
        sys.stdout.write(text)


if __name__ == "__main__":
    main()
