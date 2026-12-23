// cluster.js — окно «Кластер»: эта нода, ноды кластера, найденные, сервисы из манифестов.
// Dependencies: window-engine.js (WinEngine), REST /api/cluster/*.
(function () {
  'use strict';

  var CL_REFRESH_MS = 5000;
  var CL_PROG_STALE_MS = 2 * 60 * 1000;

  var CL_CSS =
    '.cl-wrap{position:relative;display:flex;flex-direction:column;height:100%;background:var(--bg);color:var(--text);font-size:13px;overflow:hidden}' +
    '.cl-off{display:flex;align-items:center;gap:8px;margin:10px 12px 0;padding:8px 12px;border-radius:8px;background:var(--bg3);border:1px solid var(--yellow);color:var(--yellow);font-size:12px;flex-shrink:0}' +
    '.cl-self{margin:10px 12px 0;padding:9px 12px;background:var(--bg2);border:1px solid var(--border);border-radius:8px;flex-shrink:0}' +
    '.cl-self-in{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}' +
    '.cl-self-main{min-width:0;flex:1}' +
    '.cl-self-side{display:flex;align-items:center;gap:6px}' +
    '.cl-row{display:flex;align-items:center;gap:8px;flex-wrap:wrap;min-width:0}' +
    '.cl-name{font-size:14px;font-weight:600;color:var(--text)}' +
    '.cl-sub{color:var(--muted);font-size:12px;margin-top:2px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
    '.cl-dot{width:8px;height:8px;border-radius:50%;background:var(--muted);flex-shrink:0}' +
    '.cl-dot.ok{background:var(--green);box-shadow:0 0 5px var(--green)}' +
    '.cl-dot.warn{background:var(--yellow)}' +
    '.cl-badge{font-size:10px;letter-spacing:.04em;text-transform:uppercase;padding:0;color:var(--muted);white-space:nowrap}' +
    '.cl-badge.ok{color:var(--green)}' +
    '.cl-badge.master{color:var(--accent)}' +
    '.cl-btn{font:inherit;font-size:12px;line-height:1;padding:6px 9px;border-radius:5px;border:1px solid var(--border2);background:var(--bg3);color:var(--text);cursor:pointer;white-space:nowrap}' +
    '.cl-btn:hover{background:var(--hover)}' +
    '.cl-btn.sm{font-size:11px;padding:5px 8px}' +
    '.cl-btn.update{color:#cfe2ff;border-color:#35598b;background:#16283f}' +
    '.cl-btn.update:hover{background:#1b3350;border-color:var(--accent)}' +
    '.cl-btn.danger{color:var(--muted);border-color:transparent;background:transparent}' +
    '.cl-btn.danger:hover{color:var(--red);border-color:rgba(239,68,68,.35);background:rgba(239,68,68,.07)}' +
    '.cl-btn[disabled]{opacity:.55;cursor:default}' +
    '.cl-link{font:inherit;font-size:12px;padding:0;border:0;background:none;color:var(--accent);cursor:pointer;text-decoration:underline;text-underline-offset:2px}' +
    '.cl-link:hover{color:#8fb8ff;background:none;border-color:transparent}' +
    '.cl-btn:focus-visible,.cl-link:focus-visible,.cl-toggle:focus-visible,.cl-svc-head:focus-visible{outline:2px solid var(--accent);outline-offset:1px}' +
    '.cl-health{display:flex;align-items:center;flex-wrap:wrap;gap:6px 8px;margin:8px 12px 0;padding:6px 10px;border:1px solid var(--border);border-radius:8px;background:var(--bg3);font-size:12px;color:var(--muted);flex-shrink:0}' +
    '.cl-health b{color:var(--text);font-weight:600}' +
    '.cl-health .cl-sep{color:var(--border2)}' +
    '.cl-health .cl-warn{color:var(--yellow)}' +
    '.cl-health .cl-bad{color:var(--red)}' +
    '.cl-grid{display:grid;grid-template-columns:minmax(280px,.9fr) minmax(360px,1.25fr);gap:12px;flex:1;min-height:0;padding:10px 12px}' +
    '.cl-wrap.cl-narrow .cl-grid{display:flex;flex-direction:column;overflow:auto}' +
    '.cl-panel{display:flex;flex-direction:column;min-height:0;background:var(--bg2);border:1px solid var(--border);border-radius:8px;overflow:hidden}' +
    '.cl-wrap.cl-narrow .cl-panel{min-height:0;flex:none}' +
    '.cl-wrap.cl-narrow .cl-list{overflow:visible;flex:none}' +
    '.cl-phead{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px 12px;background:var(--bg3);border-bottom:1px solid var(--border);font-size:11px;text-transform:uppercase;letter-spacing:.06em;color:var(--muted)}' +
    '.cl-phead-actions{display:flex;align-items:center;gap:6px}' +
    '.cl-phead .cl-btn,.cl-phead .cl-scan-at{text-transform:none;letter-spacing:0}' +
    '.cl-count{font-size:11px;color:var(--muted);letter-spacing:0;text-transform:none}' +
    '.cl-tabs{display:flex;gap:16px;padding:8px 12px 0;border-bottom:1px solid var(--border);flex-shrink:0}' +
    '.cl-tab{flex:0 0 auto;display:flex;align-items:center;gap:5px;font:inherit;font-size:12px;padding:3px 0 7px;border:0;border-bottom:2px solid transparent;background:none;color:var(--muted);cursor:pointer;white-space:nowrap}' +
    '.cl-tab:hover{color:var(--text);background:none;border-color:transparent;border-bottom-color:transparent}' +
    '.cl-tab.active{border-bottom-color:var(--accent);color:var(--text);font-weight:600}' +
    '.cl-list{overflow:auto;padding:8px 12px;flex:1;min-height:0}' +
    '.cl-node{padding:9px 0;border-top:1px solid var(--border)}' +
    '.cl-node:first-child{border-top:0;padding-top:2px}' +
    '.cl-node-head{display:flex;align-items:center;gap:8px;min-width:0}' +
    '.cl-node-name{font-size:13px;font-weight:600;color:var(--text);flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
    '.cl-node-meta{color:var(--muted);font-size:12px;margin-top:3px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
    '.cl-node-caps{color:var(--muted);font-size:12px;margin-top:2px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
    '.cl-node-actions{display:flex;align-items:center;gap:4px;flex-shrink:0}' +
    '.cl-toggle{width:22px;height:20px;background:var(--bg3);border:1px solid var(--border2);color:var(--muted);font-size:11px;line-height:1;padding:0;border-radius:5px;cursor:pointer;flex-shrink:0}' +
    '.cl-toggle:hover{color:var(--text);background:var(--hover);border-color:transparent}' +
    '.cl-node.expanded .cl-toggle{color:var(--accent)}' +
    '.cl-ver-old{color:var(--yellow);font-weight:600}' +
    '.cl-arrow{color:var(--muted)}' +
    '.cl-node-details{margin-top:7px;padding:8px 9px;border:1px solid var(--border);border-radius:6px;background:var(--bg3)}' +
    '.cl-det-row{display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:5px;font-size:12px}' +
    '.cl-det-id{font-family:Consolas,monospace;font-size:11px;color:var(--muted);overflow-wrap:anywhere;word-break:break-all}' +
    '.cl-det-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:4px 12px}' +
    '.cl-det{display:flex;gap:6px;min-width:0;font-size:12px}' +
    '.cl-det-k{color:var(--muted);flex:0 0 auto}' +
    '.cl-det-v{color:var(--text);min-width:0;overflow-wrap:anywhere}' +
    '.cl-det-wide{grid-column:1/-1}' +
    '.cl-prog{margin-top:7px;max-width:280px}' +
    '.cl-bar{height:4px;border-radius:2px;background:var(--bg3);overflow:hidden}' +
    '.cl-bar-fill{height:100%;background:var(--accent);border-radius:2px;transition:width .25s}' +
    '.cl-bar.done .cl-bar-fill{background:var(--green)}' +
    '.cl-bar.bad .cl-bar-fill{background:var(--red)}' +
    '.cl-bar.indet .cl-bar-fill{width:35%!important;animation:clIndet 1.2s ease-in-out infinite}' +
    '.cl-prog.stale .cl-bar-fill{background:var(--yellow)}' +
    '@keyframes clIndet{0%{margin-left:-35%}100%{margin-left:100%}}' +
    '.cl-prog-text{font-size:11px;color:var(--muted);margin-top:3px;line-height:1.35;overflow-wrap:anywhere}' +
    '.cl-prog.bad .cl-prog-text{color:var(--red)}' +
    '.cl-prog.done .cl-prog-text{color:var(--green)}' +
    '.cl-prog.stale .cl-prog-text{color:var(--yellow)}' +
    '.cl-empty{color:var(--muted);font-size:12px;line-height:1.5;padding:6px 0}' +
    '.cl-empty code{color:var(--muted);background:var(--bg3);border:1px solid var(--border);border-radius:4px;padding:0 4px}' +
    '.cl-svc-list{overflow:auto;flex:1;min-height:0;padding:0}' +
    '.cl-svc-group{border-top:1px solid var(--border)}' +
    '.cl-svc-group:first-child{border-top:0}' +
    '.cl-svc-head{display:flex;align-items:center;gap:8px;width:100%;padding:10px 12px;border:0;background:none;color:var(--text);text-align:left;font:inherit;font-size:12px;cursor:pointer}' +
    '.cl-svc-head:hover{background:var(--hover);border-color:transparent}' +
    '.cl-svc-kind{font-size:11px;letter-spacing:.05em;text-transform:uppercase;color:var(--muted);font-weight:600;flex:1}' +
    '.cl-svc-count{font-size:12px;color:var(--muted);white-space:nowrap}' +
    '.cl-svc-count.ok{color:var(--green)}' +
    '.cl-svc-count.warn{color:var(--yellow)}' +
    '.cl-svc-chev{font-size:10px;color:var(--muted);width:10px;text-align:center}' +
    '.cl-svc-rows{padding:0 12px 8px}' +
    '.cl-svc-row{display:flex;align-items:center;gap:8px;padding:4px 0;font-size:12px}' +
    '.cl-svc-name{font-weight:600}' +
    '.cl-svc-host{color:var(--muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
    '.cl-svc-state{margin-left:auto;font-size:11px;color:var(--muted);white-space:nowrap}' +
    '.cl-svc-state.off{color:#c98a8a}' +
    '.cl-svc-none{color:var(--muted);font-size:12px;padding:4px 0}' +
    '.cl-svc-hint{font-size:11px;color:var(--muted);padding:7px 12px 9px;border-top:1px solid var(--border);line-height:1.45;flex-shrink:0}' +
    '.cl-scan-at{font-size:11px;color:var(--muted);white-space:nowrap}' +
    '.cl-status{min-height:20px;padding:0 14px 6px;color:var(--muted);font-size:12px;flex-shrink:0}' +
    '.cl-status.bad{color:var(--red)}';

  var CL_BODY =
    '<div class="cl-wrap">' +
    '<div id="cl_off" class="cl-off" style="display:none">Обнаружение выключено в конфиге (<code>Cluster.enable = "0"</code>) — ноды не видны. Включите его и перезапустите ноду.</div>' +
    '<div id="cl_self" class="cl-self"></div>' +
    '<div id="cl_health" class="cl-health" style="display:none"></div>' +
    '<div class="cl-grid">' +
    '<div class="cl-panel">' +
    '<div class="cl-phead"><span>Ноды</span><span id="cl_nodes_sum" class="cl-count"></span></div>' +
    '<div id="cl_tabs" class="cl-tabs" style="display:none">' +
    '<button id="cl_tab_paired" class="cl-tab active" onclick="clSetTab(\'paired\')">В кластере <span id="cl_n_paired" class="cl-count">0</span></button>' +
    '<button id="cl_tab_found" class="cl-tab" onclick="clSetTab(\'found\')">Найденные <span id="cl_n_found" class="cl-count">0</span></button>' +
    '</div>' +
    '<div id="cl_nodes" class="cl-list"></div>' +
    '</div>' +
    '<div class="cl-panel">' +
    '<div class="cl-phead"><span>Сервисы</span>' +
    '<span class="cl-phead-actions">' +
    '<span id="cl_svc_at" class="cl-scan-at"></span>' +
    '<button id="cl_svc_scan_btn" class="cl-btn sm" onclick="clRescanServices()" title="Искать сервисы в сети по mDNS">↻ Сканировать</button>' +
    '</span></div>' +
    '<div id="cl_svc" class="cl-svc-list"></div>' +
    '<div class="cl-svc-hint">Выбор TTS / ASR / VAD — в <button type="button" class="cl-link" onclick="clOpenAliceSettings()">Настройки → Alice</button>. Здесь — только найденное в сети.</div>' +
    '</div>' +
    '</div>' +
    '<div id="cl_status" class="cl-status"></div>' +
    '</div>';

  function clNewState() {
    return {
      data: null, services: null, timer: null, flashTimer: 0, node: null,
      progress: {}, updateH: null, tab: 'paired', ro: null, expanded: {},
      svcOpen: {}, latest: '', latestAt: 0, infoSig: '', svcSig: '',
      lastFetch: 0, scanning: false, scanTimer: 0, visH: null
    };
  }

  var cl_state = clNewState();

  // ── утилиты ──────────────────────────────────────────────────────────────
  function clEsc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function clHost(addr) {
    var s = String(addr || '').trim();
    if (!s) return '';
    if (s.charAt(0) === '[') {
      var e = s.indexOf(']');
      if (e > 0) return s.slice(1, e);
    }
    var i = s.lastIndexOf(':');
    // Одно двоеточие — host:port. Голый IPv6 (несколько двоеточий) не режем.
    return (i > 0 && s.indexOf(':') === i) ? s.slice(0, i) : s;
  }

  function clAgo(iso) {
    var t = Date.parse(iso);
    if (isNaN(t)) return '—';
    var sec = Math.max(0, Math.round((Date.now() - t) / 1000));
    if (sec < 3) return 'только что';
    if (sec < 60) return sec + ' с назад';
    var m = Math.floor(sec / 60);
    if (m < 60) return m + ' мин назад';
    var h = Math.floor(m / 60);
    if (h < 24) return h + ' ч назад';
    return Math.floor(h / 24) + ' дн назад';
  }

  function clUptime(sec) {
    sec = Math.max(0, Math.floor(Number(sec) || 0));
    if (sec < 60) return sec + ' с';
    var m = Math.floor(sec / 60);
    if (m < 60) return m + ' мин';
    var h = Math.floor(m / 60);
    if (h < 24) return h + ' ч' + (m % 60 ? ' ' + (m % 60) + ' мин' : '');
    return Math.floor(h / 24) + ' дн' + (h % 24 ? ' ' + (h % 24) + ' ч' : '');
  }

  function clRoleLabel(role) {
    if (role === 'hub') return 'хаб';
    if (role === 'leaf') return 'лист';
    if (role === 'standalone') return 'одиночная';
    return role || '—';
  }

  function clRoleTitle(role) {
    if (role === 'hub') return 'hub — центр управления';
    if (role === 'leaf') return 'leaf — нода с Zigbee-координатором';
    if (role === 'standalone') return 'standalone — одиночная нода';
    return role ? 'роль ' + role : '';
  }

  function clPlural(n, one, few, many) {
    var n10 = n % 10, n100 = n % 100;
    if (n10 === 1 && n100 !== 11) return one;
    if (n10 >= 2 && n10 <= 4 && (n100 < 12 || n100 > 14)) return few;
    return many;
  }

  function clCapsSummary(caps) {
    if (!caps) return '';
    var bits = [];
    if (caps.devices) bits.push(caps.devices + ' ' + clPlural(caps.devices, 'устройство', 'устройства', 'устройств'));
    if (caps.speakers) bits.push(caps.speakers + ' ' + clPlural(caps.speakers, 'колонка', 'колонки', 'колонок'));
    if (caps.alice) bits.push('Алиса (' + caps.alice + ')');
    if (caps.zigbee) bits.push('Zigbee');
    if (caps.ble) bits.push('BLE');
    return bits.join(' · ');
  }

  function clCapsTitle(caps) {
    if (!caps) return '';
    var bits = [];
    if (caps.deviceTypes) {
      Object.keys(caps.deviceTypes).sort().forEach(function (k) {
        bits.push(k + ' ' + caps.deviceTypes[k]);
      });
    }
    if (caps.alice) bits.push('Алиса: ' + caps.alice);
    return bits.join(' · ');
  }

  function clSelfIsMaster(d) {
    return !!(d && d.masterId && d.self && d.masterId === d.self.node);
  }

  function clFindPeer(node) {
    var list = (cl_state.data && cl_state.data.peers) || [];
    for (var i = 0; i < list.length; i++) {
      if (list[i].node === node) return list[i];
    }
    return null;
  }

  function clOutdatedNodes(d) {
    var latest = cl_state.latest || '';
    if (!latest || !d) return [];
    return (d.peers || []).filter(function (p) {
      return p.state === 'paired' && p.node !== d.masterId && (p.ver || '') !== latest;
    });
  }

  // ── прогресс обновления/перезапуска ──────────────────────────────────────
  function clProgInfo(msg) {
    if (!msg) return null;
    msg = String(msg);
    if (msg.indexOf('restart|') === 0) return { pct: null, text: msg.slice(8) || 'перезапуск…' };
    var m = /updateProgress\|downPercent\|(\d+)/.exec(msg);
    if (m) return { pct: parseInt(m[1], 10), text: 'обновление ' + m[1] + '%' };
    if (/updateProgress\|downStart/.test(msg)) return { pct: null, text: 'загрузка обновления…' };
    if (/updateProgress\|downComplete/.test(msg)) return { pct: 100, text: 'загрузка завершена' };
    if (/updateProgress\|checksumOk/.test(msg)) return { pct: 100, text: 'контрольная сумма верна' };
    if (/updateProgress\|step\|install/.test(msg)) return { pct: 100, text: 'установка' };
    if (/updateProgress\|step\|restartNeeded/.test(msg)) return { pct: 100, text: 'нужен перезапуск' };
    if (/updateProgress\|step\|replaceDone/.test(msg)) return { pct: 100, text: 'файл заменён, нужен перезапуск' };
    if (/^готово/.test(msg)) return { pct: 100, text: 'готово', done: true };
    if (/^ошибка/i.test(msg)) return { pct: 100, text: msg, bad: true };
    if (/Checking for updates/.test(msg)) return { pct: null, text: 'проверка обновлений…' };
    if (/Local version is up-to-date/.test(msg)) return { pct: 100, text: 'уже обновлено', done: true };
    if (/Current version/.test(msg)) return { pct: null, text: 'есть новая версия' };
    return { pct: null, text: msg };
  }

  function clProgStale(pr) {
    if (!pr) return false;
    var info = clProgInfo(pr.msg);
    return !!(info && !info.done && !info.bad && Date.now() - pr.at > CL_PROG_STALE_MS);
  }

  function clProgBusy(pr) {
    if (!pr) return false;
    if (Date.now() - pr.at > CL_PROG_STALE_MS) return false;
    var info = clProgInfo(pr.msg);
    // «готово» тоже держит кнопки, пока нода не перезапустилась и не пришла
    // с новой версией (или окно не решит, что вестей нет 2 минуты).
    return !!(info && !info.bad);
  }

  function clProgStart(node, msg) {
    var p = clFindPeer(node);
    cl_state.progress[node] = {
      msg: String(msg || ''),
      at: Date.now(),
      baseUptime: (p && Number(p.uptime)) || 0
    };
  }

  function clProgClear(node) {
    delete cl_state.progress[node];
  }

  // Завершённое обновление (версия догнала latest) или вернувшаяся после
  // перезапуска нода сбрасывают прогресс. Для рестарта сравниваем uptime с
  // исходным — иначе только что поднятая нода (uptime < 120) сбросила бы статус
  // ещё до того, как реально перезапустится.
  function clSyncProgress(d) {
    var changed = false;
    Object.keys(cl_state.progress).forEach(function (nodeID) {
      var pr = cl_state.progress[nodeID];
      if (!pr) return;
      if (Date.now() - pr.at > 10 * 60 * 1000) {
        delete cl_state.progress[nodeID];
        changed = true;
        return;
      }
      var p = null;
      var peers = (d && d.peers) || [];
      for (var i = 0; i < peers.length; i++) {
        if (peers[i].node === nodeID) { p = peers[i]; break; }
      }
      if (!p) return; // нода временно пропала — прогресс ждёт её возвращения
      var doneVersion = cl_state.latest && p.ver === cl_state.latest;
      var restarted = false;
      if (String(pr.msg || '').indexOf('restart|') === 0 && p.uptime > 0) {
        restarted = pr.baseUptime > 0 ? p.uptime < pr.baseUptime : p.uptime < 120;
      }
      if (doneVersion || restarted) {
        delete cl_state.progress[nodeID];
        changed = true;
      }
    });
    return changed;
  }

  function clProgBar(node) {
    var pr = cl_state.progress[node];
    var p = clProgInfo(pr && pr.msg);
    if (!p) return '';
    var stale = clProgStale(pr);
    var pct = p.pct;
    var barCls = 'cl-bar' + (p.done ? ' done' : p.bad ? ' bad' : (pct == null && !stale ? ' indet' : ''));
    var w = pct == null ? (stale ? 100 : 35) : Math.max(2, Math.min(100, pct));
    var boxCls = 'cl-prog' + (p.done ? ' done' : p.bad ? ' bad' : stale ? ' stale' : '');
    var text = p.text;
    if (stale) text += ' · нет вестей больше 2 мин, можно повторить';
    return '<div class="' + boxCls + '" title="' + clEsc(text) + '">' +
      '<div class="' + barCls + '"><div class="cl-bar-fill" style="width:' + w + '%"></div></div>' +
      '<div class="cl-prog-text">' + clEsc(text) + '</div></div>';
  }

  function clSetNodeProgress(node) {
    var rows = document.querySelectorAll('#cl_nodes .cl-node');
    var row = null;
    for (var i = 0; i < rows.length; i++) {
      if (rows[i].getAttribute('data-node') === node) { row = rows[i]; break; }
    }
    if (!row) return;
    var old = row.querySelector('.cl-prog');
    var html = clProgBar(node);
    if (old) {
      if (html) old.outerHTML = html; else old.parentNode.removeChild(old);
    } else if (html) {
      row.insertAdjacentHTML('beforeend', html);
    }
  }

  function clFetchJSON(url, opts) {
    opts = opts || {};
    if (!opts.cache) opts.cache = 'no-store';
    return fetch(url, opts).then(function (r) {
      return r.text().then(function (t) {
        var d = null;
        try { d = JSON.parse(t); } catch (e) {}
        if (!r.ok) {
          var err = new Error((d && d.error) || ('HTTP ' + r.status));
          err.status = r.status;
          err.data = d;
          throw err;
        }
        return d;
      });
    });
  }

  function clFlash(text, ok) {
    var el = document.getElementById('cl_status');
    if (!el) return;
    el.textContent = text || '';
    el.className = 'cl-status' + (ok === false ? ' bad' : '');
    if (cl_state.flashTimer) clearTimeout(cl_state.flashTimer);
    cl_state.flashTimer = setTimeout(function () {
      if (el) el.textContent = '';
    }, 6000);
  }

  // ── данные ───────────────────────────────────────────────────────────────
  function clPaused() {
    if (document.hidden) return true;
    var n = cl_state.node;
    return !!(n && (n.classList.contains('minimized') || n.classList.contains('hidden')));
  }

  // Подписи, меняющиеся со временем (lastSeen, uptime, время скана), в сигнал
  // не входят: их обновляет clUpdateLiveText без пересборки DOM.
  function clInfoSig(d) {
    if (!d || !d.self) return '';
    var s = d.self;
    return JSON.stringify({
      enabled: !!d.enabled,
      masterId: d.masterId || '',
      self: {
        node: s.node, name: s.name, ver: s.ver, role: s.role, state: s.state,
        http: s.http, ws: s.ws, priority: s.priority, term: s.term, proto: s.proto
      },
      caps: d.caps || null,
      peers: (d.peers || []).map(function (p) {
        return {
          node: p.node, name: p.name, ver: p.ver, role: p.role, state: p.state,
          http: p.http, ws: p.ws, priority: p.priority, term: p.term, proto: p.proto,
          addr: p.addr, caps: p.caps || null
        };
      })
    });
  }

  function clServicesSig(d) {
    if (!d) return '';
    return JSON.stringify({
      providers: (d.providers || []).map(function (p) {
        return {
          id: p.id, name: p.name, addr: p.addr, path: p.path,
          signed: p.signed, online: p.online, error: p.error || '', manifest: p.manifest
        };
      })
    });
  }

  window.clRefresh = function () {
    if (!cl_state.node || !cl_state.node.isConnected) return;
    if (clPaused()) return;
    cl_state.lastFetch = Date.now();

    clFetchJSON('/api/cluster/info').then(function (d) {
      if (!cl_state.node || !cl_state.node.isConnected) return;
      var sig = clInfoSig(d);
      var changed = sig !== cl_state.infoSig;
      cl_state.data = d;
      cl_state.infoSig = sig;
      var progChanged = clSyncProgress(d);
      var hasProgress = (d.peers || []).some(function (p) { return !!cl_state.progress[p.node]; });
      if (changed || progChanged || hasProgress) clRender();
      else clUpdateLiveText();
    }).catch(function (e) {
      clFlash('Нет связи с сервером: ' + e.message, false);
    });

    clFetchJSON('/api/cluster/services').then(function (d) {
      if (!cl_state.node || !cl_state.node.isConnected) return;
      var sig = clServicesSig(d);
      var changed = sig !== cl_state.svcSig;
      cl_state.services = d;
      cl_state.svcSig = sig;
      if (changed) clRenderServices();
      else clUpdateLiveText();
    }).catch(function () {});
    clRefreshLatest(false);
  };

  // Тег последнего релиза GitHub: нужен для кнопок «Обновить». Кэш на клиенте
  // 5 минут, на сервере — 10 (окно опрашивает info каждые 5 с).
  function clRefreshLatest(force) {
    if (!force && cl_state.latestAt && Date.now() - cl_state.latestAt < 5 * 60 * 1000) return;
    clFetchJSON('/api/cluster/update/check').then(function (d) {
      var tag = (d && d.tag) ? String(d.tag) : '';
      var changed = tag !== cl_state.latest;
      cl_state.latest = tag;
      cl_state.latestAt = Date.now();
      if (changed && cl_state.data) {
        clRenderNodes(cl_state.data);
        clRenderHealth(cl_state.data);
      }
    }).catch(function () {
      cl_state.latestAt = Date.now();
    });
  }

  function clUpdateLiveText() {
    var byNode = {};
    ((cl_state.data && cl_state.data.peers) || []).forEach(function (p) { byNode[p.node] = p; });
    var rows = document.querySelectorAll('#cl_nodes .cl-node[data-node]');
    for (var i = 0; i < rows.length; i++) {
      var p = byNode[rows[i].getAttribute('data-node')];
      if (!p) continue;
      var ago = rows[i].querySelector('[data-ago]');
      if (ago) {
        ago.setAttribute('data-ago', p.lastSeen || '');
        ago.textContent = clAgo(p.lastSeen);
      }
      var up = rows[i].querySelector('[data-uptime]');
      if (up) {
        up.setAttribute('data-uptime', String(Number(p.uptime) || 0));
        up.textContent = clUptime(p.uptime);
      }
    }
    clUpdateScanUi();
  }

  // ── эта нода и ноды ──────────────────────────────────────────────────────
  function clRender() {
    var d = cl_state.data;
    if (!d || !d.self) return;

    var off = document.getElementById('cl_off');
    if (off) off.style.display = d.enabled ? 'none' : 'flex';

    clRenderSelf(d);
    clRenderNodes(d);
    clRenderHealth(d);
  }

  function clRenderSelf(d) {
    var el = document.getElementById('cl_self');
    if (!el) return;
    var self = d.self;
    var isMaster = !!(d.masterId && d.masterId === self.node);
    var selfPaired = self.state === 'paired';
    var host = location.hostname || '';
    var addr = host ? host + ':' + (self.http || '8081') : (self.http || '');
    var tip = [clRoleTitle(self.role), self.ver || '—'];
    if (self.priority) tip.push('приоритет ' + self.priority);
    if (self.term) tip.push('term ' + self.term);
    var capsText = clCapsSummary(d.caps);
    var capsTitle = clCapsTitle(d.caps);
    var metaBits = [
      clRoleLabel(self.role),
      self.ver || '',
      self.term ? 'term ' + self.term : '',
      addr,
      capsText
    ].filter(Boolean);
    var sub = metaBits.join(' · ');
    var subTitle = tip.concat(capsTitle ? [capsTitle] : []).filter(Boolean).join(' · ');

    el.innerHTML = '' +
      '<div class="cl-self-in">' +
      '<div class="cl-self-main">' +
      '<div class="cl-row">' +
      '<span class="cl-dot ' + (selfPaired ? 'ok' : 'warn') + '"></span>' +
      '<span class="cl-name">' + clEsc(self.name || '—') + '</span>' +
      (isMaster ? '<span class="cl-badge master">Мастер</span>' : '') +
      '</div>' +
      '<div class="cl-sub" title="' + clEsc(subTitle) + '">' + clEsc(sub) + '</div>' +
      '</div>' +
      '<div class="cl-self-side">' +
      '<button class="cl-btn sm" onclick="clRefresh()" title="Обновить данные">↻</button>' +
      '</div>' +
      '</div>';
  }

  function clRenderHealth(d) {
    var el = document.getElementById('cl_health');
    if (!el) return;
    var bits = [];
    var selfIsMaster = clSelfIsMaster(d);
    var master = null;
    if (d.masterId) {
      if (d.self && d.self.node === d.masterId) master = d.self;
      else master = clFindPeer(d.masterId);
    }

    if (d.masterId) {
      var masterName = master ? (master.name || master.node) : String(d.masterId).slice(0, 8) + '…';
      var masterTerm = (master && master.term) ? ' · term ' + clEsc(String(master.term)) : '';
      bits.push('<span><span class="cl-dot ok"></span> <b>Мастер:</b> ' + clEsc(masterName) + masterTerm + '</span>');
    } else {
      bits.push('<span><span class="cl-dot warn"></span> <b class="cl-warn">Мастер не выбран</b> — нет живого хаба с общим паролем</span>');
    }

    var terms = {};
    if (d.self && d.self.term) terms[String(d.self.term)] = true;
    (d.peers || []).forEach(function (p) {
      if (p.state === 'paired' && p.term) terms[String(p.term)] = true;
    });
    var termKeys = Object.keys(terms);
    if (termKeys.length > 1) {
      bits.push('<span class="cl-warn">term расходится: ' + clEsc(termKeys.join(', ')) + '</span>');
    }

    var outdated = clOutdatedNodes(d);
    if (cl_state.latest && outdated.length) {
      var readyToUpdate = outdated.filter(function (p) {
        return !clProgBusy(cl_state.progress[p.node]);
      });
      bits.push('<span class="cl-warn"><b>' + outdated.length + ' ' +
        clPlural(outdated.length, 'нода отстаёт', 'ноды отстают', 'нод отстают') +
        '</b> от ' + clEsc(cl_state.latest) + '</span>');
      if (selfIsMaster && readyToUpdate.length) {
        bits.push('<button type="button" class="cl-link" onclick="clUpdateOutdated()">Обновить все</button>');
      }
    }

    if (!selfIsMaster && d.masterId) {
      var mName = master ? (master.name || master.node) : '';
      bits.push('<span>Управление — в интерфейсе мастера' + (mName ? ' «' + clEsc(mName) + '»' : '') + '</span>');
    }

    el.innerHTML = bits.join('<span class="cl-sep">·</span>');
    el.title = 'Мастер — хаб с наименьшим priority; при равенстве — с меньшим nodeID. term — срок мастерства: больше — актуальнее.';
    el.style.display = 'flex';
  }

  function clNodeDetails(p) {
    var host = clHost(p.addr);
    var port = p.http || '8081';
    var capsTitle = clCapsTitle(p.caps);
    var up = Number(p.uptime) || 0;
    function row(k, v) {
      return '<div class="cl-det"><span class="cl-det-k">' + k + '</span><span class="cl-det-v">' + v + '</span></div>';
    }
    return '<div class="cl-node-details">' +
      '<div class="cl-det-row"><span class="cl-det-k">nodeID</span>' +
      '<code class="cl-det-id">' + clEsc(p.node || '—') + '</code>' +
      '<button type="button" class="cl-link" data-nodeid="' + clEsc(p.node || '') + '" onclick="clCopyNode(this)">копировать</button></div>' +
      '<div class="cl-det-grid">' +
      row('роль', clEsc(clRoleLabel(p.role))) +
      row('приоритет', p.priority == null ? '—' : clEsc(String(p.priority))) +
      row('term', p.term ? clEsc(String(p.term)) : '—') +
      row('версия', clEsc(p.ver || '—')) +
      row('uptime', '<span data-uptime="' + up + '">' + clEsc(clUptime(up)) + '</span>') +
      row('протокол', p.proto ? clEsc('v' + p.proto) : '—') +
      row('HTTP', clEsc((host || '—') + ':' + port)) +
      row('WS', p.ws ? clEsc(String(p.ws)) : '—') +
      (capsTitle ? '<div class="cl-det cl-det-wide"><span class="cl-det-k">состав</span><span class="cl-det-v">' + clEsc(capsTitle) + '</span></div>' : '') +
      '</div>' +
      '</div>';
  }

  function clRenderNodes(d) {
    var peers = (d.peers || []).slice();
    var paired = peers.filter(function (p) { return p.state === 'paired'; });
    var found = peers.filter(function (p) { return p.state !== 'paired'; });
    if (!found.length && cl_state.tab === 'found') cl_state.tab = 'paired';

    var n1 = document.getElementById('cl_n_paired');
    var n2 = document.getElementById('cl_n_found');
    if (n1) n1.textContent = String(paired.length);
    if (n2) n2.textContent = String(found.length);
    var sum = document.getElementById('cl_nodes_sum');
    if (sum) {
      var outN = clOutdatedNodes(d).length;
      sum.textContent = paired.length
        ? paired.length + ' в кластере' + (cl_state.latest && outN
          ? ' · ' + outN + ' ' + clPlural(outN, 'отстаёт', 'отстают', 'отстают')
          : '')
        : 'только эта нода';
    }
    var tabs = document.getElementById('cl_tabs');
    if (tabs) tabs.style.display = found.length ? 'flex' : 'none';

    var tab = cl_state.tab === 'found' ? 'found' : 'paired';
    var tabPaired = document.getElementById('cl_tab_paired');
    var tabFound = document.getElementById('cl_tab_found');
    if (tabPaired) tabPaired.className = 'cl-tab' + (tab === 'paired' ? ' active' : '');
    if (tabFound) tabFound.className = 'cl-tab' + (tab === 'found' ? ' active' : '');

    var list = tab === 'found' ? found : paired;
    var box = document.getElementById('cl_nodes');
    if (box) {
      var scrollTop = box.scrollTop;
      box.innerHTML = list.length
        ? list.map(function (p) { return clNodeCard(p, d, tab === 'paired'); }).join('')
        : '<div class="cl-empty">' + (tab === 'found'
          ? 'Нод с тем же паролем, но без подключения к мастеру, нет.'
          : 'Пока только эта нода.') + '</div>';
      box.scrollTop = scrollTop;
    }
  }

  function clNodeCard(p, d, paired) {
    var host = clHost(p.addr);
    var port = p.http || '8081';
    var isMaster = !!(d.masterId && d.masterId === p.node);
    var selfIsMaster = clSelfIsMaster(d);
    var latest = cl_state.latest || '';
    var pr = cl_state.progress[p.node] || null;
    var busy = clProgBusy(pr);
    var outdated = paired && !!latest && (p.ver || '') !== latest;
    var canUpdate = outdated && selfIsMaster && p.node !== d.masterId && !busy;
    var canRestart = paired && selfIsMaster && p.node !== d.masterId && !busy;
    var badge = isMaster ? '<span class="cl-badge master">Мастер</span>' : '';
    var expanded = !!cl_state.expanded[p.node];

    var ver = clEsc(p.ver || '—');
    if (outdated) {
      ver = '<span class="cl-ver-old" title="Отстаёт от последнего релиза">' + ver +
        '</span> <span class="cl-arrow">→</span> ' + clEsc(latest);
    }
    var meta = [
      clEsc(clRoleLabel(p.role)),
      ver,
      clEsc(host + ':' + port),
      '<span data-ago="' + clEsc(p.lastSeen || '') + '">' + clEsc(clAgo(p.lastSeen)) + '</span>'
    ].join(' · ');

    var tip = [clRoleTitle(p.role)];
    if (p.priority) tip.push('приоритет ' + p.priority);
    if (p.term) tip.push('term ' + p.term);
    var capsText = clCapsSummary(p.caps);
    var capsTitle = clCapsTitle(p.caps);

    var actions = '';
    if (canUpdate) {
      actions += '<button class="cl-btn sm update" data-node="' + clEsc(p.node) + '" onclick="clUpdateNode(this)" ' +
        'title="Обновить до ' + clEsc(latest) + '">Обновить</button>';
    }
    if (canRestart) {
      actions += '<button class="cl-btn sm danger" data-node="' + clEsc(p.node) + '" onclick="clRestartNode(this)" ' +
        'title="Перезапустить ноду">Рестарт</button>';
    }
    actions += '<button class="cl-btn sm" data-host="' + clEsc(host) + '" data-port="' + clEsc(port) + '" ' +
      'onclick="clOpenUi(this)" title="Открыть веб-интерфейс">Открыть ↗</button>';

    return '' +
      '<div class="cl-node' + (expanded ? ' expanded' : '') + '" data-node="' + clEsc(p.node) + '">' +
      '<div class="cl-node-head">' +
      '<span class="cl-dot ' + (paired ? 'ok' : 'warn') + '"></span>' +
      '<span class="cl-node-name" title="' + clEsc(p.name || '') + '">' + clEsc(p.name || '—') + '</span>' +
      badge +
      '<span class="cl-node-actions">' +
      '<button type="button" class="cl-toggle" data-node="' + clEsc(p.node) + '" ' +
      'aria-expanded="' + (expanded ? 'true' : 'false') + '" title="Подробнее о ноде" onclick="clToggleNode(this)">▾</button>' +
      actions + '</span></div>' +
      '<div class="cl-node-meta" title="' + clEsc(tip.filter(Boolean).join(' · ')) + '">' + meta + '</div>' +
      (capsText ? '<div class="cl-node-caps" title="' + clEsc(capsTitle) + '">' + clEsc(capsText) + '</div>' : '') +
      (expanded ? clNodeDetails(p) : '') +
      clProgBar(p.node) +
      '</div>';
  }

  function clFocusNodeToggle(node) {
    var btns = document.querySelectorAll('#cl_nodes .cl-toggle');
    for (var i = 0; i < btns.length; i++) {
      if (btns[i].getAttribute('data-node') === node) {
        try { btns[i].focus(); } catch (e) {}
        return;
      }
    }
  }

  window.clSetTab = function (tab) {
    cl_state.tab = tab === 'found' ? 'found' : 'paired';
    if (cl_state.data) clRenderNodes(cl_state.data);
  };

  window.clToggleNode = function (el) {
    var node = el && el.getAttribute ? el.getAttribute('data-node') : '';
    if (!node) return;
    cl_state.expanded[node] = !cl_state.expanded[node];
    if (!cl_state.expanded[node]) delete cl_state.expanded[node];
    if (cl_state.data) clRenderNodes(cl_state.data);
    clFocusNodeToggle(node);
  };

  function clCopyFallback(text) {
    try {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      var ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return ok;
    } catch (e) {
      return false;
    }
  }

  window.clCopyNode = function (btn) {
    var text = btn && btn.getAttribute ? btn.getAttribute('data-nodeid') : '';
    if (!text) return;
    function done() {
      clFlash('nodeID скопирован');
      if (btn && btn.isConnected) {
        var old = btn.textContent;
        btn.textContent = '✓ скопировано';
        setTimeout(function () { if (btn.isConnected) btn.textContent = old; }, 1200);
        try { btn.focus(); } catch (e) {}
      }
    }
    function failed() { clFlash('Не удалось скопировать nodeID', false); }
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function' && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(done).catch(function () {
        if (clCopyFallback(text)) done(); else failed();
      });
    } else if (clCopyFallback(text)) done();
    else failed();
  };

  window.clUpdateNode = function (el) {
    var node = el && el.getAttribute ? el.getAttribute('data-node') : el;
    if (!node) return;
    var p = clFindPeer(node);
    var latest = cl_state.latest || '';
    var name = p ? (p.name || p.node) : node;
    if (typeof window.confirm === 'function' && !window.confirm(
      'Обновить ноду «' + name + '»' + (latest ? ' до ' + latest : '') + '? После установки она перезапустится.'
    )) return;
    clSendUpdate([node], latest);
  };

  function clSendUpdate(nodes, latest) {
    nodes = (nodes || []).filter(Boolean);
    if (!nodes.length) return;
    nodes.forEach(function (node) { clProgStart(node, 'updateProgress|downStart'); });
    if (cl_state.data) clRenderNodes(cl_state.data);
    clFetchJSON('/api/cluster/update', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ nodes: nodes })
    }).then(function (d) {
      if (!d || !d.sent) {
        nodes.forEach(clProgClear);
        clFlash('Нода недоступна по каналу /peer — команда не ушла', false);
      } else {
        if (d.tag) cl_state.latest = String(d.tag);
        clFlash(nodes.length > 1
          ? ('Обновление отправлено: ' + d.sent + ' из ' + nodes.length)
          : ('Обновление отправлено: ' + (d.tag || latest)));
      }
      if (cl_state.data) { clRenderNodes(cl_state.data); clRenderHealth(cl_state.data); }
    }).catch(function (e) {
      nodes.forEach(clProgClear);
      clFlash('Ошибка обновления: ' + e.message, false);
      if (cl_state.data) { clRenderNodes(cl_state.data); clRenderHealth(cl_state.data); }
    });
  }

  window.clUpdateOutdated = function () {
    var d = cl_state.data;
    if (!d) return;
    if (!clSelfIsMaster(d)) { clFlash('Обновление нод доступно только с мастера', false); return; }
    var latest = cl_state.latest || '';
    if (!latest) { clFlash('Версия для обновления ещё не получена', false); return; }
    var targets = clOutdatedNodes(d).filter(function (p) { return !clProgBusy(cl_state.progress[p.node]); });
    if (!targets.length) { clFlash('Нет доступных для обновления нод'); return; }
    var names = targets.map(function (p) { return p.name || p.node; }).join(', ');
    if (typeof window.confirm === 'function' && !window.confirm(
      'Обновить ' + targets.length + ' ' + clPlural(targets.length, 'ноду', 'ноды', 'нод') +
      ' до ' + latest + '? Они перезапустятся.\n' + names
    )) return;
    clSendUpdate(targets.map(function (p) { return p.node; }), latest);
  };

  window.clRestartNode = function (el) {
    var node = el && el.getAttribute ? el.getAttribute('data-node') : el;
    if (!node) return;
    var p = clFindPeer(node);
    var name = p ? (p.name || p.node) : node;
    if (typeof window.confirm === 'function' && !window.confirm(
      'Перезапустить ноду «' + name + '»? Она будет недоступна несколько секунд.'
    )) return;
    clProgStart(node, 'restart|перезапуск…');
    if (cl_state.data) clRenderNodes(cl_state.data);
    clFetchJSON('/api/cluster/restart', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ nodes: [node] })
    }).then(function (d) {
      if (!d || !d.sent) {
        clProgClear(node);
        clFlash('Нода недоступна по каналу /peer — команда не ушла', false);
      } else {
        clFlash('Команда перезапуска отправлена');
      }
      if (cl_state.data) { clRenderNodes(cl_state.data); clRenderHealth(cl_state.data); }
    }).catch(function (e) {
      clProgClear(node);
      clFlash('Ошибка перезапуска: ' + e.message, false);
      if (cl_state.data) { clRenderNodes(cl_state.data); clRenderHealth(cl_state.data); }
    });
  };

  // ── сервисы: сворачиваемые группы (read-only) ─────────────────────────────
  function clRenderServices() {
    var box = document.getElementById('cl_svc');
    if (!box) return;
    var d = cl_state.services;
    if (!d) return;

    var titles = {
      tts: 'Синтез речи', asr: 'Распознавание речи',
      vad: 'Детектор речи', llm: 'Языковая модель', other: 'Другие сервисы'
    };
    var groups = { tts: [], asr: [], vad: [], llm: [], other: [] };
    (d.providers || []).forEach(function (p) {
      ((p.manifest && p.manifest.services) || []).forEach(function (s) {
        var kind = String(s.kind || '').toLowerCase();
        if (!groups[kind]) kind = 'other';
        groups[kind].push({ p: p, s: s });
      });
    });
    var kinds = ['tts', 'asr', 'vad'];
    Object.keys(groups).forEach(function (k) {
      if (kinds.indexOf(k) < 0 && groups[k].length) kinds.push(k);
    });

    var html = kinds.map(function (k) {
      var arr = (groups[k] || []).slice().sort(function (a, b) {
        var an = String(clHost(a.p.addr) || a.p.name || a.p.id);
        var bn = String(clHost(b.p.addr) || b.p.name || b.p.id);
        if (an !== bn) return an.localeCompare(bn, undefined, { numeric: true });
        return String(a.s.id || '').localeCompare(String(b.s.id || ''));
      });
      var onlineN = arr.filter(function (it) { return it.p.online !== false; }).length;
      var count;
      if (!arr.length) count = 'не найден';
      else if (!onlineN) count = 'все офлайн (' + arr.length + ')';
      else count = onlineN + ' из ' + arr.length + ' в сети';
      var open = !!cl_state.svcOpen[k];
      var countCls = 'cl-svc-count' + (arr.length && onlineN === arr.length ? ' ok' : onlineN ? ' warn' : '');
      var rows = '';
      if (open) {
        rows = arr.length ? arr.map(function (it) {
          var online = it.p.online !== false;
          var meta = clHost(it.p.addr) || it.p.name || it.p.id || '';
          return '<div class="cl-svc-row" title="' + clEsc((it.p.name || '') + (it.p.error ? ' · ' + it.p.error : '')) + '">' +
            '<span class="cl-dot' + (online ? ' ok' : '') + '"></span>' +
            '<span class="cl-svc-name">' + clEsc(String(it.s.id || k)) + '</span>' +
            '<span class="cl-svc-host">' + clEsc(meta) + '</span>' +
            '<span class="cl-svc-state' + (online ? '' : ' off') + '">' + (online ? 'онлайн' : 'офлайн') + '</span>' +
            '</div>';
        }).join('') : '<div class="cl-svc-none">Сервис не найден в сети.</div>';
      }
      return '<div class="cl-svc-group">' +
        '<button type="button" class="cl-svc-head" data-kind="' + clEsc(k) + '" ' +
        'aria-expanded="' + (open ? 'true' : 'false') + '" onclick="clSvcToggle(this)">' +
        '<span class="cl-svc-kind">' + clEsc(titles[k] || k.toUpperCase()) + '</span>' +
        '<span class="' + countCls + '">' + clEsc(count) + '</span>' +
        '<span class="cl-svc-chev">' + (open ? '▾' : '▸') + '</span></button>' +
        (open ? '<div class="cl-svc-rows">' + rows + '</div>' : '') +
        '</div>';
    }).join('');

    box.innerHTML = html;
    clUpdateScanUi();
  }

  function clFocusSvc(kind) {
    var box = document.getElementById('cl_svc');
    if (!box) return;
    var btns = box.querySelectorAll('.cl-svc-head');
    for (var i = 0; i < btns.length; i++) {
      if (btns[i].getAttribute('data-kind') === kind) {
        try { btns[i].focus(); } catch (e) {}
        return;
      }
    }
  }

  window.clSvcToggle = function (el) {
    var kind = el && el.getAttribute ? el.getAttribute('data-kind') : '';
    if (!kind) return;
    cl_state.svcOpen[kind] = !cl_state.svcOpen[kind];
    if (!cl_state.svcOpen[kind]) delete cl_state.svcOpen[kind];
    clRenderServices();
    clFocusSvc(kind);
  };

  function clUpdateScanUi() {
    var at = cl_state.services && cl_state.services.at;
    var atEl = document.getElementById('cl_svc_at');
    if (atEl) atEl.textContent = at ? ('скан ' + clAgo(at)) : '';
    var btn = document.getElementById('cl_svc_scan_btn');
    if (btn) {
      btn.disabled = !!cl_state.scanning;
      btn.textContent = cl_state.scanning ? '↻ Сканирую…' : '↻ Сканировать';
    }
  }

  window.clRescanServices = function () {
    if (cl_state.scanning) return;
    cl_state.scanning = true;
    clUpdateScanUi();
    clFetchJSON('/api/cluster/services/rescan', { method: 'POST' }).then(function () {
      clFlash('Ищу сервисы в сети…');
      cl_state.scanTimer = setTimeout(function () {
        cl_state.scanTimer = 0;
        cl_state.scanning = false;
        clUpdateScanUi();
        clRefresh();
      }, 6000);
      setTimeout(clRefresh, 1200);
      setTimeout(clRefresh, 4000);
    }).catch(function (e) {
      cl_state.scanning = false;
      clUpdateScanUi();
      clFlash('Скан не запустился: ' + e.message, false);
    });
  };

  window.clOpenAliceSettings = function () {
    if (window.WinEngine && typeof window.WinEngine.open === 'function') {
      try {
        window.WinEngine.open('settings', { tab: 'Alice' });
      } catch (e) {
        clFlash('Не удалось открыть настройки: ' + e.message, false);
      }
    } else {
      clFlash('Откройте Настройки → Alice');
    }
  };

  // ── действия ─────────────────────────────────────────────────────────────
  window.clOpenUi = function (el) {
    var host = el && el.getAttribute ? el.getAttribute('data-host') : String(el || '');
    var port = el && el.getAttribute ? el.getAttribute('data-port') : arguments[1];
    if (!host) return;
    if (host.indexOf(':') >= 0 && host.charAt(0) !== '[') host = '[' + host + ']';
    window.open('http://' + host + ':' + (port || '8081'), '_blank', 'noopener');
  };

  // ── адаптация под ширину окна ────────────────────────────────────────────
  var cl_layoutBound = false;

  function clApplyWidth() {
    if (!cl_state.node || !cl_state.node.isConnected) return;
    var wrap = cl_state.node.querySelector('.cl-wrap');
    if (!wrap) return;
    wrap.classList.toggle('cl-narrow', wrap.clientWidth < 880);
    // Окно развернули после свёрнутого состояния — подтянуть свежие данные.
    if (!clPaused() && cl_state.lastFetch && Date.now() - cl_state.lastFetch > CL_REFRESH_MS) clRefresh();
  }

  function clBindLayout() {
    if (cl_layoutBound) return;
    cl_layoutBound = true;
    if (window.WinEngine && typeof window.WinEngine.on === 'function') {
      window.WinEngine.on('layout', clApplyWidth);
    }
    window.addEventListener('resize', clApplyWidth);
  }

  function clWatchWidth(node) {
    clUnwatchWidth();
    var wrap = node && node.querySelector('.cl-wrap');
    if (!wrap) return;
    clApplyWidth();
    clBindLayout();
    if (typeof ResizeObserver === 'undefined') return;
    cl_state.ro = new ResizeObserver(clApplyWidth);
    cl_state.ro.observe(wrap);
  }

  function clUnwatchWidth() {
    if (cl_state.ro) {
      try { cl_state.ro.disconnect(); } catch (e) {}
      cl_state.ro = null;
    }
  }

  // ── регистрация окна ─────────────────────────────────────────────────────
  window.WinEngine && window.WinEngine.register({
    id: 'cluster',
    title: 'Кластер',
    label: 'Кластер',
    icon: '<img src="/static/icons/cluster.svg" alt="">',
    single: true,
    template: '<div class="window hidden" data-x="120" data-y="50" data-w="1040" data-h="560">' +
      '<style>' + CL_CSS + '</style>' +
      '<div class="window-head"><span class="wtitle title">Кластер ZESP</span>' +
      '<div class="wbtns"><button class="wbtn min" data-waction="min">–</button>' +
      '<button class="wbtn max" data-waction="max">▢</button>' +
      '<button class="wbtn" data-waction="close">✕</button></div></div>' +
      '<div class="window-body" style="padding:0;overflow:hidden">' + CL_BODY + '</div>' +
      '</div>',
    setup: function (node) {
      if (cl_state.timer) clearInterval(cl_state.timer);
      if (cl_state.flashTimer) clearTimeout(cl_state.flashTimer);
      if (cl_state.scanTimer) clearTimeout(cl_state.scanTimer);
      if (cl_state.visH) document.removeEventListener('visibilitychange', cl_state.visH);
      if (window.eventE && cl_state.updateH) eventE.off('clusterUpdate', cl_state.updateH);

      cl_state = clNewState();
      cl_state.node = node;
      clWatchWidth(node);

      cl_state.visH = function () { if (!document.hidden) clRefresh(); };
      document.addEventListener('visibilitychange', cl_state.visH);

      // Прогресс обновления нод приходит из wsSend мастера.
      cl_state.updateH = function (ev) {
        if (!ev || !ev.node) return;
        var prev = cl_state.progress[ev.node];
        var wasBusy = clProgBusy(prev);
        var base = prev ? prev.baseUptime : ((clFindPeer(ev.node) || {}).uptime || 0);
        cl_state.progress[ev.node] = {
          msg: String(ev.msg || ''),
          at: Date.now(),
          baseUptime: base
        };
        var nowBusy = clProgBusy(cl_state.progress[ev.node]);
        var final = /restartNeeded|replaceDone|^готово|^ошибка/.test(ev.msg || '');
        if (!cl_state.data) return;
        if (!prev || final || wasBusy !== nowBusy) clRenderNodes(cl_state.data);
        else clSetNodeProgress(ev.node);
      };
      if (window.eventE) eventE.on('clusterUpdate', cl_state.updateH);

      clRefresh();
      if (cl_state.timer) clearInterval(cl_state.timer);
      cl_state.timer = setInterval(clRefresh, CL_REFRESH_MS);
    },
    destroy: function () {
      if (cl_state.timer) clearInterval(cl_state.timer);
      if (cl_state.flashTimer) clearTimeout(cl_state.flashTimer);
      if (cl_state.scanTimer) clearTimeout(cl_state.scanTimer);
      if (window.eventE && cl_state.updateH) eventE.off('clusterUpdate', cl_state.updateH);
      if (cl_state.visH) document.removeEventListener('visibilitychange', cl_state.visH);
      clUnwatchWidth();
      cl_state = clNewState();
    }
  });
})();
