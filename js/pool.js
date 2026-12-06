/*
 * 熔池监控：
 *   PoolCamera  熔池相机画面（俯视，程序化绘制，模拟同轴/旁轴熔池相机）
 *   SectionView 实时仿真画面（横剖面：母材 / HAZ / 熔池(WM) / 等温线 / 尺寸标注）
 */
window.WMS = window.WMS || {};

(function (WMS) {
  'use strict';

  var U = WMS.util;
  var FONT = '"Microsoft YaHei", "PingFang SC", "Segoe UI", sans-serif';
  var TAU = Math.PI * 2;

  function makeNoise() {
    var c = document.createElement('canvas');
    c.width = 160;
    c.height = 160;
    var x = c.getContext('2d');
    var img = x.createImageData(160, 160);
    var d = img.data;
    for (var i = 0; i < d.length; i += 4) {
      var n = 90 + Math.random() * 70;
      d[i] = n * 0.75;
      d[i + 1] = n * 0.85;
      d[i + 2] = n;
      d[i + 3] = 255;
    }
    x.putImageData(img, 0, 0);
    return c;
  }

  function dimLine(ctx, x1, y1, x2, y2) {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    var vertical = Math.abs(x2 - x1) < 0.5;
    var t = 4;
    ctx.beginPath();
    if (vertical) {
      ctx.moveTo(x1 - t, y1); ctx.lineTo(x1 + t, y1);
      ctx.moveTo(x2 - t, y2); ctx.lineTo(x2 + t, y2);
    } else {
      ctx.moveTo(x1, y1 - t); ctx.lineTo(x1, y1 + t);
      ctx.moveTo(x2, y2 - t); ctx.lineTo(x2, y2 + t);
    }
    ctx.stroke();
  }

  /* ================= 熔池相机画面 ================= */

  function PoolCamera(canvas) {
    this.canvas = canvas;
    this.noise = makeNoise();
    this.sparks = [];
    this.t = 0;
    this.s = { w: 9.6, l: 13.9 };
  }

  PoolCamera.prototype.render = function (frame, dt) {
    var c = U.fitCanvas(this.canvas);
    if (!c) { return; }
    var ctx = c.ctx, W = c.w, H = c.h, s = this.s;
    this.t += dt;

    s.w += (frame.pool.width - s.w) * 0.12;
    s.l += (frame.pool.width * 1.45 - s.l) * 0.12;

    var mm = Math.min(W / 22, H / 30);
    var cx = W / 2, cy = H * 0.44;
    var a = s.w * mm / 2, b = s.l * mm / 2;
    var fl = 1 + 0.03 * Math.sin(this.t * 11) + 0.02 * Math.sin(this.t * 23.7);
    var i;

    /* 背景：工件表面 */
    ctx.fillStyle = '#05080c';
    ctx.fillRect(0, 0, W, H);
    ctx.globalAlpha = 0.16;
    ctx.drawImage(this.noise, 0, 0, W, H);
    ctx.globalAlpha = 1;

    /* 已凝固焊缝（焊枪前进方向为画面上方） */
    var beadW = a * 0.96;
    var bg = ctx.createLinearGradient(0, cy, 0, H);
    bg.addColorStop(0, 'rgba(255,120,40,0.55)');
    bg.addColorStop(0.25, 'rgba(140,60,40,0.5)');
    bg.addColorStop(1, 'rgba(70,80,95,0.55)');
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.moveTo(cx - beadW, cy);
    ctx.lineTo(cx + beadW, cy);
    ctx.lineTo(cx + beadW, H);
    ctx.lineTo(cx - beadW, H);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = 'rgba(20,26,34,0.55)';
    ctx.lineWidth = 1;
    for (var y = cy + b * 0.9; y < H; y += mm * 1.1) {
      ctx.beginPath();
      ctx.moveTo(cx - beadW, y);
      ctx.quadraticCurveTo(cx, y + mm * 0.9, cx + beadW, y);
      ctx.stroke();
    }

    /* 熔池热辐射辉光 */
    ctx.globalCompositeOperation = 'lighter';
    var glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, b * 2.2);
    glow.addColorStop(0, 'rgba(255,170,60,0.35)');
    glow.addColorStop(1, 'rgba(255,80,0,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(cx, cy, b * 2.2, 0, TAU);
    ctx.fill();
    ctx.globalCompositeOperation = 'source-over';

    /* 熔池 */
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(a / b, 1);
    ctx.translate(-cx, -cy);
    var pg = ctx.createRadialGradient(cx, cy, 0, cx, cy, b * fl);
    pg.addColorStop(0, '#ffffff');
    pg.addColorStop(0.22, '#fff3b0');
    pg.addColorStop(0.5, '#ffb03a');
    pg.addColorStop(0.78, '#e2500f');
    pg.addColorStop(1, 'rgba(120,24,0,0.15)');
    ctx.fillStyle = pg;
    ctx.beginPath();
    ctx.arc(cx, cy, b * fl, 0, TAU);
    ctx.fill();
    ctx.restore();

    /* 电弧与焊丝 */
    var tipY = cy - b * 0.35;
    ctx.globalCompositeOperation = 'lighter';
    var ag = ctx.createRadialGradient(cx, tipY, 0, cx, tipY, mm * 3.2 * fl);
    ag.addColorStop(0, 'rgba(255,255,255,0.95)');
    ag.addColorStop(0.3, 'rgba(170,215,255,0.55)');
    ag.addColorStop(1, 'rgba(80,140,255,0)');
    ctx.fillStyle = ag;
    ctx.beginPath();
    ctx.arc(cx, tipY, mm * 3.2 * fl, 0, TAU);
    ctx.fill();

    /* 飞溅粒子 */
    if (this.sparks.length < 26 && Math.random() < 0.5) {
      var ang = Math.random() * TAU, sp = mm * (2 + Math.random() * 5);
      this.sparks.push({
        x: cx + Math.cos(ang) * a * 0.6,
        y: cy + Math.sin(ang) * b * 0.6,
        vx: Math.cos(ang) * sp,
        vy: Math.sin(ang) * sp - mm * 1.5,
        life: 0.5 + Math.random() * 0.6,
        age: 0
      });
    }
    for (i = this.sparks.length - 1; i >= 0; i--) {
      var p = this.sparks[i];
      p.age += dt;
      if (p.age > p.life) { this.sparks.splice(i, 1); continue; }
      p.vy += mm * 6 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      var k = 1 - p.age / p.life;
      ctx.fillStyle = 'rgba(255,' + Math.round(180 * k + 60) + ',80,' + k.toFixed(2) + ')';
      ctx.beginPath();
      ctx.arc(p.x, p.y, 0.8 + k * 1.4, 0, TAU);
      ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';

    var wg = ctx.createLinearGradient(0, 0, 0, tipY);
    wg.addColorStop(0, '#5a6675');
    wg.addColorStop(1, '#ffe9b8');
    ctx.fillStyle = wg;
    ctx.fillRect(cx - mm * 0.6, 0, mm * 1.2, tipY);

    /* 暗角 */
    var vg = ctx.createRadialGradient(cx, cy, Math.min(W, H) * 0.3, cx, cy, Math.max(W, H) * 0.75);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(0,0,0,0.75)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, W, H);

    /* 测量标注 */
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(51,214,255,0.9)';
    ctx.fillStyle = '#9be8ff';
    ctx.font = '12px ' + FONT;
    ctx.textBaseline = 'middle';

    var yW = cy + b + 12;
    if (yW + 26 < H - 22) {
      dimLine(ctx, cx - a, yW, cx + a, yW);
      ctx.textAlign = 'center';
      ctx.fillText('熔宽 W = ' + s.w.toFixed(1) + ' mm', cx, yW + 12);
    }

    var xL = cx + a + 14;
    if (xL + 76 < W) {
      dimLine(ctx, xL, cy - b, xL, cy + b);
      ctx.textAlign = 'left';
      ctx.fillText('L = ' + s.l.toFixed(1) + ' mm', xL + 8, cy);
    }

    /* HUD */
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = (Math.floor(this.t * 2) % 2 === 0) ? '#ff4d4f' : 'rgba(255,77,79,0.25)';
    ctx.beginPath();
    ctx.arc(14, 15, 4, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#e7eff9';
    ctx.fillText('REC  500 fps', 24, 8);

    ctx.strokeStyle = 'rgba(231,239,249,0.85)';
    ctx.fillStyle = '#a2b6cb';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'bottom';
    var sb = 5 * mm, sx = W - 12, sy = 22;
    ctx.beginPath();
    ctx.moveTo(sx, sy - 4);
    ctx.lineTo(sx, sy);
    ctx.lineTo(sx - sb, sy);
    ctx.lineTo(sx - sb, sy - 4);
    ctx.stroke();
    ctx.fillText('5 mm', sx, sy - 6);
  };

  /* ================= 横剖面仿真画面 ================= */

  function SectionView(canvas) {
    this.canvas = canvas;
    this.s = { w: 9.6, d: 4.3, haz: 2.9 };
    this.t = 0;
  }

  SectionView.prototype.render = function (frame, dt) {
    var c = U.fitCanvas(this.canvas);
    if (!c) { return; }
    var ctx = c.ctx, W = c.w, H = c.h, s = this.s;
    this.t += dt;

    s.w += (frame.pool.width - s.w) * 0.12;
    s.d += (frame.pool.depth - s.d) * 0.12;
    s.haz += (frame.pool.hazWidth - s.haz) * 0.12;

    ctx.clearRect(0, 0, W, H);
    var bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#04070b');
    bg.addColorStop(1, '#080d14');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    var mm = Math.min(W / 38, H / 24);
    var cx = W / 2, sy = Math.round(H * 0.42);
    var hw = s.w / 2, cap = s.w * 0.11;
    var i;

    /* 母材 */
    var mg = ctx.createLinearGradient(0, sy, 0, H);
    mg.addColorStop(0, '#34414f');
    mg.addColorStop(1, '#1a232e');
    ctx.fillStyle = mg;
    ctx.fillRect(0, sy, W, H - sy);

    ctx.strokeStyle = 'rgba(255,255,255,0.04)';
    ctx.lineWidth = 1;
    for (i = 0; i < 70; i++) {
      var gx = (i * 97) % W;
      var gy = sy + 6 + ((i * 53) % Math.max(10, H - sy - 30));
      ctx.beginPath();
      ctx.arc(gx, gy, 3 + (i % 4), 0, TAU);
      ctx.stroke();
    }

    /* 工件上表面 */
    ctx.strokeStyle = '#8fa6bf';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(0, sy);
    ctx.lineTo(W, sy);
    ctx.stroke();

    function depthAt(x, halfW, depth) {
      var u = x / halfW;
      if (u >= 1 || u <= -1) { return 0; }
      return depth * Math.pow(1 - u * u, 0.72);
    }

    /* 闭合轮廓：上表面（含余高）+ 熔深曲线 */
    function trace(halfW, depth, capH) {
      var N = 56, x, y, uc;
      ctx.beginPath();
      for (var j = 0; j <= N; j++) {
        x = -halfW + 2 * halfW * j / N;
        uc = x / (halfW * 0.94);
        y = -capH * (uc > -1 && uc < 1 ? Math.pow(1 - uc * uc, 0.6) : 0);
        if (j === 0) { ctx.moveTo(cx + x * mm, sy + y * mm); }
        else { ctx.lineTo(cx + x * mm, sy + y * mm); }
      }
      for (var k = N; k >= 0; k--) {
        x = -halfW + 2 * halfW * k / N;
        y = depthAt(x, halfW, depth);
        ctx.lineTo(cx + x * mm, sy + y * mm);
      }
      ctx.closePath();
    }

    /* HAZ（500℃ 等温线以内） */
    var hazW = hw + s.haz, hazD = s.d + s.haz;
    var hg = ctx.createRadialGradient(cx, sy, 0, cx, sy, hazW * mm * 1.35);
    hg.addColorStop(0, 'rgba(255,150,60,0.62)');
    hg.addColorStop(1, 'rgba(255,90,30,0.20)');
    trace(hazW, hazD, cap * 0.25);
    ctx.fillStyle = hg;
    ctx.fill();
    ctx.setLineDash([5, 4]);
    ctx.strokeStyle = 'rgba(255,150,80,0.95)';
    ctx.lineWidth = 1;
    ctx.stroke();

    /* 800℃ 等温线 */
    trace(hw + s.haz * 0.5, s.d + s.haz * 0.5, cap * 0.5);
    ctx.strokeStyle = '#ffd166';
    ctx.stroke();
    ctx.setLineDash([]);

    /* 熔池（液态 WM） */
    var fl = 1 + 0.025 * Math.sin(this.t * 9);
    var pg = ctx.createRadialGradient(cx, sy, 0, cx, sy, Math.max(hw, s.d) * mm * 1.15);
    pg.addColorStop(0, '#ffffff');
    pg.addColorStop(0.3, '#fff1a8');
    pg.addColorStop(0.65, '#ff9f2e');
    pg.addColorStop(1, '#d8420c');
    ctx.save();
    ctx.shadowColor = 'rgba(255,150,40,0.8)';
    ctx.shadowBlur = 18 * fl;
    trace(hw, s.d, cap);
    ctx.fillStyle = pg;
    ctx.fill();
    ctx.restore();
    ctx.strokeStyle = '#ffe7b0';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    /* 焊丝与电弧 */
    var wireW = 1.2 * mm, tip = sy - 2.4 * mm;
    var wg = ctx.createLinearGradient(0, 0, 0, tip);
    wg.addColorStop(0, '#566373');
    wg.addColorStop(1, '#ffe2a8');
    ctx.fillStyle = wg;
    ctx.fillRect(cx - wireW / 2, 0, wireW, tip);

    ctx.globalCompositeOperation = 'lighter';
    var ag = ctx.createLinearGradient(0, tip, 0, sy + s.d * mm * 0.4);
    ag.addColorStop(0, 'rgba(190,225,255,0.85)');
    ag.addColorStop(1, 'rgba(255,170,60,0)');
    ctx.fillStyle = ag;
    ctx.beginPath();
    ctx.moveTo(cx - wireW / 2, tip);
    ctx.lineTo(cx + wireW / 2, tip);
    ctx.lineTo(cx + hw * mm * 0.7, sy + s.d * mm * 0.4);
    ctx.lineTo(cx - hw * mm * 0.7, sy + s.d * mm * 0.4);
    ctx.closePath();
    ctx.fill();
    ctx.globalCompositeOperation = 'source-over';

    /* ---------- 标注 ---------- */
    ctx.font = '12px ' + FONT;
    ctx.lineWidth = 1;

    function leader(x1, y1, x2, y2) {
      ctx.strokeStyle = 'rgba(162,182,203,0.7)';
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
      ctx.fillStyle = 'rgba(162,182,203,0.9)';
      ctx.beginPath();
      ctx.arc(x2, y2, 2, 0, TAU);
      ctx.fill();
    }

    ctx.textBaseline = 'middle';
    ctx.textAlign = 'right';
    ctx.fillStyle = '#a2b6cb';
    ctx.fillText('焊丝', cx - wireW / 2 - 8, 16);

    /* 熔池 (WM)：右上方引线标注 */
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffe7b0';
    var lx = cx + hw * mm + 18, ly = sy - 24;
    ctx.fillText('熔池 (WM)', lx, ly);
    leader(lx - 4, ly + 2, cx + hw * mm * 0.45, sy + s.d * mm * 0.45);

    /* 等温线标注：800℃ 在右上、500℃ 在左上（均位于工件表面上方） */
    ctx.font = '11px ' + FONT;
    ctx.fillStyle = '#ffd166';
    ctx.fillText('800℃', cx + (hw + s.haz * 0.5) * mm + 2, sy - 8);
    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(255,150,80,0.95)';
    ctx.fillText('500℃', cx - hazW * mm - 2, sy - 8);
    ctx.font = '12px ' + FONT;

    /* HAZ：右侧引线标注 */
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffb07a';
    var hx = cx + hazW * mm + 14, hy = sy + 16;
    ctx.fillText('HAZ', hx, hy);
    leader(hx - 4, hy, cx + (hw + s.haz * 0.5) * mm, sy + s.d * mm * 0.22);

    ctx.fillStyle = '#8fa6bf';
    ctx.fillText('母材', 10, H - 40);

    /* 尺寸标注：熔宽在熔池下方，熔深在左侧 */
    ctx.strokeStyle = 'rgba(51,214,255,0.9)';
    ctx.fillStyle = '#9be8ff';
    var yDim = sy + hazD * mm + 16;
    if (yDim + 14 < H - 24) {
      dimLine(ctx, cx - hw * mm, yDim, cx + hw * mm, yDim);
      ctx.textAlign = 'center';
      ctx.fillText('熔宽 W = ' + s.w.toFixed(1) + ' mm', cx, yDim + 12);
    }

    var xDim = cx - hazW * mm - 12;
    if (xDim - 56 > 0) {
      dimLine(ctx, xDim, sy, xDim, sy + s.d * mm);
      ctx.textAlign = 'right';
      ctx.fillText('熔深 h', xDim - 8, sy + s.d * mm / 2 - 7);
      ctx.fillText(s.d.toFixed(1) + ' mm', xDim - 8, sy + s.d * mm / 2 + 8);
    }

    /* 比例尺 */
    ctx.strokeStyle = 'rgba(231,239,249,0.85)';
    ctx.fillStyle = '#a2b6cb';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'bottom';
    var sb = 5 * mm, sx = W - 12, sy2 = 22;
    ctx.beginPath();
    ctx.moveTo(sx, sy2 - 4);
    ctx.lineTo(sx, sy2);
    ctx.lineTo(sx - sb, sy2);
    ctx.lineTo(sx - sb, sy2 - 4);
    ctx.stroke();
    ctx.fillText('5 mm', sx, sy2 - 6);
  };

  WMS.PoolCamera = PoolCamera;
  WMS.SectionView = SectionView;
})(window.WMS);
