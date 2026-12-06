/*
 * 物理模型：由电参数推算热输入、T8/5、熔池尺寸与热影响区性能。
 * 实时数据帧中缺失的字段由 complete() 统一补算。
 */
window.WMS = window.WMS || {};

(function (WMS) {
  'use strict';

  var C = WMS.CONFIG, P = C.process, U = WMS.util;

  /* 线能量 E = η·U·I / v ，单位 kJ/cm （1 J/mm = 0.01 kJ/cm） */
  function heatInput(voltage, current, speed) {
    return P.eta * voltage * current / speed / 100;
  }

  /*
   * 厚板（三维传热）Rosenthal 解的冷却时间：
   * t8/5 = E / (2πλ) · [ 1/(500 - T0) - 1/(800 - T0) ]
   * E 单位 J/cm，λ 单位 W/(cm·K)，结果单位 s。
   */
  function t85(E, lambda, T0) {
    var lam = lambda || P.lambda;
    var t0 = T0 === undefined ? P.T0 : T0;
    return (E * 1000 / (2 * Math.PI * lam)) * (1 / (500 - t0) - 1 / (800 - t0));
  }

  /* 熔池尺寸经验关系：熔宽 ∝ √E，熔深 ≈ 0.45 熔宽，HAZ 宽度 ∝ √t8/5 */
  function pool(E, t) {
    var w = 2.06 * Math.sqrt(Math.max(E, 0));
    return {
      width: w,
      depth: 0.45 * w,
      hazWidth: 1.15 * Math.sqrt(Math.max(t, 0))
    };
  }

  /*
   * 热影响区（粗晶区）性能预测，t 为仿真 HAZ T8/5。
   * 冷却过快 → 淬硬、强度硬度升高而韧性下降；冷却过慢 → 晶粒粗化、强度与韧性下降。
   * 关系式为演示用经验模型，实际应用时替换为标定后的模型。
   */
  function predict(t) {
    var d5 = t - 5, d7 = t - 7;
    return {
      rel: U.clamp(440 - 10 * d5 * d5, C.props.rel.min, C.props.rel.max),
      rm: U.clamp(580 - 12 * d5 * d5, C.props.rm.min, C.props.rm.max),
      akv: U.clamp(85 - 6 * d7 * d7, C.props.akv.min, C.props.akv.max),
      a: U.clamp(26 - 0.9 * d7 * d7, C.props.a.min, C.props.a.max),
      hv: U.clamp(205 - 9 * d5 - 1.5 * d5 * d5, C.props.hv.min, C.props.hv.max)
    };
  }

  function sigmoid(x) {
    return 1 / (1 + Math.exp(-x));
  }

  /*
   * 热影响区微观组织占比预测，t 为仿真 HAZ T8/5（s）。
   * 冷却越快，马氏体、贝氏体占比越高；冷却越慢，铁素体、珠光体占比越高。
   * 各相权重由转变曲线给出后归一化，保证总和为 100%。
   */
  function microstructure(t) {
    var w = {
      F: 0.96 * sigmoid((t - 5.5) / 1.2),
      P: 0.325 * sigmoid((t - 6.0) / 1.5),
      B: 0.256 * (1 - sigmoid((t - 5.0) / 1.2)),
      M: 0.55 * (1 - sigmoid((t - 3.5) / 0.8)),
      MA: 0.04
    };
    var sum = w.F + w.P + w.B + w.M + w.MA;
    return {
      F: w.F / sum * 100,
      P: w.P / sum * 100,
      B: w.B / sum * 100,
      M: w.M / sum * 100,
      MA: w.MA / sum * 100
    };
  }

  var M = WMS.Model = {
    heatInput: heatInput,
    t85: t85,
    pool: pool,
    predict: predict,
    microstructure: microstructure
  };

  /* 补齐数据帧中缺失的字段 */
  M.complete = function (f) {
    var E = f.heatInput !== null && f.heatInput !== undefined
      ? f.heatInput
      : heatInput(f.voltage, f.current, f.speed1);
    f.heatInput = E;

    var base = t85(E);
    f.t85 = f.t85 || {};
    if (f.t85.haz === null || f.t85.haz === undefined) { f.t85.haz = base * P.hazFactor; }
    if (f.t85.wm === null || f.t85.wm === undefined) { f.t85.wm = base * P.wmFactor; }
    if (f.t85.monitor === null || f.t85.monitor === undefined) { f.t85.monitor = base * P.monitorFactor; }

    var pl = pool(E, f.t85.haz);
    f.pool = f.pool || {};
    if (f.pool.width === null || f.pool.width === undefined) { f.pool.width = pl.width; }
    if (f.pool.depth === null || f.pool.depth === undefined) { f.pool.depth = pl.depth; }
    if (f.pool.hazWidth === null || f.pool.hazWidth === undefined) { f.pool.hazWidth = pl.hazWidth; }

    f.track = f.track || {};
    if (f.track.dx === null || f.track.dx === undefined) { f.track.dx = 0; }
    if (f.track.dy === null || f.track.dy === undefined) { f.track.dy = 0; }

    var pr = f.props || {};
    var def = predict(f.t85.haz);
    ['rel', 'rm', 'akv', 'a', 'hv'].forEach(function (k) {
      if (pr[k] === null || pr[k] === undefined) { pr[k] = def[k]; }
    });
    f.props = pr;

    var mi = f.micro || {};
    var mdef = microstructure(f.t85.haz);
    ['F', 'P', 'B', 'M', 'MA'].forEach(function (k) {
      if (mi[k] === null || mi[k] === undefined) { mi[k] = mdef[k]; }
    });
    f.micro = mi;

    return f;
  };
})(window.WMS);
