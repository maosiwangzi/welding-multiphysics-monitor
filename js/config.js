/*
 * 全局配置：工艺参数、量程与默认阈值。
 * 阈值可在页面「阈值设置」中修改，并持久化到 localStorage。
 */
window.WMS = window.WMS || {};

(function (WMS) {
  'use strict';

  WMS.CONFIG = {
    sampleIntervalMs: 1000,   // 数据采样周期
    historyLimit: 600,        // 内存中保留的历史条数（用于 CSV 导出）
    tableRows: 60,            // 表格中最多显示的行数

    process: {
      eta: 0.95,              // 电弧热效率 η
      T0: 20,                 // 环境温度 /℃
      lambda: 0.42,           // 钢材导热系数 /(W·cm⁻¹·K⁻¹)
      current: 240,           // 设定电流 /A
      voltage: 28,            // 设定电压 /V
      speed1: 3,              // 焊速1 /(mm·s⁻¹)
      speed2: 2,              // 焊速2 /(mm·s⁻¹)
      wireSpeed: 2,           // 送丝速度 /(mm·s⁻¹)
      hazFactor: 1.04,        // 仿真 HAZ 修正系数
      wmFactor: 0.93,         // 仿真 WM 修正系数
      monitorFactor: 1.0      // 监测（实测）修正系数
    },

    t85: {
      min: 0,
      max: 12,
      monitor: { lower: 5.0, upper: 9.0 },
      haz: { lower: 4.5, upper: 8.5 },
      wm: { lower: 4.0, upper: 8.0 }
    },

    heat: { min: 0, max: 40, warn: 30 },          // 热输入量程与告警线 /(kJ·cm⁻¹)

    track: { tolerance: 0.5, span: 1.0, windowSec: 60 },  // 轨迹偏差容差、纵轴半量程、显示窗口

    props: {                                       // 性能预测归一化范围
      rel: { min: 300, max: 600 },                 // 屈服强度 /MPa
      rm: { min: 400, max: 700 },                  // 抗拉强度 /MPa
      a: { min: 10, max: 30 },                     // 延伸率 /%
      hv: { min: 140, max: 260 },                  // 硬度 HV10
      akv: { min: 20, max: 120 }                   // 冲击韧性 /J
    },

    ws: { url: '', reconnectMs: 3000 }             // WebSocket 数据源
  };
})(window.WMS);
