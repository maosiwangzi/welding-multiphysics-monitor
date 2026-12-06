/* 通用工具函数 */
window.WMS = window.WMS || {};

(function (WMS) {
  'use strict';

  var U = WMS.util = {};

  U.clamp = function (v, a, b) {
    return v < a ? a : (v > b ? b : v);
  };

  U.lerp = function (a, b, t) {
    return a + (b - a) * t;
  };

  U.pad2 = function (n) {
    return (n < 10 ? '0' : '') + n;
  };

  U.fmtDate = function (d) {
    return d.getFullYear() + '-' + U.pad2(d.getMonth() + 1) + '-' + U.pad2(d.getDate());
  };

  U.fmtTime = function (d) {
    return U.pad2(d.getHours()) + ':' + U.pad2(d.getMinutes()) + ':' + U.pad2(d.getSeconds());
  };

  U.fmtDateTime = function (d) {
    return U.fmtDate(d) + ' ' + U.fmtTime(d);
  };

  /* 标准正态分布随机数（Box-Muller） */
  U.randn = function () {
    var u = 0, v = 0;
    while (u === 0) { u = Math.random(); }
    while (v === 0) { v = Math.random(); }
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  };

  /* 数值解析：非有限值统一返回 null，便于模型补算 */
  U.num = function (v) {
    var n = typeof v === 'number' ? v : parseFloat(v);
    return isFinite(n) ? n : null;
  };

  /*
   * 按设备像素比适配画布，返回 { ctx, w, h }（w/h 为 CSS 像素）。
   * 画布尺寸为 0（不可见）时返回 null。
   */
  U.fitCanvas = function (canvas) {
    var w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) { return null; }
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var pw = Math.round(w * dpr), ph = Math.round(h * dpr);
    if (canvas.width !== pw || canvas.height !== ph) {
      canvas.width = pw;
      canvas.height = ph;
    }
    var ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { ctx: ctx, w: w, h: h };
  };

  /* ---------- 阈值持久化 ---------- */

  var STORE_KEY = 'wms.thresholds.v1';

  U.defaultThresholds = function () {
    var t = WMS.CONFIG.t85;
    return {
      monitor: { lower: t.monitor.lower, upper: t.monitor.upper },
      haz: { lower: t.haz.lower, upper: t.haz.upper },
      wm: { lower: t.wm.lower, upper: t.wm.upper }
    };
  };

  U.loadThresholds = function () {
    var def = U.defaultThresholds();
    try {
      var raw = window.localStorage.getItem(STORE_KEY);
      if (!raw) { return def; }
      var data = JSON.parse(raw);
      ['monitor', 'haz', 'wm'].forEach(function (k) {
        var src = data && data[k];
        if (!src) { return; }
        var lo = U.num(src.lower), hi = U.num(src.upper);
        if (lo !== null && hi !== null && lo < hi) {
          def[k] = { lower: lo, upper: hi };
        }
      });
    } catch (e) {
      /* 读取失败时使用默认值 */
    }
    return def;
  };

  U.saveThresholds = function (th) {
    try {
      window.localStorage.setItem(STORE_KEY, JSON.stringify(th));
    } catch (e) {
      /* 忽略写入失败（隐私模式等） */
    }
  };
})(window.WMS);
