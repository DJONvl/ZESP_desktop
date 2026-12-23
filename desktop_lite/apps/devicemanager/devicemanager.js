// devicemanager.js — "Device Manager" widget (port of static/apps/deviceManager.app to WinEngine).
// Depends on: socket.js (deviceList/eventE/WSsend), widgets.js (getIconSvg/getDeviceClass/widgetEvnt),
// zesp-globals.js (groups). M2PC windows wJoin/wGroup/wBind/wAbout → modal panels inside the window.

(function () {
  var CSS = `
.dm{display:flex;flex-direction:column;height:100%;min-height:0;position:relative;overflow:hidden;background:var(--bg);color:var(--text)}
.dm *{box-sizing:border-box}
.dm-toolbar{display:flex;align-items:center;gap:6px;flex-wrap:wrap;padding:6px 8px;border-bottom:1px solid var(--border);background:var(--bg3);flex-shrink:0}
.dm-head-actions .dm-btn{padding:3px 8px;line-height:18px;white-space:nowrap}
.tb-more-menu .dm-btn{display:flex;width:100%;justify-content:flex-start;text-align:left;padding:6px 10px;border-radius:5px;border:1px solid transparent;background:transparent}
.tb-more-menu .dm-btn.tb-hidden{display:flex}
.tb-more-menu .dm-btn:hover{background:var(--hover);border-color:var(--border2)}
.dm-search-wrap{position:relative;flex:1;min-width:110px;display:flex}
.dm-search{flex:1;min-width:0;background:var(--bg);border:1px solid var(--border2);border-radius:6px;color:var(--text);padding:6px 26px 6px 10px;font-size:13px;outline:none}
.dm-search-clear{position:absolute;right:8px;top:50%;transform:translateY(-50%);cursor:pointer;color:var(--faint);font-size:14px;line-height:1;display:none;user-select:none}
.dm-search-clear:hover{color:var(--red)}
.dm-local{display:flex;align-items:center;gap:5px;font-size:12px;color:var(--muted);cursor:pointer;user-select:none;white-space:nowrap;flex-shrink:0}
.dm-local input{accent-color:var(--accent);cursor:pointer}
.dm-btn{background:var(--bg3);color:var(--text);border:1px solid var(--border2);border-radius:6px;padding:5px 9px;font-size:12px;cursor:pointer}
.dm-btn:hover{border-color:var(--accent);background:var(--hover)}
.dm-table-wrap{flex:1;min-height:0;overflow:auto;position:relative}
.dm-statusbar{flex-shrink:0;display:flex;align-items:center;gap:12px;padding:5px 10px;border-top:1px solid var(--border);background:var(--bg3);font-size:11px;color:var(--faint)}
.dm-table{width:100%;border-collapse:collapse;font-size:13px}
.dm-table thead{position:sticky;top:0;z-index:5;background:var(--bg3)}
.dm-table th{padding:6px 8px;text-align:left;font-weight:700;color:var(--muted);font-size:11px;text-transform:uppercase;letter-spacing:.3px;border-bottom:1px solid var(--border);border-right:1px solid var(--border)}
.dm-table td{padding:5px 8px;border-bottom:1px solid var(--border2);border-right:1px solid var(--border);vertical-align:middle}
.dm-table .parent-row{background:var(--bg3);font-weight:700;box-shadow:inset 3px 0 0 var(--accent)}
body.light .dm-table .parent-row{background:#e4e9f2}
.dm-table .parent-row:hover{background:var(--hover)}
.dm-table .child-row{background:var(--bg)}
.dm-table .child-row:hover{background:var(--hover)}
.dm-table .col-dt{width:80px;white-space:nowrap}
.dm-table .col-name{min-width:120px}
.dm-table .col-state{min-width:190px}
.dm-table .col-location{min-width:110px;white-space:nowrap}
.dm-table .col-owner{max-width:170px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.dm .owner-dot{display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:6px;vertical-align:middle;flex:0 0 auto}
.dm-table .col-ieee{width:140px;white-space:nowrap;color:var(--faint);font-size:12px}
.dm .expand-icon{display:inline-block;width:16px;cursor:pointer;font-size:12px;margin-right:4px;user-select:none;color:var(--accent)}
.dm .editable-cell{cursor:pointer;position:relative}
.dm .editable-cell:hover{background:rgba(59,130,246,.08)}
.dm .cell-value{display:inline-block;word-break:break-word}
.dm .edit-input{position:absolute;left:0;top:0;margin:0;padding:4px 6px;width:100%;height:100%;border:2px solid var(--accent);border-radius:2px;background:var(--bg2);font-size:13px;outline:none;color:var(--text);box-sizing:border-box}
.dm .menu-dots{cursor:pointer;display:inline-block;padding:0 6px;font-size:16px;line-height:1;color:var(--faint)}
.dm .menu-dots:hover{color:var(--accent)}
.dm-th-sort{cursor:pointer;user-select:none;white-space:nowrap}
.dm-th-sort:hover{color:var(--accent)}
.dm-th-sort .arr{font-size:9px;margin-left:3px;opacity:.75}
.dm-status{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.dm-dot{width:9px;height:9px;border-radius:50%;flex-shrink:0;box-shadow:0 0 0 2px rgba(0,0,0,.18)}
.dm-dot.online{background:var(--green)}
.dm-dot.offline{background:var(--faint)}
.dm-dot.left{background:var(--red)}
.dm-status .txt{font-size:12px;color:var(--muted)}
.dm-status .cnt{font-size:11px;color:var(--faint)}
.dm .toggle-input{display:none!important}
.dm .toggle-switch{display:inline-flex;align-items:center;width:36px;height:18px;background:var(--bg3);border-radius:12px;position:relative;cursor:pointer;flex-shrink:0;border:1px solid var(--border2);vertical-align:middle;transition:background .2s,border-color .2s}
.dm .toggle-switch span{position:absolute;top:2px;left:2px;width:12px;height:12px;background:var(--text);border-radius:50%;transition:left .15s ease}
.dm .toggle-input:checked + label .toggle-switch{background:rgba(34,197,94,.35);border-color:var(--green)}
.dm .toggle-input:checked + label .toggle-switch span{left:20px;background:var(--green)}
.dm-row{display:flex;align-items:center;gap:4px}
.dm-row5{display:flex;align-items:center;gap:5px}
.dm-row3{display:flex;align-items:center;gap:3px;flex-wrap:wrap}
.dm-row-wrap{display:flex;align-items:center;gap:4px;flex-wrap:wrap}
.dm-row-mt{display:flex;align-items:center;gap:4px;margin-top:2px}
.dm-lamp-col{display:flex;flex-direction:column;align-items:flex-start;gap:4px}
.dm-lamp-row{display:inline-flex;align-items:center;gap:8px;min-height:28px}
.dm-lamp-min{min-height:28px}
.dm-step-row{display:inline-flex;align-items:center;gap:3px}
.dm-step-btn{cursor:pointer;background:var(--bg3);border:1px solid var(--border2);border-radius:4px;padding:0 7px;color:var(--text);font-size:13px}
.dm-step-ok{cursor:pointer;background:var(--accent);border:1px solid var(--accent);border-radius:4px;padding:0 7px;color:#fff;font-size:12px}
.dm-fan-row{display:flex;align-items:center;gap:2px;flex-wrap:wrap;margin-top:2px}
.dm-chip{cursor:pointer;border-radius:8px;padding:1px 4px;font-size:10px;color:#fff}
.dm-val-strong{font-size:13px;font-weight:bold}
.dm-val-bold{font-size:11px;font-weight:bold}
.dm-toolrow{display:flex;gap:6px;margin-bottom:8px;flex-wrap:wrap;align-items:center}
.dm-toolrow-mt{display:flex;gap:6px;margin-top:6px;flex-wrap:wrap;align-items:center}
.dm-section{margin:8px 0 4px}
.dm-mb6{margin-bottom:6px}
.dm-row8{display:flex;align-items:center;gap:8px}
.dm-listrow-plain{padding:6px 4px;border-bottom:1px solid var(--border)}
.dm-center{text-align:center;margin-top:12px}
.dm-text-center{text-align:center}
.dm-join-list{height:220px;overflow-y:auto}
.dm-dim{font-size:11px;color:var(--faint)}
.dm-sub{color:var(--faint);font-size:11px}
.dm-val{font-size:11px;color:var(--faint);min-width:26px}
.dm-grow{flex:1;min-width:0}
.dm-listrow{display:flex;align-items:center;gap:8px;padding:6px 4px;border-bottom:1px solid var(--border)}
.dm-mini-btn{cursor:pointer;font-size:12px;padding:0 4px;background:var(--bg3);border-radius:3px}
.dm-slider-s{width:80px}
.dm-slider-m{width:110px}
.dm-slider-t{width:70px}
.dm-table input[type=range]{-webkit-appearance:none;appearance:none;height:5px;border-radius:3px;background:var(--border2);border:none;outline:none;cursor:pointer;vertical-align:middle;flex-shrink:0}
.dm-table input[type=range]::-webkit-slider-thumb{-webkit-appearance:none;width:14px;height:14px;border-radius:50%;background:var(--text);border:2px solid var(--accent);cursor:pointer}
.dm-table select,.dm-table input{background:var(--bg);color:var(--text);border:1px solid var(--border2);border-radius:4px;padding:3px 6px;font-size:12px;outline:none}
.dm-table select:focus{border-color:var(--accent)}
.dm-modal{position:fixed;inset:0;z-index:2147483100;background:rgba(0,0,0,.55);display:none;align-items:center;justify-content:center}
.dm-modal.show{display:flex}
.dm-modal-box{background:var(--bg2);border:1px solid var(--border2);border-radius:12px;box-shadow:0 8px 32px rgba(0,0,0,.5);width:min(460px,94vw);max-height:88vh;display:flex;flex-direction:column}
.dm-modal-head{display:flex;align-items:center;justify-content:space-between;padding:10px 14px;border-bottom:1px solid var(--border);font-weight:700;font-size:14px}
.dm-modal-close{cursor:pointer;color:var(--faint);font-size:18px;padding:0 4px}
.dm-modal-close:hover{color:var(--red)}
.dm-modal-body{padding:12px 14px;overflow-y:auto;flex:1;min-height:0}
.dm-modal-body table{width:100%;border-collapse:collapse;font-size:13px}
.dm-modal-body td{padding:4px;border-bottom:1px solid var(--border);text-align:left}
.dm-modal-body input,.dm-modal-body button,.dm-modal-body select{background:var(--bg);color:var(--text);border:1px solid var(--border2);border-radius:5px;padding:5px 8px;font-size:13px}
.dm-modal-body .dm-tabs{display:flex;gap:4px;margin-bottom:10px}
.dm-modal-body .dm-tab{background:transparent;border:none;padding:4px 2px;margin-right:10px;font-size:13px;color:var(--muted);cursor:pointer;border-bottom:2px solid transparent;transition:color .15s,border-color .15s}
.dm-modal-body .dm-tab:hover{color:var(--text)}
.dm-modal-body .dm-tab.active{color:var(--accent);border-bottom-color:var(--accent);font-weight:600}
.dm-modal-body .dm-scan-btn{background:var(--accent);color:#fff;border-color:var(--accent);font-weight:600;padding:6px 14px;border-radius:6px}
.dm-modal-body .dm-scan-btn:hover{background:var(--accent);filter:brightness(1.12);border-color:var(--accent)}
.dm-modal-body .dm-scan-btn.running{background:var(--red);border-color:var(--red);font-variant-numeric:tabular-nums}
.dm-ble-table{width:100%;border-collapse:collapse;font-size:12px}
.dm-ble-table th{background:var(--bg3);padding:5px 8px;text-align:left;font-size:11px;text-transform:uppercase;color:var(--faint);border-bottom:1px solid var(--border)}
.dm-ble-table td{padding:5px 8px;border-bottom:1px solid var(--border)}
.dm-ble-table button{background:var(--bg3);color:var(--accent);border:1px solid var(--border2);border-radius:4px;padding:4px 8px;font-size:12px;width:100%;text-align:left;cursor:pointer}
.dm-ble-table button:hover{border-color:var(--accent);background:var(--hover)}
.dm-join-scroll{height:280px;overflow-y:auto;margin-top:6px;border-top:1px solid var(--border);padding-top:6px}
.dm-group-table{width:100%;border-collapse:collapse;font-size:13px}
.dm-group-table td{padding:5px;border-bottom:1px solid var(--border);text-align:left}
#dmContextMenu{border:1px solid var(--border2);background:var(--bg2);padding:4px 0;width:170px;position:fixed;font-size:13px;z-index:2147483200;border-radius:8px;box-shadow:0 8px 24px rgba(0,0,0,.35);display:none;overflow:hidden}
#dmContextMenu .itemEl{display:flex;align-items:center;padding:6px 12px;cursor:pointer}
#dmContextMenu .itemEl:hover{background:var(--hover);color:var(--accent)}
#dmContextMenu img{width:24px;height:24px;padding:4px;box-sizing:border-box;background:#3b82f6;border-radius:50%;margin-right:10px}
#dmContextMenu .itemTxt{flex:1}
.dm-clear{cursor:pointer;color:var(--faint);font-size:15px;padding:0 2px 0 6px;user-select:none}
.dm-clear:hover{color:var(--red)}
.dm-loc-drop{position:absolute;left:0;top:100%;min-width:100%;max-height:170px;overflow-y:auto;background:var(--bg2);border:1px solid var(--border2);border-radius:4px;z-index:60;box-shadow:0 4px 12px rgba(0,0,0,.35);display:none}
.dm-loc-item{padding:5px 8px;font-size:13px;cursor:pointer;white-space:nowrap}
.dm-loc-item:hover{background:var(--hover);color:var(--accent)}
@keyframes dmSpin{from{transform:rotate(0)}to{transform:rotate(360deg)}}
`;

  function escapeHtml(str) {
    if (!str && str !== 0) return '';
    return String(str).replace(/[&<>]/g, function (m) {
      if (m === '&') return '&amp;';
      if (m === '<') return '&lt;';
      if (m === '>') return '&gt;';
      return m;
    });
  }

  // t(key, fb, vars) — translation from the devicemgr dictionary (devicemanager folder), fallback to Russian.
  function t(key, fb, vars) {
    if (window.L) {
      var d = L.dicts.devicemgr || {};
      var v = (d[L.lang] && d[L.lang][key]) != null ? d[L.lang][key] : (d.en && d.en[key]);
      if (v != null && vars) {
        Object.keys(vars).forEach(function (k) { v = String(v).replace(new RegExp('\\{' + k + '\\}', 'g'), vars[k]); });
      }
      if (v != null) return v;
    }
    return fb;
  }

  // the server sends UnixMilli, convert to seconds
  function tsSec(ts) {
    ts = Number(ts) || 0;
    if (ts > 1e11) ts = Math.floor(ts / 1000);
    return ts;
  }

  function agoStr(ts) {
    var s = Math.floor(Date.now() / 1000 - tsSec(ts));
    if (s < 0) s = 0;
    if (s < 60) return s + ' ' + t('ago.sec', 'с');
    var m = Math.floor(s / 60);
    if (m < 60) return m + ' ' + t('ago.min', 'мин');
    var h = Math.floor(m / 60);
    if (h < 24) return h + ' ' + t('ago.h', 'ч');
    return Math.floor(h / 24) + ' ' + t('ago.d', 'дн');
  }

  // parent row status: online/offline/left the network + sensor count + last-seen
  function statusInfo(d) {
    var cnt = d.Report ? Object.keys(d.Report).length : 0;
    var cls = 'offline', lbl = t('st.offline', 'Офлайн');
    if (d.DevType === 'GRP') { cls = 'online'; lbl = t('st.online', 'Онлайн'); cnt = (d.Members || []).length; }
    if (d.Leave && d.Leave !== 0) { cls = 'left'; lbl = t('st.left', 'Покинуло сеть'); }
    else if (d.lastSeen && (Date.now() / 1000 - tsSec(d.lastSeen)) < 300) { cls = 'online'; lbl = t('st.online', 'Онлайн'); }
    return { cls: cls, lbl: lbl, cnt: cnt, ago: d.lastSeen ? agoStr(d.lastSeen) : '' };
  }

  function statusHtml(d) {
    var si = statusInfo(d);
    var out = '<span class="dm-dot ' + si.cls + '" title="' + si.lbl + '"></span>';
    // Текст статуса не показываем (точка + title): надписи Онлайн/Офлайн
    // только шумят. Исключение — «Покинуло сеть»: это важное состояние.
    if (si.cls === 'left') out += '<span class="txt">' + si.lbl + '</span>';
    if (si.cnt) out += '<span class="cnt">· ' + si.cnt + ' ' + t('st.sensors', 'датч.') + '</span>';
    if (si.ago) out += '<span class="cnt ago">· ' + si.ago + '</span>';
    return out;
  }

  function getRoleInfo(rep) {
    var raw = rep.role || '';
    var ampIdx = raw.indexOf('&');
    if (ampIdx !== -1) {
      var roleBase = raw.substring(0, ampIdx).trim();
      var classObj = (rep.class && Object.keys(rep.class).length) ? rep.class : null;
      if (!classObj) { try { classObj = JSON.parse(raw.substring(ampIdx + 1)); } catch (e) { classObj = {}; } }
      return { roleBase: roleBase, classObj: classObj || {} };
    }
    return { roleBase: raw.trim(), classObj: rep.class || {} };
  }

  // ── device widget (port of deviceManager._vidget) ────────────────
  function widgetHtml(device, key, value) {
    try {
      // Groups without reports: optimistic state from grpState (set by widgetEvnt),
      // otherwise every table rerender drops controls to default. Copy — leave deviceList alone.
      if (device.DevType === 'GRP' && window.grpState) {
        var sv = window.grpState[device.IEEE + '#' + key];
        if (sv !== undefined) value = Object.assign({}, value, { parsed: sv, val: sv });
      }
      var ri = getRoleInfo(value);
      var role = ri.roleBase, attr = ri.classObj;
      // Lamp roles have split (light_onoff/light_level/light_color/light_color_temp),
      // but the branch below is one — case 'light'. Normalize as in widgets.js,
      // remembering the original role for unit selection.
      var lightKind = role;
      if (role === 'light_onoff' || role === 'light_level' || role === 'light_color' || role === 'light_color_temp') role = 'light';
      var device_class = '';
      try { device_class = value.class.device_class; } catch (e) { try { device_class = attr.device_class || ''; } catch (e2) {} }
      if (!device_class) device_class = role;
      var id = device.IEEE + '#' + key;
      var idw = id.replace(/[^a-zA-Z0-9]/g, '_') + '_' + (Date.now() % 1000000);
      var html = '';

      if (device.DevType === 'Z2M') {
        return '<span class="' + id + '">' + (value.parsed != null ? value.parsed : '?') + '</span>';
      }

      switch (role) {
        case 'light': {
          // Lamp puzzle (as in widgets.js getWidget): one role 'light' +
          // class.light_part (anchor = onoff draws the whole card, other parts
          // draw nothing). Legacy roles, key suffixes (ZCL clusters
          // 0006/0008/0300) and labels cover unmigrated templates.
          var dmLightCls = function (r) {
            var o = {};
            try { var t = String((r && r.role) || '').split('&'); if (t[1]) o = JSON.parse(t[1]); } catch (eJ) {}
            try { if (r && r.class && typeof r.class === 'object') { for (var ck in r.class) if (o[ck] === undefined) o[ck] = r.class[ck]; } } catch (eC) {}
            return o;
          };
          var dmLightLegacy = function (rb) {
            if (rb === 'light_onoff') return 'onoff';
            if (rb === 'light_level') return 'level';
            if (rb === 'light_color_temp') return 'color_temp';
            if (rb === 'light_color') return 'color';
            return '';
          };
          var dmLightByKey = function (k) {
            if (typeof k !== 'string' || k.length < 10) return '';
            var cl = k.slice(k.length - 8, k.length - 4).toUpperCase();
            var at = k.slice(k.length - 4).toUpperCase();
            if (cl === '0006') return 'onoff';
            if (cl === '0008') return 'level';
            if (cl === '0300') return (at === '0007') ? 'color_temp' : 'color';
            return '';
          };
          var dmLightByLabel = function (l) {
            l = String(l || '');
            if (l === 'On_Off' || l === 'on_off') return 'onoff';
            if (l === 'Level' || l === 'яркость' || l === 'brightness') return 'level';
            if (l === 'Color_Control' || l === 'ColorT' || l === 'Color_temp' || l === 'ColorTemp') return 'color_temp';
            if (l === 'Color') return 'color';
            return '';
          };
          var dmLightPartOf = function (rep, k) {
            var rb = String((rep && rep.role) || '').split('&')[0];
            return dmLightCls(rep).light_part || dmLightLegacy(rb) || dmLightByKey(k) || dmLightByLabel(rep && rep.label) || '';
          };
          var ownLightPart = (attr && attr.light_part) || dmLightLegacy(lightKind) || dmLightByKey(key) || dmLightByLabel(value && value.label) || '';
          if (!ownLightPart) ownLightPart = 'onoff';
          // sibling parts of the same lamp
          var dmPuz = { onoff: null, level: null, ct: null, color: null };
          try {
            for (var dmPk in device.Report) {
              if (!device.Report.hasOwnProperty(dmPk)) continue;
              var dmPr = device.Report[dmPk] || {};
              var dmPrb = String(dmPr.role || '').split('&')[0];
              if (dmPrb !== 'light' && !dmLightLegacy(dmPrb)) continue;
              var dmPp = dmLightPartOf(dmPr, dmPk);
              if (dmPp === 'onoff' && !dmPuz.onoff) dmPuz.onoff = dmPk;
              else if (dmPp === 'level' && !dmPuz.level) dmPuz.level = dmPk;
              else if (dmPp === 'color_temp' && !dmPuz.ct) dmPuz.ct = dmPk;
              else if (dmPp === 'color' && !dmPuz.color) dmPuz.color = dmPk;
            }
          } catch (ePz) {}
          var dmPuzOn = !!(dmPuz.onoff && (dmPuz.level || dmPuz.ct || dmPuz.color));
          // assembled card lives on the anchor only — sibling rows stay empty
          if (dmPuzOn && ownLightPart !== 'onoff') { html += ''; break; }
          var dmLvlRow = function (lvKey) {
            var lvRep = device.Report[lvKey] || {};
            var lvId = device.IEEE + '#' + lvKey;
            var lvPct = Math.round((parseFloat(lvRep.parsed) || 0) * 100 / 255);
            return '<span class="dm-lamp-row">' + window.getIconSvg('brightness', 14, '#ffd54f') +
              '<input class="' + lvId + ' level" type="range" id="level|' + lvId + '" style="width:110px" min="0" max="100" step="2" value="' + lvPct + '" onchange="evm(\'level|' + lvId + '\',this.value)" oninput="this.nextElementSibling.textContent=this.value+\'%\'">' +
              '<span class="' + lvId + ' dm-val">' + lvPct + '%</span></span>';
          };
          var dmCtRow = function (ctKey) {
            var ctRep = device.Report[ctKey] || {};
            var ctId = device.IEEE + '#' + ctKey;
            var ctPct = Math.round(((parseFloat(ctRep.parsed) || 153) - 153) * 100 / 347);
            return '<span class="dm-lamp-row">' + window.getIconSvg('sun_temp', 14, '#ff9800') +
              '<input class="' + ctId + ' color-temp" type="range" id="colorT|' + ctId + '" style="width:110px" min="0" max="100" step="2" value="' + ctPct + '" onchange="evm(\'colorT|' + ctId + '\',this.value)" oninput="this.nextElementSibling.textContent=this.value+\'%\'">' +
              '<span class="' + ctId + ' dm-val">' + ctPct + '%</span></span>';
          };
          var dmColRow = function (clKey) {
            var clRep = device.Report[clKey] || {};
            var clId = device.IEEE + '#' + clKey;
            return '<span class="dm-lamp-row">' + window.getIconSvg('palette', 14, '#ff9800') +
              '<input class="' + clId + ' color-range" type="range" id="color|' + clId + '" style="width:110px" min="0" max="100" step="2" value="75" onchange="var hue=((this.value/100)*360).toFixed(0);evm(\'color|' + clId + '\',hsl2Hex(hue,100,50))" oninput="this.nextElementSibling.textContent=this.value+\'%\'">' +
              '<span class="' + clId + ' dm-val">' + (clRep.parsed != null ? clRep.parsed : '?') + '</span></span>';
          };
          var isOnOff = (ownLightPart === 'onoff');
          var isLevel = (ownLightPart === 'level');
          var isCt = (ownLightPart === 'color_temp');
          var isColor = (ownLightPart === 'color');
          if (isOnOff) {
            var litOn = [1, '1', true, 'on', 'ON'].indexOf(value.parsed) !== -1;
            // Вертикальный пазл: каждый юнит с новой строки + тач-зазоры
            // (на широкой таблице flex-wrap складывал всё в одну строку).
            html += '<div class="dm-lamp-col">' +
              '<div class="dm-row5 dm-lamp-min">' + window.getIconSvg('light_bulb', 18, litOn ? '#ffd54f' : '#666') +
              '<input type="checkbox" class="' + id + ' input toggle-input" id="lt_' + idw + '"' + (litOn ? ' checked' : '') +
              ' onchange="evm(\'on_off|' + id + '\',this.checked?1:0)"/>' +
              '<label for="lt_' + idw + '"><div class="toggle-switch ' + id + '"><span></span></div></label>' +
              '<span class="' + id + ' dm-dim">' + (value.parsed != null ? value.parsed : '?') + '</span></div>';
            // anchor row carries the sibling sliders, so the lamp is driven
            // from one place (same commands as widgets.js)
            try {
              if (dmPuzOn) {
                if (dmPuz.level) html += dmLvlRow(dmPuz.level);
                if (dmPuz.ct) html += dmCtRow(dmPuz.ct);
                if (dmPuz.color) html += dmColRow(dmPuz.color);
              } else if (dmPuz.level) {
                html += dmLvlRow(dmPuz.level);
              }
            } catch (eLv) {}
            html += '</div>';
          } else if (isLevel) {
            // parsed 0-255 → show percent, send percent (as widgets do).
            var lvlPct = Math.round((parseFloat(value.parsed) || 0) * 100 / 255);
            html += '<div class="dm-row">' + window.getIconSvg('brightness', 16, '#ffd54f') +
              '<input class="' + id + ' level" type="range" id="level|' + id + '" style="width:80px" min="0" max="100" step="2" value="' + lvlPct + '" onchange="evm(\'level|' + id + '\',this.value)" oninput="this.nextElementSibling.textContent=this.value+\'%\'">' +
              '<span class="' + id + ' dm-val">' + lvlPct + '%</span></div>';
          } else if (isCt) {
            // mireds 153-500 → percent, send percent (as widgets do).
            var ctPct = Math.round(((parseFloat(value.parsed) || 153) - 153) * 100 / 347);
            html += '<div class="dm-row">' + window.getIconSvg('sun_temp', 16, '#ff9800') +
              '<input class="' + id + ' color-temp" type="range" id="colorT|' + id + '" style="width:80px" min="0" max="100" step="2" value="' + ctPct + '" onchange="evm(\'colorT|' + id + '\',this.value)" oninput="this.nextElementSibling.textContent=this.value+\'%\'">' +
              '<span class="' + id + ' dm-val">' + ctPct + '%</span></div>';
          } else if (isColor) {
            // hue 0-100 → send hex (as widgets do, hsl2Hex is global).
            html += '<div class="dm-row">' + window.getIconSvg('palette', 16, '#ff9800') +
              '<input class="' + id + ' color-range" type="range" id="color|' + id + '" style="width:80px" min="0" max="100" step="2" value="75" onchange="var hue=((this.value/100)*360).toFixed(0);evm(\'color|' + id + '\',hsl2Hex(hue,100,50))" oninput="this.nextElementSibling.textContent=this.value+\'%\'">' +
              '<span class="' + id + ' dm-val">' + (value.parsed != null ? value.parsed : '?') + '</span></div>';
          } else {
            html += '<span class="' + id + ' dm-dim">' + (value.parsed != null ? value.parsed : '?') + '</span>';
          }
          break;
        }
        case 'switch': {
          var swOn = [1, '1', true, 'on', 'ON', 'вкл'].indexOf(value.parsed) !== -1;
          html += '<div class="dm-row5">' + window.getIconSvg(device_class || 'switch', 18, swOn ? '#66bb6a' : '#666') +
            '<input type="checkbox" class="' + id + ' input toggle-input" id="sw_' + idw + '"' + (swOn ? ' checked' : '') +
            ' onchange="evm(\'on_off|' + id + '\',this.checked?1:0)"/>' +
            '<label for="sw_' + idw + '"><div class="toggle-switch ' + id + '"><span></span></div></label>' +
            '<span class="' + id + ' dm-dim">' + (value.parsed != null ? value.parsed : '?') + '</span></div>';
          break;
        }
        case 'range': {
          var rMin = (attr && attr.min != null) ? attr.min : 0;
          var rMax = (attr && attr.max != null) ? attr.max : 100;
          var rStep = (attr && attr.precision != null) ? attr.precision : 1;
          html += '<div class="dm-row">' + window.getIconSvg('number', 16, '#90caf9') +
            '<input type="range" id="level|' + id + '" class="' + id + ' level" style="width:80px" min="' + rMin + '" max="' + rMax + '" step="' + rStep + '" value="' + (value.parsed != null ? value.parsed : rMin) + '" onchange="evm(\'level|' + id + '\',this.value)" oninput="this.nextElementSibling.textContent=this.value">' +
            '<span class="' + id + ' dm-val">' + (value.parsed != null ? value.parsed : rMin) + '</span></div>';
          break;
        }
        case 'number': {
          var nMin = (attr && attr.min != null) ? attr.min : 0;
          var nMax = (attr && attr.max != null) ? attr.max : 100;
          var nStep = (attr && attr.step != null) ? attr.step : 1;
          var nMode = (attr && attr.mode) ? String(attr.mode) : 'slider';
          var nVal = (value.parsed != null ? value.parsed : nMin);
          html += '<div class="dm-row">' + window.getIconSvg('number', 16, '#90caf9');
          if (nMode === 'box') {
            var nValNum = parseFloat(nVal);
            if (!isFinite(nValNum)) nValNum = parseFloat(nMin) || 0;
            html += '<span class="dm-step-row">' +
              '<button type="button" title="-" class="dm-step-btn" onclick="var el=this.parentNode.querySelector(\'input\');var st=parseFloat(el.step)||1;var v=(parseFloat(el.value)||0)-st;var mn=parseFloat(el.min);if(isFinite(mn)&&v<mn)v=mn;el.value=v;">&#8249;</button>' +
              '<input class="' + id + '" type="number" style="width:52px" min="' + nMin + '" max="' + nMax + '" step="' + nStep + '" value="' + nValNum + '" onkeydown="if(event.key===\'Enter\'){evm(\'number|' + id + '\',this.value)}">' +
              '<button type="button" title="+" class="dm-step-btn" onclick="var el=this.parentNode.querySelector(\'input\');var st=parseFloat(el.step)||1;var v=(parseFloat(el.value)||0)+st;var mx=parseFloat(el.max);if(isFinite(mx)&&v>mx)v=mx;el.value=v;">&#8250;</button>' +
              '<button type="button" title="Send" class="dm-step-ok" onclick="evm(\'number|' + id + '\',this.parentNode.querySelector(\'input\').value)">OK</button></span>' +
              '<span class="' + id + ' dm-val">' + (value.parsed != null ? value.parsed : '?') + '</span></div>';
          } else {
            html += '<input class="' + id + ' level" type="range" id="number|' + id + '" style="width:80px" min="' + nMin + '" max="' + nMax + '" step="' + nStep + '" value="' + nVal + '" onchange="evm(\'number|' + id + '\',this.value)" oninput="this.nextElementSibling.textContent=this.value">' +
              '<span class="' + id + ' dm-val">' + (value.parsed != null ? value.parsed : '?') + '</span></div>';
          }
          break;
        }
        case 'select': {
          var rawOpts = (attr && attr.options) ? attr.options : [];
          var selOpts = Array.isArray(rawOpts) ? rawOpts : String(rawOpts).split(',').map(function (s) { return s.trim(); });
          html += '<div class="dm-row">' + window.getIconSvg('info', 16, '#90caf9') +
            '<select id="' + id + '" class="select ' + id + '" onchange="evm(\'select|' + id + '\',this.value)" style="font-size:11px;max-width:120px">';
          selOpts.forEach(function (opt) { var sel = (opt === value.parsed) ? ' selected' : ''; html += '<option value="' + opt + '"' + sel + '>' + opt + '</option>'; });
          html += '</select></div>';
          break;
        }
        case 'button':
          html += '<input type="button" value="' + (value.label || 'Press') + '" class="' + id + ' button-input" onclick="evm(\'button_press|' + id + '\',1)">';
          break;
        case 'cover': {
          var cPos = parseInt(value.parsed) || 0;
          var cDC = device_class || 'curtain';
          html += '<div class="dm-row3">' + window.getIconSvg(cDC, 16, cPos > 0 ? '#90caf9' : '#607d8b') +
            '<span onclick="evm(\'cover_open|' + id + '\',1)" class="dm-mini-btn">▲</span>' +
            '<span onclick="evm(\'cover_stop|' + id + '\',1)" class="dm-mini-btn">⏹</span>' +
            '<span onclick="evm(\'cover_close|' + id + '\',0)" class="dm-mini-btn">▼</span>' +
            '<input class="' + id + ' level" type="range" id="cover_pos|' + id + '" style="width:65px" min="0" max="100" value="' + cPos + '" onchange="evm(\'cover_pos|' + id + '\',this.value)" oninput="this.nextElementSibling.textContent=this.value+\'%\'">' +
            '<span class="' + id + '" style="font-size:11px;color:#90caf9;min-width:26px">' + cPos + '%</span></div>';
          break;
        }
        case 'fan': {
          var fanOn = [1, '1', true, 'on', 'ON'].indexOf(value.parsed) !== -1;
          var fanSpd = (value.speed != null) ? value.speed : 0;
          html += '<div class="dm-row5">' +
            '<div style="animation:' + (fanOn ? 'dmSpin 1.5s linear infinite' : 'none') + '">' + window.getIconSvg('fan', 18, fanOn ? '#29b6f6' : '#607d8b') + '</div>' +
            '<input type="checkbox" class="' + id + ' input toggle-input" id="fn_' + idw + '"' + (fanOn ? ' checked' : '') + ' onchange="evm(\'on_off|' + id + '\',this.checked?1:0)"/>' +
            '<label for="fn_' + idw + '"><div class="toggle-switch ' + id + '"><span></span></div></label>' +
            '<input class="' + id + ' level" type="range" id="fan_speed|' + id + '" style="width:60px" min="0" max="100" step="10" value="' + fanSpd + '" onchange="evm(\'fan_speed|' + id + '\',this.value)" oninput="this.nextElementSibling.textContent=this.value+\'%\'">' +
            '<span class="' + id + '" style="font-size:11px;color:#29b6f6;min-width:26px">' + fanSpd + '%</span></div>';
          break;
        }
        case 'climate': {
          // Thermostat puzzle (as in widgets.js getWidget): units declare
          // class.climate_part, anchor = local_temp draws the whole card,
          // other parts draw nothing. Table version is compact (no SVG dial)
          // but uses the same parts, modes ("name:HEX" pairs, numeric codes)
          // and commands (climate_mode/climate_temp/fan_speed).
          var cMCols = { heat: '#ff7043', cool: '#42a5f5', auto: '#ab47bc', fan_only: '#29b6f6', dry: '#ffca28', eco: '#66bb6a', off: '#616161' };
          var cMIcos = { heat: '🔥', cool: '❄️', auto: '♻️', fan_only: '💨', dry: '💧', eco: '🌱', off: '⏸' };
          var dmCCls = function (r) {
            try { var t = String((r && r.role) || '').split('&'); if (t[1]) return JSON.parse(t[1]); } catch (eJ) {}
            try { if (r && r.class && typeof r.class === 'object') return r.class; } catch (eC) {}
            return {};
          };
          var dmSysMap = { 0: 'off', 1: 'auto', 2: 'auto', 3: 'cool', 4: 'heat', 5: 'heat', 6: 'cool', 7: 'fan_only', 8: 'dry', 9: 'auto' };
          var dmModeVal = function (raw, pairs) {
            if (raw === undefined || raw === null || raw === '') return 'off';
            var num = (typeof raw === 'number') ? raw : (/^[0-9]+$/.test(String(raw).trim()) ? parseInt(String(raw).trim(), 10) : null);
            if (num !== null && isFinite(num)) {
              var found = null;
              try { Object.keys(pairs.codeOf || {}).forEach(function (n) { if (pairs.codeOf[n] === num) found = n; }); } catch (eF) {}
              return found || dmSysMap[num] || String(raw).toLowerCase().trim();
            }
            return String(raw).toLowerCase().trim();
          };
          var dmModeBtns = function (mId, modes, pairs, cur) {
            var h = '';
            modes.forEach(function (m) {
              var act = (m === cur);
              var send = ((pairs.codeOf[m] === null || pairs.codeOf[m] === undefined) ? ("'" + m + "'") : pairs.codeOf[m]);
              var bg = act ? (cMCols[m] || '#888') : 'var(--bg3)';
              h += '<span onclick="evm(\'climate_mode|' + mId + '\',' + send + ')" class="dm-chip" style="background:' + bg + ';border:1px solid ' + (cMCols[m] || '#888') + '">' + (cMIcos[m] || '') + m + '</span>';
            });
            return h;
          };
          var dmSetSlider = function (sKey, cool) {
            var sRep = device.Report[sKey] || {};
            var sCls = dmCCls(sRep);
            var sId = device.IEEE + '#' + sKey;
            var sMin = (sCls.min_temp != null && sCls.min_temp !== '') ? Number(sCls.min_temp) : 5;
            var sMax = (sCls.max_temp != null && sCls.max_temp !== '') ? Number(sCls.max_temp) : 35;
            var sStep = (sCls.temp_step != null && sCls.temp_step !== '') ? Number(sCls.temp_step) : 0.5;
            var sVal = (sRep.parsed !== undefined && sRep.parsed !== null && sRep.parsed !== '') ? sRep.parsed : 20;
            var col = cool ? '#42a5f5' : '#ff9800';
            var ico = cool ? '❄️' : '🎯';
            return '<div class="dm-row dm-row-mt"><span class="dm-note">' + ico + '</span>' +
              '<input class="' + sId + ' level" type="range" id="climate_temp|' + sId + '" style="width:70px" min="' + sMin + '" max="' + sMax + '" step="' + sStep + '" value="' + sVal + '" onchange="evm(\'climate_temp|' + sId + '\',this.value)" oninput="this.nextElementSibling.textContent=this.value+\'°\'">' +
              '<span class="dm-val" style="color:' + col + '">' + sVal + '°</span></div>';
          };
          // puzzle scan
          var dmCP = { temp: null, heat: null, cool: null, mode: null, fan: null, hum: null, humSet: null };
          try {
            for (var dmCk in device.Report) {
              if (!device.Report.hasOwnProperty(dmCk)) continue;
              var dmCr = device.Report[dmCk] || {};
              if (String(dmCr.role || '').split('&')[0] !== 'climate') continue;
              var dmCpp = dmCCls(dmCr).climate_part || '';
              if (dmCpp === 'local_temp' && !dmCP.temp) dmCP.temp = dmCk;
              else if (dmCpp === 'occupied_heating_setpoint' && !dmCP.heat) dmCP.heat = dmCk;
              else if (dmCpp === 'occupied_cooling_setpoint' && !dmCP.cool) dmCP.cool = dmCk;
              else if (dmCpp === 'system_mode' && !dmCP.mode) dmCP.mode = dmCk;
              else if (dmCpp === 'fan_mode' && !dmCP.fan) dmCP.fan = dmCk;
              else if (dmCpp === 'relative_humidity' && !dmCP.hum) dmCP.hum = dmCk;
              else if (dmCpp === 'humidity_setpoint' && !dmCP.humSet) dmCP.humSet = dmCk;
            }
          } catch (eCP) {}
          var dmCPOn = !!(dmCP.temp || dmCP.heat || dmCP.cool || dmCP.mode || dmCP.fan || dmCP.hum || dmCP.humSet);
          var ownCPart = (attr && attr.climate_part) || '';
          if (dmCPOn) {
            // humidity parts keep their own rows even without anchor
            if ((ownCPart === 'relative_humidity' || ownCPart === 'humidity_setpoint') && !dmCP.temp) {
              if (ownCPart === 'relative_humidity') {
                var huV = (value.parsed !== undefined && value.parsed !== null && value.parsed !== '') ? value.parsed : '—';
                html += '<div class="dm-row">💧<span class="' + id + '" style="font-size:11px;color:#29b6f6;">' + huV + '</span><span class="dm-note">%</span></div>';
              } else {
                var hsC = dmCCls(value);
                var hsMn = (hsC.min_humidity != null && hsC.min_humidity !== '') ? Number(hsC.min_humidity) : 0;
                var hsMx = (hsC.max_humidity != null && hsC.max_humidity !== '') ? Number(hsC.max_humidity) : 100;
                var hsSt = (hsC.humidity_step != null && hsC.humidity_step !== '') ? Number(hsC.humidity_step) : 1;
                var hsV = (value.parsed !== undefined && value.parsed !== null && value.parsed !== '') ? value.parsed : hsMn;
                html += '<div class="dm-row">💧🎯' +
                  '<input class="' + id + ' level" type="range" id="number|' + id + '" style="width:70px" min="' + hsMn + '" max="' + hsMx + '" step="' + hsSt + '" value="' + hsV + '" onchange="evm(\'number|' + id + '\',this.value)" oninput="this.nextElementSibling.textContent=this.value+\'%\'">' +
                  '<span class="' + id + '" style="font-size:11px;color:#29b6f6;min-width:26px">' + hsV + '%</span></div>';
              }
              break;
            }
            if (ownCPart !== 'local_temp') { html += ''; break; }
            // anchor: full thermostat card (compact table version)
            var pT = device.Report[dmCP.temp] || {};
            var pCur = (pT.parsed !== undefined && pT.parsed !== null && pT.parsed !== '') ? pT.parsed : '—';
            var pM = dmCP.mode ? device.Report[dmCP.mode] : null;
            var pMP = parseModePairs(pM ? dmCCls(pM).modes : (attr && attr.modes));
            var pModes = pMP.names.length ? pMP.names : ['off', 'auto', 'heat', 'cool', 'dry', 'fan_only', 'eco'];
            if (pModes.indexOf('off') === -1) pModes.unshift('off');
            var pMVal = pM ? dmModeVal(pM.parsed, pMP) : 'off';
            var pMId = dmCP.mode ? (device.IEEE + '#' + dmCP.mode) : id;
            var pMCol = cMCols[pMVal] || '#888';
            html += '<div class="dm-row3">' + window.getIconSvg('climate', 18, pMCol) +
              '<span class="' + id + ' dm-val-strong" style="color:' + pMCol + '">' + pCur + '°</span>';
            if (pM) html += dmModeBtns(pMId, pModes, pMP, pMVal);
            html += '</div>';
            if (dmCP.heat) html += dmSetSlider(dmCP.heat, false);
            if (dmCP.cool) html += dmSetSlider(dmCP.cool, true);
            if (dmCP.fan) {
              var pF = device.Report[dmCP.fan] || {};
              var pFC = dmCCls(pF);
              var pFR = pFC.preset_modes;
              var pFP = Array.isArray(pFR) ? pFR.map(function (x) { return String(x).toLowerCase().trim(); }) : String(pFR || '').split(',').map(function (s) { return s.toLowerCase().trim(); });
              pFP = pFP.filter(function (s) { return !!s; });
              if (!pFP.length) pFP = ['auto', 'low', 'medium', 'high'];
              var pFId = device.IEEE + '#' + dmCP.fan;
              var pFCur = String((pF && pF.parsed !== undefined && pF.parsed !== null) ? pF.parsed : '').toLowerCase().trim();
              var pFFM = { 0: 'off', 1: 'low', 2: 'medium', 3: 'high', 4: 'on', 5: 'auto', 6: 'smart' };
              if (/^[0-9]+$/.test(pFCur) && pFFM[parseInt(pFCur, 10)]) pFCur = pFFM[parseInt(pFCur, 10)];
              html += '<div class="dm-fan-row">💨';
              pFP.forEach(function (fp) {
                var fa = (fp === pFCur);
                html += '<span onclick="evm(\'fan_speed|' + pFId + '\',\'' + fp + '\')" class="dm-chip" style="background:' + (fa ? '#29b6f6' : 'var(--bg3)') + ';border:1px solid #29b6f6">' + fp + '</span>';
              });
              html += '</div>';
            }
            break;
          }
          // legacy (no climate_part): header + modes + setpoint, as before,
          // but modes as pairs with numeric codes and off ensured for 001C
          var cTemp = value.parsed || '—';
          var cSet = (attr && attr.target_temp != null) ? attr.target_temp : (value.set_temp || (value.temperature || '—'));
          var cPairs = parseModePairs(attr && attr.modes);
          var cModes = cPairs.names.length ? cPairs.names.slice() : ['off', 'heat', 'cool', 'auto'];
          try {
            var dmYa = value && value.ya_rep;
            if (typeof dmYa === 'string') { try { dmYa = JSON.parse(dmYa); } catch (e0) { dmYa = null; } }
            var dmCaps = (dmYa && dmYa.capabilities) || [];
            for (var cmi = 0; cmi < dmCaps.length; cmi++) {
              var dmCp = dmCaps[cmi] && dmCaps[cmi].parameters;
              if (dmCp && dmCp.modes) {
                var ym = parseModePairs(dmCp.modes);
                if (ym.names.length) { cModes = ym.names; cPairs = ym; break; }
              }
            }
          } catch (e2) {}
          try {
            var dmSys = false;
            if (device && device.Report) {
              for (var dmk in device.Report) {
                if (/^01\d{4}001C$/.test(dmk)) { dmSys = true; break; }
              }
            }
            if (dmSys && cModes.indexOf('off') === -1) { cModes.unshift('off'); }
          } catch (e3) {}
          var cMode = dmModeVal((attr && attr.hvac_mode) || value.mode || 'off', cPairs);
          var cMCol = cMCols[cMode] || '#888';
          html += '<div class="dm-row3">' + window.getIconSvg('climate', 18, cMCol) +
            '<span class="' + id + ' dm-val-strong" style="color:' + cMCol + '">' + cTemp + '°</span>';
          html += dmModeBtns(id, cModes, cPairs, cMode);
          html += '</div><div class="dm-row dm-row-mt">' +
            '<span class="dm-note">🎯</span>';
          var cMinT = (attr && attr.min_temp) ? Number(attr.min_temp) : 5;
          var cMaxT = (attr && attr.max_temp) ? Number(attr.max_temp) : 35;
          var cTStep = (attr && attr.temp_step) ? Number(attr.temp_step) : 0.5;
          var cSetVal = (cSet !== '—') ? cSet : 20;
          html += '<input class="' + id + ' level" type="range" id="climate_temp|' + id + '" style="width:70px" min="' + cMinT + '" max="' + cMaxT + '" step="' + cTStep + '" value="' + cSetVal + '" onchange="evm(\'climate_temp|' + id + '\',this.value)" oninput="this.nextElementSibling.textContent=this.value+\'°\'">' +
            '<span class="dm-val" style="color:#ff9800">' + cSetVal + '°</span></div>';
          break;
        }
        case 'climate_temp': {
          // standalone setpoint entity (0x0012 heat / 0x0011 cool) — own slider
          var stCool = /0011$/.test(key);
          var stC = {};
          try { var stT = String((value && value.role) || '').split('&'); if (stT[1]) stC = JSON.parse(stT[1]); } catch (eST) {}
          try { if (value && value.class && typeof value.class === 'object') { for (var stK in value.class) if (stC[stK] === undefined) stC[stK] = value.class[stK]; } } catch (eSC) {}
          var stMin = (stC.min_temp != null && stC.min_temp !== '') ? Number(stC.min_temp) : 5;
          var stMax = (stC.max_temp != null && stC.max_temp !== '') ? Number(stC.max_temp) : 35;
          var stStep = (stC.temp_step != null && stC.temp_step !== '') ? Number(stC.temp_step) : 0.5;
          var stVal = (value.parsed !== undefined && value.parsed !== null && value.parsed !== '') ? value.parsed : 20;
          html += '<div class="dm-row">' + (stCool ? '❄️' : '🎯') +
            '<input class="' + id + ' level" type="range" id="climate_temp|' + id + '" style="width:80px" min="' + stMin + '" max="' + stMax + '" step="' + stStep + '" value="' + stVal + '" onchange="evm(\'climate_temp|' + id + '\',this.value)" oninput="this.nextElementSibling.textContent=this.value+\'°\'">' +
            '<span class="' + id + '" style="font-size:11px;color:' + (stCool ? '#42a5f5' : '#ff9800') + ';min-width:26px">' + stVal + '°</span></div>';
          break;
        }
        case 'climate_mode': {
          // standalone SystemMode entity (0x001C) — mode buttons with codes
          var cmC = {};
          try { var cmT = String((value && value.role) || '').split('&'); if (cmT[1]) cmC = JSON.parse(cmT[1]); } catch (eMT) {}
          try { if (value && value.class && typeof value.class === 'object') { for (var cmK in value.class) if (cmC[cmK] === undefined) cmC[cmK] = value.class[cmK]; } } catch (eMC) {}
          var cmP = parseModePairs(cmC.modes);
          var cmModes = cmP.names.length ? cmP.names : ['off', 'auto', 'heat', 'cool', 'dry', 'fan_only', 'eco'];
          var cmRaw = value.parsed;
          var cmNum = /^[0-9]+$/.test(String(cmRaw)) ? parseInt(String(cmRaw), 10) : null;
          var cmVal = 'off';
          if (cmNum !== null) {
            var cmF = null;
            Object.keys(cmP.codeOf).forEach(function (n) { if (cmP.codeOf[n] === cmNum) cmF = n; });
            var cmMap = { 0: 'off', 1: 'auto', 2: 'auto', 3: 'cool', 4: 'heat', 5: 'heat', 6: 'cool', 7: 'fan_only', 8: 'dry', 9: 'auto' };
            cmVal = cmF || cmMap[cmNum] || String(cmRaw);
          } else cmVal = String(cmRaw || 'off');
          cmVal = String(cmVal).toLowerCase().trim();
          var cmCol = { heat: '#ff7043', cool: '#42a5f5', auto: '#ab47bc', fan_only: '#29b6f6', dry: '#ffca28', eco: '#66bb6a', off: '#616161' }[cmVal] || '#888';
          html += '<div class="dm-row3">' + window.getIconSvg('climate', 16, cmCol) +
            '<span class="' + id + ' dm-val-bold" style="color:' + cmCol + '">' + cmVal + '</span>';
          cmModes.forEach(function (m) {
            var act = (m === cmVal);
            var send = ((cmP.codeOf[m] === null || cmP.codeOf[m] === undefined) ? ("'" + m + "'") : cmP.codeOf[m]);
            var bg = act ? ({ heat: '#ff7043', cool: '#42a5f5', auto: '#ab47bc', fan_only: '#29b6f6', dry: '#ffca28', eco: '#66bb6a', off: '#616161' }[m] || '#888') : 'var(--bg3)';
            html += '<span onclick="evm(\'climate_mode|' + id + '\',' + send + ')" class="dm-chip" style="background:' + bg + ';border:1px solid ' + (bg === 'var(--bg3)' ? '#888' : bg) + '">' + m + '</span>';
          });
          html += '</div>';
          break;
        }
        case 'lock': {
          var lkd = ['locked', '1', 1, true].indexOf(value.parsed) !== -1;
          var lkCol = lkd ? '#ef5350' : '#66bb6a';
          var lkCmd = lkd ? 'unlock' : 'lock';
          html += '<div class="dm-row5">' + window.getIconSvg('lock', 18, lkCol) +
            '<span onclick="evm(\'lock_toggle|' + id + '\',\'' + lkCmd + '\')" style="cursor:pointer;font-size:18px;color:' + lkCol + '">' + (lkd ? '🔒' : '🔓') + '</span>' +
            '<span class="' + id + ' dm-dim">' + (value.parsed != null ? value.parsed : '?') + '</span></div>';
          break;
        }
        case 'alarm_control_panel': {
          var alSt = value.parsed || 'disarmed';
          var alCols = { disarmed: '#66bb6a', armed_home: '#ff9800', armed_away: '#ef5350', triggered: '#e53935', arming: '#ffca28' };
          var alLabls = { disarmed: t('al.disarmed', 'Снято'), armed_home: t('al.arm_home', 'Дома'), armed_away: t('al.arm_away', 'Вне дома'), triggered: t('al.triggered', '⚠️ ТРЕВОГА'), arming: t('al.arming', 'Взводится') };
          var alCol = alCols[alSt] || '#888';
          html += '<div class="dm-row-wrap">' + window.getIconSvg('alarm_control_panel', 16, alCol) +
            '<span class="dm-val-bold" style="color:' + alCol + '">' + (alLabls[alSt] || alSt) + '</span>';
          [['disarm', t('al.disarm', 'Снять'), '#66bb6a'], ['arm_home', t('al.home', 'Дома'), '#ff9800'], ['arm_away', t('al.away', 'Уйти'), '#ef5350']].forEach(function (cmd) {
            html += '<span onclick="evm(\'alarm|' + id + '\',\'' + cmd[0] + '\')" style="cursor:pointer;border-radius:6px;padding:1px 5px;font-size:10px;color:#fff;background:' + cmd[2] + '">' + cmd[1] + '</span>';
          });
          html += '</div>';
          break;
        }
        case 'binary_sensor': {
          var bOn = [1, '1', true, 'on', 'ON', 'true', 'detected', 'open'].indexOf(value.parsed) !== -1;
          var bCol = bOn ? '#ef5350' : '#66bb6a';
          html += '<div class="dm-row">' + window.getIconSvg(device_class || 'sensor', 18, bCol) +
            '<span class="' + id + ' dm-dim" style="color:' + bCol + '">' + (value.parsed != null ? value.parsed : '?') + '</span></div>';
          break;
        }
        case 'sensor': {
          var sNum = parseFloat(value.parsed);
          html += '<div class="dm-row">' + window.getIconSvg(device_class || 'sensor', 18, 'silver', sNum) +
            '<span class="' + id + '" style="font-size:11px;color:var(--text)">' + (value.parsed != null ? value.parsed : '?') + '</span></div>';
          break;
        }
        default:
          html += '<div class="dm-row">' + window.getIconSvg(device_class || 'sensor', 18, 'silver', parseFloat(value.parsed)) +
            '<span class="' + id + ' dm-dim">' + (value.parsed != null ? value.parsed : '?') + '</span></div>';
          break;
      }
      return html;
    } catch (e) { console.log(e); return '?'; }
  }

  // ── state ──
  var st = { filter: '', localOnly: false, expanded: {}, editing: null, secTimer: null, scanSec: 0, sort: null, selfName: '', renderPending: false };

  function thSort(cls, key, label) {
    var arr = (st.sort && st.sort.key === key) ? (st.sort.dir === 1 ? ' ▲' : ' ▼') : '';
    return '<th class="' + cls + ' dm-th-sort" data-sort="' + key + '">' + label + '<span class="arr">' + arr + '</span></th>';
  }

  function evm(id, val) { if (window.widgetEvnt) widgetEvnt(id, val); }
  window.evm = evm;

  // ── owner (кластер) ──
  // Своё устройство приходит без _ownerName, поэтому имя хаба для него
  // берём у своей ноды: /api/cluster/info → self.name (D-F82).
  // Литерал — только запасной вариант (кластер выключен или имя не пришло).
  var LOCAL_OWNER_TEXT = 'ZESP хаб';
  function localOwnerName() {
    if (st.selfName) return st.selfName;
    try {
      var c = window.jsconfig && jsconfig.Cluster;
      if (c && c.name) return c.name;
    } catch (e) {}
    return LOCAL_OWNER_TEXT;
  }
  function ownerLabel(d) { return (d && d._ownerName) || localOwnerName(); }
  function ownerHue(id) {
    var s = String(id || 'local');
    if (s === 'local') return 210;
    var h = 0;
    for (var i = 0; i < s.length; i++) h = (h * 33 + s.charCodeAt(i)) % 360;
    return h;
  }
  function ownerCellHTML(d) {
    var hue = ownerHue(d && d._owner);
    return '<span class="owner-dot" style="background:hsl(' + hue + ',65%,55%)"></span>' + escapeHtml(ownerLabel(d));
  }

  // loadSelfName — имя своей ноды для колонки «Хаб». Сервер отдаёт его в
  // /api/cluster/info (self.name); jsconfig.Cluster.name — запасной источник,
  // потому что смена имени применяется к identity только после рестарта.
  function loadSelfName() {
    try {
      if (!window.fetch) return;
      fetch('/api/cluster/info', { cache: 'no-store' })
        .then(function (r) { return r.json(); })
        .then(function (info) {
          var n = info && info.self && info.self.name;
          if (n && n !== st.selfName) { st.selfName = n; renderTable(); }
        })
        .catch(function () {});
    } catch (e) {}
  }

  // ── table ──
  function genTable() {
    var html = '<table class="dm-table"><thead><tr>' +
      thSort('col-dt', 'DevType', t('th.dt', 'DT')) +
      thSort('col-name', 'Name', t('th.name', 'Name')) +
      '<th class="col-state">State</th>' +
      thSort('col-location', 'Location', t('th.location', 'Location')) +
      thSort('col-owner', '_ownerName', t('th.owner', 'Хаб')) +
      thSort('col-ieee', 'IEEE', t('th.ieee', 'IEEE')) + '</tr></thead><tbody>';
    var f = st.filter.toLowerCase();
    var list = deviceList.slice();
    var visible = 0;
    if (st.sort && st.sort.key) {
      var k = st.sort.key, dir = st.sort.dir;
      list.sort(function (a, b) {
        var va = (k === '_ownerName' ? ownerLabel(a) : (a[k] == null ? '' : a[k])).toString().toLowerCase();
        var vb = (k === '_ownerName' ? ownerLabel(b) : (b[k] == null ? '' : b[k])).toString().toLowerCase();
        return va < vb ? -dir : va > vb ? dir : 0;
      });
    }
    for (var i = 0; i < list.length; i++) {
      var d = list[i];
      // Чужие устройства приходят из кластера с _owner (nodeID владельца).
      // «Только свои» прячет их, оставляя только локальную Zigbee-сеть.
      if (st.localOnly && d._owner) continue;
      if (f) {
        if (!(d.Name || '').toLowerCase().includes(f) && !(d.Location || '').toLowerCase().includes(f) &&
            !(d.IEEE || '').toLowerCase().includes(f) && !(d.DevType || '').toLowerCase().includes(f) &&
            !ownerLabel(d).toLowerCase().includes(f)) continue;
      }
      visible++;
      var ex = !!st.expanded[d.IEEE];
      html += '<tr class="parent-row" data-ieee="' + escapeHtml(d.IEEE) + '">' +
        '<td class="col-dt"><span class="expand-icon" data-ieee="' + escapeHtml(d.IEEE) + '">' + (ex ? '▼' : '▶') + '</span> <strong>' + escapeHtml(d.DevType || '—') + '</strong></td>' +
        '<td class="col-name editable-cell" data-ieee="' + escapeHtml(d.IEEE) + '" data-key="~" data-field="name"><span class="cell-value">' + escapeHtml(d.Name) + '</span></td>' +
        '<td class="col-state"><div class="dm-status">' + statusHtml(d) +
        '<div onclick="dm.cmMnu(this.id)" id="cm_' + escapeHtml(d.IEEE) + '" class="menu-dots" title="' + t('cm.hint', 'Меню устройства') + '">...</div></div></td>' +
        '<td class="col-location editable-cell" data-ieee="' + escapeHtml(d.IEEE) + '" data-key="~" data-field="location"><span class="cell-value">' + escapeHtml(d.Location || '—') + '</span></td>' +
        '<td class="col-owner">' + ownerCellHTML(d) + '</td>' +
        '<td class="col-ieee">' + escapeHtml(d.IEEE) + '</td></tr>';
      if (d.Report && ex) {
        for (var key in d.Report) {
          if (!d.Report.hasOwnProperty(key)) continue;
          var v = d.Report[key];
          var iconType = 'sensor'; try { iconType = getRoleInfo(v).roleBase || 'sensor'; } catch (e) {}
          var objLoc = v.location || '';
          var locDisp = objLoc || d.Location || '—';
          var locStyle = objLoc ? 'color:#90caf9;font-style:italic;' : '';
          html += '<tr class="child-row" data-parent="' + escapeHtml(d.IEEE) + '">' +
            '<td class="col-dt"><span style="display:inline-block;width:8px"></span>' + window.getIconSvg(iconType, 18, '#666666') + '</td>' +
            '<td class="col-name editable-cell" data-ieee="' + escapeHtml(d.IEEE) + '" data-key="' + escapeHtml(key) + '" data-field="name"><span class="cell-value">' + escapeHtml(v.label) + '</span></td>' +
            '<td class="col-state widget-cell">' + widgetHtml(d, key, v) + '</td>' +
            '<td class="col-location editable-cell" data-ieee="' + escapeHtml(d.IEEE) + '" data-key="' + escapeHtml(key) + '" data-field="location"><span class="cell-value" style="' + locStyle + '">' + escapeHtml(locDisp) + '</span></td>' +
            '<td class="col-owner"></td>' +
            '<td class="col-ieee"></td></tr>';
        }
      }
    }
    html += '</tbody></table>';
    return { html: html, visible: visible };
  }

  function renderTable() {
    var wrap = document.getElementById('dm_table_wrap');
    if (!wrap) return;
    // Пока ячейка в режиме правки, полный innerHTML выбивает input из DOM:
    // приходит blur → повторный commit и NotFoundError. Откладываем до
    // завершения правки (D-F82).
    if (st.editing) { st.renderPending = true; return; }
    var res = genTable();
    wrap.innerHTML = res.html;
    var stc = document.getElementById('dm_st_count');
    if (stc) stc.textContent = t('st.devices', 'Устройств: {a} / {b}', { a: res.visible, b: deviceList.length });
  }

  // flushRender — применить отложенную перерисовку после правки.
  function flushRender() {
    if (!st.renderPending || st.editing) return;
    st.renderPending = false;
    renderTable();
  }

  // Лёгкий 5-секундный тик: только статусы parent-row (точка + ago),
  // без пересоздания DOM — виджеты, фокус и ввод не страдают.
  // Свежесть данных обеспечивает widgetReport (socket.js): на каждый rep
  // он обновляет deviceList в памяти и виджеты по классам IEEE#key.
  function updateAgo() {
    var wrap = document.getElementById('dm_table_wrap');
    if (!wrap) return;
    var byIeee = {};
    for (var j = 0; j < deviceList.length; j++) byIeee[deviceList[j].IEEE] = deviceList[j];
    var rows = wrap.querySelectorAll('tr.parent-row');
    for (var i = 0; i < rows.length; i++) {
      var d = byIeee[rows[i].getAttribute('data-ieee')];
      if (!d) continue;
      var stEl = rows[i].querySelector('.dm-status');
      if (!stEl) continue;
      var si = statusInfo(d);
      var dots = stEl.querySelector('.menu-dots');
      var dot = stEl.querySelector('.dm-dot');
      if (dot) { dot.className = 'dm-dot ' + si.cls; dot.title = si.lbl; }
      var txt = stEl.querySelector('.txt');
      if (si.cls === 'left') {
        if (!txt) {
          txt = document.createElement('span');
          txt.className = 'txt';
          if (dot && dot.parentNode) dot.parentNode.insertBefore(txt, dot.nextSibling);
          else stEl.insertBefore(txt, stEl.firstChild);
        }
        txt.textContent = si.lbl;
      } else if (txt && txt.parentNode) {
        txt.parentNode.removeChild(txt);
      }
      var ago = stEl.querySelector('.ago');
      if (si.ago) {
        if (!ago) {
          ago = document.createElement('span');
          ago.className = 'cnt ago';
          stEl.insertBefore(ago, dots);
        }
        ago.textContent = '· ' + si.ago;
      } else if (ago && ago.parentNode) {
        ago.parentNode.removeChild(ago);
      }
    }
  }

  function toggleExpand(e) {
    var icon = e.target ? e.target.closest('.expand-icon') : null;
    var ieee = icon ? icon.getAttribute('data-ieee') : null;
    if (!ieee) return;
    if (st.expanded[ieee]) { delete st.expanded[ieee]; }
    else st.expanded[ieee] = true;
    renderTable();
  }

  // ── cell editing ──
  function startEdit(e, cellEl) {
    if (st.editing) cancelEdit();
    var cell = cellEl || (e.currentTarget || (e.target && e.target.closest('.editable-cell')));
    if (!cell) return;
    var value = cell.querySelector('.cell-value').textContent;
    var ieee = cell.getAttribute('data-ieee');
    var key = cell.getAttribute('data-key');
    var field = cell.getAttribute('data-field');
    var commit = function (nv, sel) {
      doSaveEdit({ cell: cell, ieee: ieee, key: key, field: field, old: value }, nv, sel);
    };
    if (field === 'location') {
      // Комбобокс: свой список (datalist фильтрует по введённому и прячет
      // остальное). Фокус — полный список, ввод — фильтр, клик — выбор.
      var locs = [];
      deviceList.forEach(function (d) {
        if (d.Location && locs.indexOf(d.Location) === -1) locs.push(d.Location);
        if (d.Report) for (var k in d.Report) { var l = d.Report[k].location; if (l && locs.indexOf(l) === -1) locs.push(l); }
      });
      locs.sort();
      var inp = document.createElement('input');
      inp.type = 'text';
      inp.value = (value === '—' ? '' : value);
      inp.className = 'edit-input';
      inp.setAttribute('autocomplete', 'off');
      var drop = document.createElement('div');
      drop.className = 'dm-loc-drop';
      var renderDrop = function (filter) {
        drop.innerHTML = '';
        var f = (filter || '').toLowerCase();
        var shown = 0;
        locs.forEach(function (l) {
          if (f && l.toLowerCase().indexOf(f) === -1) return;
          var it = document.createElement('div');
          it.className = 'dm-loc-item';
          it.textContent = l;
          it.addEventListener('mousedown', function (ev) { ev.preventDefault(); commit(l); });
          drop.appendChild(it);
          shown++;
        });
        drop.style.display = shown ? 'block' : 'none';
      };
      cell.innerHTML = '';
      cell.appendChild(inp); cell.appendChild(drop);
      inp.focus(); inp.select();
      st.editing = { cell: cell, input: inp, ieee: ieee, key: key, field: field, old: value };
      inp.addEventListener('focus', function () { renderDrop(''); });
      inp.addEventListener('input', function () { renderDrop(inp.value); });
      inp.addEventListener('blur', function () { commit(inp.value.trim()); });
      inp.addEventListener('keydown', function (e2) {
        if (e2.key === 'Enter') commit(inp.value.trim());
        if (e2.key === 'Escape') cancelEdit();
      });
      renderDrop('');
    } else {
      var inp = document.createElement('input');
      inp.type = 'text'; inp.value = value; inp.className = 'edit-input';
      cell.innerHTML = ''; cell.appendChild(inp);
      inp.focus(); inp.select();
      st.editing = { cell: cell, input: inp, ieee: ieee, key: key, field: field, old: value };
      inp.addEventListener('blur', function () { commit(inp.value.trim()); });
      inp.addEventListener('keydown', function (e2) {
        if (e2.key === 'Enter') commit(inp.value.trim());
        if (e2.key === 'Escape') cancelEdit();
      });
    }
  }

  function cancelEdit() {
    if (!st.editing) return;
    var ed = st.editing;
    // Сбрасываем ДО innerHTML: удаление input вызовет blur → commit, а он
    // должен увидеть, что правка уже закрыта (D-F82).
    st.editing = null;
    ed.cell.innerHTML = '<span class="cell-value">' + escapeHtml(ed.old || '—') + '</span>';
    flushRender();
  }

  function doSaveEdit(ed, nv) {
    // Второй commit (Enter + blur, или blur при уже закрытой правке) — no-op.
    // ed здесь — новый литерал из commit, поэтому сверяем ячейку, а не объект.
    if (!st.editing || st.editing.cell !== ed.cell) return;
    st.editing = null;
    if (nv === ed.old) {
      ed.cell.innerHTML = '<span class="cell-value">' + escapeHtml(ed.old || '—') + '</span>';
      flushRender();
      return;
    }
    var idx = -1;
    for (var i = 0; i < deviceList.length; i++) if (deviceList[i].IEEE == ed.ieee) { idx = i; break; }
    if (idx === -1) {
      ed.cell.innerHTML = '<span class="cell-value">' + escapeHtml(ed.old || '—') + '</span>';
      flushRender();
      return;
    }
    var d = deviceList[idx], changed = false;
    if (ed.field === 'location') {
      if (ed.key === '~') { if (d.Location !== nv) { d.Location = nv; changed = true; } }
      else if (d.Report && d.Report[ed.key]) { var ol = d.Report[ed.key].location || ''; if (ol !== nv) { d.Report[ed.key].location = nv; changed = true; } }
    } else {
      if (ed.key === '~') { if (d.Name !== nv) { d.Name = nv; changed = true; } }
      else if (d.Report && d.Report[ed.key]) { if (d.Report[ed.key].label !== nv) { d.Report[ed.key].label = nv; changed = true; } }
    }
    if (changed) {
      deviceList[idx] = d;
      WSsend('SaveJson|/Devices/' + d.IEEE + '|' + JSON.stringify(d));
    }
    ed.cell.innerHTML = '<span class="cell-value">' + escapeHtml(nv || '—') + '</span>';
    flushRender();
  }

  // ── context menu ──
  var dm = {};
  window.dm = dm;

  dm.cmMnu = function (id) {
    var ieee = id.slice(3);
    var d = deviceList.find(function (x) { return x.IEEE == ieee; });
    if (!d) return;
    if (d.DevType == 'ZC') return;
    var mnu = document.getElementById('dmContextMenu');
    mnu.innerHTML = '';
    function addEl(imgP, caption, fn) {
      var img = document.createElement('img'); img.src = imgP;
      var div = document.createElement('div'); div.className = 'itemEl';
      var t = document.createElement('div'); t.className = 'itemTxt'; t.innerHTML = caption;
      div.appendChild(img); div.appendChild(t);
      div.onclick = function () { dm.cmAct(fn); };
      mnu.appendChild(div);
    }
    if (d.DevType == 'ZR') addEl('./static/icons/ZIGBEE.svg', t('cm.join', 'Join'), 'add&' + ieee);
    if (d.EP && JSON.stringify(d.EP).indexOf('0004') != -1) addEl('./static/icons/link.svg', t('cm.group', 'Add in group'), 'group&' + ieee);
    addEl('./static/icons/templateedit.svg', t('cm.config', 'Config'), 'edit&' + ieee);
    addEl('./static/icons/blockly.svg', t('cm.scenes', 'Сценарии'), 'scenes&' + ieee);
    addEl('./static/icons/trash.svg', t('cm.del', 'Del'), 'del&' + ieee);
    addEl('./static/icons/user-trash.png', t('cm.clean', 'Clean'), 'clean&' + ieee);
    // Center the menu relative to the "Device Manager" window, not the cursor.
    // Show first, otherwise getBoundingClientRect returns zeros.
    mnu.style.display = 'block';
    var win = mnu.closest('.window');
    if (win) {
      var wr = win.getBoundingClientRect();
      var mr = mnu.getBoundingClientRect();
      mnu.style.left = Math.round(wr.left + (wr.width - mr.width) / 2) + 'px';
      mnu.style.top = Math.round(wr.top + (wr.height - mr.height) / 2) + 'px';
    }
  };

  dm.cmAct = function (mnu) {
    var parts = mnu.split('&');
    var cmd = parts[0], dev = parts[1];
    var d = deviceList.find(function (x) { return x.IEEE == dev; });
    var m = document.getElementById('dmContextMenu'); if (m) m.style.display = 'none';
    switch (cmd) {
      case 'del': if (d) WSsend('removeDevice|' + d.Device + '|' + dev); break;
      case 'clean': if (d) WSsend('removeDevice|' + d.Device + '|' + dev + '|force'); break;
      case 'edit': if (window.WinEngine && WinEngine.open) WinEngine.open('templateedit', { params: '1#' + d.IEEE }); break;
      case 'group': dm.addToGroupUI(dev); break;
      case 'scenes': if (window.WinEngine && WinEngine.open) WinEngine.open('scenes', { params: '1#' + d.IEEE }); break;
      case 'add':
        dm.zigbeeUI();
        WSsend('addDevice|' + (d ? d.Device : ''));
        startAddTimer();
        break;
    }
  };

  // ── modals ──
  function openModal(name) { var m = document.getElementById('dm_modal_' + name); if (m) m.classList.add('show'); }
  function closeModal(name) {
    var m = document.getElementById('dm_modal_' + name); if (m) m.classList.remove('show');
    if (name === 'join') {
      // Kill join on the coordinator and the BLE scan: otherwise after closing the window
      // the network stays open, and the scan eats airtime/battery.
      try { if (typeof WSsend === 'function') { WSsend('addDeviceDone'); WSsend('BLEscan|"false"'); } } catch (e) {}
      if (window.eventE) eventE.off('haddisc', dm.onHadDisc);
      stopAddTimer();
      stopSecTimer();
      var box = document.querySelector('#dm_modal_join .dm-join-scroll'); if (box) box.innerHTML = '';
    }
  }
  dm.openModal = openModal; dm.closeModal = closeModal;

  function setScanBtn(label, running) {
    var b = document.getElementById('dm_scan_btn');
    if (!b) return;
    b.textContent = label;
    b.classList.toggle('running', !!running);
  }
  function startAddTimer() {
    stopSecTimer();
    st.scanSec = 240;
    setScanBtn(t('scan.sec', '⏹ {n} с', { n: st.scanSec }), true);
    st.secTimer = setInterval(function () {
      st.scanSec--;
      setScanBtn(t('scan.sec', '⏹ {n} с', { n: st.scanSec }), true);
      if (st.scanSec <= 0) {
        stopSecTimer();
        WSsend('addDeviceDone');
      }
    }, 1000);
  }
  function stopAddTimer() { stopSecTimer(); }
  function stopSecTimer() { if (st.secTimer) { clearInterval(st.secTimer); st.secTimer = null; } st.scanSec = 0; setScanBtn(t('scan.btn', 'Сканировать'), false); }
  dm.zigbeeScan = function () {
    if (st.secTimer) { WSsend('addDeviceDone'); stopSecTimer(); }
    else { WSsend('addDevice||' + document.getElementById('scan_ch').value); startAddTimer(); }
  };

  /* Touchlink: сброс Hue-совместимых ламп в factory new (через скан + reset). */
  dm.touchlink = function () {
    var b = document.getElementById('dm_tl_btn');
    if (b && b.classList.contains('running')) { return; }
    WSsend('TouchlinkFactoryReset');
    if (b) { b.classList.add('running'); b.textContent = 'Touchlink…'; }
    setTimeout(function () {
      if (b) { b.classList.remove('running'); b.textContent = 'Touchlink'; }
    }, 60000);
  };

  /* Touchlink broadcast reset: сброс без скана (когда Scan Response не доходит).
     Шлёт ResetToFactoryNew broadcast по каналам 11..26. */
  dm.touchlinkBroadcast = function () {
    var b = document.getElementById('dm_tl_bcast_btn');
    if (b && b.classList.contains('running')) { return; }
    WSsend('TouchlinkBroadcastReset');
    if (b) { b.classList.add('running'); b.textContent = 'Reset…'; }
    setTimeout(function () {
      if (b) { b.classList.remove('running'); b.textContent = 'Reset'; }
    }, 90000);
  };

  // ── BLE ──
  dm.ble = function (data) {
    var tb = document.getElementById('deviceTable');
    if (!tb) return;
    tb.innerHTML = '';
    data.forEach(function (dev) {
      var row = document.createElement('tr');
      var inBase = !!deviceList.find(function (nm) { return nm.IEEE === dev.id; });
      var ac = document.createElement('td');
      if (inBase) ac.textContent = dev.id;
      else {
        var b = document.createElement('button');
        b.textContent = dev.address;
        var nam = dev.localName || 'BLE';
        b.onclick = function () { dm.addBle(dev.id, nam); };
        ac.appendChild(b);
      }
      var nc = document.createElement('td'); nc.textContent = dev.localName || '';
      row.appendChild(ac); row.appendChild(nc);
      tb.appendChild(row);
    });
  };
  dm.addBle = function (adr, name) {
    WSsend('addBleDev|' + adr + '|' + name);
    WSsend('LoadJson|/Devtemplates/BLE');
    eventE.once('templatesBLE', function (data) {
      var dev = deviceList.find(function (nm) { return nm.IEEE === adr; });
      if (dev && dev.Report) return;
      eventE.off('ArBle', dm.ble);
      var box = document.querySelector('#dm_modal_join .dm-join-scroll');
      if (box) {
        box.innerHTML = '';
        try {
          var arr = JSON.parse(data);
          arr.forEach(function (item, index) {
            var key = Object.keys(item)[0];
            var val = item[key];
            var row = document.createElement('div');
            row.style.cssText = 'display:flex;align-items:center;gap:8px;padding:8px;border-bottom:1px solid var(--border);cursor:pointer';
            var img = document.createElement('img'); img.src = val.template.Img; img.width = 48;
            img.style.cssText = 'border-radius:5px';
            var txt = document.createElement('div');
            var h = document.createElement('b'); h.textContent = key;
            var p = document.createElement('div'); p.textContent = val.description; p.style.cssText = 'color:var(--faint);font-size:11px';
            txt.appendChild(h); txt.appendChild(p);
            row.appendChild(img); row.appendChild(txt);
            row.onclick = function () { dm.setBleTpl(val.template, adr, name); };
            box.appendChild(row);
          });
        } catch (e) { box.textContent = t('ble.err_tpl', 'Ошибка шаблонов: {msg}', { msg: e.message }); }
      }
    });
  };
dm.setBleTpl = function (dev, adr, name) {
    dev.Device = adr; dev.IEEE = adr; dev.Name = name;
    WSsend('BLEscan|"false"');
    WSsend('SaveJson|/Devices/' + adr + '|' + JSON.stringify(dev));
    WSsend('getDeviceList');
    stopAddTimer();
    closeModal('join');
  };
  dm.bleUI = function () {
    openModal('join');
    setJoinTab('dm_tab_ble');
    var box = document.querySelector('#dm_modal_join .dm-join-scroll');
    if (box) box.innerHTML = '<table class="dm-ble-table"><thead><tr><th>' + t('ble.addr', 'Address') + '</th><th>' + t('ble.local', 'Local Name') + '</th></tr></thead><tbody id="deviceTable"></tbody></table>';
    eventE.off('ArBle', dm.ble); eventE.on('ArBle', dm.ble);
    WSsend('BLEscan|"true"');
  };
  function setJoinTab(id) {
    ['dm_tab_zigbee', 'dm_tab_ble', 'dm_tab_had', 'dm_tab_lgtv'].forEach(function (t) {
      var b = document.getElementById(t); if (b) b.classList.toggle('active', t === id);
    });
  }
  // Import tab visibility — only when discovery import is enabled in config.
  dm.updateHadTab = function () {
    var tab = document.getElementById('dm_tab_had'); if (!tab) return;
    var on = !!(window.jsconfig && window.jsconfig.MQTT && window.jsconfig.MQTT.mqttDiscowery === '1');
    tab.style.display = on ? '' : 'none';
  };
  // ── HAD discovery import ──
  function hadEsc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  dm.hadUI = function () {
    openModal('join');
    setJoinTab('dm_tab_had');
    dm.updateHadTab();
    var box = document.querySelector('#dm_modal_join .dm-join-scroll');
    if (box) box.innerHTML = '<div class="dm-mb6"><b>' + t('had.found', 'Найдено') + '</b> ' +
      '<button class="dm-btn" onclick="dm.hadAllowAll()">' + t('had.addall', 'Добавить всё') + '</button></div>' +
      '<div id="had_list"><i>' + t('had.loading', 'Загрузка...') + '</i></div>' +
      '<div class="dm-section"><b>' + t('had.inbase', 'В базе') + '</b></div><div id="had_base"></div>';
    eventE.off('haddisc', dm.onHadDisc); eventE.on('haddisc', dm.onHadDisc);
    dm.renderHadBase();
    WSsend('had_list');
  };
  dm.onHadDisc = function (data) {
    st.hadLast = data || [];
    var box = document.getElementById('had_list'); if (!box) return;
    if (!data || !data.length) {
      box.innerHTML = '<i>' + t('had.empty', 'Ничего не найдено — чужих discovery-конфигов на брокере нет.') + '</i>';
      return;
    }
    var html = '';
    data.forEach(function (d) {
      html += '<div class="dm-listrow">' +
        '<div class="dm-grow"><b>' + hadEsc(d.name || d.ieee) + '</b>' +
        '<div class="dm-sub">' + hadEsc(d.model || '') + ' · ' + hadEsc((d.components || []).join(', ')) + ' · ' + hadEsc(d.ieee) + '</div></div>' +
        '<button class="dm-btn" onclick="dm.hadAllow(\'' + hadEsc(d.ieee) + '\')">' + t('had.add', 'Добавить') + '</button>' +
        '<button class="dm-btn" onclick="dm.hadHide(\'' + hadEsc(d.ieee) + '\')">' + t('had.hide', 'Игнорировать') + '</button></div>';
    });
    box.innerHTML = html;
  };
  dm.hadAllow = function (ieee) { WSsend('had_allow|' + ieee); };
  dm.hadHide = function (ieee) { WSsend('had_hide|' + ieee); };
  dm.hadAllowAll = function () {
    (st.hadLast || []).forEach(function (d) { WSsend('had_allow|' + d.ieee); });
  };
  // "in base" section: HAD из deviceList — только просмотр. Удаление
  // намеренно не дублируется здесь: у него два режима (Del — с сохранением
  // профиля в Devices/{IEEE}, Clean — со стиранием), и одна кнопка без
  // выбора молча стирала архив правок. Удалять — из контекстного меню
  // списка устройств, где видны оба режима.
  dm.renderHadBase = function () {
    var box = document.getElementById('had_base'); if (!box) return;
    var list = (typeof deviceList !== 'undefined' ? deviceList : []).filter(function (d) { return d && d.DevType === 'HAD'; });
    if (!list.length) { box.innerHTML = '<i>—</i>'; return; }
    var html = '';
    list.forEach(function (d) {
      html += '<div class="dm-listrow">' +
        '<div class="dm-grow"><b>' + hadEsc(d.Name || d.IEEE) + '</b>' +
        '<div class="dm-sub">' + hadEsc(d.ModelId || '') + ' · ' + hadEsc(d.IEEE) + '</div></div></div>';
    });
    box.innerHTML = html;
  };
  // ── LG NetCast TV: поиск и привязка ──
  function lgtvStatus(html) { var e = document.getElementById('lgtv_status'); if (e) e.innerHTML = html; }
  dm.lgtvUI = function () {
    openModal('join');
    setJoinTab('dm_tab_lgtv');
    var box = document.querySelector('#dm_modal_join .dm-join-scroll');
    if (!box) return;
    box.innerHTML = '<div class="dm-toolrow">' +
      '<button class="dm-scan-btn" id="lgtv_scan_btn" onclick="dm.lgtvScan()">' + t('lgtv.scan', '🔍 Найти в сети') + '</button>' +
      '<span id="lgtv_status" style="font-size:12px;color:var(--faint)"></span></div>' +
      '<div class="dm-toolrow"><b>' + t('lgtv.manual', 'Адрес вручную') + ':</b>' +
      '<input id="lgtv_ip" style="width:120px" value="192.168.1.125" placeholder="192.168.1.x">' +
      '<input id="lgtv_port" style="width:60px" value="8080">' +
      '<button class="dm-btn" onclick="dm.lgtvCheckManual()">✓ ' + t('lgtv.check', 'Проверить') + '</button>' +
      '<button class="dm-btn" onclick="dm.lgtvAddManual()">' + t('lgtv.add', 'Добавить') + '</button></div>' +
      '<div class="dm-section"><b>' + t('lgtv.found', 'Найдено') + '</b></div><div id="lgtv_list"><i>—</i></div>' +
      '<div class="dm-section"><b>' + t('lgtv.inbase', 'В базе') + '</b></div><div id="lgtv_base"></div>';
    eventE.off('lgtvScan', dm.onLgtvScan); eventE.on('lgtvScan', dm.onLgtvScan);
    eventE.off('lgtvCheck', dm.onLgtvCheck); eventE.on('lgtvCheck', dm.onLgtvCheck);
    eventE.off('lgtvAdd', dm.onLgtvAdd); eventE.on('lgtvAdd', dm.onLgtvAdd);
    eventE.off('lgtvRemove', dm.onLgtvSimple); eventE.on('lgtvRemove', dm.onLgtvSimple);
    eventE.off('lgtvRequestCode', dm.onLgtvCode); eventE.on('lgtvRequestCode', dm.onLgtvCode);
    eventE.off('lgtvPair', dm.onLgtvPair); eventE.on('lgtvPair', dm.onLgtvPair);
    dm.renderLgtvBase();
  };
  dm.lgtvScan = function () {
    var b = document.getElementById('lgtv_scan_btn');
    if (b) { b.classList.add('running'); b.textContent = t('lgtv.scanning', '⏳ Идёт поиск (~15 с)...'); }
    lgtvStatus('');
    WSsend('lgtvScan');
  };
  dm.onLgtvScan = function (data) {
    var b = document.getElementById('lgtv_scan_btn');
    if (b) { b.classList.remove('running'); b.textContent = t('lgtv.scan', '🔍 Найти в сети'); }
    var box = document.getElementById('lgtv_list'); if (!box) return;
    if (!data || !data.length) { box.innerHTML = '<i>' + t('lgtv.empty', 'Ничего не найдено — проверьте, что ТВ включён и в той же сети.') + '</i>'; return; }
    var html = '';
    data.forEach(function (f) {
      var ip = hadEsc(f.ip || ''), port = f.port || 8080;
      var srv = f.server ? ' · ' + hadEsc(f.server) : '';
      var inBase = (typeof deviceList !== 'undefined') && deviceList.some(function (d) { return d && d.DevType === 'LGT' && d.Device === f.ip; });
      html += '<div class="dm-listrow">' +
        '<div class="dm-grow"><b>' + ip + ':' + port + '</b>' +
        '<div class="dm-sub">NetCast' + srv + '</div></div>' +
        (inBase ? '<i style="font-size:12px;color:var(--faint)">✓</i>'
          : '<button class="dm-btn" onclick="dm.lgtvAdd(\'' + ip + '\',' + port + ')">' + t('lgtv.add', 'Добавить') + '</button>') + '</div>';
    });
    box.innerHTML = html;
  };
  dm.lgtvAdd = function (ip, port) { WSsend('lgtvAdd|' + ip + '|' + (port || 8080) + '|LG TV ' + ip); };
  dm.lgtvCheckManual = function () {
    var ipEl = document.getElementById('lgtv_ip'), pEl = document.getElementById('lgtv_port');
    var ip = ipEl ? ipEl.value.trim() : '';
    if (!ip) return;
    var port = (pEl && parseInt(pEl.value, 10)) || 8080;
    lgtvStatus(t('lgtv.checking', '⏳ Проверяю с сервера...'));
    WSsend('lgtvCheck|' + ip + '|' + port);
  };
  dm.onLgtvCheck = function (data) {
    if (!data || !data.alive) { lgtvStatus(t('lgtv.dead', '❌ Сервер не видит этот адрес')); return; }
    lgtvStatus(t('lgtv.alive', '✅ Сервер видит устройство') + (data.server ? ' · ' + hadEsc(data.server) : ''));
  };
  dm.lgtvAddManual = function () {
    var ipEl = document.getElementById('lgtv_ip'), pEl = document.getElementById('lgtv_port');
    var ip = ipEl ? ipEl.value.trim() : '';
    if (!ip) return;
    var port = (pEl && parseInt(pEl.value, 10)) || 8080;
    dm.lgtvAdd(ip, port);
  };
  dm.onLgtvAdd = function (data) {
    if (data && data.error) { lgtvStatus(t('lgtv.err', 'Ошибка: {msg}', { msg: hadEsc(data.error) })); return; }
    lgtvStatus(t('lgtv.added', 'Добавлено'));
    dm.renderLgtvBase();
  };
  dm.onLgtvSimple = function () { dm.renderLgtvBase(); };
  dm.onLgtvCode = function (data) {
    if (data && data.error) { lgtvStatus(t('lgtv.err', 'Ошибка: {msg}', { msg: hadEsc(data.error) })); return; }
    lgtvStatus(t('lgtv.codeshown', 'Код на экране ТВ — введите его ниже'));
  };
  dm.onLgtvPair = function (data) {
    if (data && data.error) { lgtvStatus(t('lgtv.err', 'Ошибка: {msg}', { msg: hadEsc(data.error) })); return; }
    lgtvStatus(t('lgtv.paired', 'Вход выполнен'));
    dm.renderLgtvBase();
  };
  dm.lgtvCode = function (ieee) { WSsend('lgtvRequestCode|' + ieee); };
  dm.lgtvPair = function (ieee) {
    var el = document.getElementById('lgtv_code_' + ieee);
    var code = el ? el.value.trim() : '';
    if (!code) return;
    WSsend('lgtvPair|' + ieee + '|' + code);
  };
  dm.lgtvDel = function (ieee) { WSsend('lgtvRemove|' + ieee); };
  dm.renderLgtvBase = function () {
    var box = document.getElementById('lgtv_base'); if (!box) return;
    var list = (typeof deviceList !== 'undefined' ? deviceList : []).filter(function (d) { return d && d.DevType === 'LGT'; });
    if (!list.length) { box.innerHTML = '<i>—</i>'; return; }
    var html = '';
    list.forEach(function (d) {
      var ieee = hadEsc(d.IEEE);
      html += '<div class="dm-listrow-plain">' +
        '<div class="dm-row8">' +
        '<div class="dm-grow"><b>' + hadEsc(d.Name || d.IEEE) + '</b>' +
        '<div class="dm-sub">' + hadEsc(d.Device || '') + ' · ' + ieee + '</div></div>' +
        '<button class="dm-btn" onclick="dm.lgtvDel(\'' + ieee + '\')">' + t('lgtv.del', 'Удалить') + '</button></div>' +
        '<div class="dm-toolrow-mt">' +
        '<button class="dm-btn" onclick="dm.lgtvCode(\'' + ieee + '\')">' + t('lgtv.showcode', 'Показать код') + '</button>' +
        '<input id="lgtv_code_' + ieee + '" style="width:110px" maxlength="6" placeholder="' + t('lgtv.codeph', '6 цифр с экрана') + '">' +
        '<button class="dm-btn" onclick="dm.lgtvPair(\'' + ieee + '\')">' + t('lgtv.pair', 'Войти') + '</button></div></div>';
    });
    box.innerHTML = html;
  };
  dm.zigbeeUI = function () {
    openModal('join');
    setJoinTab('dm_tab_zigbee');
    var root = document.querySelector('#dm_modal_join .dm-join-scroll');
    if (!root) return;
    root.innerHTML = '<div style="display:flex;align-items:center;gap:6px;margin-bottom:6px"><b>' + t('scan.channel', 'Канал') + ':</b><input id="scan_ch" style="width:70px" list="scan_channels">' +
      '<button id="dm_scan_btn" class="dm-scan-btn" onclick="dm.zigbeeScan()">' + t('scan.btn', 'Сканировать') + '</button>' +
      '<button id="dm_tl_btn" class="dm-scan-btn" onclick="dm.touchlink()" title="Сброс Hue/Touchlink-ламп">Touchlink</button>' +
      '<button id="dm_tl_bcast_btn" class="dm-scan-btn" onclick="dm.touchlinkBroadcast()" title="Сброс без скана: ResetToFactoryNew в эфир на все каналы">Reset</button></div>' +
      '<datalist id="scan_channels"></datalist>' +
      '<div class="dm-join-list" id="joinstatus"></div>';
    var dl = document.getElementById('scan_channels');
    [11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26].forEach(function (c) { var o = document.createElement('option'); o.value = c; dl.appendChild(o); });
    var fillChan = function () {
      if (!window.jsconfig || !window.jsconfig.ZIGBEE) { return false; }
      var ch = window.jsconfig.ZIGBEE.Chanel || window.jsconfig.ZIGBEE.Channel;
      var f = document.getElementById('scan_ch');
      if (f && ch) f.value = ch;
      return true;
    };
    if (!fillChan()) {
      var mark = function (data) { if (fillChan()) { if (window.eventE) eventE.off('jsconfig', mark); } };
      if (window.eventE) eventE.on('jsconfig', mark);
    }
  };

  // ── groups: administration moved to the groups app ──
  // The toolbar and context open it; all logic lives in apps/groups/groups.js.
  dm.groupUI = function () {
    if (window.WinEngine) WinEngine.open('groups');
  };
  dm.addToGroupUI = function (ieee) {
    if (window.WinEngine) WinEngine.open('groups', { params: ieee });
    // single window: a repeated open may not trigger setup — poke the preselect directly
    setTimeout(function () { try { if (window.grpAddToUI) grpAddToUI(ieee); } catch (e) {} }, 350);
  };
  // No template for the model — offer to open the device editor.
  // The template server request now lives in the editor (templateedit):
  // ModelId/ManufName travel via window.tePendingGen, generation result
  // events (genTemplateResult/genTemplateCandidates) are handled there.
  dm.onJoinNoTemplate = function (d) {
    try {
      var box = document.getElementById('joinstatus');
      if (!box) return;
      var row = document.createElement('div');
      row.style.margin = '6px 0';
      var b = document.createElement('button');
      b.className = 'dm-btn';
      b.textContent = '📝 Открыть в редакторе (' + (d.model || '?') + ')';
      b.title = 'Шаблон не найден — открыть устройство в редакторе и запросить с сервера там';
      b.onclick = function () { dm.openEditorForTemplate(d.ieee, d.model, d.manuf); };
      row.appendChild(b);
      box.appendChild(row);
      box.scrollIntoView({ behavior: 'smooth', block: 'end' });
    } catch (e) {}
  };
  dm.openEditorForTemplate = function (ieee, model, manuf) {
    // Только данные для панели редактора. Никакого автозапроса:
    // genTemplate уходит лишь по явной кнопке «Запросить» в редакторе.
    try { window.tePendingGen = { ieee: ieee, model: model || '', manuf: manuf || '' }; } catch (e) {}
    try { dm.closeModal('join'); } catch (e) {}
    if (window.WinEngine) WinEngine.open('templateedit', { params: '1#' + ieee });
  };
  // ── Bind ──
  // ponytail: coordinator (ZC) first, no duplicates
  function dstAllOpts() {
    var li = '';
    deviceList.forEach(function (z) { if (z.DevType == 'ZC') li += '<option value="' + z.IEEE + '">' + (z.Name || 'Coordinator') + '</option>'; });
    deviceList.forEach(function (z) { if (z.DevType == 'ZR' || z.DevType == 'ZED') li += '<option value="' + z.IEEE + '">' + z.ModelId + '</option>'; });
    return li;
  }
  function bindRow(id, listId, label, opts, onch) {
    return '<tr><td>' + label + '</td><td><input id="' + id + '" list="' + listId + '"' + (onch ? ' onchange="' + onch + '"' : '') + '><datalist id="' + listId + '">' + (opts || '') + '</datalist>' +
      '<span class="dm-clear" title="Очистить" onclick="dm.clearBind(\'' + id + '\')">✕</span></td></tr>';
  }
  dm.bindUI = function () {
    openModal('bind');
    var c = document.getElementById('dmBindStatus');
    if (!c) return;
    var srcOpts = '';
    deviceList.forEach(function (z) { if (z.DevType == 'ZR' || z.DevType == 'ZED') srcOpts += '<option value="' + z.IEEE + '">' + z.Name + '</option>'; });
    c.innerHTML = '<table>' +
      bindRow('src_Adr', 'src_Adr_list', 'Controller Adr', srcOpts, 'dm.fSEP(this.value)') +
      bindRow('src_ep', 'src_ep_list', 'Source EP', '', 'dm.fCluster()') +
      bindRow('cluster_id', 'cluster_id_list', 'Cluster', '', 'dm.fDAdr()') +
      bindRow('dst_Adr', 'dst_Adr_list', 'Actuator Adr', dstAllOpts(), 'dm.fDEP(this.value)') +
      bindRow('dst_ep', 'dst_ep_list', 'Dst EP', '', '') +
      '</table>' +
      '<div class="dm-center"><button id="dm_bind_btn" onclick="dm.bind()">Bind</button>&nbsp;<button id="dm_unbind_btn" onclick="dm.unbind()">UnBind</button>' +
      '<span id="dm_bind_wait" style="display:none">⏳ Выполнение...</span></div>';
    dm.bindBusy(!!st.bindBusy);
  };
  // the cross clears its own field and everything below along src→ep→cluster→dst→dstep
  dm.clearBind = function (id) {
    var order = ['src_Adr', 'src_ep', 'cluster_id', 'dst_Adr', 'dst_ep'];
    var lists = { src_Adr: 'src_ep_list', src_ep: 'cluster_id_list', cluster_id: 'dst_Adr_list', dst_Adr: 'dst_ep_list' };
    var start = order.indexOf(id);
    if (start === -1) { var f = document.getElementById(id); if (f) f.value = ''; return; }
    for (var i = start; i < order.length; i++) {
      var fl = document.getElementById(order[i]);
      if (fl) fl.value = '';
      var ln = lists[order[i]];
      if (ln) { var l = document.getElementById(ln); if (l) l.innerHTML = (order[i] === 'cluster_id') ? dstAllOpts() : ''; }
    }
  };
  dm.fSEP = function (dev) {
    var d = deviceList.find(function (x) { return x.IEEE == dev; });
    var li = ''; if (d && d.EP) for (var k in d.EP) li += '<option value="' + k + '">' + k + '</option>';
    var el = document.getElementById('src_ep_list'); if (el) el.innerHTML = li;
  };
  dm.fCluster = function () {
    var d = deviceList.find(function (x) { return x.IEEE == document.getElementById('src_Adr').value; });
    var ep = document.getElementById('src_ep').value;
    var cl = [];
    if (d && d.EP && d.EP[ep]) cl = Array.from(new Set((d.EP[ep].ClI || []).concat(d.EP[ep].ClO || [])));
    cl.sort();
    var li = ''; for (var i = 0; i < cl.length; i++) li += '<option value="' + cl[i] + '">' + cl[i] + '</option>';
    var el = document.getElementById('cluster_id_list'); if (el) el.innerHTML = li;
  };
  dm.fDAdr = function () {
    var c = document.getElementById('cluster_id').value;
    var li = '';
    deviceList.forEach(function (z) { if (z.DevType == 'ZC') li += '<option value="' + z.IEEE + '">' + (z.Name || 'Coordinator') + '</option>'; });
    deviceList.forEach(function (z) { if (z.DevType != 'ZC' && z.EP && JSON.stringify(z.EP).indexOf(c) != -1) li += '<option value="' + z.IEEE + '">' + z.Name + '</option>'; });
    var el = document.getElementById('dst_Adr_list'); if (el) el.innerHTML = li;
  };
  dm.fDEP = function (dev) {
    var c = document.getElementById('cluster_id').value;
    var d = deviceList.find(function (x) { return x.IEEE == dev; });
    var li = '';
    if (d && d.EP) for (var k in d.EP) { if (JSON.stringify(d.EP[k]).indexOf(c) != -1) li += '<option value="' + k + '">' + k + '</option>'; }
    var el = document.getElementById('dst_ep_list'); if (el) el.innerHTML = li;
  };
  function bindReq(which) {
    var js = {};
    js._u64TargetExtAddr = document.getElementById('src_Adr').value;
    js.u8TargetEndPoint = document.getElementById('src_ep').value;
    js.u16ClusterID = document.getElementById('cluster_id').value;
    js._u64DstAddr = document.getElementById('dst_Adr').value;
    js.u8DstEndPoint = document.getElementById('dst_ep').value;
    js.u8DstAddrMode = 3;
    if (!js.u8DstEndPoint) js.u8DstAddrMode = 1;
    var obj = {}; obj[which] = js;
    WSsend(JSON.stringify(obj));
  }
  dm.bind = function () { dm.bindBusy(true); bindReq('BIND_REQUEST'); };
  dm.unbind = function () { dm.bindBusy(true); bindReq('UNBIND_REQUEST'); };
  // hide the buttons for the request duration, until status| arrives (result or timeout)
  dm.bindBusy = function (on) {
    st.bindBusy = !!on;
    var b1 = document.getElementById('dm_bind_btn'), b2 = document.getElementById('dm_unbind_btn'), w = document.getElementById('dm_bind_wait');
    if (b1) b1.style.display = on ? 'none' : '';
    if (b2) b2.style.display = on ? 'none' : '';
    if (w) w.style.display = on ? '' : 'none';
  };
  dm.onBindStatus = function (txt) {
    if (/BIND_REQUEST|UNBIND_REQUEST/.test(txt || '')) dm.bindBusy(false);
  };
  dm.reset = function () { openModal('confirm'); };
  dm.confirmYes = function () { closeModal('confirm'); WSsend('Init_Zigbee'); };
  dm.confirmNo = function () { closeModal('confirm'); };

  // ── search (debounced: полный ререндер не чаще раза в 180 мс) ──
  dm.search = function (v) {
    st.filter = v || '';
    var x = document.getElementById('dm_search_clear');
    if (x) x.style.display = st.filter ? 'block' : 'none';
    if (st.searchTimer) clearTimeout(st.searchTimer);
    st.searchTimer = setTimeout(function () { st.searchTimer = null; renderTable(); }, 180);
  };
  dm.clearSearch = function () { var i = document.getElementById('dm_search'); if (i) i.value = ''; dm.search(''); };
  dm.localOnly = function (on) {
    st.localOnly = !!on;
    renderTable();
  };

  // ── sorting ──
  dm.sortBy = function (key) {
    if (!st.sort || st.sort.key !== key) st.sort = { key: key, dir: 1 };
    else st.sort.dir *= -1;
    renderTable();
  };

  // ── expand/collapse all ──
  dm.toggleAll = function () {
    var anyCollapsed = false;
    for (var i = 0; i < deviceList.length; i++) {
      if (!st.expanded[deviceList[i].IEEE]) { anyCollapsed = true; break; }
    }
    if (anyCollapsed) deviceList.forEach(function (d) { st.expanded[d.IEEE] = true; });
    else st.expanded = {};
    renderTable();
  };

  // ── widget registration ──
  window.WinEngine.register({
    id: 'devicemgr',
    title: 'Менеджер устройств',
    label: 'Менеджер устройств',
    icon: '<img src="/static/icons/devicemanager.svg" alt="">',
    single: true,

    template: '<div class="window hidden" data-x="120" data-y="60" data-w="900" data-h="580">' +
      '<style>' + CSS + '</style>' +
      '<div class="window-head"><span class="wtitle title">Менеджер устройств</span>' +
      '<div class="ops-tools dm-head-actions">' +
        '<button class="dm-btn" data-i18n="tb.add" onclick="dm.zigbeeUI()">➕ Добавить</button>' +
        '<button class="dm-btn" data-i18n="tb.groups" onclick="dm.groupUI()">🗄 Группы</button>' +
        '<button class="dm-btn" data-i18n="tb.bind" onclick="dm.bindUI()">🔗 Bind</button>' +
        '<button class="dm-btn" data-i18n="tb.init" onclick="dm.reset()">♻️ Инит</button>' +
      '</div>' +
      '<div class="wbtns"><button class="wbtn min" data-waction="min">–</button>' +
      '<button class="wbtn max" data-waction="max">▢</button>' +
      '<button class="wbtn" data-waction="close">✕</button></div></div>' +
      '<div class="window-body" style="padding:0;overflow:hidden"><div class="dm">' +
        '<div class="dm-toolbar">' +
          '<span class="dm-search-wrap"><input class="dm-search" id="dm_search" placeholder="Поиск..." data-i18n-ph="tb.search" oninput="dm.search(this.value)">' +
          '<span class="dm-search-clear" id="dm_search_clear" title="Очистить" onclick="dm.clearSearch()">✕</span></span>' +
          '<label class="dm-local" title="Скрыть устройства, пришедшие из кластера"><input type="checkbox" id="dm_local_only" onchange="dm.localOnly(this.checked)"><span data-i18n="tb.local">Только свои</span></label>' +
          '<button class="dm-btn" id="dm_expand_btn" data-i18n="tb.expand" onclick="dm.toggleAll()">⤢ Все</button>' +
        '</div>' +
        '<div class="dm-table-wrap" id="dm_table_wrap"></div>' +
        '<div class="dm-statusbar" id="dm_statusbar"><span id="dm_st_count"></span></div>' +
      '</div>' +
      '<div id="dmContextMenu"></div>' +

      '<div class="dm-modal" id="dm_modal_join"><div class="dm-modal-box">' +
        '<div class="dm-modal-head"><span data-i18n="modal.join">Добавить устройство</span><span class="dm-modal-close" onclick="dm.closeModal(\'join\')">✕</span></div>' +
        '<div class="dm-modal-body"><div class="dm-tabs">' +
          '<button class="dm-tab" id="dm_tab_zigbee" data-i18n="tab.zigbee" onclick="dm.zigbeeUI()">Zigbee</button>' +
          '<button class="dm-tab" id="dm_tab_ble" data-i18n="tab.ble" onclick="dm.bleUI()">BLE</button>' +
          '<button class="dm-tab" id="dm_tab_had" data-i18n="tab.had" style="display:none" onclick="dm.hadUI()">HADmqtt</button>' +
          '<button class="dm-tab" id="dm_tab_lgtv" data-i18n="tab.lgtv" onclick="dm.lgtvUI()">ТВ</button>' +
        '</div><div class="dm-join-scroll"></div></div>' +
      '</div></div>' +

      '<div class="dm-modal" id="dm_modal_bind"><div class="dm-modal-box">' +
        '<div class="dm-modal-head"><span data-i18n="modal.bind">Привязка (Bind)</span><span class="dm-modal-close" onclick="dm.closeModal(\'bind\')">✕</span></div>' +
        '<div class="dm-modal-body" id="dmBindStatus"></div></div></div>' +

      '<div class="dm-modal" id="dm_modal_confirm"><div class="dm-modal-box">' +
        '<div class="dm-modal-head"><span data-i18n="modal.confirm">Инициализация Zigbee</span><span class="dm-modal-close" onclick="dm.confirmNo()">✕</span></div>' +
        '<div class="dm-modal-body dm-text-center"><div style="font-size:44px;margin:8px 0">⚠️</div>' +
          '<div style="font-weight:700;font-size:15px;margin-bottom:8px" data-i18n="confirm.msg">Инициализировать zigbee-сеть?</div>' +
          '<div style="font-size:13px;color:var(--muted);line-height:1.5;margin-bottom:16px" data-i18n="confirm.desc">Все устройства будут исключены из сети, сеть будет пересоздана заново.</div>' +
          '<div style="display:flex;gap:8px;justify-content:center">' +
            '<button class="dm-btn" data-i18n="btn.cancel" style="border-color:var(--red);color:var(--red)" onclick="dm.confirmNo()">Отмена</button>' +
            '<button class="dm-btn" data-i18n="btn.init" style="background:var(--red);color:#fff;border-color:var(--red)" onclick="dm.confirmYes()">Инициализировать</button>' +
          '</div></div></div></div>' +

      '</div></div>',

    setup(node) {
      node._state = { onDev: null };
      if (window.L) L.ready('devicemgr').then(function () { L.applyLang(node, 'devicemgr'); });
      st.onDev = function () { renderTable(); dm.renderHadBase(); dm.renderLgtvBase(); };
      if (window.eventE) eventE.on('updateDeviceList', st.onDev);
      if (window.eventE) eventE.on('jsconfig', dm.updateHadTab);
      dm.updateHadTab();
      // live "ago" recount (s/min/h/d): точечно по .dm-status,
      // полный ререндер не нужен — данные свежие через widgetReport (rep).
      if (st.agoTimer) clearInterval(st.agoTimer);
      st.agoTimer = setInterval(updateAgo, 5000);
      // Делегированные события таблицы: переживают innerHTML-рендеры,
      // вместо сотен addEventListener на каждой перерисовке.
      if (!node._dmDelegated) {
        node._dmDelegated = true;
        node.addEventListener('click', function (e) {
          var target = e.target;
          var ex = target && target.closest ? target.closest('.expand-icon') : null;
          if (ex && node.contains(ex)) { toggleExpand(e); return; }
          var th = target && target.closest ? target.closest('.dm-th-sort') : null;
          if (th && node.contains(th)) { dm.sortBy(th.getAttribute('data-sort')); return; }
          if (!target || !target.closest) return;
          if (!target.closest('#dmContextMenu') && !target.closest('.menu-dots')) {
            var m = document.getElementById('dmContextMenu');
            if (m) m.style.display = 'none';
          }
        });
        node.addEventListener('dblclick', function (e) {
          var cell = e.target && e.target.closest ? e.target.closest('.editable-cell') : null;
          if (cell && node.contains(cell)) startEdit(e, cell);
        });
      }
      if (window.eventE) eventE.on('bindStatus', dm.onBindStatus);
      if (window.eventE) eventE.on('joinNoTemplate', dm.onJoinNoTemplate);
      if (window.websocket && websocket.readyState === 1) window.WSsend('getDeviceList');
      loadSelfName();
      renderTable();
      node.addEventListener('contextmenu', function (e) {
        var dots = e.target.closest('.menu-dots');
        if (dots) { e.preventDefault(); dm.cmMnu(dots.id); return; }
        var row = e.target.closest('.parent-row');
        if (row) { e.preventDefault(); dm.cmMnu('cm_' + row.getAttribute('data-ieee')); }
      });
    },
    activate(node) {
      var wrap = document.getElementById('dm_table_wrap');
      if (wrap && !wrap.children.length) renderTable();
    },
    destroy(node) {
      if (st.onDev) eventE.off('updateDeviceList', st.onDev);
      if (window.eventE) eventE.off('jsconfig', dm.updateHadTab);
      if (st.agoTimer) { clearInterval(st.agoTimer); st.agoTimer = null; }
      eventE.off('ArBle', dm.ble);
      eventE.off('lgtvScan', dm.onLgtvScan);
      eventE.off('lgtvCheck', dm.onLgtvCheck);
      eventE.off('lgtvAdd', dm.onLgtvAdd);
      eventE.off('lgtvRemove', dm.onLgtvSimple);
      eventE.off('lgtvRequestCode', dm.onLgtvCode);
      eventE.off('lgtvPair', dm.onLgtvPair);
      eventE.off('bindStatus', dm.onBindStatus);
      eventE.off('joinNoTemplate', dm.onJoinNoTemplate);
      if (window.eventE) eventE.off('haddisc', dm.onHadDisc);
      try { if (typeof WSsend === 'function') { WSsend('addDeviceDone'); WSsend('BLEscan|"false"'); } } catch (e) {}
      stopAddTimer();
      stopSecTimer();
      st.editing = null;
    }
  });
})();