/* 轨迹监控：焊枪相对焊缝中心的横向 / 纵向偏差随时间变化曲线 */
window.WMS = window.WMS || {};

(function (WMS) {
  'use strict';

  var C = WMS.CONFIG, U = WMS.util;
  var FONT = '"Microsoft YaHei", "PingFang SC", "Segoe UI", sans-serif';

  function TrackChart(canvas) {
    this.canvas = canvas;
    this.buf = [];
  }

  TrackChart.prototype.push = function (frame) {
    this.buf.push({ t: frame.ts, dx: frame.track.dx, dy: frame.track.dy });
    if (this.buf.length > 900) { this.buf.shift(); }
  };

  TrackChart.prototype.render = function () {
    var c = U.fitCanvas(this.canvas);
    if (!c) { return; }
    var ctx = c.ctx, W = c.w, H = c.h;
    var pad = { l: 46, r: 14, t: 26, b: 24 };
    var pw = W - pad.l - pad.r, ph = H - pad.t - pad.b;
    if (pw <= 20 || ph <= 20) { return; }

    var span = C.track.span, tol = C.track.tolerance, winSec = C.track.windowSec;
    var win = winSec * 1000;
    var buf = this.buf;
    var now = buf.length ? buf[buf.length - 1].t : Date.now();
    var t0 = now - win;
    var i;

    function X(t) { return pad.l + (t - t0) / win * pw; }
    function Y(v) { return pad.t + (1 - (U.clamp(v, -span, span) + span) / (2 * span)) * ph; }

    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(6,12,20,0.55)';
    ctx.fillRect(pad.l, pad.t, pw, ph);

    /* 容差带 */
    ctx.fillStyle = 'rgba(46,213,115,0.09)';
    ctx.fillRect(pad.l, Y(tol), pw, Y(-tol) - Y(tol));

    /* 水平网格与刻度 */
    ctx.font = '11px ' + FONT;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    [-span, -tol, 0, tol, span].forEach(function (v) {
      ctx.strokeStyle = v === 0 ? 'rgba(162,182,203,0.55)' : 'rgba(43,71,101,0.85)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(pad.l, Y(v));
      ctx.lineTo(pad.l + pw, Y(v));
      ctx.stroke();
      ctx.fillStyle = '#6c8299';
      ctx.fillText((v > 0 ? '+' : '') + v.toFixed(1), pad.l - 6, Y(v));
    });

    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = 'rgba(46,213,115,0.6)';
    [tol, -tol].forEach(function (v) {
      ctx.beginPath();
      ctx.moveTo(pad.l, Y(v));
      ctx.lineTo(pad.l + pw, Y(v));
      ctx.stroke();
    });
    ctx.setLineDash([]);

    /* 垂直时间网格 */
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    for (var s = 0; s <= winSec; s += 10) {
      var x = pad.l + s / winSec * pw;
      ctx.strokeStyle = 'rgba(43,71,101,0.55)';
      ctx.beginPath();
      ctx.moveTo(x, pad.t);
      ctx.lineTo(x, pad.t + ph);
      ctx.stroke();
      ctx.fillStyle = '#6c8299';
      ctx.fillText(s === winSec ? '当前' : '-' + (winSec - s) + ' s', x, pad.t + ph + 6);
    }

    /* 曲线 */
    function line(key, color, width, dash) {
      if (buf.length < 2) { return; }
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.setLineDash(dash || []);
      ctx.beginPath();
      for (var j = 0; j < buf.length; j++) {
        var p = buf[j];
        if (j === 0) { ctx.moveTo(X(p.t), Y(p[key])); }
        else { ctx.lineTo(X(p.t), Y(p[key])); }
      }
      ctx.stroke();
      ctx.setLineDash([]);
    }

    ctx.save();
    ctx.beginPath();
    ctx.rect(pad.l, pad.t, pw, ph);
    ctx.clip();
    line('dy', 'rgba(255,176,32,0.8)', 1.2, [3, 3]);
    line('dx', '#33d6ff', 1.8);
    ctx.restore();

    /* 超差标记 */
    for (i = 0; i < buf.length; i++) {
      if (Math.abs(buf[i].dx) > tol) {
        ctx.fillStyle = '#ff4d4f';
        ctx.beginPath();
        ctx.arc(X(buf[i].t), Y(buf[i].dx), 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    /* 当前值 */
    if (buf.length) {
      var last = buf[buf.length - 1];
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(X(last.t), Y(last.dx), 3, 0, Math.PI * 2);
      ctx.fill();
    }

    /* 标题与图例 */
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#6c8299';
    ctx.fillText('偏差 /mm', 4, 11);

    var lx = pad.l + 8, ly = pad.t + 12;
    ctx.strokeStyle = '#33d6ff';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(lx, ly); ctx.lineTo(lx + 16, ly); ctx.stroke();
    ctx.fillStyle = '#a2b6cb';
    ctx.fillText('横向 dx', lx + 20, ly);

    lx += 78;
    ctx.strokeStyle = 'rgba(255,176,32,0.9)';
    ctx.lineWidth = 1.2;
    ctx.setLineDash([3, 3]);
    ctx.beginPath(); ctx.moveTo(lx, ly); ctx.lineTo(lx + 16, ly); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillText('纵向 dy', lx + 20, ly);

    lx += 78;
    ctx.fillStyle = 'rgba(46,213,115,0.5)';
    ctx.fillRect(lx, ly - 4, 12, 8);
    ctx.fillStyle = '#a2b6cb';
    ctx.fillText('容差 ±' + tol.toFixed(1) + ' mm', lx + 16, ly);
  };

  WMS.TrackChart = TrackChart;
})(window.WMS);
