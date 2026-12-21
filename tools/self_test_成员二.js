/*
 * 成员二 · FCFS / 非抢占 SJF 自测与核对脚本
 *
 * 用法：node self_test.js
 *   - 手算基准断言：三组内置案例 + 同时到达/同长平局专项 + 空闲与边界输入
 *   - 随机对拍：与成员三参照实现（rr_engine_参照_成员三.js）逐项比对，默认 2000 例
 *   - 任一项失败即以退出码 1 结束，便于写进 README 或 CI
 */
'use strict';

var path = require('path');
var E = require('./fcfs_sjf_engine.js');
var REF = require('./rr_engine_参照_成员三.js');

var pass = 0;
var fail = 0;
var failures = [];

function eq(actual, expected, label) {
  var a = JSON.stringify(actual);
  var e = JSON.stringify(expected);
  if (a === e) {
    pass++;
  } else {
    fail++;
    failures.push(label + '\n    程序: ' + a + '\n    手算: ' + e);
  }
}

// 一次断言某算法在给定输入下的全部关键结果
function checkCase(name, procs, algo, expected) {
  var r = E.simulate(algo, procs);
  eq(E.ganttToString(r.gantt), expected.gantt, name + ' / ' + algo + ' / 甘特轨迹');
  eq(r.metrics.rows.map(function (x) {
    return [x.id, x.firstRun, x.finish, x.response, x.turnaround, x.waiting];
  }), expected.rows, name + ' / ' + algo + ' / 逐进程指标');
  eq(r.metrics.avgResponse, expected.avgResponse, name + ' / ' + algo + ' / 平均响应');
  eq(r.metrics.avgTurnaround, expected.avgTurnaround, name + ' / ' + algo + ' / 平均周转');
  eq(r.metrics.avgWaiting, expected.avgWaiting, name + ' / ' + algo + ' / 平均等待');
  eq(r.metrics.maxWaiting, expected.maxWaiting, name + ' / ' + algo + ' / 最大等待');
  eq(r.metrics.makespan, expected.makespan, name + ' / ' + algo + ' / 完成时刻');
  return r;
}

// ============ 一、三组内置案例（手算值来自纸质推演，逐项固定） ============

// 案例1 · 任务同时到达（4 进程，到达均为 0）
var C1 = [
  { id: 1, arrival: 0, burst: 5 },
  { id: 2, arrival: 0, burst: 3 },
  { id: 3, arrival: 0, burst: 2 },
  { id: 4, arrival: 0, burst: 4 }
];
checkCase('案例1 同时到达', C1, 'FCFS', {
  gantt: 'P1 P1 P1 P1 P1 P2 P2 P2 P3 P3 P4 P4 P4 P4',
  rows: [[1, 0, 5, 0, 5, 0], [2, 5, 8, 5, 8, 5], [3, 8, 10, 8, 10, 8], [4, 10, 14, 10, 14, 10]],
  avgResponse: 5.75, avgTurnaround: 9.25, avgWaiting: 5.75, maxWaiting: 10, makespan: 14
});
checkCase('案例1 同时到达', C1, 'SJF', {
  gantt: 'P3 P3 P2 P2 P2 P4 P4 P4 P4 P1 P1 P1 P1 P1',
  rows: [[1, 9, 14, 9, 14, 9], [2, 2, 5, 2, 5, 2], [3, 0, 2, 0, 2, 0], [4, 5, 9, 5, 9, 5]],
  avgResponse: 4, avgTurnaround: 7.5, avgWaiting: 4, maxWaiting: 9, makespan: 14
});

// 案例2 · 长短任务混合（P1 先到且很长，SJF 无法抢占它）
var C2 = [
  { id: 1, arrival: 0, burst: 9 },
  { id: 2, arrival: 1, burst: 2 },
  { id: 3, arrival: 2, burst: 2 },
  { id: 4, arrival: 3, burst: 1 }
];
checkCase('案例2 长短混合', C2, 'FCFS', {
  gantt: 'P1 P1 P1 P1 P1 P1 P1 P1 P1 P2 P2 P3 P3 P4',
  rows: [[1, 0, 9, 0, 9, 0], [2, 9, 11, 8, 10, 8], [3, 11, 13, 9, 11, 9], [4, 13, 14, 10, 11, 10]],
  avgResponse: 6.75, avgTurnaround: 10.25, avgWaiting: 6.75, maxWaiting: 10, makespan: 14
});
checkCase('案例2 长短混合', C2, 'SJF', {
  gantt: 'P1 P1 P1 P1 P1 P1 P1 P1 P1 P4 P2 P2 P3 P3',
  rows: [[1, 0, 9, 0, 9, 0], [2, 10, 12, 9, 11, 9], [3, 12, 14, 10, 12, 10], [4, 9, 10, 6, 7, 6]],
  avgResponse: 6.25, avgTurnaround: 9.75, avgWaiting: 6.25, maxWaiting: 10, makespan: 14
});

// 案例3 · 任务错时到达
var C3 = [
  { id: 1, arrival: 0, burst: 6 },
  { id: 2, arrival: 3, burst: 3 },
  { id: 3, arrival: 5, burst: 2 },
  { id: 4, arrival: 7, burst: 4 }
];
checkCase('案例3 错时到达', C3, 'FCFS', {
  gantt: 'P1 P1 P1 P1 P1 P1 P2 P2 P2 P3 P3 P4 P4 P4 P4',
  rows: [[1, 0, 6, 0, 6, 0], [2, 6, 9, 3, 6, 3], [3, 9, 11, 4, 6, 4], [4, 11, 15, 4, 8, 4]],
  avgResponse: 2.75, avgTurnaround: 6.5, avgWaiting: 2.75, maxWaiting: 4, makespan: 15
});
checkCase('案例3 错时到达', C3, 'SJF', {
  gantt: 'P1 P1 P1 P1 P1 P1 P3 P3 P2 P2 P2 P4 P4 P4 P4',
  rows: [[1, 0, 6, 0, 6, 0], [2, 8, 11, 5, 8, 5], [3, 6, 8, 1, 3, 1], [4, 11, 15, 4, 8, 4]],
  avgResponse: 2.5, avgTurnaround: 6.25, avgWaiting: 2.5, maxWaiting: 5, makespan: 15
});

// ============ 二、平局与同时到达专项 ============
// 二.1 同时到达 + 同长：三进程均 (0,3)，输入顺序故意打乱 → 编号升序
var TIE1 = [
  { id: 3, arrival: 0, burst: 3 },
  { id: 1, arrival: 0, burst: 3 },
  { id: 2, arrival: 0, burst: 3 }
];
['FCFS', 'SJF'].forEach(function (algo) {
  checkCase('平局1 同时到达同长 ' + algo, TIE1, algo, {
    gantt: 'P1 P1 P1 P2 P2 P2 P3 P3 P3',
    rows: [[1, 0, 3, 0, 3, 0], [2, 3, 6, 3, 6, 3], [3, 6, 9, 6, 9, 6]],
    avgResponse: 3, avgTurnaround: 6, avgWaiting: 3, maxWaiting: 6, makespan: 9
  });
});

// 二.2 SJF 同长不同到达：P1(0,7) 先跑完，t=7 时 P2(5,4) 与 P3(3,4) 同长
//       → 应取先到达的 P3（若实现按编号取，会错取 P2）
var TIE2 = [
  { id: 1, arrival: 0, burst: 7 },
  { id: 2, arrival: 5, burst: 4 },
  { id: 3, arrival: 3, burst: 4 }
];
checkCase('平局2 SJF同长先到达', TIE2, 'SJF', {
  gantt: 'P1 P1 P1 P1 P1 P1 P1 P3 P3 P3 P3 P2 P2 P2 P2',
  rows: [[1, 0, 7, 0, 7, 0], [2, 11, 15, 6, 10, 6], [3, 7, 11, 4, 8, 4]],
  avgResponse: 10 / 3, avgTurnaround: 25 / 3, avgWaiting: 10 / 3, maxWaiting: 6, makespan: 15
});
checkCase('平局2 FCFS对照', TIE2, 'FCFS', {
  gantt: 'P1 P1 P1 P1 P1 P1 P1 P3 P3 P3 P3 P2 P2 P2 P2',
  rows: [[1, 0, 7, 0, 7, 0], [2, 11, 15, 6, 10, 6], [3, 7, 11, 4, 8, 4]],
  avgResponse: 10 / 3, avgTurnaround: 25 / 3, avgWaiting: 10 / 3, maxWaiting: 6, makespan: 15
});

// 二.3 SJF 同长同到达、编号与输入顺序相反 → 取编号小者
var TIE3 = [
  { id: 5, arrival: 2, burst: 4 },
  { id: 2, arrival: 2, burst: 4 },
  { id: 1, arrival: 0, burst: 6 }
];
checkCase('平局3 SJF同长同到达', TIE3, 'SJF', {
  gantt: 'P1 P1 P1 P1 P1 P1 P2 P2 P2 P2 P5 P5 P5 P5',
  rows: [[1, 0, 6, 0, 6, 0], [2, 6, 10, 4, 8, 4], [5, 10, 14, 8, 12, 8]],
  avgResponse: 4, avgTurnaround: 26 / 3, avgWaiting: 4, maxWaiting: 8, makespan: 14
});

// ============ 三、正常但易错的输入 ============
// 三.1 单进程且晚到：CPU 前 5 个 tick 空闲
checkCase('边界1 晚到单进程', [{ id: 1, arrival: 5, burst: 2 }], 'FCFS', {
  gantt: '- - - - - P1 P1',
  rows: [[1, 5, 7, 0, 2, 0]],
  avgResponse: 0, avgTurnaround: 2, avgWaiting: 0, maxWaiting: 0, makespan: 7
});

// 三.2 中间空转：P1(0,2) 完成后等 P2 到 5
checkCase('边界2 中间空转 FCFS', [{ id: 1, arrival: 0, burst: 2 }, { id: 2, arrival: 5, burst: 1 }], 'FCFS', {
  gantt: 'P1 P1 - - - P2',
  rows: [[1, 0, 2, 0, 2, 0], [2, 5, 6, 0, 1, 0]],
  avgResponse: 0, avgTurnaround: 1.5, avgWaiting: 0, maxWaiting: 0, makespan: 6
});
checkCase('边界2 中间空转 SJF', [{ id: 1, arrival: 0, burst: 2 }, { id: 2, arrival: 5, burst: 1 }], 'SJF', {
  gantt: 'P1 P1 - - - P2',
  rows: [[1, 0, 2, 0, 2, 0], [2, 5, 6, 0, 1, 0]],
  avgResponse: 0, avgTurnaround: 1.5, avgWaiting: 0, maxWaiting: 0, makespan: 6
});

// 三.3 非法输入必须被拦下（而不是算出错误结果）
var badInputs = [
  { name: '空表', p: [] },
  { name: 'burst=0', p: [{ id: 1, arrival: 0, burst: 0 }] },
  { name: '到达为负', p: [{ id: 1, arrival: -1, burst: 2 }] },
  { name: '编号重复', p: [{ id: 1, arrival: 0, burst: 2 }, { id: 1, arrival: 1, burst: 2 }] },
  { name: '到达非整数', p: [{ id: 1, arrival: 1.5, burst: 2 }] }
];
badInputs.forEach(function (bad) {
  ['FCFS', 'SJF'].forEach(function (algo) {
    var thrown = false;
    try { E.simulate(algo, bad.p); } catch (err) { thrown = true; }
    eq(thrown, true, '非法输入拦截 ' + bad.name + ' / ' + algo);
  });
});

// ============ 四、与成员三参照实现随机对拍 ============
// 只比对与页面/报告直接相关的字段；decisions 是本实现额外产物，不参与比较。
function strip(r) {
  return {
    gantt: r.gantt,
    firstRun: r.firstRun,
    finish: r.finish,
    rows: r.metrics.rows,
    avgResponse: r.metrics.avgResponse,
    avgTurnaround: r.metrics.avgTurnaround,
    avgWaiting: r.metrics.avgWaiting,
    maxWaiting: r.metrics.maxWaiting,
    makespan: r.metrics.makespan
  };
}

// 固定种子的线性同余发生器，保证每次对拍用例一致、可复现
var seed = 20261208;
function rnd(n) {
  seed = (seed * 1103515245 + 12345) % 2147483648;
  return seed % n;
}

var ROUNDS = 2000;
var mismatch = [];
for (var i = 0; i < ROUNDS; i++) {
  var n = 1 + rnd(6);              // 1~6 个进程
  var procs = [];
  for (var k = 0; k < n; k++) {
    procs.push({ id: k + 1, arrival: rnd(9), burst: 1 + rnd(8) });
  }
  // 打乱输入顺序，检验实现是否依赖输入次序
  procs.sort(function () { return rnd(3) - 1; });
  ['FCFS', 'SJF'].forEach(function (algo) {
    var mine = strip(E.simulate(algo, procs));
    var ref = strip(REF.simulate(algo, procs, 2));
    if (JSON.stringify(mine) !== JSON.stringify(ref)) {
      mismatch.push({ algo: algo, procs: procs, mine: mine, ref: ref });
    }
  });
}
eq(mismatch.length, 0, '随机对拍 ' + ROUNDS + ' 例 × 2 算法（与成员三参照实现逐项一致）');
if (mismatch.length) {
  failures.push('首个不一致用例：' + JSON.stringify(mismatch[0]));
}

// ============ 五、输出汇总 ============
console.log('成员二 · FCFS / 非抢占 SJF 自测');
console.log('断言通过 ' + pass + ' 项，失败 ' + fail + ' 项');
if (fail) {
  console.log('\n失败明细：');
  failures.forEach(function (f) { console.log('- ' + f); });
  process.exit(1);
}
console.log('全部通过：手算基准、同时到达与同长平局、空闲/边界、非法输入、随机对拍。');
