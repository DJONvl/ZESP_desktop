// settings.js — виджет «Настройки» ZESP (порт static/apps/settings.app на WinEngine)
// Данные: socket.js — WSsend('loadConfig') -> событие eventE 'jsconfig';
// сохранение через SaveJson('/jsconfig.txt', json).

(function () {
  var CSS = `
.win-settings{display:flex;gap:8px;height:100%;min-height:0}
.win-settings select,.win-settings button,.win-settings input{border-radius:4px}
.win-settings .s-menu{width:170px;min-width:170px;overflow-y:auto;display:flex;flex-direction:column;gap:2px;background:var(--bg3);border-radius:6px;padding:6px;border:1px solid var(--border)}
.win-settings .s-tab{padding:8px 10px;cursor:pointer;border-radius:4px;display:flex;align-items:center;gap:8px;font-size:13px;color:var(--muted);transition:all .15s;border:1px solid transparent;white-space:nowrap;background:transparent}
.win-settings .s-tab img{width:30px;height:30px;padding:4px;box-sizing:border-box;border-radius:50%;flex-shrink:0;background:linear-gradient(160deg,var(--sic-a,#5c9dff) 0%,var(--sic-b,#2f74ee) 55%,var(--sic-c,#1b51c7) 100%);box-shadow:inset 0 1px 0 rgba(255,255,255,.5),inset 0 -5px 8px -4px rgba(0,0,0,.35),0 3px 7px -2px rgba(7,30,86,.4)}
.win-settings .s-tab:hover{background:var(--hover);color:var(--text)}
.win-settings .s-tab.active{background:rgba(59,130,246,.15);color:var(--accent);border-color:var(--accent)}
.win-settings .s-content{flex:1;overflow-y:auto;background:var(--bg2);border:1px solid var(--border);border-radius:6px;padding:12px;min-width:0}
.win-settings .s-pane{display:none}
.win-settings .s-pane.active{display:block}
.win-settings .s-group{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-bottom:8px;padding:8px;background:var(--bg3);border:1px solid var(--border);border-radius:6px}
.win-settings .s-group>label{font-size:11px;color:var(--muted);min-width:90px;text-transform:uppercase;letter-spacing:.4px;flex:1}
.win-settings .s-group input{background:var(--bg);border:1px solid var(--border2);color:var(--text);padding:6px 8px;font-size:12.5px;flex:1;min-width:120px}
.win-settings .s-group input:focus{outline:none;border-color:var(--accent)}
.win-settings .s-combo{position:relative;flex:1;display:flex;min-width:120px}
.win-settings .s-combo input{width:100%;min-width:0;flex:1;padding-right:32px}
.win-settings .s-pick{position:absolute;right:1px;top:1px;bottom:1px;width:28px;flex:none;border:none;border-left:1px solid var(--border2);border-radius:0 3px 3px 0;background-color:transparent;background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='10' height='6'%3E%3Cpath d='M1 1l4 4 4-4' stroke='%2388909c' stroke-width='1.6' fill='none' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E");background-repeat:no-repeat;background-position:center;padding:0;cursor:pointer;color:var(--muted);font-size:0;line-height:0}
.win-settings .s-pick:hover{background-color:var(--hover)}
.win-settings .s-pick:focus{outline:none;border-left-color:var(--accent)}
.win-settings .s-drop{position:absolute;top:calc(100% + 2px);left:0;right:0;background:var(--bg);border:1px solid var(--border2);border-radius:4px;max-height:180px;overflow-y:auto;z-index:50;box-shadow:0 6px 18px rgba(0,0,0,.25)}
.win-settings .s-drop[hidden]{display:none}
.win-settings .s-opt{padding:6px 8px;font-size:12.5px;color:var(--text);cursor:pointer;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.win-settings .s-opt:hover{background:var(--hover)}
.win-settings .s-opt.cur{color:var(--accent);font-weight:600}
.win-settings button{background:var(--accent);border:none;color:#fff;padding:7px 14px;cursor:pointer;font-size:12.5px;font-weight:600}
.win-settings button:hover{background:var(--accent-dark)}
.win-settings .s-group.s-btn-row{justify-content:flex-end}
.ya-backdrop{position:fixed;inset:0;z-index:2147483003;background:rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center}
.ya-modal{background:var(--bg2);border:1px solid var(--border2);color:var(--text);padding:20px;border-radius:8px;max-width:520px;width:92%}
.ya-tabs{display:flex;gap:6px;margin-bottom:14px;align-items:center}
.ya-tabs button{background:transparent;color:var(--muted);border:1px solid var(--border2);padding:8px 18px;cursor:pointer;font-size:13px;border-radius:4px}
.ya-tabs button.active{background:var(--accent);color:#fff;font-weight:600}
.ya-close{margin-left:auto;background:transparent;color:var(--faint);border:none;padding:2px 8px;cursor:pointer;font-size:18px;line-height:1}
.ya-pane{display:none;font-size:13px}
.ya-pane.active{display:block}
.ya-center{text-align:center}
.ya-pane h3{margin:0 0 10px;color:var(--green)}
.ya-pane ol{padding-left:20px;margin:5px 0}
.ya-pane input{width:100%;margin:14px 0;border:1px solid var(--green);background:var(--bg);color:var(--text);padding:8px;border-radius:4px}
@media (max-width:640px){.win-settings{flex-direction:column}.win-settings .s-menu{width:100%;min-width:unset;flex-direction:row;overflow-x:auto;gap:4px;padding:4px}}
`;

  // цвет кружка раздела: тот же оттенок, что у приложения на рабочем столе
  var TAB_COLORS = {
    APP:           ['#5b9cff', '#2f74ee', '#1b51c7'],
    BLE:           ['#5b9cff', '#2f74ee', '#1b51c7'],
    Brain:         ['#a78bfa', '#7c4dd6', '#52309a'],
    Cluster:       ['#4fc98c', '#12945c', '#0a6b42'],
    HomeAssistant: ['#3ec6d8', '#0891b2', '#066b83'],
    MQTT:          ['#e05aa6', '#c0267a', '#8a1a55'],
    Telegram_Bot:  ['#5fc3ea', '#2a9fd6', '#1a7099'],
    Weather:       ['#e8b45c', '#c07a1e', '#8f560f'],
    Ya:            ['#e2564f', '#c3332d', '#8f1f1b'],
    ZIGBEE:        ['#4fc98c', '#12945c', '#0a6b42'],
    ZIGBEE2MQTT:   ['#8b96a4', '#5b6675', '#39424d']
  };
  // Имя секции конфига не всегда совпадает с именем файла иконки: Cluster → cluster.svg.
  // На Linux регистр важен (Windows прощает), поэтому соответствие задаём явно.
  var SECTION_ICONS = { Cluster: 'cluster' };
  function sectionIcon(name) {
    return '/static/icons/' + (SECTION_ICONS[name] || name) + '.svg';
  }
  function tabColors(name) {
    var c = TAB_COLORS[name];
    if (!c) return '';
    return ' style="--sic-a:' + c[0] + ';--sic-b:' + c[1] + ';--sic-c:' + c[2] + '"';
  }

  // ---------------- helpers ----------------
  function esc(v) { return String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function setByPath(node, key, value) {
    var a = key.split('.');
    var obj = node._state.cfg && node._state.cfg[a[0]];
    if (!obj || !(a[1] in obj)) return;
    if (obj[a[1]] && typeof obj[a[1]] === 'object' && 'val' in obj[a[1]]) obj[a[1]].val = value;
    else obj[a[1]] = value;
  }
  function setInput(node, key, value) {
    var el = node.querySelector('[data-cfg="' + key + '"]');
    if (el && el.tagName === 'INPUT') el.value = value;
  }

  // Board-пресеты: list из одно-ключевых объектов {"имя платы": {поле: значение}}.
  // Обычные списки — массив строк. "custom" — пустой пресет {}, ручной режим.
  function isBoardList(list) {
    return Array.isArray(list) && list.length > 0 && typeof list[0] === 'object' && list[0] !== null && !Array.isArray(list[0]);
  }
  function boardNames(list) {
    if (!isBoardList(list)) return [];
    return list.map(function (item) { return String(Object.keys(item)[0]); });
  }
  function boardPreset(list, name) {
    if (!isBoardList(list)) return null;
    for (var i = 0; i < list.length; i++) {
      if (String(Object.keys(list[i])[0]) === String(name)) return list[i][Object.keys(list[i])[0]] || {};
    }
    return null;
  }
  // Раскладывает пресет платы по полям секции (инпуты + cfg). Пустой пресет (custom) — ничего не делает.
  // fieldName — имя поля-пресета: Board (плата ZIGBEE) или provider (мозг Brain).
  function applyBoardPreset(node, section, boardName, fieldName) {
    var st = node._state;
    if (!st) return;
    var sec = (st.cfg || {})[section];
    if (!sec) return;
    var entry = sec[fieldName || 'Board'];
    var preset = boardPreset(entry && entry.list, boardName);
    if (!preset) return;
    Object.keys(preset).forEach(function (k) {
      if (!(k in sec)) return; // неизвестных полей не трогаем
      var v = String(preset[k] == null ? '' : preset[k]);
      setByPath(node, section + '.' + k, v);
      var el = node.querySelector('input[data-cfg="' + section + '.' + k + '"]');
      if (el) el.value = v;
      st._comboDone = st._comboDone || {};
      st._comboDone[section + '.' + k] = v;
    });
  }
  // ---------------- render ----------------
  function render(node, data) {
    var st = node._state;
    if (!st) return; // узел мог быть закрыт (destroy обнуляет _state)
    st.cfg = data || {};
    var menu = node.querySelector('[data-role="menu"]');
    var content = node.querySelector('[data-role="content"]');
    if (!menu || !content) return;

    var sections = Object.keys(st.cfg);
    menu.innerHTML = sections.map(function (s) {
      return '<div class="s-tab" data-tab="' + s + '"' + tabColors(s) + '><img src="' + sectionIcon(s) + '" alt=""><span>' + s + '</span></div>';
    }).join('');
    menu.querySelectorAll('img').forEach(function (img) {
      // Нет своей иконки — общий значок приложения; совсем без картинки вкладка выглядит сломанной.
      img.addEventListener('error', function onIconError() {
        img.removeEventListener('error', onIconError);
        if (!img.dataset.fallback) {
          img.dataset.fallback = '1';
          img.src = '/static/icons/APP.svg';
        } else {
          img.remove();
        }
      });
    });

    content.innerHTML = sections.map(function (s) {
      var props = st.cfg[s] || {};
      var rows = Object.keys(props).map(function (prop) { return fieldHtml(s, prop, props[prop]); }).join('');
      return '<div class="s-pane" data-pane="' + s + '">' + rows + '</div>';
    }).join('');

    if (sections.length) selectTab(node, st.active && sections.indexOf(st.active) >= 0 ? st.active : sections[0]);
    if (st.cfg.Alice && !st._aliceSvcLoaded) {
      st._aliceSvcLoaded = true;
      loadAliceServices(node);
    }
    if (st.cfg.Brain) {
      applyBrainVisibility(node);
      loadBrainModels(node);
    }
  }

  function aliceKind(prop) {
    if (prop === 'Alice_STT') return 'asr';
    if (prop === 'Alice_VAD') return 'vad';
    if (prop === 'Alice_TTS') return 'tts';
    return '';
  }

  // Селект выбора сервиса: "Интернал" всегда первый, дальше — то, что нашлось
  // в mDNS. В конфиг пишется только val ("internal" или URL), лист не храним.
  function aliceFieldHtml(section, prop, val) {
    var cur = (val && typeof val === 'object') ? String(val.val == null ? '' : val.val) : String(val == null ? '' : val);
    var svcs = (window._aliceServices && window._aliceServices[aliceKind(prop)]) || [];
    var opts = [{ v: 'internal', t: 'Интернал' }];
    svcs.forEach(function (s) { opts.push({ v: s.url, t: s.label }); });
    var html = opts.map(function (o) {
      return '<div class="s-opt' + (o.v === cur ? ' cur' : '') + '" data-val="' + esc(o.v) + '">' + esc(o.t) + '</div>';
    }).join('');
    return '<div class="s-group"><label>' + prop + '</label>' +
      '<div class="s-combo"><input data-cfg="' + section + '.' + prop + '" value="' + esc(cur) + '" autocomplete="off">' +
      '<button type="button" class="s-pick" tabindex="-1" title="Выбрать из списка">▾</button>' +
      '<div class="s-drop" hidden>' + html + '</div></div></div>';
  }

  // Хост из "ip:port" — в списке сервисов показываем железку, а не её
  // self-имя из manifest ("Мастер-ПК" не говорит, где сервис живёт).
  function addrHost(addr) {
    var s = String(addr || '');
    var i = s.indexOf(':');
    return i > 0 ? s.slice(0, i) : s;
  }

  var aliceSvcLoading = false;
  function loadAliceServices(node) {
    if (aliceSvcLoading) return;
    aliceSvcLoading = true;
    fetch('/api/cluster/services').then(function (r) { return r.json(); }).then(function (d) {
      var map = { tts: [], asr: [], vad: [] };
      (d.providers || []).forEach(function (p) {
        ((p.manifest && p.manifest.services) || []).forEach(function (s) {
          var kind = String(s.kind || '').toLowerCase();
          var url = String(s.url || '');
          if (!map[kind] || !url) return;
          map[kind].push({
            url: url,
            label: s.id + ' · ' + (addrHost(p.addr) || p.id) + (p.online === false ? ' (недоступен)' : '')
          });
        });
      });
      window._aliceServices = map;
      aliceSvcLoading = false;
      if (node._state) render(node, node._state.cfg);
    }).catch(function () { aliceSvcLoading = false; });
  }

  // Список моделей активного провайдера мозга. Поле Brain.model — combo
  // {val, list}; list заполняем из /api/brain/models по текущим полям формы
  // (поэтому при смене provider модель подгружается для него, даже до Save).
  function brainModelsKey(b) {
    var pv = b && b.provider;
    var provider = (typeof pv === 'object' && pv) ? String(pv.val || '') : String(pv || '');
    return [provider, b && b.url || '', b && b.key || '', b && b.password || '', b && b.agent || ''].join('|');
  }
  function loadBrainModels(node) {
    var st = node && node._state;
    if (!st || !st.cfg) return;
    var b = st.cfg.Brain;
    if (!b) return;
    if (!b.model || typeof b.model !== 'object') return; // старый конфиг до миграции
    var key = brainModelsKey(b);
    if (st._brainModelsKey === key) return;
    var provider = key.split('|')[0];
    if (!provider || provider === 'none') return;
    st._brainModelsKey = key;
    var req = st._brainModelsReq = (st._brainModelsReq || 0) + 1;
    fetch('/api/brain/models', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(b)
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (d) {
        if (!r.ok) throw new Error((d && d.error) || ('HTTP ' + r.status));
        return d;
      });
    }).then(function (d) {
      if (!node || node._state !== st || st._brainModelsReq !== req) return;
      var cur = String((b.model && b.model.val) || '');
      var list = [];
      (d.models || []).forEach(function (m) {
        var id = String(m.id || '');
        if (id && list.indexOf(id) < 0) list.push(id);
      });
      if (cur && list.indexOf(cur) < 0) list.unshift(cur);
      if (st.cfg && st.cfg.Brain && st.cfg.Brain.model) st.cfg.Brain.model.list = list;
      var minp = node.querySelector('.s-pane[data-pane="Brain"] input[data-cfg="Brain.model"]');
      if (minp) minp.title = list.length ? ('Моделей: ' + list.length) : '';
      render(node, st.cfg);
    }).catch(function (err) {
      if (!node || node._state !== st || st._brainModelsReq !== req) return;
      var msg = (err && err.message) || String(err);
      // Старый список моделей не оставляем: при ошибке список должен быть пуст.
      // _brainModelsKey не сбрасываем — иначе render() сразу повторит запрос
      // и попадёт в цикл; повтор запускается правкой url/key/password/agent
      // или сменой провайдера (там ключ сбрасывается явно).
      var hadList = false;
      if (st.cfg && st.cfg.Brain && st.cfg.Brain.model) {
        hadList = !!(st.cfg.Brain.model.list && st.cfg.Brain.model.list.length);
        st.cfg.Brain.model.list = [];
      }
      if (hadList) render(node, st.cfg);
      var pane = node.querySelector('.s-pane[data-pane="Brain"]');
      var inp = pane && pane.querySelector('input[data-cfg="Brain.model"]');
      if (inp) {
        inp.title = 'Список моделей недоступен: ' + msg;
        var grp = inp.closest('.s-group');
        if (grp && grp.parentNode) {
          var note = pane.querySelector('.s-brain-models-err');
          if (!note) {
            note = document.createElement('div');
            note.className = 's-brain-models-err';
            grp.parentNode.insertBefore(note, grp.nextSibling);
          }
          note.style.cssText = 'font-size:12px;color:#e2564f;margin:-4px 0 8px 8px';
          note.textContent = 'Список моделей недоступен: ' + msg;
        }
      }
      if (window.console && console.warn) console.warn('[settings] brain models:', err);
    });
  }

  // Поля секции Brain по провайдеру (как в jsconfig.tpl): у opencode нет key
  // (авторизация — password), у openai/deepseek нет password и agent, у ollama
  // только url/model/key. max_tokens/temperature/history — только у
  // OpenAI-совместимых (chat/completions); timeout — у всех. none — только provider.
  var BRAIN_COMMON_FIELDS = ['reasoning_effort', 'timeout', 'mcp', 'mcp_url', 'system_prompt'];
  var BRAIN_OPENAI_FIELDS = ['max_tokens', 'temperature', 'history'];
  var BRAIN_FIELDS = {
    opencode: ['url', 'model', 'password', 'agent'],
    openai: ['url', 'model', 'key'].concat(BRAIN_OPENAI_FIELDS),
    deepseek: ['url', 'model', 'key'].concat(BRAIN_OPENAI_FIELDS),
    ollama: ['url', 'model', 'key'].concat(BRAIN_OPENAI_FIELDS)
  };
  // Поля, которые хранятся в пресете провайдера (см. provider.list в tpl).
  var BRAIN_PRESET_FIELDS = {
    opencode: ['url', 'password', 'agent'],
    openai: ['url', 'key'],
    deepseek: ['url', 'key'],
    ollama: ['url']
  };
  function brainProvider(b) {
    var pv = b && b.provider;
    return (pv && typeof pv === 'object') ? String(pv.val || 'none') : String(pv || 'none');
  }
  // Прячет поля Brain, не относящиеся к выбранному провайдеру.
  function applyBrainVisibility(node) {
    var st = node && node._state;
    if (!st || !st.cfg || !st.cfg.Brain) return;
    var b = st.cfg.Brain;
    var provider = brainProvider(b);
    var own = BRAIN_FIELDS[provider] || [];
    var allowed = provider === 'none' ? ['provider'] : ['provider'].concat(BRAIN_COMMON_FIELDS, own);
    var pane = node.querySelector('.s-pane[data-pane="Brain"]');
    if (!pane) return;
    Object.keys(b).forEach(function (k) {
      if (k === 'provider') return;
      var inp = pane.querySelector('[data-cfg="Brain.' + k + '"]');
      var grp = inp && inp.closest('.s-group');
      if (grp) grp.style.display = allowed.indexOf(k) >= 0 ? '' : 'none';
    });
  }

  // Текущие поля Brain сохраняем в пресет выбранного провайдера, чтобы
  // правки (url/model/key/...) не терялись при переключении провайдера.
  // Пишем только поля этого провайдера; лишние ключи старой схемы убираем.
  function syncBrainPreset(node) {
    var st = node && node._state;
    if (!st || !st.cfg) return;
    var b = st.cfg.Brain;
    if (!b) return;
    var pv = b.provider;
    if (!pv || typeof pv !== 'object' || !Array.isArray(pv.list)) return;
    var name = brainProvider(b);
    var keep = BRAIN_PRESET_FIELDS[name];
    if (!keep) return;
    var preset = null;
    for (var i = 0; i < pv.list.length; i++) {
      var it = pv.list[i];
      if (!it || typeof it !== 'object') continue;
      if (Object.keys(it)[0] === name) { preset = it[name]; break; }
    }
    if (!preset) return;
    keep.forEach(function (k) {
      preset[k] = b[k] == null ? '' : String(b[k]);
    });
    ['key', 'password', 'agent'].forEach(function (k) {
      if (keep.indexOf(k) < 0) delete preset[k];
    });
    if (b.model && typeof b.model === 'object') preset.model = b.model.val == null ? '' : String(b.model.val);
    if (b.reasoning_effort && typeof b.reasoning_effort === 'object') {
      preset.reasoning_effort = b.reasoning_effort.val == null ? 'none' : String(b.reasoning_effort.val);
    }
  }

  // Часовой пояс бэкенда (APP.TZ): в конфиге — IANA-имя или смещение, в
  // списке — понятные подписи. Пусто = пояс ОС (системный).
  var TZ_OPTIONS = [
    { val: '', label: 'Системный (пояс ОС)' },
    { val: 'UTC', label: 'UTC (UTC+0)' },
    { val: 'Europe/Kaliningrad', label: 'Калининград (UTC+2)' },
    { val: 'Europe/Moscow', label: 'Москва (UTC+3)' },
    { val: 'Europe/Samara', label: 'Самара (UTC+4)' },
    { val: 'Asia/Yekaterinburg', label: 'Екатеринбург (UTC+5)' },
    { val: 'Asia/Omsk', label: 'Омск (UTC+6)' },
    { val: 'Asia/Novosibirsk', label: 'Новосибирск (UTC+7)' },
    { val: 'Asia/Krasnoyarsk', label: 'Красноярск (UTC+7)' },
    { val: 'Asia/Irkutsk', label: 'Иркутск (UTC+8)' },
    { val: 'Asia/Yakutsk', label: 'Якутск (UTC+9)' },
    { val: 'Asia/Vladivostok', label: 'Владивосток (UTC+10)' },
    { val: 'Asia/Magadan', label: 'Магадан (UTC+11)' },
    { val: 'Asia/Kamchatka', label: 'Камчатка (UTC+12)' }
  ];
  function tzFieldHtml(val) {
    var cur = String((val && typeof val === 'object' ? val.val : val) || '');
    var opts = TZ_OPTIONS.slice();
    var known = false;
    for (var i = 0; i < opts.length; i++) if (opts[i].val === cur) known = true;
    if (cur && !known) opts.unshift({ val: cur, label: cur + ' (вручную)' });
    var html = '';
    for (var j = 0; j < opts.length; j++) {
      html += '<div class="s-opt' + (opts[j].val === cur ? ' cur' : '') + '" data-val="' + esc(opts[j].val) + '">' + esc(opts[j].label) + '</div>';
    }
    return '<div class="s-group"><label>Часовой пояс</label>' +
      '<div class="s-combo"><input data-cfg="APP.TZ" value="' + esc(cur) + '" autocomplete="off" placeholder="IANA или смещение">' +
      '<button type="button" class="s-pick" tabindex="-1" title="Выбрать из списка">▾</button>' +
      '<div class="s-drop" hidden>' + html + '</div></div></div>';
  }

  function fieldHtml(section, prop, val) {
    if (prop.indexOf('button') === 0) {
      var act = (val && val.onClick) || '';
      var blabel = (val && val.label) || prop;
      return '<div class="s-group s-btn-row"><button data-action="' + act + '">' + esc(blabel) + '</button></div>';
    }
    // APP.TZ — выпадающий список поясов: IANA руками печатать не надо.
    if (section === 'APP' && prop === 'TZ') return tzFieldHtml(val);
    // Alice_STT/VAD/TTS: комбо, список достраивается из mDNS + "Интернал".
    if (section === 'Alice' && aliceKind(prop)) return aliceFieldHtml(section, prop, val);
    if (val && typeof val === 'object' && 'val' in val) {
      var list = val.list || [];
      var cur = String(val.val == null ? '' : val.val);
      var isBoard = isBoardList(list);
      var names = isBoard ? boardNames(list) : list.map(String);
      // Дедуп: данные после миграции могут содержать плату дважды
      // (старый и новый пресет) — показываем первое вхождение.
      names = names.filter(function (s, i) { return names.indexOf(s) === i; });
      var opts = names.map(function (s) {
        return '<div class="s-opt' + (s === cur ? ' cur' : '') + '" data-val="' + esc(s) + '">' + esc(s) + '</div>';
      }).join('');
      var ph = (isBoard && !cur) ? ' placeholder="выберите из списка…"' : '';
      return '<div class="s-group"><label>' + prop + '</label>' +
        '<div class="s-combo"><input data-cfg="' + section + '.' + prop + '" value="' + esc(val.val) + '" autocomplete="off"' + ph + '>' +
        '<button type="button" class="s-pick" tabindex="-1" title="Выбрать из списка">▾</button>' +
        '<div class="s-drop" hidden>' + opts + '</div></div></div>';
    }
    return '<div class="s-group"><label>' + prop + '</label><input data-cfg="' + section + '.' + prop + '" value="' + esc(val || '') + '"></div>';
  }

  function selectTab(node, tab) {
    node._state.active = tab;
    node.querySelectorAll('.s-tab').forEach(function (el) { el.classList.toggle('active', el.dataset.tab === tab); });
    node.querySelectorAll('.s-pane').forEach(function (el) { el.classList.toggle('active', el.dataset.pane === tab); });
  }

  function saveAll(node) {
    if (!node._state.cfg) return;
    node.querySelectorAll('[data-cfg]').forEach(function (el) {
      if (el.tagName === 'INPUT') setByPath(node, el.dataset.cfg, el.value);
    });
    syncBrainPreset(node);
    if (typeof SaveJson === 'function') SaveJson('/jsconfig.txt', JSON.stringify(node._state.cfg));
    console.log('[settings] save:', JSON.stringify(node._state.cfg));
  }

  // ---------------- Yandex auth ----------------
  function startYaAuth(node) {
    if (node.querySelector('.ya-backdrop')) return;
    var st = node._state;
    var bd = document.createElement('div');
    bd.className = 'ya-backdrop';
    bd.innerHTML = '<div class="ya-modal">' +
      '<div class="ya-tabs"><button data-ya="qr" data-i18n="ya.qr">QR-код</button><button data-ya="cookie" data-i18n="ya.cookie">Cookie</button>' +
      '<button class="ya-close" data-ya="close" data-i18n="ya.close">✕</button></div>' +
      '<div class="ya-pane" data-ya-pane="qr"><h3 data-i18n="ya.qr_title">Авторизация по QR</h3><div class="ya-center" data-ya-progress></div><p data-ya-status data-i18n="ya.qr_wait">Загрузка QR-кода…</p></div>' +
      '<div class="ya-pane" data-ya-pane="cookie"><h3 data-i18n="ya.cookie_title">Авторизация через Cookie</h3>' +
      '<ol><li data-i18n="ya.cookie_step1">Откройте https://yandex.ru/iot и авторизуйтесь</li><li data-i18n="ya.cookie_step2">F12 → Application → Storage → Cookies → https://yandex.ru</li><li data-i18n="ya.cookie_step3">Скопируйте Session_id и вставьте ниже</li></ol>' +
      '<input type="text" placeholder="Session_id" data-ya-sess><button data-ya="cookie-ok" data-i18n="ya.ok">OK</button></div></div>';
    document.body.appendChild(bd);
    if (window.L) L.applyLang(bd, 'settings');

    bd.addEventListener('click', function (e) {
      var b = e.target.closest('[data-ya]');
      if (!b) return;
      var k = b.dataset.ya;
      if (k === 'close') return endYaAuth(node, bd);
      if (k === 'qr' || k === 'cookie') {
        bd.querySelectorAll('.ya-pane').forEach(function (p) { p.classList.toggle('active', p.dataset.yaPane === k); });
        bd.querySelectorAll('.ya-tabs button').forEach(function (t) { t.classList.toggle('active', t.dataset.ya === k); });
        if (k === 'qr') startPoll(node, bd); else stopPoll(node);
      }
      if (k === 'cookie-ok') {
        var sid = (bd.querySelector('[data-ya-sess]') || {}).value || '';
        if (sid.length > 100) { setInput(node, 'Ya.ya_Sid', btoa('Session_id=' + sid)); endYaAuth(node, bd); }
        else alert(L.t ? L.t('settings', 'ya.err_sess') : 'Session_id некорректен');
      }
    });
    startPoll(node, bd);
  }

  function startPoll(node, bd) {
    var st = node._state;
    if (!st) return;
    if (st.yaPoll) clearInterval(st.yaPoll);
    st.onYa = function (data) { onYaLogin(node, bd, data); };
    if (window.eventE) { window.eventE.off('yaLogin'); window.eventE.on('yaLogin', st.onYa); }
    if (window.WSsend) window.WSsend('yaLogin');
    st.yaPoll = setInterval(function () { if (window.WSsend) window.WSsend('yaLoginPoll'); }, 3000);
  }
  function stopPoll(node) { var st = node._state; if (st && st.yaPoll) { clearInterval(st.yaPoll); st.yaPoll = null; } }

  function onYaLogin(node, bd, data) {
    var prog = bd.querySelector('[data-ya-progress]');
    var sts = bd.querySelector('[data-ya-status]');
    if (!data) return;
    if (data.svg) {
      prog.innerHTML = (String(data.svg).indexOf('data:image') === 0
        ? '<img src="' + data.svg + '" style="width:256px;height:256px">' : data.svg);
      if (sts) sts.textContent = L.t ? L.t('settings', 'ya.qr_scan') : 'Отсканируйте QR в приложении Яндекс';
    }
    if (data.native_default_email) {
      setInput(node, 'Ya.ya_Import', '1');
      if (data.session_id) setInput(node, 'Ya.ya_Sid', btoa('Session_id=' + data.session_id));
      else if (data.sid) setInput(node, 'Ya.ya_Sid', data.sid);
      if (data.x_token) setInput(node, 'Ya.ya_Token', data.x_token);
      endYaAuth(node, bd);
    }
    if (data.error) {
      if (String(data.error).indexOf('not scanned yet') >= 0) { if (sts) sts.textContent = L.t ? L.t('settings', 'ya.qr_pending') : 'Ожидание сканирования…'; }
      else { if (sts) sts.textContent = 'Ошибка: ' + data.error; }
    }
  }

  function endYaAuth(node, bd) {
    var st = node._state;
    if (st && st.yaPoll) clearInterval(st.yaPoll); if (st) st.yaPoll = null;
    if (window.eventE && st && st.onYa) window.eventE.off('yaLogin', st.onYa);
    if (bd && bd.parentNode) bd.parentNode.removeChild(bd);
  }

  function regYa(node) {
    var get = function (k) { var el = node.querySelector('[data-cfg="Ya.' + k + '"]'); return el ? el.value : ''; };
    var ok = get('ya_Enable') === '1' && get('ac_id') !== '' && get('ac_login') !== '' && get('ac_pass') !== '';
    if (!ok) { alert(L.t ? L.t('settings', 'ya.err_reg') : 'активируйте ya_Enable 1, заполните ac_id/ac_login/ac_pass и сохраните'); return; }
    if (window._yaHubState && window._yaHubState !== 'online') {
      alert('Хаб Ya переподключается (' + window._yaHubState + '), подождите online и повторите');
      return;
    }
    if (window.WSsend) window.WSsend('regYandex');
  }

  function applyYaState(node, state) {
    window._yaHubState = state;
    var btn = node.querySelector('[data-action="yaRegister"]');
    if (btn) {
      btn.disabled = (state !== 'online');
      btn.style.opacity = (state === 'online') ? '' : '0.5';
      btn.title = (state === 'online') ? '' : ('хаб: ' + state);
    }
    var pane = node.querySelector('[data-pane="Ya"]');
    if (pane) {
      var hint = pane.querySelector('[data-ya-state]');
      if (!hint) {
        hint = document.createElement('div');
        hint.setAttribute('data-ya-state', '1');
        hint.style.cssText = 'font-size:12px;opacity:.8;margin-bottom:8px';
        pane.insertBefore(hint, pane.firstChild);
      }
      var label = state === 'online' ? '● хаб подключён' : (state === 'connecting' ? '… подключение...' : '○ хаб офлайн');
      hint.textContent = 'Ya: ' + label;
    }
  }

  // ---------------- register ----------------
  window.WinEngine.register({
    id: 'settings',
    title: 'Настройки',
    label: 'Настройки',
    icon: '<img src="/static/icons/settings.svg" alt="">',
    single: true,

    template: '<div class="window hidden" data-x="40" data-y="20" data-w="680" data-h="480">' +
      '<style>' + CSS + '</style>' +
      '<div class="window-head"><span class="wtitle title" data-i18n="ui.title">Настройки</span>' +
      '<div class="c-tools"><button class="cbtn" data-action="save" data-i18n="ui.save_title" title="Сохранить"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/></svg></button></div>' +
      '<div class="wbtns"><button class="wbtn min" data-waction="min">–</button>' +
      '<button class="wbtn max" data-waction="max">▢</button>' +
      '<button class="wbtn" data-waction="close">✕</button></div></div>' +
      '<div class="window-body"><div class="win-settings">' +
      '<div class="s-menu" data-role="menu"></div>' +
      '<div class="s-content" data-role="content"></div>' +
      '</div></div></div>',

    setup(node, opts) {
      // opts.tab — открыть сразу нужный раздел (например, cluster → Alice).
      node._state = { cfg: null, active: (opts && opts.tab) || null, yaPoll: null, onCfg: null, onYa: null };
      if (window.L) L.ready('settings').then(function () { L.applyLang(node, 'settings'); });

      // socket.js сам шлёт loadConfig в onOpen; подписка постоянная — любой повторный
      // loadConfig/переподключение обновляет окно. Именованная функция — чтобы снять в destroy.
      node._state.onCfg = function (data) { render(node, data); applyYaState(node, window._yaHubState || 'offline'); };
      if (window.eventE) window.eventE.on('jsconfig', node._state.onCfg);
      node._state.onYaState = function (state) { applyYaState(node, state); };
      if (window.eventE) window.eventE.on('yaState', node._state.onYaState);
      applyYaState(node, window._yaHubState || 'offline');
      if (typeof window.WSsend === 'function' && window.websocket && window.websocket.readyState === 1) {
        window.WSsend('yaStateGet');
      } else if (window.eventE) {
        // сокет ещё не открыт — запросим состояние при первом wsopen
        node._state.onWsOpen = function () { if (window.WSsend) window.WSsend('yaStateGet'); };
        window.eventE.on('wsopen', node._state.onWsOpen);
      }
      if (typeof window.WSsend === 'function' && window.websocket && window.websocket.readyState === 1) {
        window.WSsend('loadConfig');
      }

      function closeDrops() { node.querySelectorAll('.s-drop').forEach(function (d) { d.hidden = true; }); }
      function toggleDrop(combo) {
        if (!combo) return;
        var drop = combo.querySelector('.s-drop');
        if (!drop) return;
        var willOpen = drop.hidden;
        closeDrops();
        if (willOpen) drop.hidden = false;
      }
      function markCur(combo, v) {
        combo.querySelectorAll('.s-opt').forEach(function (o) { o.classList.toggle('cur', o.dataset.val === v); });
      }

      node.addEventListener('click', function (e) {
        var tab = e.target.closest('[data-tab]');
        if (tab) { closeDrops(); return selectTab(node, tab.dataset.tab); }
        var pick = e.target.closest('.s-pick');
        if (pick) { toggleDrop(pick.closest('.s-combo')); return; }
        var opt = e.target.closest('.s-opt');
        if (opt) {
          var combo = opt.closest('.s-combo');
          var inp = combo && combo.querySelector('input[data-cfg]');
          if (inp) { inp.value = opt.dataset.val; markCur(combo, inp.value); comboCommit(inp.dataset.cfg, inp.value); }
          closeDrops();
          return;
        }
        if (!e.target.closest('.s-combo')) closeDrops();
        var b = e.target.closest('[data-action]');
        if (!b) return;
        var act = b.dataset.action;
        if (act === 'save') return saveAll(node);
        if (act === 'qrLogin') return startYaAuth(node);
        if (act === 'yaRegister') return regYa(node);
        if (act === 'checkUpdate') { if (typeof getUpdate === 'function') getUpdate(); return; }
        if (typeof window[act] === 'function') return window[act]();
      });

      // Коммит значения комбобокса (input + свой выпадающий список): обновить cfg и мгновенные сайд-эффекты.
      // Сайд-эффекты (смена агента/языка/onchange) — только если значение из списка,
      // чтобы опечатка в ручном вводе ничего не ломала до нажатия «Сохранить».
      function comboCommit(key, value) {
        if (!node._state) return;
        var st = node._state;
        st._comboDone = st._comboDone || {};
        if (st._comboDone[key] === value) return;
        st._comboDone[key] = value;
        var arr = key.split('.');
        if (arr[0] === 'Brain' && arr[1] === 'provider') syncBrainPreset(node);
        setByPath(node, key, value);
        if (arr[1] === 'Board' || arr[1] === 'provider') applyBoardPreset(node, arr[0], value, arr[1]); // выбор платы/провайдера — разложить пресет по полям
        if (arr[0] === 'Brain' && arr[1] === 'provider') {
          // Поля и модели нового провайдера: старый список моделей сразу
          // убираем и перерисовываем (иначе в выпадашке остаются модели
          // прошлого провайдера), затем /api/brain/models заполняет комбо
          // заново (render сам зовёт applyBrainVisibility и loadBrainModels).
          var bcfg = st.cfg && st.cfg.Brain;
          if (bcfg && bcfg.model && typeof bcfg.model === 'object') bcfg.model.list = [];
          st._brainModelsKey = '';
          render(node, st.cfg);
        }
        // Ручные правки других полей Board не сбрасывают: пресет — это стартовые
        // значения, дальше пользователь волен менять скорость и т.д., плата остаётся выбранной.
        var o = (st.cfg || {})[arr[0]];
        var entry = o && o[arr[1]];
        var list = entry && entry.list;
        var valid = !list || (isBoardList(list) ? boardNames(list).indexOf(String(value)) >= 0 : list.map(String).indexOf(String(value)) >= 0);
        if (entry && entry.onchange && window[entry.onchange]) { try { window[entry.onchange](value); } catch (_) {} }
        if (arr[0] === 'APP' && arr[1] === 'agent' && value && valid) {
          if (typeof loadAgent === 'function') loadAgent(value); // мгновенная смена агента без перезагрузки
        }
        if (arr[0] === 'APP' && arr[1] === 'Lang' && value && valid && window.L) {
          L.lang = value; // мгновенная смена языка интерфейса
          L.ready('settings').then(function () {
            L.applyLang(document);
            if (window.WinEngine && window.WinEngine.applyLang) window.WinEngine.applyLang();
          });
        }
      }

      node.addEventListener('input', function (e) {
        var inp = e.target.closest && e.target.closest('.s-combo input[data-cfg]');
        if (!inp || !node._state) return;
        // Мгновенная реакция при точном совпадении со списком (выбор из выпадашки
        // или допечатали вручную). change — только при blur/Enter.
        var arr = inp.dataset.cfg.split('.');
        var sec = (node._state.cfg || {})[arr[0]];
        var entry = sec && sec[arr[1]];
        var list = entry && entry.list;
        if (!list) return;
        var names = isBoardList(list) ? boardNames(list) : list.map(String);
        if (names.indexOf(inp.value) >= 0) {
          comboCommit(inp.dataset.cfg, inp.value);
          var combo = inp.closest('.s-combo');
          if (combo) markCur(combo, inp.value);
        }
      });

      node.addEventListener('change', function (e) {
        var inp = e.target.closest && e.target.closest('.s-combo input[data-cfg]');
        if (inp) {
          comboCommit(inp.dataset.cfg, inp.value);
          var combo = inp.closest('.s-combo');
          if (combo) markCur(combo, inp.value);
          return;
        }
        // Правка url/key/password/agent у Brain — перезапросить список моделей
        // (новый ключ/адрес могут открыть другой набор моделей).
        var f = e.target.closest && e.target.closest('input[data-cfg]');
        if (f && node._state && /^Brain\.(url|key|password|agent)$/.test(f.dataset.cfg)) {
          setByPath(node, f.dataset.cfg, f.value);
          node._state._brainModelsKey = '';
          loadBrainModels(node);
        }
      });

      node.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') closeDrops();
      });
      // Клик вне окна настроек — закрыть раскрытый список
      node._state.onDoc = function (ev) { if (!node.contains(ev.target)) closeDrops(); };
      document.addEventListener('pointerdown', node._state.onDoc);
    },

    activate(node, opts) {
      if (!node || !node._state || !opts || !opts.tab) return;
      var sections = Object.keys(node._state.cfg || {});
      if (sections.indexOf(opts.tab) >= 0) selectTab(node, opts.tab);
      else if (!node._state.cfg) node._state.active = opts.tab; // config ещё не пришёл
    },

    destroy(node) {
      var st = node._state;
      if (st && st.yaPoll) clearInterval(st.yaPoll);
      if (window.eventE) {
        if (st && st.onCfg) window.eventE.off('jsconfig', st.onCfg);
        if (st && st.onYa) window.eventE.off('yaLogin', st.onYa);
        if (st && st.onYaState) window.eventE.off('yaState', st.onYaState);
        if (st && st.onWsOpen) window.eventE.off('wsopen', st.onWsOpen);
      }
      if (st && st.onDoc) document.removeEventListener('pointerdown', st.onDoc);
      var bd = node.querySelector('.ya-backdrop');
      if (bd && bd.parentNode) bd.parentNode.removeChild(bd);
      node._state = null;
    }
  });

})();
