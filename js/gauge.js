/*
 * T8/5 同心圆仪表（SVG）
 * 外圆为量程环，内圆显示名称与当前值；环上标出上下限，
 * 并以标签框 + 箭头指向对应的限位刻度。
 */
window.WMS = window.WMS || {};

(function (WMS) {
  'use strict';

  var NS = 'http://www.w3.org/2000/svg';
  var CX = 140, CY = 142, R_OUT = 100, R_VAL = 90, R_BAND = 76, R_IN = 54;

  function el(tag, attrs, parent) {
    var node = document.createElementNS(NS, tag);
    for (var k in attrs) {
      if (Object.prototype.hasOwnProperty.call(attrs, k)) {
        node.setAttribute(k, attrs[k]);
      }
    }
    if (parent) { parent.appendChild(node); }
    return node;
  }

  /* 数学坐标系：0° 指向右，逆时针为正 */
  function polar(r, deg) {
    var a = deg * Math.PI / 180;
    return { x: CX + r * Math.cos(a), y: CY - r * Math.sin(a) };
  }

  function arc(r, a0, a1) {
    var p0 = polar(r, a0), p1 = polar(r, a1);
    var large = Math.abs(a0 - a1) > 180 ? 1 : 0;
    var sweep = a1 < a0 ? 1 : 0;
    return 'M' + p0.x.toFixed(2) + ' ' + p0.y.toFixed(2) +
      ' A' + r + ' ' + r + ' 0 ' + large + ' ' + sweep + ' ' +
      p1.x.toFixed(2) + ' ' + p1.y.toFixed(2);
  }

  function setLine(node, p0, p1) {
    node.setAttribute('x1', p0.x.toFixed(2));
    node.setAttribute('y1', p0.y.toFixed(2));
    node.setAttribute('x2', p1.x.toFixed(2));
    node.setAttribute('y2', p1.y.toFixed(2));
  }

  /* 由标签框底部引出的箭头，尖端落在 (x2, y2) */
  function arrow(call, x1, y1, x2, y2) {
    var dx = x2 - x1, dy = y2 - y1;
    var len = Math.sqrt(dx * dx + dy * dy) || 1;
    var ux = dx / len, uy = dy / len;
    var hl = 9, hw = 4.5;
    var bx = x2 - ux * hl, by = y2 - uy * hl;
    setLine(call.line, { x: x1, y: y1 }, { x: bx, y: by });
    call.head.setAttribute('points', [
      x2.toFixed(2) + ',' + y2.toFixed(2),
      (bx - uy * hw).toFixed(2) + ',' + (by + ux * hw).toFixed(2),
      (bx + uy * hw).toFixed(2) + ',' + (by - ux * hw).toFixed(2)
    ].join(' '));
  }

  function Gauge(host, opt) {
    this.opt = opt;
    this.lower = opt.lower;
    this.upper = opt.upper;
    this.value = opt.value || 0;
    this.target = this.value;
    this.state = null;
    this.build(host);
    this.setLimits(opt.lower, opt.upper);
  }

  /* 数值 → 角度：量程映射到上半圆（左 0 → 右 max） */
  Gauge.prototype.angle = function (v) {
    var o = this.opt;
    var k = WMS.util.clamp((v - o.min) / (o.max - o.min), 0, 1);
    return 180 - k * 180;
  };

  Gauge.prototype.build = function (host) {
    var o = this.opt;
    var svg = el('svg', {
      viewBox: '0 0 280 252',
      preserveAspectRatio: 'xMidYMid meet',
      role: 'img',
      'aria-label': o.name + ' T8/5 冷却时间'
    });
    this.svg = svg;

    el('circle', { cx: CX, cy: CY, r: R_OUT, 'class': 'g-outer' }, svg);
    el('path', { d: arc(R_BAND, 180, 0), 'class': 'g-band' }, svg);
    this.win = el('path', { 'class': 'g-window' }, svg);

    var ticks = el('g', { 'class': 'g-ticks' }, svg);
    for (var v = o.min; v <= o.max + 1e-6; v += 1) {
      var major = (v % 3 === 0);
      var a = this.angle(v);
      setLine(
        el('line', { 'class': major ? 'g-tick major' : 'g-tick' }, ticks),
        polar(major ? 60 : 63, a),
        polar(67, a)
      );
    }

    this.valArc = el('path', { 'class': 'g-valarc' }, svg);
    this.markLow = el('line', { 'class': 'g-mark' }, svg);
    this.markHigh = el('line', { 'class': 'g-mark' }, svg);
    this.callLow = this.callout(svg, 'low');
    this.callHigh = this.callout(svg, 'high');

    el('circle', { cx: CX, cy: CY, r: R_IN, 'class': 'g-inner' }, svg);
    el('text', { x: CX, y: CY - 22, 'class': 'g-name' }, svg).textContent = o.name;
    el('text', { x: CX, y: CY - 5, 'class': 'g-sub' }, svg).textContent = 'T8/5';
    this.valText = el('text', { x: CX, y: CY + 24, 'class': 'g-val' }, svg);
    el('text', { x: CX, y: CY + 40, 'class': 'g-unit' }, svg).textContent = 's';

    this.dot = el('circle', { r: 5, 'class': 'g-dot' }, svg);
    host.appendChild(svg);
  };

  Gauge.prototype.callout = function (svg, kind) {
    var g = el('g', { 'class': 'g-call g-call-' + kind }, svg);
    var x = kind === 'high' ? 178 : 8;
    el('rect', { x: x, y: 2, width: 94, height: 24, rx: 4, 'class': 'g-box' }, g);
    var text = el('text', { x: x + 47, y: 18.5, 'class': 'g-box-text' }, g);
    var line = el('line', { 'class': 'g-arrow' }, g);
    var head = el('polygon', { 'class': 'g-arrow-head' }, g);
    return { text: text, line: line, head: head, x: x + 47, y: 26 };
  };

  Gauge.prototype.setLimits = function (lower, upper) {
    this.lower = lower;
    this.upper = upper;
    var aL = this.angle(lower), aH = this.angle(upper);

    this.win.setAttribute('d', arc(R_BAND, aL, aH));
    setLine(this.markLow, polar(67, aL), polar(85, aL));
    setLine(this.markHigh, polar(67, aH), polar(85, aH));

    var pL = polar(R_OUT - 2, aL), pH = polar(R_OUT - 2, aH);
    arrow(this.callLow, this.callLow.x, this.callLow.y, pL.x, pL.y);
    arrow(this.callHigh, this.callHigh.x, this.callHigh.y, pH.x, pH.y);
    this.callLow.text.textContent = 'T8/5下限 ' + lower.toFixed(1) + 's';
    this.callHigh.text.textContent = 'T8/5上限 ' + upper.toFixed(1) + 's';

    this.draw();
  };

  Gauge.prototype.draw = function () {
    var v = this.value;
    var a = this.angle(v);
    this.valArc.setAttribute('d', arc(R_VAL, 180, a));
    var p = polar(R_VAL, a);
    this.dot.setAttribute('cx', p.x.toFixed(2));
    this.dot.setAttribute('cy', p.y.toFixed(2));
    this.valText.textContent = v.toFixed(2);

    var st = v > this.upper ? 'high' : (v < this.lower ? 'low' : 'ok');
    if (st !== this.state) {
      this.state = st;
      this.svg.setAttribute('class', 'gauge-svg g-' + st);
    }
  };

  Gauge.prototype.update = function (target) {
    this.target = target;
  };

  /* 数值平滑过渡 */
  Gauge.prototype.tick = function () {
    var d = this.target - this.value;
    if (Math.abs(d) < 0.002) {
      if (this.value !== this.target) {
        this.value = this.target;
        this.draw();
      }
      return;
    }
    this.value += d * 0.18;
    this.draw();
  };

  WMS.Gauge = Gauge;
})(window.WMS);
