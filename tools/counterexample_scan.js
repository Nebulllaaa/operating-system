/*
 * 成员二 · 反例扫描（补充实验，不参与 self_test 的固定断言）
 *
 * 目的：回答两个问题
 *   1) 非抢占 SJF 的平均等待会不会反而比 FCFS 差？
 *   2) 平均等待变好的案例里，是否仍有进程的等待变长（“平均好 ≠ 每个都好”）？
 *
 * 范围：4 个进程，到达 0~6，执行时长 1~6，共 3,112,896 组输入（确定性穷举，可复现）。
 * 用法：node counterexample_scan.js [进程数] [到达上限] [时长上限]
 */
'use strict';

var E = require('./fcfs_sjf_engine.js');

var N = +(process.argv[2] || 4);
var AMAX = +(process.argv[3] || 6);
var BMAX = +(process.argv[4] || 6);

var total = 0, sjfWorse = 0, avgBetterButSomeoneWorse = 0, avgSameButSomeoneWorse = 0;
var sampleWorse = null, sampleMixed = null;

(function scan(depth, procs) {
  if (depth === N) {
    total++;
    var f = E.simulateFCFS(procs);
    var s = E.simulateSJF(procs);
    var dw = s.metrics.avgWaiting - f.metrics.avgWaiting;
    if (dw > 1e-9) {
      sjfWorse++;
      if (!sampleWorse) sampleWorse = { procs: procs.slice(), fcfs: f.metrics.avgWaiting, sjf: s.metrics.avgWaiting };
    } else {
      var bad = s.metrics.rows.some(function (r, i) {
        return r.waiting > f.metrics.rows[i].waiting + 1e-9;
      });
      if (bad) {
        if (dw < -1e-9) {
          avgBetterButSomeoneWorse++;
          if (!sampleMixed) sampleMixed = {
            procs: procs.slice(),
            fcfs: f.metrics.rows.map(function (r) { return r.waiting; }),
            sjf: s.metrics.rows.map(function (r) { return r.waiting; }),
            avgF: f.metrics.avgWaiting,
            avgS: s.metrics.avgWaiting
          };
        } else {
          avgSameButSomeoneWorse++;
        }
      }
    }
    return;
  }
  for (var a = 0; a <= AMAX; a++) {
    for (var b = 1; b <= BMAX; b++) {
      procs.push({ id: depth + 1, arrival: a, burst: b });
      scan(depth + 1, procs);
      procs.pop();
    }
  }
})(0, []);

console.log('扫描范围：' + N + ' 进程，到达 0~' + AMAX + '，时长 1~' + BMAX + '，共 ' + total.toLocaleString() + ' 组');
console.log('1) SJF 平均等待严格差于 FCFS 的组数：' + sjfWorse.toLocaleString());
console.log('2) SJF 平均更好、但至少一个进程等待变长的组数：' + avgBetterButSomeoneWorse.toLocaleString() +
  '（占比 ' + (100 * avgBetterButSomeoneWorse / total).toFixed(2) + '%）');
console.log('3) 平均相同、但仍有进程等待变长的组数：' + avgSameButSomeoneWorse.toLocaleString());
if (sampleWorse) console.log('反例样本：' + JSON.stringify(sampleWorse));
if (sampleMixed) console.log('平均好但个别变差的样本：' + JSON.stringify(sampleMixed));
