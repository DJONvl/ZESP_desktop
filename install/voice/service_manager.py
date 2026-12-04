"""Управление голосовыми сервисами ZESP: старт/стоп процессов и статус.

Без GUI и без tkinter: приложение вызывает эти методы, а тесты — напрямую.
Каталог установки знает только `services.json` (маршруты и healthUrl) и
`packages/*.json` (server, port, env); процессы — обычные python из venv.
"""
import json
import os
import re
import subprocess
import sys
import time
import socket
import urllib.error
import urllib.request

CREATE_NO_WINDOW = 0x08000000 if os.name == "nt" else 0

ANNOUNCE_PORT = 8099


class ServiceError(Exception):
    """Понятная пользователю ошибка управления сервисом."""


def default_packages_dir():
    return os.path.join(getattr(sys, "_MEIPASS", os.path.dirname(os.path.abspath(__file__))),
                        "packages")


def _read_json(path):
    with open(path, encoding="utf-8-sig") as handle:
        return json.load(handle)


def _port_of(target):
    """'127.0.0.1:5017' -> 5017"""
    match = re.search(r":(\d+)$", str(target or ""))
    return int(match.group(1)) if match else 0


def _health_ok(url, timeout=0.8):
    if not url:
        return False
    if url.startswith("tcp:"):
        try:
            host, port = url[4:].rsplit(":", 1)
            with socket.create_connection((host, int(port)), timeout=timeout):
                return True
        except (OSError, ValueError):
            return False
    try:
        with urllib.request.urlopen(url, timeout=timeout) as resp:
            return 200 <= resp.status < 300
    except (urllib.error.URLError, OSError, ValueError):
        return False


def pids_on_port(port):
    """PID процессов, слушающих порт (Windows: netstat -ano)."""
    if not port:
        return []
    pids = set()
    if os.name == "nt":
        try:
            out = subprocess.run(["netstat", "-ano", "-p", "tcp"], capture_output=True,
                                 text=True, errors="replace", timeout=10,
                                 creationflags=CREATE_NO_WINDOW).stdout
        except (OSError, subprocess.SubprocessError):
            return []
        for line in out.splitlines():
            parts = line.split()
            if len(parts) < 5 or parts[0].upper() != "TCP":
                continue
            local = parts[1]
            if local.rsplit(":", 1)[-1] == str(port) and parts[3].upper() == "LISTENING":
                try:
                    pids.add(int(parts[4]))
                except ValueError:
                    pass
        return sorted(pids)
    try:  # Linux/macOS: ss или lsof
        out = subprocess.run(["ss", "-ltnp", "sport = :%d" % port], capture_output=True,
                             text=True, errors="replace", timeout=10).stdout
        for match in re.finditer(r"pid=(\d+)", out):
            pids.add(int(match.group(1)))
    except (OSError, subprocess.SubprocessError):
        pass
    return sorted(pids)


def process_cmdline(pid):
    """Командная строка процесса (нужна, чтобы не убить чужой процесс на порту)."""
    if os.name == "nt":
        script = ("(Get-CimInstance Win32_Process -Filter \"ProcessId=%d\").CommandLine" % pid)
        try:
            done = subprocess.run(["powershell.exe", "-NoProfile", "-Command", script],
                                  capture_output=True, text=True, errors="replace",
                                  timeout=15, creationflags=CREATE_NO_WINDOW)
            return (done.stdout or "").strip()
        except (OSError, subprocess.SubprocessError):
            return ""
    try:
        with open("/proc/%d/cmdline" % pid, "rb") as handle:
            return handle.read().replace(b"\0", b" ").decode("utf-8", "replace")
    except OSError:
        return ""


def process_cmdlines(pids):
    """Командные строки сразу для нескольких PID одним вызовом (Windows)."""
    pids = [int(p) for p in pids if p]
    if not pids:
        return {}
    if os.name != "nt":
        return {p: process_cmdline(p) for p in pids}
    script = ("Get-CimInstance Win32_Process | Where-Object { $_.ProcessId -in @(%s) } | "
              "ForEach-Object { \"$($_.ProcessId)`t$($_.CommandLine)\" }"
              % ",".join(str(p) for p in pids))
    try:
        done = subprocess.run(["powershell.exe", "-NoProfile", "-Command", script],
                              capture_output=True, text=True, errors="replace",
                              timeout=20, creationflags=CREATE_NO_WINDOW)
    except (OSError, subprocess.SubprocessError):
        return {}
    result = {}
    for line in (done.stdout or "").splitlines():
        if "\t" not in line:
            continue
        raw_pid, cmd = line.split("\t", 1)
        try:
            result[int(raw_pid.strip())] = cmd.strip()
        except ValueError:
            continue
    return result


class ServiceManager:
    def __init__(self, base_dir, packages_dir=None):
        self.dir = os.path.abspath(base_dir)
        self.packages_dir = packages_dir or default_packages_dir()
        self.procs = {}          # id -> subprocess.Popen
        self.announce_proc = None
        self._packages = {}
        self._owner_cache = {}   # pid -> bool, сбрасывается при старте/стопе

    # ── данные ─────────────────────────────────────────────────────────────
    def services(self):
        """Сервисы из services.json каталога (пустой список, если не установлено)."""
        path = os.path.join(self.dir, "services.json")
        if not os.path.isfile(path):
            return []
        try:
            data = _read_json(path)
        except (OSError, ValueError):
            return []
        result = []
        for svc in data.get("services") or []:
            if not svc.get("id"):
                continue
            result.append({
                "id": svc["id"],
                "kind": svc.get("kind", ""),
                "target": svc.get("target", ""),
                "port": _port_of(svc.get("target")),
                "public_port": (svc.get("listen") or {}).get("port", 0),
                "health": svc.get("healthUrl", ""),
            })
        return result

    def package(self, sid):
        if sid in self._packages:
            return self._packages[sid]
        path = os.path.join(self.packages_dir, sid + ".json")
        if not os.path.isfile(path):
            raise ServiceError("Нет рецепта движка: %s" % path)
        try:
            pkg = _read_json(path)
        except (OSError, ValueError) as exc:
            raise ServiceError("Не читается рецепт %s: %s" % (sid, exc))
        self._packages[sid] = pkg
        return pkg

    def python_for(self, pkg):
        """python из venv пакета (venv311 для T-one); fallback — системный."""
        venv = "venv311" if str((pkg.get("install") or {}).get("python", "")) == "3.11" else "venv"
        exe = os.path.join(self.dir, venv, "Scripts", "python.exe")
        if os.path.isfile(exe):
            return exe
        exe = os.path.join(self.dir, venv, "bin", "python")
        if os.path.isfile(exe):
            return exe
        return sys.executable

    def build_env(self, pkg):
        env = os.environ.copy()
        env["PORT"] = str(pkg.get("port", ""))
        for key, value in (pkg.get("env") or {}).items():
            env[str(key)] = str(value)
        for item in ((pkg.get("install") or {}).get("download") or []):
            name = item.get("env")
            if not name:
                continue
            rel = item.get("envValue") or item.get("file") or ""
            env[str(name)] = os.path.join(self.dir, rel) if rel else ""
        return env

    def log_paths(self, sid):
        logs = os.path.join(self.dir, "logs")
        os.makedirs(logs, exist_ok=True)
        return os.path.join(logs, sid + ".out"), os.path.join(logs, sid + ".err")

    # ── состояние ──────────────────────────────────────────────────────────
    def status(self, sid, timeout=0.8):
        """running | starting | stopped | busy | unknown"""
        proc = self.procs.get(sid)
        if proc is not None and proc.poll() is not None:
            self.procs.pop(sid, None)
            proc = None
        svc = next((s for s in self.services() if s["id"] == sid), None)
        if svc and _health_ok(svc["health"], timeout):
            return "running"
        if proc is not None:
            return "starting"
        if svc and pids_on_port(svc["port"]):
            return "busy"
        return "stopped"

    def pid(self, sid):
        proc = self.procs.get(sid)
        if proc is not None and proc.poll() is None:
            return proc.pid
        svc = next((s for s in self.services() if s["id"] == sid), None)
        pids = pids_on_port(svc["port"]) if svc else []
        return pids[0] if pids else None

    def is_our_process(self, pid):
        if any(p.pid == pid and p.poll() is None for p in self.procs.values()):
            return True
        if self.announce_proc is not None and pid == self.announce_proc.pid:
            return True
        if pid in self._owner_cache:
            return self._owner_cache[pid]
        self.warm_owners([pid])
        return self._owner_cache.get(pid, False)

    def warm_owners(self, pids):
        """Заполнить кэш владельцев одним вызовом PowerShell (опрос раз в 2–3 с)."""
        missing = [p for p in pids if p and p not in self._owner_cache]
        if not missing:
            return
        cmds = process_cmdlines(missing)
        for pid in missing:
            cmd = (cmds.get(pid) or "").lower()
            owned = False
            if cmd:
                for venv in ("venv", "venv311"):
                    if os.path.join(self.dir, venv).lower() in cmd:
                        owned = True
                        break
            self._owner_cache[pid] = owned

    def _kill_port(self, port, sid):
        """Освободить порт, но только от процесса этого каталога."""
        for pid in pids_on_port(port):
            if not self.is_our_process(pid):
                raise ServiceError(
                    "Порт %d занят чужим процессом (PID %d). Остановите его вручную." % (port, pid))
            self._terminate(pid)

    def _terminate(self, pid, wait=5.0):
        self._owner_cache.pop(pid, None)
        if os.name == "nt":
            subprocess.run(["taskkill", "/F", "/T", "/PID", str(pid)],
                           capture_output=True, creationflags=CREATE_NO_WINDOW)
            return
        try:
            os.kill(pid, 15)
        except OSError:
            return
        deadline = time.time() + wait
        while time.time() < deadline:
            if not os.path.exists("/proc/%d" % pid):
                return
            time.sleep(0.2)

    # ── сервисы ────────────────────────────────────────────────────────────
    def start(self, sid):
        pkg = self.package(sid)
        if self.status(sid) == "running":
            return False
        port = pkg.get("port") or 0
        if port and pids_on_port(port):
            self._kill_port(port, sid)
        server = pkg.get("server")
        if not server:
            raise ServiceError("В рецепте %s нет поля server" % sid)
        out_path, err_path = self.log_paths(sid)
        out = open(out_path, "ab", buffering=0)
        err = open(err_path, "ab", buffering=0)
        try:
            proc = subprocess.Popen(
                [self.python_for(pkg), server],
                cwd=self.dir, env=self.build_env(pkg),
                stdout=out, stderr=err, stdin=subprocess.DEVNULL,
                creationflags=CREATE_NO_WINDOW,
            )
        except OSError as exc:
            raise ServiceError("Не удалось запустить %s: %s" % (sid, exc))
        finally:
            out.close()
            err.close()
        self.procs[sid] = proc
        self._owner_cache.clear()
        return True

    def stop(self, sid):
        proc = self.procs.pop(sid, None)
        if proc is not None and proc.poll() is None:
            proc.terminate()
            try:
                proc.wait(timeout=5)
            except subprocess.TimeoutExpired:
                proc.kill()
        svc = next((s for s in self.services() if s["id"] == sid), None)
        for pid in pids_on_port(svc["port"]) if svc else []:
            if self.is_our_process(pid):
                self._terminate(pid)
            else:
                raise ServiceError(
                    "Порт %d занят чужим процессом (PID %d)." % (svc["port"], pid))
        self._owner_cache.clear()
        return True

    def restart(self, sid):
        self.stop(sid)
        time.sleep(0.3)
        return self.start(sid)

    def start_all(self):
        started = []
        for svc in self.services():
            try:
                if self.start(svc["id"]):
                    started.append(svc["id"])
            except ServiceError:
                continue
        self.start_announce()
        return started

    def stop_all(self):
        errors = []
        for svc in self.services():
            try:
                self.stop(svc["id"])
            except ServiceError as exc:
                errors.append(str(exc))
        try:
            self.stop_announce()
        except ServiceError as exc:
            errors.append(str(exc))
        return errors

    def shutdown(self):
        """Остановить всё, что запущено этим приложением (без чужих процессов)."""
        for sid in list(self.procs):
            try:
                self.stop(sid)
            except ServiceError:
                pass
        try:
            self.stop_announce()
        except ServiceError:
            pass

    # ── анонсер ────────────────────────────────────────────────────────────
    def announce_status(self):
        if _health_ok("http://127.0.0.1:%d/manifest.json" % ANNOUNCE_PORT):
            return "running"
        if pids_on_port(ANNOUNCE_PORT):
            return "busy"
        return "stopped"

    def start_announce(self):
        if self.announce_status() == "running":
            pids = pids_on_port(ANNOUNCE_PORT)
            if pids and not self.is_our_process(pids[0]):
                raise ServiceError(
                    "Анонсер уже работает из другого каталога (PID %d, порт %d). "
                    "Остановите его вручную." % (pids[0], ANNOUNCE_PORT))
            return False
        if pids_on_port(ANNOUNCE_PORT):
            for pid in pids_on_port(ANNOUNCE_PORT):
                if not self.is_our_process(pid):
                    raise ServiceError("Порт %d занят чужим процессом (PID %d)."
                                       % (ANNOUNCE_PORT, pid))
                self._terminate(pid)
        python = os.path.join(self.dir, "venv", "Scripts", "python.exe")
        if not os.path.isfile(python):
            python = os.path.join(self.dir, "venv", "bin", "python")
        if not os.path.isfile(python):
            python = sys.executable
        logs = os.path.join(self.dir, "logs")
        os.makedirs(logs, exist_ok=True)
        out = open(os.path.join(logs, "announce.out"), "ab", buffering=0)
        err = open(os.path.join(logs, "announce.err"), "ab", buffering=0)
        try:
            self.announce_proc = subprocess.Popen(
                [python, "announce.py", "--config", "services.json",
                 "--log", os.path.join("logs", "announce.log")],
                cwd=self.dir, stdout=out, stderr=err, stdin=subprocess.DEVNULL,
                creationflags=CREATE_NO_WINDOW,
            )
        except OSError as exc:
            raise ServiceError("Не удалось запустить анонсер: %s" % exc)
        finally:
            out.close()
            err.close()
        return True

    def stop_announce(self):
        proc = self.announce_proc
        self.announce_proc = None
        if proc is not None and proc.poll() is None:
            proc.terminate()
            try:
                proc.wait(timeout=5)
            except subprocess.TimeoutExpired:
                proc.kill()
        for pid in pids_on_port(ANNOUNCE_PORT):
            if self.is_our_process(pid):
                self._terminate(pid)
            else:
                raise ServiceError(
                    "Анонсер на порту %d принадлежит другому каталогу (PID %d). "
                    "Остановите его вручную." % (ANNOUNCE_PORT, pid))
        return True
