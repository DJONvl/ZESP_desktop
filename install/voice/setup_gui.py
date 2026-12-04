"""ZESP Voice — установка и управление голосовыми сервисами (Windows).

Запуск из репозитория:  pythonw setup_gui.py
Сборка одного exe:      .\\build_setup.ps1  ->  dist\\ZESP-Voice-Setup.exe

Две вкладки:
  * «Сервисы»  — статус, старт/стоп/перезапуск каждого движка и анонсера;
  * «Установка» — каталог, галочки движков, журнал установки.

Закрытие окна прячет приложение в трей (там же меню «Открыть / Выход»).
Автозапуск при входе в систему поднимает приложение в трее и стартует сервисы.
"""
import json
import os
import queue
import re
import subprocess
import sys
import threading
import tkinter as tk
import webbrowser
from concurrent.futures import ThreadPoolExecutor
from tkinter import filedialog, messagebox, scrolledtext, ttk

from service_manager import ServiceError, ServiceManager

try:
    import pystray
    from PIL import Image, ImageDraw
    HAVE_TRAY = True
except ImportError:  # запуск из исходников без pystray — работаем без трея
    pystray = None
    HAVE_TRAY = False

APP_TITLE = "ZESP Voice"
DEFAULT_IDS = ("gigaam", "vosk", "silero", "piper", "silero-vad", "brain")
KIND_TITLE = {"tts": "TTS", "asr": "ASR", "vad": "VAD", "stream": "STREAM", "llm": "LLM"}
KIND_ORDER = {"tts": 0, "asr": 1, "vad": 2, "stream": 3, "llm": 4}
MANIFEST_URL = "http://127.0.0.1:8099/manifest.json"
PROGRESS_RE = re.compile(r"^\s+(\d+)\s+из\s+(\d+)\s+МБ\s*$")
CREATE_NO_WINDOW = 0x08000000 if os.name == "nt" else 0
SKIP_COMPARE = {"setup_gui.py"}
ANNOUNCE_ID = "__announce__"
STATE_TEXT = {
    "running": "работает",
    "starting": "запускается",
    "stopped": "остановлен",
    "busy": "порт занят",
    "foreign": "другой каталог",
    "unknown": "?",
}
AUTOSTART_NAME = "ZESP Voice.lnk"
OLD_AUTOSTART_NAME = "ZESP voice.lnk"


def resource_dir():
    """Каталог с рецептами: рядом со скриптом или распакованные ресурсы exe."""
    return getattr(sys, "_MEIPASS", os.path.dirname(os.path.abspath(__file__)))


HERE = resource_dir()


def default_dir():
    base = os.environ.get("LOCALAPPDATA") or os.path.expanduser("~")
    return os.path.join(base, "ZESP", "voice")


def settings_path():
    base = os.environ.get("LOCALAPPDATA") or os.path.expanduser("~")
    return os.path.join(base, "ZESP", "voice-app.json")


def startup_dir():
    return os.path.join(os.environ.get("APPDATA", ""),
                        r"Microsoft\Windows\Start Menu\Programs\Startup")


def load_settings():
    try:
        with open(settings_path(), encoding="utf-8-sig") as handle:
            data = json.load(handle)
        return data if isinstance(data, dict) else {}
    except (OSError, ValueError):
        return {}


def save_settings(data):
    path = settings_path()
    try:
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path, "w", encoding="utf-8") as handle:
            json.dump(data, handle, ensure_ascii=False, indent=1)
    except OSError:
        pass


def load_packages():
    """Рецепты движков для текущей ОС, сгруппированные TTS → ASR → VAD."""
    folder = os.path.join(HERE, "packages")
    items = []
    if not os.path.isdir(folder):
        return items
    for name in sorted(os.listdir(folder)):
        if not name.endswith(".json"):
            continue
        try:
            with open(os.path.join(folder, name), encoding="utf-8-sig") as handle:
                pkg = json.load(handle)
        except (OSError, ValueError):
            continue
        platforms = pkg.get("platforms") or []
        if platforms and "windows" not in platforms:
            continue
        items.append(pkg)
    items.sort(key=lambda p: (KIND_ORDER.get(p.get("kind"), 9), p.get("title", p.get("id", ""))))
    return items


def distribution_files():
    """Файлы, которые install.ps1 копирует в каталог установки."""
    names = []
    for name in os.listdir(HERE):
        if name in SKIP_COMPARE:
            continue
        if name.endswith(".py") or name.lower() == "opus.dll":
            names.append(name)
    return names


def different_files(target):
    """Какие файлы в каталоге отличаются от дистрибутива (локальные правки)."""
    diffs = []
    for name in distribution_files():
        src = os.path.join(HERE, name)
        dst = os.path.join(target, name)
        if not os.path.isfile(dst):
            continue
        try:
            if os.path.getsize(src) != os.path.getsize(dst):
                diffs.append(name)
                continue
            with open(src, "rb") as a, open(dst, "rb") as b:
                if a.read() != b.read():
                    diffs.append(name)
        except OSError:
            pass
    return diffs


def find_python():
    """Python 3.10+ для создания venv (в exe sys.executable — сам exe)."""
    if not getattr(sys, "frozen", False) and sys.version_info >= (3, 10):
        if "pythonw" not in os.path.basename(sys.executable).lower():
            return sys.executable
    probe = "import sys;print('%d.%d' % sys.version_info[:2]);print(sys.executable)"
    for base in (["py", "-3"], ["python"]):
        try:
            done = subprocess.run(base + ["-c", probe], capture_output=True, text=True,
                                  timeout=20, creationflags=CREATE_NO_WINDOW)
        except (OSError, subprocess.SubprocessError):
            continue
        lines = [line.strip() for line in done.stdout.splitlines() if line.strip()]
        if done.returncode != 0 or len(lines) < 2:
            continue
        try:
            version = tuple(int(part) for part in lines[0].split("."))
        except ValueError:
            continue
        if version >= (3, 10) and os.path.isfile(lines[-1]):
            return lines[-1]
    roots = [os.path.join(os.environ.get("LOCALAPPDATA", ""), "Programs", "Python"),
             r"C:\Program Files", r"C:\Program Files (x86)", "C:\\"]
    for root in roots:
        if not root or not os.path.isdir(root):
            continue
        try:
            entries = sorted(os.listdir(root), reverse=True)
        except OSError:
            continue
        for name in entries:
            if not name.lower().startswith("python3"):
                continue
            exe = os.path.join(root, name, "python.exe")
            if not os.path.isfile(exe):
                continue
            try:
                done = subprocess.run([exe, "-c", probe], capture_output=True, text=True,
                                      timeout=20, creationflags=CREATE_NO_WINDOW)
                lines = [line.strip() for line in done.stdout.splitlines() if line.strip()]
                if done.returncode == 0 and lines and tuple(int(p) for p in lines[0].split(".")) >= (3, 10):
                    return exe
            except (OSError, subprocess.SubprocessError, ValueError):
                continue
    return ""


def decode_line(raw):
    for codec in ("utf-8", "cp866"):
        try:
            return raw.decode(codec)
        except UnicodeDecodeError:
            continue
    return raw.decode("utf-8", "replace")


def app_launch_command():
    """Чем запускать это приложение из автозагрузки."""
    if getattr(sys, "frozen", False):
        return sys.executable, "--tray"
    pythonw = os.path.join(os.path.dirname(sys.executable), "pythonw.exe")
    if not os.path.isfile(pythonw):
        pythonw = sys.executable
    return pythonw, '"%s" --tray' % os.path.abspath(__file__)


def ps_literal(value):
    """Строка-литерал PowerShell (одиночные кавычки, экранированные двойные)."""
    return "'" + str(value or "").replace("'", "''") + "'"


def make_shortcut(lnk, target, arguments, workdir):
    script = "; ".join([
        "$s=(New-Object -ComObject WScript.Shell).CreateShortcut(" + ps_literal(lnk) + ")",
        "$s.TargetPath=" + ps_literal(target),
        "$s.Arguments=" + ps_literal(arguments),
        "$s.WorkingDirectory=" + ps_literal(workdir),
        "$s.Save()",
    ])
    return subprocess.run(["powershell.exe", "-NoProfile", "-Command", script],
                          capture_output=True, creationflags=CREATE_NO_WINDOW).returncode == 0


def tray_image():
    """Иконка в трее: тёмный круг с белой «Z»."""
    img = Image.new("RGBA", (64, 64), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    draw.ellipse((2, 2, 61, 61), fill=(26, 36, 74, 255), outline=(90, 130, 220, 255), width=3)
    draw.line((20, 20, 44, 20), fill=(255, 255, 255, 255), width=6)
    draw.line((44, 20, 20, 44), fill=(255, 255, 255, 255), width=6)
    draw.line((20, 44, 44, 44), fill=(255, 255, 255, 255), width=6)
    return img


class App(tk.Tk):
    def __init__(self, start_hidden=False):
        super().__init__()
        self.title(APP_TITLE)
        self.geometry("880x700")
        self.minsize(720, 560)

        self.packages = load_packages()
        self.vars = {}
        self.row_status = {}
        self.row_buttons = {}
        self.proc = None
        self.events = queue.Queue()      # вывод install.ps1
        self.ui_queue = queue.Queue()    # события трея и фоновых задач
        self.running = False
        self.queue = []
        self.queue_total = 0
        self.step = 0
        self.done_ids = []
        self.skip_ids = []
        self.current_id = None
        self.stopped_ids = []
        self.target = ""
        self.python = ""
        self.closing = False
        self._refreshing = False
        self.tray = None
        self.manager = None

        settings = load_settings()
        initial_dir = settings.get("dir") or default_dir()
        for arg in sys.argv[1:]:
            if arg.startswith("--dir="):
                initial_dir = arg.split("=", 1)[1]

        self._build(initial_dir)
        self.protocol("WM_DELETE_WINDOW", self.hide_to_tray)
        self.after(120, self.poll_events)
        self.after(300, self._init_tray)
        self.after(500, self.refresh_services)
        if start_hidden:
            self.withdraw()
            self.after(800, self.start_all_services)

    # ── интерфейс ──────────────────────────────────────────────────────────
    def _build(self, initial_dir):
        style = ttk.Style(self)
        try:
            style.theme_use("vista")
        except tk.TclError:
            pass
        style.configure("Hint.TLabel", foreground="#555")
        style.configure("Status.TLabel", font=("Segoe UI", 10, "bold"))

        outer = ttk.Frame(self, padding=12)
        outer.pack(fill="both", expand=True)
        outer.rowconfigure(0, weight=1)
        outer.columnconfigure(0, weight=1)

        self.notebook = ttk.Notebook(outer)
        self.notebook.grid(row=0, column=0, sticky="nsew")
        self.services_tab = ttk.Frame(self.notebook, padding=10)
        self.install_tab = ttk.Frame(self.notebook, padding=10)
        self.notebook.add(self.services_tab, text="Сервисы")
        self.notebook.add(self.install_tab, text="Установка")

        self.dir_var = tk.StringVar(value=initial_dir)
        self._build_services_tab()
        self._build_install_tab()
        self._sync_manager()

    def _build_services_tab(self):
        tab = self.services_tab
        tab.columnconfigure(0, weight=1)
        tab.rowconfigure(3, weight=1)

        ttk.Label(tab, text="Голосовые сервисы", font=("Segoe UI", 14, "bold")).grid(
            row=0, column=0, sticky="w")
        ttk.Label(tab, style="Hint.TLabel",
                  text="Старт и стоп — по каждому движку отдельно. Анонсер публикует "
                       "манифест на :8099 и проксирует порты 60xx.").grid(
            row=1, column=0, sticky="w", pady=(2, 8))

        folder = ttk.Frame(tab)
        folder.grid(row=2, column=0, sticky="ew", pady=(0, 8))
        folder.columnconfigure(1, weight=1)
        ttk.Label(folder, text="Каталог:").grid(row=0, column=0, sticky="w")
        self.services_dir_entry = ttk.Entry(folder, textvariable=self.dir_var)
        self.services_dir_entry.grid(row=0, column=1, sticky="ew", padx=(6, 6))
        self.services_dir_entry.bind("<Return>", lambda _e: self.on_dir_change())
        self.services_dir_entry.bind("<FocusOut>", lambda _e: self.on_dir_change())
        ttk.Button(folder, text="Обзор…", command=self.browse).grid(row=0, column=2)

        tree_box = ttk.Frame(tab)
        tree_box.grid(row=3, column=0, sticky="nsew")
        tree_box.rowconfigure(0, weight=1)
        tree_box.columnconfigure(0, weight=1)
        columns = ("kind", "port", "lan", "state", "pid")
        self.tree = ttk.Treeview(tree_box, columns=columns, show="tree headings", height=10)
        self.tree.heading("#0", text="Сервис")
        self.tree.heading("kind", text="Тип")
        self.tree.heading("port", text="Порт")
        self.tree.heading("lan", text="LAN")
        self.tree.heading("state", text="Состояние")
        self.tree.heading("pid", text="PID")
        self.tree.column("#0", width=240)
        for name, width in (("kind", 70), ("port", 80), ("lan", 80), ("state", 130), ("pid", 80)):
            self.tree.column(name, width=width, anchor="w")
        self.tree.tag_configure("running", foreground="#0a6b0a")
        self.tree.tag_configure("stopped", foreground="#777")
        self.tree.tag_configure("busy", foreground="#b35c00")
        self.tree.tag_configure("starting", foreground="#1a4f9c")
        scroll = ttk.Scrollbar(tree_box, orient="vertical", command=self.tree.yview)
        self.tree.configure(yscrollcommand=scroll.set)
        self.tree.grid(row=0, column=0, sticky="nsew")
        scroll.grid(row=0, column=1, sticky="ns")
        self.tree.bind("<Double-1>", lambda _e: self.toggle_selected())

        buttons = ttk.Frame(tab)
        buttons.grid(row=4, column=0, sticky="ew", pady=(10, 0))
        buttons.columnconfigure(6, weight=1)
        self.start_btn = ttk.Button(buttons, text="Старт", command=lambda: self.service_action("start"))
        self.start_btn.grid(row=0, column=0)
        self.stop_btn = ttk.Button(buttons, text="Стоп", command=lambda: self.service_action("stop"))
        self.stop_btn.grid(row=0, column=1, padx=(6, 0))
        self.restart_btn = ttk.Button(buttons, text="Перезапуск",
                                      command=lambda: self.service_action("restart"))
        self.restart_btn.grid(row=0, column=2, padx=(6, 0))
        ttk.Button(buttons, text="Обновить", command=self.refresh_services).grid(
            row=0, column=3, padx=(6, 0))
        ttk.Button(buttons, text="Логи", command=self.open_logs).grid(row=0, column=4, padx=(6, 0))

        self.autostart_var = tk.BooleanVar(value=self.autostart_enabled())
        ttk.Checkbutton(buttons, text="Запускать при входе в систему",
                        variable=self.autostart_var,
                        command=self.toggle_autostart).grid(row=0, column=7, sticky="e")

        self.services_status = ttk.Label(tab, style="Status.TLabel", text="Проверяю…")
        self.services_status.grid(row=5, column=0, sticky="w", pady=(8, 0))

    def _build_install_tab(self):
        tab = self.install_tab
        tab.columnconfigure(0, weight=1)
        tab.rowconfigure(3, weight=2)
        tab.rowconfigure(7, weight=3)

        ttk.Label(tab, text="Установка движков", font=("Segoe UI", 14, "bold")).grid(
            row=0, column=0, sticky="w")
        ttk.Label(tab, style="Hint.TLabel",
                  text="Пароль кластера не нужен: сервисы публикуются без подписи.").grid(
            row=1, column=0, sticky="w", pady=(2, 8))

        box = ttk.LabelFrame(tab, text="Куда установить", padding=8)
        box.grid(row=2, column=0, sticky="ew")
        box.columnconfigure(0, weight=1)
        ttk.Entry(box, textvariable=self.dir_var).grid(row=0, column=0, sticky="ew")
        self.browse_btn = ttk.Button(box, text="Обзор…", command=self.browse)
        self.browse_btn.grid(row=0, column=1, padx=(8, 0))
        ttk.Label(box, style="Hint.TLabel",
                  text="Если каталог существует, venv и модели используются повторно.").grid(
            row=1, column=0, columnspan=2, sticky="w", pady=(6, 0))

        eng = ttk.LabelFrame(tab, text="Движки", padding=8)
        eng.grid(row=3, column=0, sticky="nsew", pady=(10, 0))
        eng.columnconfigure(0, weight=1)
        if not self.packages:
            ttk.Label(eng, foreground="#a00", text="Не найдены рецепты движков (packages/*.json).").grid(
                row=0, column=0, sticky="w")
        for row, pkg in enumerate(self.packages):
            pid = pkg["id"]
            var = tk.BooleanVar(value=pid in DEFAULT_IDS)
            self.vars[pid] = var
            kind = KIND_TITLE.get(pkg.get("kind"), str(pkg.get("kind", "")).upper())
            text = "%s  %s" % (kind.ljust(4), pkg.get("title", pid))
            if pkg.get("note"):
                text += "  —  " + str(pkg["note"])
            ttk.Checkbutton(eng, text=text, variable=var).grid(row=row, column=0, sticky="w", pady=1)
            label = ttk.Label(eng, style="Hint.TLabel", text="—", width=16, anchor="e")
            label.grid(row=row, column=1, sticky="e", padx=(8, 6))
            button = ttk.Button(eng, text="Установить", width=11,
                                command=lambda i=pid: self.start_single(i))
            button.grid(row=row, column=2, sticky="e")
            self.row_status[pid] = label
            self.row_buttons[pid] = button

        buttons = ttk.Frame(tab)
        buttons.grid(row=4, column=0, sticky="ew", pady=(10, 4))
        buttons.columnconfigure(3, weight=1)
        self.install_btn = ttk.Button(buttons, text="Установить выбранные", command=self.install)
        self.install_btn.grid(row=0, column=0)
        self.folder_btn = ttk.Button(buttons, text="Открыть папку", command=self.open_folder,
                                     state="disabled")
        self.folder_btn.grid(row=0, column=1, padx=(8, 0))
        self.manifest_btn = ttk.Button(buttons, text="Манифест", command=self.open_manifest,
                                       state="disabled")
        self.manifest_btn.grid(row=0, column=2, padx=(8, 0))

        self.progress = ttk.Progressbar(tab, mode="indeterminate")
        self.progress.grid(row=5, column=0, sticky="ew", pady=(4, 0))
        self.status = ttk.Label(tab, style="Status.TLabel", text="Готов к установке")
        self.status.grid(row=6, column=0, sticky="w", pady=(6, 4))

        log_box = ttk.LabelFrame(tab, text="Журнал", padding=4)
        log_box.grid(row=7, column=0, sticky="nsew")
        log_box.columnconfigure(0, weight=1)
        log_box.rowconfigure(0, weight=1)
        self.log = scrolledtext.ScrolledText(log_box, height=10, wrap="word",
                                             font=("Consolas", 9), state="disabled")
        self.log.grid(row=0, column=0, sticky="nsew")
        self.log.tag_configure("error", foreground="#a00")

    # ── каталог и менеджер ─────────────────────────────────────────────────
    def current_dir(self):
        return os.path.abspath(self.dir_var.get().strip() or default_dir())

    def _sync_manager(self):
        target = self.current_dir()
        if self.manager is None or self.manager.dir != target:
            self.manager = ServiceManager(target)

    def on_dir_change(self):
        before = self.manager.dir if self.manager else ""
        self._sync_manager()
        if self.manager.dir != before:
            save_settings({"dir": self.manager.dir})
            self.refresh_services()

    def browse(self):
        chosen = filedialog.askdirectory(initialdir=self.current_dir(),
                                         title="Каталог голосовых сервисов")
        if chosen:
            self.dir_var.set(os.path.normpath(chosen))
            self.on_dir_change()

    # ── сервисы: статусы и действия ────────────────────────────────────────
    def refresh_services(self):
        if self.closing:
            return
        if self._refreshing:
            self.after(1200, self.refresh_services)
            return
        self._sync_manager()
        services = self.manager.services()
        if not services:
            self.tree.delete(*self.tree.get_children())
            self.services_status.configure(
                text="В каталоге нет services.json — сначала установите движки.")
            return
        self._refreshing = True
        manager = self.manager

        def work():
            states = {}
            pids = {}
            with ThreadPoolExecutor(max_workers=6) as pool:
                futures = {pool.submit(manager.status, svc["id"]): svc["id"] for svc in services}
                for future, sid in futures.items():
                    try:
                        states[sid] = future.result()
                    except Exception:  # noqa: BLE001 — статус не должен ломать окно
                        states[sid] = "unknown"
                try:
                    announce = manager.announce_status()
                except Exception:  # noqa: BLE001
                    announce = "unknown"
                # PID берём здесь же: netstat медленный, окно не должен ждать.
                try:
                    from service_manager import ANNOUNCE_PORT, pids_on_port
                    announce_pids = pids_on_port(ANNOUNCE_PORT)
                except Exception:  # noqa: BLE001
                    announce_pids = []
                if announce == "running" and announce_pids and not manager.is_our_process(announce_pids[0]):
                    announce = "foreign"
                for svc in services:
                    try:
                        pids[svc["id"]] = manager.pid(svc["id"]) or ""
                    except Exception:  # noqa: BLE001
                        pids[svc["id"]] = ""
                # healthUrl общий для всех каталогов: если порт держит процесс
                # из другой копии, показываем «другой каталог», а не «работает».
                try:
                    manager.warm_owners(list(pids.values()) + announce_pids)
                except Exception:  # noqa: BLE001
                    pass
                for svc in services:
                    sid = svc["id"]
                    pid = pids.get(sid)
                    if pid and states.get(sid) in ("running", "busy"):
                        try:
                            if not manager.is_our_process(pid):
                                states[sid] = "foreign"
                        except Exception:  # noqa: BLE001
                            pass
            self.ui_queue.put(("states", (services, states, announce,
                                          announce_pids[0] if announce_pids else "", pids)))

        threading.Thread(target=work, daemon=True).start()

    def apply_states(self, services, states, announce, announce_pid, pids):
        self._refreshing = False
        existing = set(self.tree.get_children())
        rows = []
        if services:
            rows.append((ANNOUNCE_ID, "Анонсер", "", 8099, 0, announce, announce_pid))
        for svc in services:
            state = states.get(svc["id"], "unknown")
            rows.append((svc["id"], svc["id"], svc["kind"], svc["port"], svc["public_port"],
                         state, pids.get(svc["id"], "")))
        for iid, name, kind, port, lan, state, pid in rows:
            values = (KIND_TITLE.get(kind, kind), port or "", lan or "",
                      STATE_TEXT.get(state, state), pid)
            if iid in existing:
                self.tree.item(iid, values=values, tags=(state,))
            else:
                self.tree.insert("", "end", iid=iid, text=name, values=values, tags=(state,))
        for iid in existing - {row[0] for row in rows}:
            self.tree.delete(iid)
        running = sum(1 for row in rows[1:] if row[5] == "running")
        self.services_status.configure(
            text="Работает %d из %d сервисов. Анонсер: %s."
                 % (running, len(rows) - 1, STATE_TEXT.get(announce, announce)))

    def selected_service(self):
        selection = self.tree.selection()
        if not selection:
            messagebox.showinfo(APP_TITLE, "Выберите строку в списке сервисов.")
            return None
        return selection[0]

    def toggle_selected(self):
        sid = self.selected_service()
        if not sid:
            return
        state = self.tree.set(sid, "state")
        self.service_action("stop" if state == "работает" else "start", sid)

    def service_action(self, action, sid=None):
        sid = sid or self.selected_service()
        if not sid:
            return
        manager = self.manager
        if sid == ANNOUNCE_ID:
            func = {"start": manager.start_announce, "stop": manager.stop_announce,
                    "restart": lambda: (manager.stop_announce(), manager.start_announce())}[action]
            label = "анонсер"
        else:
            func = {"start": lambda: manager.start(sid),
                    "stop": lambda: manager.stop(sid),
                    "restart": lambda: manager.restart(sid)}[action]
            label = sid
        self.services_status.configure(text="%s: %s…" % (label, action))
        self.run_job(func)

    def run_job(self, func, ok_text=None):
        def work():
            try:
                func()
            except ServiceError as exc:
                self.ui_queue.put(("svc_error", str(exc)))
            except Exception as exc:  # noqa: BLE001 — показать текст в окне
                self.ui_queue.put(("svc_error", "%s: %s" % (type(exc).__name__, exc)))
            else:
                if ok_text:
                    self.ui_queue.put(("svc_status", ok_text))
            self.ui_queue.put(("refresh", None))

        threading.Thread(target=work, daemon=True).start()

    def start_all_services(self):
        if not self.manager.services():
            return
        self.run_job(self.manager.start_all, "Все сервисы запущены.")

    def stop_all_services(self):
        def stop_all():
            errors = self.manager.stop_all() or []
            if errors:
                raise ServiceError("; ".join(errors[:4]))
        self.run_job(stop_all, "Все сервисы остановлены.")

    def open_logs(self):
        logs = os.path.join(self.current_dir(), "logs")
        if os.path.isdir(logs):
            os.startfile(logs)
        else:
            messagebox.showinfo(APP_TITLE, "Каталог логов ещё не создан.")

    # ── автозапуск ─────────────────────────────────────────────────────────
    def autostart_path(self):
        return os.path.join(startup_dir(), AUTOSTART_NAME)

    def autostart_enabled(self):
        return os.path.isfile(self.autostart_path())

    def toggle_autostart(self):
        if self.autostart_var.get():
            target, arguments = app_launch_command()
            ok = make_shortcut(self.autostart_path(), target, arguments, os.getcwd())
            old = os.path.join(startup_dir(), OLD_AUTOSTART_NAME)
            if os.path.isfile(old):
                try:
                    os.remove(old)
                except OSError:
                    pass
            if ok:
                self.services_status.configure(
                    text="Автозапуск включён: при входе приложение откроется в трее и поднимет сервисы.")
            else:
                self.autostart_var.set(False)
                messagebox.showerror(APP_TITLE, "Не удалось создать ярлык автозапуска.")
        else:
            try:
                os.remove(self.autostart_path())
            except OSError:
                pass
            self.services_status.configure(text="Автозапуск выключен.")

    # ── трей ───────────────────────────────────────────────────────────────
    def _init_tray(self):
        if not HAVE_TRAY or self.tray is not None:
            return
        menu = pystray.Menu(
            pystray.MenuItem("Открыть", lambda *_: self.ui_queue.put(("show", None)), default=True),
            pystray.MenuItem("Старт всех", lambda *_: self.ui_queue.put(("start_all", None))),
            pystray.MenuItem("Стоп всех", lambda *_: self.ui_queue.put(("stop_all", None))),
            pystray.Menu.SEPARATOR,
            pystray.MenuItem("Выход", lambda *_: self.ui_queue.put(("exit", None))),
        )
        self.tray = pystray.Icon("zesp-voice", tray_image(), APP_TITLE, menu)
        self.tray.run_detached()

    def hide_to_tray(self):
        if HAVE_TRAY and self.tray is not None:
            self.withdraw()
            return
        self.exit_app()

    def show_window(self):
        self.deiconify()
        self.lift()
        self.focus_force()

    def exit_app(self):
        if self.running:
            if not messagebox.askyesno(APP_TITLE,
                                       "Установка идёт. Остановить текущий движок и выйти?"):
                return
            self.closing = True
            self.queue = []
            if self.proc is not None:
                self.kill_tree(self.proc.pid)
        elif self.manager is not None and self.manager.services():
            if not messagebox.askyesno(APP_TITLE,
                                       "Остановить голосовые сервисы перед выходом?"):
                self._close()
                return
            try:
                errors = self.manager.stop_all() or []
            except Exception as exc:  # noqa: BLE001 — выйти надо в любом случае
                errors = [str(exc)]
            if errors:
                messagebox.showwarning(
                    APP_TITLE,
                    "Не всё удалось остановить:\n\n" + "\n".join(errors[:6]))
        self._close()

    def _close(self):
        self.closing = True
        if self.tray is not None:
            try:
                self.tray.stop()
            except Exception:  # noqa: BLE001
                pass
            self.tray = None
        self.destroy()

    # ── общие действия ─────────────────────────────────────────────────────
    def open_folder(self):
        target = self.current_dir()
        if os.path.isdir(target):
            os.startfile(target)

    def open_manifest(self):
        webbrowser.open(MANIFEST_URL)

    def append(self, text, tag=None):
        self.log.configure(state="normal")
        self.log.insert("end", text + "\n", tag)
        self.log.see("end")
        self.log.configure(state="disabled")

    def set_running(self, running):
        self.running = running
        state = "disabled" if running else "normal"
        self.install_btn.configure(state=state)
        self.browse_btn.configure(state=state)
        if running:
            self.progress.start(12)
        else:
            self.progress.stop()

    def selected_ids(self):
        return [pkg["id"] for pkg in self.packages if self.vars[pkg["id"]].get()]

    def set_row_status(self, pid, text, tag=None):
        label = self.row_status.get(pid)
        if label is not None:
            label.configure(text=text)
            if tag == "error":
                label.configure(foreground="#a00")
            elif tag == "ok":
                label.configure(foreground="#070")
            else:
                label.configure(foreground="#555")

    def set_row_action(self, pid, text, command, state="normal"):
        """Кнопка строки: «Установить» / «Убрать» / «Стоп»."""
        self.row_buttons[pid].configure(text=text, command=command, state=state)

    # ── установка ──────────────────────────────────────────────────────────
    def start_single(self, pid):
        """Кнопка «Установить» у одной строки: ставит только этот движок,
        остальные сервисы из services.json сохраняются в манифесте."""
        if self.running:
            return
        self.begin([pid], keep_existing=True)

    def install(self):
        if self.running:
            return
        ids = self.selected_ids()
        if not ids:
            messagebox.showwarning(APP_TITLE, "Отметьте хотя бы один движок.")
            return
        self.begin(ids)

    def known_installed(self, target):
        """Какие сервисы уже описаны в services.json каталога."""
        path = os.path.join(target, "services.json")
        if not os.path.isfile(path):
            return []
        try:
            with open(path, encoding="utf-8-sig") as handle:
                data = json.load(handle)
        except (OSError, ValueError):
            return []
        known = {pkg["id"] for pkg in self.packages}
        return [svc.get("id") for svc in data.get("services", [])
                if svc.get("id") in known]

    def begin(self, ids, keep_existing=False):
        """Подготовить каталог/Python и запустить очередь из ids."""
        target = self.current_dir()
        if not os.path.isabs(target):
            messagebox.showwarning(APP_TITLE, "Укажите каталог установки.")
            return
        if not os.path.isfile(os.path.join(HERE, "install.ps1")):
            messagebox.showerror(APP_TITLE, "Не найден install.ps1 рядом с приложением.")
            return
        python = find_python()
        if not python:
            messagebox.showerror(
                APP_TITLE,
                "Не найден Python 3.10+. Голосовые сервисы запускаются в отдельном venv, "
                "поэтому Python нужен системе.\n\nУстановите Python с python.org "
                "(галочка «Add python.exe to PATH») и запустите приложение снова.")
            webbrowser.open("https://www.python.org/downloads/windows/")
            return
        if not self.confirm_target(target):
            return

        self.target = target
        self.python = python
        self.queue = list(ids)
        self.queue_total = len(ids)
        self.step = 0
        self.done_ids = []
        # Одиночная установка не должна выкидывать из манифеста уже
        # установленные сервисы: они уходят в -SkipInstall.
        self.skip_ids = []
        if keep_existing:
            self.skip_ids = [i for i in self.known_installed(target) if i not in ids]
        self.stopped_ids = []
        self.current_id = None

        self.log.configure(state="normal")
        self.log.delete("1.0", "end")
        self.log.configure(state="disabled")
        for pkg in self.packages:
            pid = pkg["id"]
            if pid in ids:
                self.set_row_status(pid, "ждёт")
                self.set_row_action(pid, "Убрать", lambda i=pid: self.stop_package(i))
            else:
                self.set_row_status(pid, "—")
                self.set_row_action(pid, "Установить", lambda i=pid: self.start_single(i),
                                    state="disabled")

        self.set_running(True)
        self.append("Приложение: " + HERE)
        self.append("Каталог: " + target)
        self.append("Python: " + python)
        self.append("Очередь: " + ", ".join(ids))
        if self.skip_ids:
            self.append("Уже установлены (не трогаю): " + ", ".join(self.skip_ids))
        self.append("Движки ставятся по одному: «Стоп» пропускает только этот движок.")
        self.append("")
        self.run_next()

    def run_next(self):
        """Следующий движок: ставим его, уже готовые передаём в -SkipInstall."""
        if not self.queue:
            self.finish_queue()
            return
        pid = self.queue.pop(0)
        self.current_id = pid
        self.step += 1
        self.set_row_status(pid, "ставится…")
        self.set_row_action(pid, "Стоп", lambda i=pid: self.stop_package(i))
        for other in self.queue:
            self.set_row_action(other, "Убрать", lambda i=other: self.stop_package(i))
        self.status.configure(text="Ставлю %s (%d из %d)" % (pid, self.step, self.queue_total))
        self.append("── %s (%d из %d) ──" % (pid, self.step, self.queue_total))

        done = self.skip_ids + self.done_ids
        cmd = ["powershell.exe", "-NoProfile", "-ExecutionPolicy", "Bypass",
               "-File", os.path.join(HERE, "install.ps1"),
               "-Dir", self.target, "-Packages", ",".join(done + [pid]),
               "-Python", self.python]
        if done:
            cmd += ["-SkipInstall", ",".join(done)]
        try:
            self.proc = subprocess.Popen(cmd, cwd=HERE, stdout=subprocess.PIPE,
                                         stderr=subprocess.STDOUT, bufsize=0,
                                         creationflags=CREATE_NO_WINDOW)
        except OSError as exc:
            self.proc = None
            self.current_id = None
            self.queue = []
            self.set_running(False)
            self.reset_row_buttons()
            self.set_row_status(pid, "ошибка", "error")
            self.status.configure(text="Не удалось запустить установку")
            messagebox.showerror(APP_TITLE, "Не удалось запустить PowerShell: %s" % exc)
            return
        threading.Thread(target=self.reader, args=(self.proc, pid), daemon=True).start()

    def stop_package(self, pid):
        """Стоп у строки: текущий — прервать, ожидающий — убрать из очереди."""
        if pid == self.current_id and self.proc is not None:
            self.stopped_ids.append(pid)
            self.set_row_status(pid, "останавливаю…")
            self.append("%s: останавливаю (остальные движки продолжатся)." % pid)
            self.kill_tree(self.proc.pid)
            return
        if pid in self.queue:
            self.queue.remove(pid)
            self.set_row_status(pid, "убран")
            self.set_row_action(pid, "Установить", lambda i=pid: self.start_single(i),
                                state="disabled")
            self.append("%s: убран из очереди." % pid)
            if not self.queue and self.current_id is None:
                self.finish_queue()

    def reset_row_buttons(self):
        for pkg in self.packages:
            pid = pkg["id"]
            self.set_row_action(pid, "Установить", lambda i=pid: self.start_single(i))

    def kill_tree(self, pid):
        """Убить процесс вместе с pip/python-детьми, иначе они держат файлы."""
        if os.name == "nt":
            try:
                subprocess.run(["taskkill", "/F", "/T", "/PID", str(pid)],
                               capture_output=True, creationflags=CREATE_NO_WINDOW)
            except OSError:
                pass
        else:
            try:
                os.killpg(os.getpgid(pid), 15)
            except OSError:
                pass

    def confirm_target(self, target):
        """Предупредить о перезаписи локальных файлов и пересборке services.json."""
        if not os.path.isdir(target):
            return True
        diffs = different_files(target)
        services = os.path.join(target, "services.json")
        notes = []
        if diffs:
            notes.append("Файлы, которые отличаются от дистрибутива (будут заменены):\n  "
                         + "\n  ".join(sorted(diffs)[:10])
                         + ("\n  …" if len(diffs) > 10 else ""))
        if os.path.isfile(services):
            notes.append("services.json будет пересобран из выбранных движков — "
                         "невыбранные исчезнут из списка.")
        if not notes:
            return True
        return messagebox.askyesno(
            APP_TITLE,
            "В каталоге уже есть установка.\n\n" + "\n\n".join(notes)
            + "\n\nПродолжить?")

    # ── дочерний процесс установки ─────────────────────────────────────────
    def reader(self, proc, pid):
        try:
            while True:
                raw = proc.stdout.readline()
                if not raw:
                    break
                self.events.put(("line", decode_line(raw).rstrip()))
            self.events.put(("done", (pid, proc.wait())))
        except Exception as exc:  # noqa: BLE001 — показать текст в журнале
            self.events.put(("error", (pid, str(exc))))

    def poll_events(self):
        if self.closing:
            return
        try:
            while True:
                kind, data = self.events.get_nowait()
                if kind == "line":
                    self.append(data)
                    self.track_status(data)
                elif kind == "done":
                    pid, code = data
                    self.finish(pid, code)
                elif kind == "error":
                    pid, text = data
                    self.append(text, "error")
                    self.finish(pid, -1)
        except queue.Empty:
            pass
        try:
            while True:
                kind, data = self.ui_queue.get_nowait()
                self.handle_ui_event(kind, data)
        except queue.Empty:
            pass
        self.after(120, self.poll_events)

    def handle_ui_event(self, kind, data):
        if kind == "show":
            self.show_window()
        elif kind == "exit":
            self.exit_app()
        elif kind == "refresh":
            self.refresh_services()
        elif kind == "states":
            self.apply_states(*data)
        elif kind == "svc_status":
            self.services_status.configure(text=data)
        elif kind == "svc_error":
            self.services_status.configure(text="Ошибка: " + data)
            messagebox.showerror(APP_TITLE, data)
        elif kind == "start_all":
            self.start_all_services()
        elif kind == "stop_all":
            self.stop_all_services()

    def track_status(self, line):
        text = line.lower()
        match = PROGRESS_RE.match(line)
        if match:
            done, total = match.group(1), match.group(2)
            self.status.configure(text="Качаю модель: %s из %s МБ" % (done, total))
            return
        if "создаю venv" in text:
            self.status.configure(text="Создаю виртуальное окружение…")
        elif "скачиваю" in text:
            self.status.configure(text="Скачиваю модель…")
        elif "устанавливаю" in text:
            self.status.configure(text="Устанавливаю зависимости…")
        elif "манифест ok" in text:
            self.status.configure(text="Проверяю сервисы…")

    def finish(self, pid, code):
        self.proc = None
        if pid != self.current_id:
            return
        self.current_id = None
        self.set_row_action(pid, "Установить", lambda i=pid: self.start_single(i),
                            state="disabled")
        if self.closing:
            return
        if code == 0:
            self.done_ids.append(pid)
            self.set_row_status(pid, "готово", "ok")
            self.append("%s: готово." % pid)
            self.run_next()
        elif pid in self.stopped_ids:
            self.set_row_status(pid, "остановлен", "error")
            self.append("%s: остановлен, перехожу к следующему." % pid, "error")
            self.run_next()
        else:
            # Не по кнопке — настоящая ошибка: остальные движки не запускаем.
            self.set_row_status(pid, "ошибка", "error")
            self.queue = []
            self.set_running(False)
            self.reset_row_buttons()
            self.status.configure(text="Ошибка в %s — очередь остановлена" % pid)
            self.append("%s: ошибка (код %s). Подробности в install.log каталога."
                        % (pid, code), "error")
            messagebox.showerror(
                APP_TITLE,
                "%s не установился (код %s).\n\nОстальные движки не запускал: "
                "сначала посмотрите журнал и install.log." % (pid, code))

    def finish_queue(self):
        self.set_running(False)
        self.reset_row_buttons()
        self.folder_btn.configure(state="normal")
        if self.done_ids:
            self.manifest_btn.configure(state="normal")
            self.status.configure(text="Готово: установлено " + ", ".join(self.done_ids))
            self.append("")
            self.append("Готово: " + ", ".join(self.done_ids))
            self.refresh_services()
            messagebox.showinfo(APP_TITLE,
                                "Готово.\n\nУстановлено: " + ", ".join(self.done_ids)
                                + "\n\nСтатус — на вкладке «Сервисы».")
        else:
            self.status.configure(text="Ничего не установлено")
            self.append("Ничего не установлено.", "error")


def self_test():
    packages = load_packages()
    required = [p["id"] for p in packages]
    problems = []
    if len(required) < 4:
        problems.append("мало рецептов: %s" % required)
    for name in ("install.ps1", "gen_services.py", "speech_common.py", "piper_server.py",
                 "tinyvoca_server.py", "service_manager.py"):
        if not os.path.isfile(os.path.join(HERE, name)):
            problems.append("нет файла " + name)
    python = find_python()
    if not python:
        problems.append("не найден Python 3.10+")
    if problems:
        print("FAIL: " + "; ".join(problems))
        return 1
    print("OK: " + ", ".join(required))
    print("Python: " + python)
    print("Трей: " + ("есть" if HAVE_TRAY else "нет pystray"))
    return 0


def main():
    if "--self-test" in sys.argv:
        return self_test()
    try:
        app = App(start_hidden="--tray" in sys.argv)
        app.mainloop()
    except Exception as exc:  # noqa: BLE001 — окно без консоли
        try:
            messagebox.showerror(APP_TITLE, "Ошибка приложения: %s" % exc)
        except tk.TclError:
            pass
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
