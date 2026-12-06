/* 电流电压历史数据表格（最新数据在最上方） */
window.WMS = window.WMS || {};

(function (WMS) {
  'use strict';

  var C = WMS.CONFIG, U = WMS.util;

  function HistoryTable(tbody) {
    this.tbody = tbody;
    this.empty = true;
    this.showEmpty();
  }

  HistoryTable.prototype.showEmpty = function () {
    this.tbody.textContent = '';
    var tr = document.createElement('tr');
    var td = document.createElement('td');
    td.colSpan = 5;
    td.className = 'history-empty';
    td.textContent = '等待数据…';
    tr.appendChild(td);
    this.tbody.appendChild(tr);
    this.empty = true;
  };

  HistoryTable.prototype.add = function (f) {
    if (this.empty) {
      this.tbody.textContent = '';
      this.empty = false;
    }

    var d = new Date(f.ts);
    var tr = document.createElement('tr');
    tr.className = 'new';

    var tdTime = document.createElement('td');
    var sDate = document.createElement('span');
    sDate.className = 't-date';
    sDate.textContent = U.fmtDate(d);
    var sTime = document.createElement('span');
    sTime.className = 't-time';
    sTime.textContent = U.fmtTime(d);
    tdTime.appendChild(sDate);
    tdTime.appendChild(sTime);
    tr.appendChild(tdTime);

    var cells = [
      f.current.toFixed(0),
      f.voltage.toFixed(1),
      f.speed1.toFixed(1),
      f.heatInput.toFixed(1)
    ];
    for (var i = 0; i < cells.length; i++) {
      var td = document.createElement('td');
      td.textContent = cells[i];
      if (i === 3 && f.heatInput > C.heat.warn) { td.className = 't-warn'; }
      tr.appendChild(td);
    }

    this.tbody.insertBefore(tr, this.tbody.firstChild);

    while (this.tbody.rows.length > C.tableRows) {
      this.tbody.removeChild(this.tbody.lastChild);
    }
  };

  WMS.HistoryTable = HistoryTable;
})(window.WMS);
