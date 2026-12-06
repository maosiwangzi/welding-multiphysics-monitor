/*
 * 数据源：
 *   MockSource      内置模拟数据源，按物理模型实时计算（演示用）
 *   WebSocketSource 对接真实采集/仿真程序的实时数据
 * 两者通过 start(onSample, onState) 输出统一格式的数据帧。
 */
window.WMS = window.WMS || {};

(function (WMS) {
  'use strict';

  var C = WMS.CONFIG, P = C.process, U = WMS.util, M = WMS.Model;

  /* ---------- 模拟数据源 ---------- */

  function MockSource() {
    this.timer = null;
    this.t = 0;
    this.dx = 0;
    this.dy = 0;
  }

  MockSource.prototype.name = '模拟数据源';

  MockSource.prototype.start = function (onSample, onState) {
    var self = this;
    this.stop();
    if (onState) { onState('open'); }
    var tick = function () {
      onSample(self.sample());
    };
    tick();
    this.timer = setInterval(tick, C.sampleIntervalMs);
  };

  MockSource.prototype.stop = function () {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  };

  MockSource.prototype.sample = function () {
    var t = (this.t += 1);

    /* 电参数：围绕设定值缓慢漂移并叠加测量噪声 */
    var frame = {
      ts: Date.now(),
      current: P.current + 3 * Math.sin(t * 0.11) + U.randn() * 0.8,
      voltage: P.voltage + 0.4 * Math.sin(t * 0.07 + 1) + U.randn() * 0.15,
      speed1: P.speed1 + U.randn() * 0.008,
      speed2: P.speed2,
      wireSpeed: P.wireSpeed + U.randn() * 0.015,
      t85: {},
      pool: {},
      track: {},
      props: {}
    };

    var E = M.heatInput(frame.voltage, frame.current, frame.speed1);
    var base = M.t85(E);
    /* 监测值含测量噪声，仿真值由模型直接给出 */
    frame.t85.monitor = base * P.monitorFactor * (1 + U.randn() * 0.012);

    /* 轨迹偏差：一阶自回归随机游走 */
    this.dx = U.clamp(this.dx * 0.82 + U.randn() * 0.085, -0.85, 0.85);
    this.dy = U.clamp(this.dy * 0.82 + U.randn() * 0.065, -0.85, 0.85);
    frame.track.dx = this.dx;
    frame.track.dy = this.dy;

    return M.complete(frame);
  };

  /* ---------- WebSocket 数据源 ---------- */

  function WebSocketSource(url) {
    this.url = url;
    this.ws = null;
    this.retry = null;
    this.stopped = true;
  }

  WebSocketSource.prototype.name = 'WebSocket 实时数据';

  WebSocketSource.prototype.start = function (onSample, onState) {
    this.onSample = onSample;
    this.onState = onState || function () {};
    this.stopped = false;
    this.connect();
  };

  WebSocketSource.prototype.connect = function () {
    var self = this;
    this.onState('connecting');
    try {
      this.ws = new WebSocket(this.url);
    } catch (e) {
      this.onState('error', e.message);
      this.scheduleRetry();
      return;
    }

    this.ws.onopen = function () {
      self.onState('open');
    };

    this.ws.onmessage = function (ev) {
      var data;
      try {
        data = JSON.parse(ev.data);
      } catch (e) {
        return; /* 丢弃非 JSON 帧 */
      }
      if (data && typeof data === 'object') {
        self.onSample(normalize(data));
      }
    };

    this.ws.onerror = function () {
      self.onState('error', '连接异常');
    };

    this.ws.onclose = function () {
      self.ws = null;
      if (!self.stopped) {
        self.onState('closed', '连接已断开，正在重连');
        self.scheduleRetry();
      }
    };
  };

  WebSocketSource.prototype.scheduleRetry = function () {
    var self = this;
    if (this.stopped || this.retry) { return; }
    this.retry = setTimeout(function () {
      self.retry = null;
      if (!self.stopped) { self.connect(); }
    }, C.ws.reconnectMs);
  };

  WebSocketSource.prototype.stop = function () {
    this.stopped = true;
    if (this.retry) {
      clearTimeout(this.retry);
      this.retry = null;
    }
    if (this.ws) {
      this.ws.onclose = null;
      this.ws.onerror = null;
      this.ws.onmessage = null;
      try { this.ws.close(); } catch (e) { /* 忽略关闭异常 */ }
      this.ws = null;
    }
  };

  /* 将外部 JSON 帧规整为内部数据帧格式；未提供的电参数取设定值 */
  function pick(v, fallback) {
    var n = U.num(v);
    return n !== null ? n : fallback;
  }

  function normalize(d) {
    var t85 = d.t85 || {}, pool = d.pool || {}, track = d.track || {},
      props = d.props || {}, micro = d.micro || {};
    var ts = U.num(d.ts);
    return M.complete({
      ts: ts !== null ? ts : Date.now(),
      current: pick(d.current, P.current),
      voltage: pick(d.voltage, P.voltage),
      speed1: pick(d.speed1, P.speed1),
      speed2: pick(d.speed2, P.speed2),
      wireSpeed: pick(d.wireSpeed, P.wireSpeed),
      heatInput: U.num(d.heatInput),
      t85: {
        monitor: U.num(t85.monitor),
        haz: U.num(t85.haz),
        wm: U.num(t85.wm)
      },
      pool: {
        width: U.num(pool.width),
        depth: U.num(pool.depth),
        hazWidth: U.num(pool.hazWidth)
      },
      track: {
        dx: U.num(track.dx),
        dy: U.num(track.dy)
      },
      props: {
        rel: U.num(props.rel),
        rm: U.num(props.rm),
        akv: U.num(props.akv),
        a: U.num(props.a),
        hv: U.num(props.hv)
      },
      micro: {
        F: U.num(micro.F),
        P: U.num(micro.P),
        B: U.num(micro.B),
        M: U.num(micro.M),
        MA: U.num(micro.MA)
      }
    });
  }

  WMS.MockSource = MockSource;
  WMS.WebSocketSource = WebSocketSource;
  WMS.normalizeFrame = normalize;
})(window.WMS);
