/*
 * 自测脚本：用成员一手算的样例核对 RR 引擎，并做两个时间片对比。
 * 运行：node self_test_成员三.js   （或 node rr_engine.js，会间接调用本文件）
 */
'use strict';

const S = require('./rr_engine.js');

function assert(name, actual, expected) {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  const ok = a === e;
  console.log((ok ? '  [PASS] ' : '  [FAIL] ') + name + '  实际=' + a + (ok ? '' : '  期望=' + e));
  if (!ok) process.exitCode = 1;
  return ok;
}

function printMetrics(label, res) {
  console.log('  ' + label + ' 甘特: ' + S.ganttToString(res.gantt));
  console.log('  ' + label + ' 汇总: 平均等待=' + res.metrics.avgWaiting.toFixed(2) +
    ' 最大等待=' + res.metrics.maxWaiting +
    ' 平均周转=' + res.metrics.avgTurnaround.toFixed(2) +
    ' 平均响应=' + res.metrics.avgResponse.toFixed(2) +
    ' 完成时间(makespan)=' + res.metrics.makespan);
  for (const r of res.metrics.rows) {
    console.log('    P' + r.id + ': 到达=' + r.arrival + ' 时长=' + r.burst +
      ' 首次运行=' + r.firstRun + ' 完成=' + r.finish +
      ' 响应=' + r.response + ' 周转=' + r.turnaround + ' 等待=' + r.waiting);
  }
}

function run() {
  console.log('======================================================');
  console.log('样例（手算核对）：P1(到达0,时长5) P2(到达1,时长3) P3(到达2,时长2)，时间片=2');
  console.log('======================================================');

  const procs = [
    { id: 1, arrival: 0, burst: 5 },
    { id: 2, arrival: 1, burst: 3 },
    { id: 3, arrival: 2, burst: 2 },
  ];

  const rr = S.simulateRR(procs, 2);

  console.log('\n--- RR(时间片2) 就绪队列轨迹 ---');
  for (const tr of rr.trace) {
    console.log('  t=' + tr.time +
      ' 到达=' + JSON.stringify(tr.arrived) +
      ' 到期=' + JSON.stringify(tr.expired) +
      ' 运行=' + (tr.runningPid === null ? '空闲' : 'P' + tr.runningPid) +
      ' 就绪队列=' + JSON.stringify(tr.ready.map((id) => 'P' + id)));
  }

  console.log('\n--- 逐项断言（与手算结果核对）---');
  assert('甘特轨迹', S.ganttToString(rr.gantt), 'P1 P1 P2 P2 P1 P1 P3 P3 P2 P1');
  assert('各进程首次运行时间', rr.firstRun, { 1: 0, 2: 2, 3: 6 });
  assert('各进程完成时间', rr.finish, { 1: 10, 2: 9, 3: 8 });
  assert('各进程等待时间', rr.metrics.rows.map((r) => r.waiting), [5, 5, 4]);
  assert('平均等待', Number(rr.metrics.avgWaiting.toFixed(3)), 4.667);

  console.log('\n======================================================');
  console.log('两个时间片对比（同一输入：P1(0,5) P2(1,3) P3(2,2)）');
  console.log('======================================================');

  const q1 = S.simulateRR(procs, 1);
  const q2 = S.simulateRR(procs, 4);

  console.log('\n--- 时间片=1 ---');
  printMetrics('RR(q=1)', q1);
  console.log('\n--- 时间片=2 ---');
  printMetrics('RR(q=2)', rr);
  console.log('\n--- 时间片=4 ---');
  printMetrics('RR(q=4)', q2);

  console.log('\n--- 结论提示 ---');
  const r1 = q1.metrics.rows, r4 = q2.metrics.rows;
  console.log('  时间片 1→4，平均首次响应：' + q1.metrics.avgResponse.toFixed(2) +
    ' → ' + q2.metrics.avgResponse.toFixed(2) +
    '（时间片越小，进程越早得到 CPU，首次响应越快）');
  console.log('  时间片 1→4，平均周转：' + q1.metrics.avgTurnaround.toFixed(2) +
    ' → ' + q2.metrics.avgTurnaround.toFixed(2) +
    '（时间片越大，切换越少，周转通常越短）');

  console.log('\n======================================================');
  console.log('同一输入三种算法交叉核对（供与成员二/成员四核对）');
  console.log('======================================================');
  printMetrics('FCFS', S.simulateFCFS(procs));
  printMetrics('SJF ', S.simulateSJF(procs));
  printMetrics('RR(q=2)', rr);
}

module.exports = { run };

if (require.main === module) run();
