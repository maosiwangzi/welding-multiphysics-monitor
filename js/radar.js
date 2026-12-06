/*
 * 热影响区性能预测：五边形雷达图（屈服强度 / 抗拉强度 / 延伸率 / 硬度HV10 / 冲击韧性）
 * 五边形中心叠加「热影响区微观组织占比实时预测」列表。
 */
window.WMS = window.WMS || {};

(function (WMS) {
  'use strict';

  var C = WMS.CONFIG, U = WMS.util;
  var FONT = '"Microsoft YaHei", "PingFang SC", "Segoe UI", sans-serif';
  var MONO = 'Consolas, "Cascadia Mono", "Courier New", monospace';

  /* 顺时针，自顶点起，与设计简图一致 */
  var AXES = [
    { key: 'rel', name: '屈服强度', unit: 'MPa', digits: 0 },
    { key: 'rm', name: '抗拉强度', unit: 'MPa', digits: 0 },
    { key: 'a', name: '延伸率', unit: '%', digits: 1 },
    { key: 'hv', name: '硬度HV10', unit: '', digits: 0 },
    { key: 'akv', name: '冲击韧性', unit: 'J', digits: 0 }
  ];

  /* 微观组织相（顺序与设计简图一致） */
  var PHASES = [
    { key: 'F', name: '铁素体', color: '#6ec6ff' },
    { key: 'P', name: '珠光体', color: '#d9b38c' },
    { key: 'B', name: '贝氏体', color: '#b79cff' },
    { key: 'M', name: '马氏体', color: '#ff6b6b' },
    { key: 'MA', name: 'M-A组元', color: '#ffd166' }
  ];

  function RadarChart(canvas) {
    this.canvas = canvas;
    this.cur = [0, 0, 0, 0, 0];
    this.tgt = [0, 0, 0, 0, 0];
    this.raw = null;
    this.microCur = null;
    this.microTgt = null;
  }

  RadarChart.prototype.update = function (props, micro) {
    this.raw = props;
    for (var i = 0; i < AXES.length; i++) {
      var r = C.props[AXES[i].key];
      this.tgt[i] = U.clamp((props[AXES[i].key] - r.min) / (r.max - r.min), 0, 1) * 100;
      if (!this.cur[i]) { this.cur[i] = this.tgt[i]; }
    }

    if (micro) {
      this.microTgt = micro;
      if (!this.microCur) {
        this.microCur = {};
        for (var j = 0; j < PHASES.length; j++) {
          this.microCur[PHASES[j].key] = micro[PHASES[j].key];
        }
      }
    }
  };

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.arcTo(x + w, y, x + w, y + r, r);
    ctx.lineTo(x + w, y + h - r);
    ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
    ctx.lineTo(x + r, y + h);
    ctx.arcTo(x, y + h, x, y + h - r, r);
    ctx.lineTo(x, y + r);
    ctx.arcTo(x, y, x + r, y, r);
    ctx.closePath();
  }

  function tracePoly(ctx, poly) {
    ctx.beginPath();
    for (var i = 0; i < poly.length; i++) {
      if (i === 0) { ctx.moveTo(poly[i][0], poly[i][1]); }
      else { ctx.lineTo(poly[i][0], poly[i][1]); }
    }
    ctx.closePath();
  }

  function drawVertices(ctx, poly) {
    for (var i = 0; i < poly.length; i++) {
      ctx.fillStyle = '#fff';
      ctx.strokeStyle = '#33d6ff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(poly[i][0], poly[i][1], 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }

  RadarChart.prototype.render = function () {
    var c = U.fitCanvas(this.canvas);
    if (!c) { return; }
    var ctx = c.ctx, W = c.w, H = c.h;
    var i, k, p;

    for (i = 0; i < AXES.length; i++) {
      this.cur[i] += (this.tgt[i] - this.cur[i]) * 0.16;
    }
    if (this.microCur && this.microTgt) {
      for (i = 0; i < PHASES.length; i++) {
        var key = PHASES[i].key;
        this.microCur[key] += (this.microTgt[key] - this.microCur[key]) * 0.16;
      }
    }

    var cx = W / 2, cy = H / 2 + 2;
    var R = Math.max(24, Math.min(W / 2 - 92, H / 2 - 46));
    if (R < 24) { return; }

    function pt(idx, r) {
      var a = -Math.PI / 2 + idx * 2 * Math.PI / AXES.length;
      return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
    }

    ctx.clearRect(0, 0, W, H);

    /* 网格 */
    for (k = 1; k <= 5; k++) {
      var rr = R * k / 5;
      ctx.beginPath();
      for (i = 0; i < AXES.length; i++) {
        p = pt(i, rr);
        if (i === 0) { ctx.moveTo(p[0], p[1]); }
        else { ctx.lineTo(p[0], p[1]); }
      }
      ctx.closePath();
      ctx.fillStyle = k % 2 ? 'rgba(255,255,255,0.015)' : 'rgba(255,255,255,0.035)';
      ctx.fill();
      ctx.strokeStyle = k === 5 ? 'rgba(111,143,174,0.9)' : 'rgba(43,71,101,0.9)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    /* 刻度值 */
    ctx.font = '10px ' + MONO;
    ctx.fillStyle = '#5d738c';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    for (k = 1; k <= 5; k++) {
      p = pt(0, R * k / 5);
      ctx.fillText(String(k * 20), p[0] + 4, p[1] + 2);
    }

    /* 轴线 */
    ctx.strokeStyle = 'rgba(111,143,174,0.55)';
    for (i = 0; i < AXES.length; i++) {
      p = pt(i, R);
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(p[0], p[1]);
      ctx.stroke();
    }

    /* 预测值多边形（中心较透明，便于叠加组织列表） */
    var poly = [];
    for (i = 0; i < AXES.length; i++) {
      poly.push(pt(i, R * Math.max(this.cur[i], 3) / 100));
    }
    tracePoly(ctx, poly);
    var g = ctx.createRadialGradient(cx, cy, 0, cx, cy, R);
    g.addColorStop(0, 'rgba(51,214,255,0.16)');
    g.addColorStop(1, 'rgba(51,214,255,0.50)');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = '#33d6ff';
    ctx.lineWidth = 2;
    ctx.stroke();
    drawVertices(ctx, poly);

    /* ---------- 微观组织占比实时预测（位于五边形中心） ---------- */
    if (this.microCur && R >= 60) {
      var fs = U.clamp(R * 0.068, 11, 14);
      var lh = fs * 1.5;
      var headH = fs * 1.7;
      var heading = R >= 150 ? '热影响区微观组织占比实时预测' : '微观组织占比预测';

      ctx.font = '600 ' + fs + 'px ' + FONT;
      var bw = Math.max(112, ctx.measureText(heading).width + 22);
      var bh = headH + PHASES.length * lh + 12;
      var bx = cx - bw / 2, by = cy - bh / 2;

      /* 半透明底板 */
      ctx.fillStyle = 'rgba(6,12,20,0.74)';
      ctx.strokeStyle = 'rgba(43,71,101,0.9)';
      ctx.lineWidth = 1;
      roundRect(ctx, bx, by, bw, bh, 6);
      ctx.fill();
      ctx.stroke();

      /* 数据多边形轮廓以细线重绘于底板之上，文字始终在最上层 */
      tracePoly(ctx, poly);
      ctx.strokeStyle = 'rgba(51,214,255,0.5)';
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.textBaseline = 'middle';
      ctx.textAlign = 'center';
      ctx.font = '600 ' + fs + 'px ' + FONT;
      ctx.fillStyle = '#a2b6cb';
      ctx.fillText(heading, cx, by + 6 + (headH - 6) / 2);

      for (i = 0; i < PHASES.length; i++) {
        var ph = PHASES[i];
        var y = by + headH + 4 + lh * (i + 0.5);
        var v = this.microCur[ph.key];

        ctx.fillStyle = ph.color;
        ctx.fillRect(bx + 10, y - fs * 0.36, fs * 0.72, fs * 0.72);

        ctx.textAlign = 'left';
        ctx.font = '500 ' + fs + 'px ' + FONT;
        ctx.fillStyle = '#e7eff9';
        ctx.fillText(ph.name, bx + 16 + fs * 0.72, y);

        ctx.textAlign = 'right';
        ctx.font = '600 ' + fs + 'px ' + MONO;
        ctx.fillStyle = ph.color;
        ctx.fillText((v >= 1 ? v.toFixed(0) : v.toFixed(1)) + '%', bx + bw - 10, y);
      }
    }

    /* 标签：名称 + 预测值 */
    for (i = 0; i < AXES.length; i++) {
      var ax = AXES[i];
      var ang = -Math.PI / 2 + i * 2 * Math.PI / AXES.length;
      var cosA = Math.cos(ang);
      p = pt(i, R + 14);
      ctx.textAlign = Math.abs(cosA) < 0.25 ? 'center' : (cosA > 0 ? 'left' : 'right');
      ctx.textBaseline = 'middle';

      var nameY = p[1] - 8, valY = p[1] + 8;
      if (i === 0) { nameY = p[1] - 12; valY = p[1] + 4; }

      ctx.font = '600 13px ' + FONT;
      ctx.fillStyle = '#e7eff9';
      ctx.fillText(ax.name, p[0], nameY);

      var val = this.raw ? this.raw[ax.key].toFixed(ax.digits) : '--';
      ctx.font = '600 13px ' + MONO;
      ctx.fillStyle = '#33d6ff';
      ctx.fillText(val + (ax.unit ? ' ' + ax.unit : ''), p[0], valY);
    }
  };

  WMS.RadarChart = RadarChart;
})(window.WMS);
