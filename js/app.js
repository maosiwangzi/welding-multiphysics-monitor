/*
 * 主控：初始化视图、驱动数据源、刷新读数与告警、阈值/数据源设置、CSV 导出。
 */
window.WMS = window.WMS || {};

(function (WMS) {
  'use strict';

  var C = WMS.CONFIG, P = C.process, U = WMS.util;
  var $ = function (id) { return document.getElementById(id); };
  var WS_KEY = 'wms.wsUrl';

  var NAMES = { monitor: '监测 T8/5', haz: '仿真 HAZ T8/5', wm: '仿真 WM T8/5' };
  var TH_FIELDS = {
    monitor: ['thMonitorLow', 'thMonitorHigh'],
    haz: ['thHazLow', 'thHazHigh'],
    wm: ['thWmLow', 'thWmHigh']
  };

  var state = {
    running: true,
    kind: 'mock',
    source: null,
    sourceState: 'open',
    frame: null,
    history: [],
    thresholds: U.loadThresholds(),
    alarms: [],
    wsUrl: '',
    lastTs: 0
  };

  var views = {};
  var heatCard = null;

  /* ---------- 初始化 ---------- */

  function init() {
    var th = state.thresholds;
    heatCard = document.querySelector('.heat');

    views.gauges = {
      monitor: new WMS.Gauge($('gaugeMonitor'), {
        name: '监测', lower: th.monitor.lower, upper: th.monitor.upper, min: C.t85.min, max: C.t85.max
      }),
      haz: new WMS.Gauge($('gaugeHaz'), {
        name: '仿真 HAZ', lower: th.haz.lower, upper: th.haz.upper, min: C.t85.min, max: C.t85.max
      }),
      wm: new WMS.Gauge($('gaugeWm'), {
        name: '仿真 WM', lower: th.wm.lower, upper: th.wm.upper, min: C.t85.min, max: C.t85.max
      })
    };

    views.camera = new WMS.PoolCamera($('cvCamera'));
    views.section = new WMS.SectionView($('cvSection'));
    views.track = new WMS.TrackChart($('cvTrack'));
    views.radar = new WMS.RadarChart($('cvRadar'));
    views.table = new WMS.HistoryTable($('histBody'));

    $('etaVal').textContent = P.eta.toFixed(2);
    $('heatMark').style.left =
      ((C.heat.warn - C.heat.min) / (C.heat.max - C.heat.min) * 100).toFixed(1) + '%';

    try {
      state.wsUrl = window.localStorage.getItem(WS_KEY) || '';
    } catch (e) {
      state.wsUrl = '';
    }

    bindUI();
    startClock();
    setSource('mock');
    requestAnimationFrame(loop);
  }

  function bindUI() {
    $('btnPause').addEventListener('click', togglePause);
    $('btnExport').addEventListener('click', exportCsv);
    $('btnThreshold').addEventListener('click', openThresholdDlg);
    $('btnSource').addEventListener('click', openSourceDlg);

    $('formThreshold').addEventListener('submit', saveThresholds);
    $('thReset').addEventListener('click', function () {
      fillThresholdInputs(U.defaultThresholds());
      setHint('thHint', '已恢复默认值，点击「保存」后生效。', false);
    });
    $('formSource').addEventListener('submit', applySource);

    var closers = document.querySelectorAll('[data-close]');
    for (var i = 0; i < closers.length; i++) {
      closers[i].addEventListener('click', function () {
        var dlg = this.closest('dialog');
        if (dlg) { dlg.close(); }
      });
    }
  }

  function startClock() {
    var el = $('clock');
    var tick = function () {
      el.textContent = U.fmtDateTime(new Date());
    };
    tick();
    setInterval(tick, 1000);
  }

  /* ---------- 数据源 ---------- */

  function setSource(kind, url) {
    if (state.source) {
      state.source.stop();
      state.source = null;
    }
    state.kind = kind;
    var src = kind === 'ws' ? new WMS.WebSocketSource(url) : new WMS.MockSource();
    state.source = src;
    state.sourceState = kind === 'ws' ? 'connecting' : 'open';
    $('sourceLabel').textContent = src.name;
    $('chipSource').title = kind === 'ws' ? url : '内置物理模型实时计算';
    updateChip();
    if (state.running) {
      src.start(onSample, onSourceState);
    }
  }

  function onSourceState(status, msg) {
    state.sourceState = status;
    if (msg) { $('chipSource').title = msg; }
    updateChip();
  }

  function togglePause() {
    state.running = !state.running;
    if (state.running) {
      state.source.start(onSample, onSourceState);
    } else {
      state.source.stop();
    }
    updateChip();
  }

  /* ---------- 数据刷新 ---------- */

  function onSample(frame) {
    state.frame = frame;
    state.history.push(frame);
    if (state.history.length > C.historyLimit) { state.history.shift(); }

    views.track.push(frame);
    views.table.add(frame);
    views.radar.update(frame.props, frame.micro);
    views.gauges.monitor.update(frame.t85.monitor);
    views.gauges.haz.update(frame.t85.haz);
    views.gauges.wm.update(frame.t85.wm);

    updateReadouts(frame);
    updateAlarms(frame);
    $('histInfo').textContent = '最近 ' + state.history.length + ' 条';
  }

  function signed(v) {
    return (v >= 0 ? '+' : '') + v.toFixed(2);
  }

  function updateReadouts(f) {
    $('pCurrent').textContent = f.current.toFixed(0);
    $('pVoltage').textContent = f.voltage.toFixed(1);
    $('pSpeed1').textContent = f.speed1.toFixed(1);
    $('pSpeed2').textContent = f.speed2.toFixed(1);
    $('pWire').textContent = f.wireSpeed.toFixed(2);

    $('heatNum').textContent = f.heatInput.toFixed(1);
    var ratio = U.clamp((f.heatInput - C.heat.min) / (C.heat.max - C.heat.min), 0, 1);
    $('heatFill').style.width = (ratio * 100).toFixed(1) + '%';
    $('powerVal').textContent = (f.voltage * f.current / 1000).toFixed(2) + ' kW';

    $('poolInfo').textContent =
      '熔宽 ' + f.pool.width.toFixed(1) + ' mm · 熔深 ' + f.pool.depth.toFixed(1) +
      ' mm · HAZ ' + f.pool.hazWidth.toFixed(1) + ' mm';
    $('trackInfo').textContent =
      '横向偏差 ' + signed(f.track.dx) + ' mm · 纵向偏差 ' + signed(f.track.dy) + ' mm';
    $('radarInfo').textContent = '仿真 HAZ T8/5 = ' + f.t85.haz.toFixed(2) + ' s';
  }

  function updateAlarms(f) {
    var list = [];

    ['monitor', 'haz', 'wm'].forEach(function (k) {
      var v = f.t85[k], th = state.thresholds[k];
      if (v > th.upper) {
        list.push(NAMES[k] + ' ' + v.toFixed(2) + ' s 超出上限 ' + th.upper.toFixed(1) + ' s');
      } else if (v < th.lower) {
        list.push(NAMES[k] + ' ' + v.toFixed(2) + ' s 低于下限 ' + th.lower.toFixed(1) + ' s');
      }
    });

    var heatWarn = f.heatInput > C.heat.warn;
    if (heatWarn) {
      list.push('热输入 ' + f.heatInput.toFixed(1) + ' kJ/cm 超过告警线 ' + C.heat.warn + ' kJ/cm');
    }
    if (Math.abs(f.track.dx) > C.track.tolerance) {
      list.push('横向轨迹偏差 ' + signed(f.track.dx) + ' mm 超过容差 ±' +
        C.track.tolerance.toFixed(1) + ' mm');
    }

    state.alarms = list;

    var bar = $('alarmBar');
    bar.textContent = '';
    if (list.length) {
      var tag = document.createElement('span');
      tag.className = 'tag';
      tag.textContent = '告警';
      bar.appendChild(tag);
      list.forEach(function (m) {
        var b = document.createElement('b');
        b.textContent = m;
        bar.appendChild(b);
      });
      bar.hidden = false;
    } else {
      bar.hidden = true;
    }

    $('heatState').textContent = heatWarn ? '超限' : '正常';
    heatCard.classList.toggle('warn', heatWarn);
    updateChip();
  }

  function updateChip() {
    var chip = $('chipState'), label = $('stateLabel');
    chip.className = 'chip';
    if (!state.running) {
      chip.classList.add('paused');
      label.textContent = '已暂停';
    } else if (state.sourceState !== 'open') {
      chip.classList.add('offline');
      label.textContent = state.sourceState === 'connecting' ? '连接中…' : '数据源离线';
    } else if (state.alarms.length) {
      chip.classList.add('alarm');
      label.textContent = '告警 ' + state.alarms.length + ' 项';
    } else {
      label.textContent = '运行正常';
    }
    $('btnPause').textContent = state.running ? '暂停' : '继续';
    $('btnPause').classList.toggle('active', !state.running);
  }

  /* ---------- 阈值设置 ---------- */

  function setHint(id, text, isError) {
    var el = $(id);
    el.textContent = text;
    el.className = isError ? 'hint error' : 'hint';
  }

  function fillThresholdInputs(th) {
    Object.keys(TH_FIELDS).forEach(function (k) {
      $(TH_FIELDS[k][0]).value = th[k].lower;
      $(TH_FIELDS[k][1]).value = th[k].upper;
    });
  }

  function openThresholdDlg() {
    fillThresholdInputs(state.thresholds);
    setHint('thHint', '合格区间为下限 ≤ T8/5 ≤ 上限，量程 ' + C.t85.min + ' ~ ' + C.t85.max + ' s。', false);
    showDialog($('dlgThreshold'));
  }

  function saveThresholds(ev) {
    ev.preventDefault();
    var next = {};
    var bad = '';

    Object.keys(TH_FIELDS).forEach(function (k) {
      var lo = U.num($(TH_FIELDS[k][0]).value);
      var hi = U.num($(TH_FIELDS[k][1]).value);
      if (lo === null || hi === null || lo < C.t85.min || hi > C.t85.max || lo >= hi) {
        if (!bad) { bad = NAMES[k]; }
      } else {
        next[k] = { lower: lo, upper: hi };
      }
    });

    if (bad) {
      setHint('thHint', bad + ' 的阈值无效：需满足 ' + C.t85.min + ' ≤ 下限 < 上限 ≤ ' + C.t85.max + '。', true);
      return;
    }

    state.thresholds = next;
    U.saveThresholds(next);
    Object.keys(next).forEach(function (k) {
      views.gauges[k].setLimits(next[k].lower, next[k].upper);
    });
    $('dlgThreshold').close();
    if (state.frame) { updateAlarms(state.frame); }
  }

  /* ---------- 数据源设置 ---------- */

  function showDialog(dlg) {
    if (typeof dlg.showModal === 'function') {
      dlg.showModal();
    } else {
      window.alert('当前浏览器不支持对话框，请使用新版 Chrome / Edge 打开。');
    }
  }

  function openSourceDlg() {
    var radios = document.getElementsByName('src');
    for (var i = 0; i < radios.length; i++) {
      radios[i].checked = radios[i].value === state.kind;
    }
    $('wsUrl').value = state.wsUrl;
    showDialog($('dlgSource'));
  }

  function applySource(ev) {
    ev.preventDefault();
    var radios = document.getElementsByName('src');
    var kind = 'mock';
    for (var i = 0; i < radios.length; i++) {
      if (radios[i].checked) { kind = radios[i].value; }
    }
    var url = $('wsUrl').value.trim();

    if (kind === 'ws' && !/^wss?:\/\/\S+$/i.test(url)) {
      $('wsUrl').focus();
      window.alert('请填写 WebSocket 地址，格式如 ws://192.168.1.10:9000/weld');
      return;
    }

    state.wsUrl = url;
    try { window.localStorage.setItem(WS_KEY, url); } catch (e) { /* 忽略 */ }
    $('dlgSource').close();
    setSource(kind, url);
  }

  /* ---------- CSV 导出 ---------- */

  function exportCsv() {
    if (!state.history.length) {
      window.alert('暂无历史数据可导出。');
      return;
    }

    var head = [
      '时间', '电流/A', '电压/V', '焊速1/(mm/s)', '焊速2/(mm/s)', '送丝速度/(mm/s)',
      '热输入/(kJ/cm)', '监测T8/5/s', '仿真HAZ T8/5/s', '仿真WM T8/5/s',
      '熔宽/mm', '熔深/mm', 'HAZ宽度/mm', '横向偏差/mm', '纵向偏差/mm',
      '屈服强度/MPa', '抗拉强度/MPa', '冲击韧性/J', '延伸率/%', '硬度HV10'
    ];

    var rows = state.history.map(function (f) {
      return [
        U.fmtDateTime(new Date(f.ts)),
        f.current.toFixed(1), f.voltage.toFixed(2),
        f.speed1.toFixed(2), f.speed2.toFixed(2), f.wireSpeed.toFixed(2),
        f.heatInput.toFixed(2),
        f.t85.monitor.toFixed(3), f.t85.haz.toFixed(3), f.t85.wm.toFixed(3),
        f.pool.width.toFixed(2), f.pool.depth.toFixed(2), f.pool.hazWidth.toFixed(2),
        f.track.dx.toFixed(3), f.track.dy.toFixed(3),
        f.props.rel.toFixed(1), f.props.rm.toFixed(1), f.props.akv.toFixed(1),
        f.props.a.toFixed(1), f.props.hv.toFixed(0)
      ].join(',');
    });

    var csv = '\uFEFF' + head.join(',') + '\r\n' + rows.join('\r\n');
    var blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    var d = new Date();
    var stamp = U.fmtDate(d).replace(/-/g, '') + '_' +
      U.pad2(d.getHours()) + U.pad2(d.getMinutes()) + U.pad2(d.getSeconds());

    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = '焊接监测数据_' + stamp + '.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
  }

  /* ---------- 渲染循环 ---------- */

  function loop(ts) {
    var dt = state.lastTs ? Math.min((ts - state.lastTs) / 1000, 0.1) : 0.016;
    state.lastTs = ts;

    var f = state.frame;
    if (f) {
      var adt = state.running ? dt : 0;
      views.camera.render(f, adt);
      views.section.render(f, adt);
      views.track.render();
      views.radar.render();
      views.gauges.monitor.tick();
      views.gauges.haz.tick();
      views.gauges.wm.tick();
    }
    requestAnimationFrame(loop);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})(window.WMS);
