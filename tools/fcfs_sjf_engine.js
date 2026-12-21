/*
 * 进程调度引擎 —— 成员二负责部分：FCFS 与非抢占 SJF 的正式实现
 *
 * 与全组统一模型一致：
 *   - 单 CPU、离散时间，一个 tick 表示 [t, t+1) 一个时间单位
 *   - 每个进程只有一段 CPU 执行（burst），执行时长已知，无 I/O、无切换开销
 *   - arrival 为非负整数，burst 与时间片为正整数；每例 3~6 个进程
 *
 * 本文件在全组约定上补充的平局规则（与成员三参照实现一致）：
 *   1) FCFS：到达早者先服务；到达相同按进程编号升序；一旦开始运行就跑到结束。
 *   2) SJF ：在「已到达且未完成」的进程中选 burst 最短者；
 *            burst 相同取到达早者；burst 与到达都相同取编号小者。
 *   3) 到达不打断正在运行的进程（非抢占）；CPU 空转时间照实显示为空闲。
 *
 * 与成员三实现的差别（便于交叉核对时互不依赖）：
 *   - 本实现按「决策点」推进：CPU 空闲时直接跳到下一个到达时刻，不逐 tick 扫描；
 *   - 额外输出 decisions（每次选择的时间、候选集、选中者与选择理由），
 *     既可作为演示页的调度轨迹，也可用于人工核对「为什么选它」。
 *
 * 输出结构与成员三引擎完全一致，成员五页面可直接替换调用：
 *   { gantt, firstRun, finish, metrics, decisions, algorithm }
 *   metrics = { rows, avgResponse, avgTurnaround, avgWaiting, maxWaiting, makespan }
 * 指标定义：响应 = 首次运行 − 到达；周转 = 完成 − 到达；等待 = 周转 − burst。
 */
(function (global) {
  'use strict';

  var ALGO_NAME = { FCFS: 'FCFS', SJF: 'SJF' };

  // ---------- 输入校验：把「非法数据」挡在算法之外 ----------
  function validate(processes) {
    var errors = [];
    if (!Array.isArray(processes) || processes.length === 0) {
      return { ok: false, errors: ['进程表为空：至少需要 1 个进程'] };
    }
    if (processes.length > 20) {
      errors.push('进程数 ' + processes.length + ' 过多（演示建议 3~6 个）');
    }
    var seen = {};
    processes.forEach(function (p, i) {
      var tag = '第 ' + (i + 1) + ' 行';
      if (!Number.isInteger(p.id) || p.id <= 0) errors.push(tag + '：编号必须是正整数');
      else if (seen[p.id]) errors.push(tag + '：编号 P' + p.id + ' 重复');
      else seen[p.id] = true;
      if (!Number.isInteger(p.arrival) || p.arrival < 0) errors.push(tag + '：到达时间必须是非负整数');
      if (!Number.isInteger(p.burst) || p.burst <= 0) errors.push(tag + '：执行时长必须是正整数');
    });
    return { ok: errors.length === 0, errors: errors };
  }

  function assertValid(processes) {
    var v = validate(processes);
    if (!v.ok) throw new Error('输入不合法：' + v.errors.join('；'));
  }

  // ---------- 指标计算（与成员三同口径） ----------
  function computeMetrics(processes, firstRun, finish) {
    var rows = processes
      .slice()
      .sort(function (a, b) { return a.id - b.id; })
      .map(function (p) {
        var turnaround = finish[p.id] - p.arrival;
        return {
          id: p.id,
          arrival: p.arrival,
          burst: p.burst,
          firstRun: firstRun[p.id],
          finish: finish[p.id],
          response: firstRun[p.id] - p.arrival,
          turnaround: turnaround,
          waiting: turnaround - p.burst
        };
      });
    var n = rows.length;
    var sum = function (key) { return rows.reduce(function (s, r) { return s + r[key]; }, 0); };
    return {
      rows: rows,
      avgResponse: sum('response') / n,
      avgTurnaround: sum('turnaround') / n,
      avgWaiting: sum('waiting') / n,
      maxWaiting: Math.max.apply(null, rows.map(function (r) { return r.waiting; })),
      makespan: Math.max.apply(null, rows.map(function (r) { return r.finish; }))
    };
  }

  function ganttToString(gantt) {
    return gantt.map(function (g) { return g.pid === -1 ? '-' : 'P' + g.pid; }).join(' ');
  }

  // 从 t 开始把某进程整段跑完，逐 tick 记录甘特图
  function runBurst(state, p) {
    for (var k = 0; k < p.burst; k++) state.gantt.push({ time: state.t++, pid: p.id });
  }

  // ---------- FCFS：先来先服务（非抢占） ----------
  function simulateFCFS(processes) {
    assertValid(processes);
    var order = processes.slice().sort(function (a, b) {
      return a.arrival - b.arrival || a.id - b.id;
    });

    var firstRun = {}, finish = {}, decisions = [];
    var state = { t: 0, gantt: [] };
    var doneIds = {};

    order.forEach(function (p) {
      // 队首进程若尚未到达，CPU 空转到它的到达时刻
      if (state.t < p.arrival) {
        decisions.push({ time: state.t, type: 'idle', to: p.arrival, note: '队列为空，CPU 空闲到 P' + p.id + ' 到达' });
        while (state.t < p.arrival) state.gantt.push({ time: state.t++, pid: -1 });
      }
      firstRun[p.id] = state.t;
      decisions.push({
        time: state.t,
        type: 'run',
        chosen: p.id,
        candidates: order.filter(function (q) {
          return !doneIds[q.id] && q.arrival <= state.t;
        }).map(function (q) { return q.id; }),
        reason: p.id === order[0].id ? '最早进入就绪队列' : '就绪队列队首（到达早者优先，到达相同按编号）'
      });
      runBurst(state, p);
      finish[p.id] = state.t;
      doneIds[p.id] = true;
    });

    return {
      algorithm: ALGO_NAME.FCFS,
      gantt: state.gantt,
      firstRun: firstRun,
      finish: finish,
      decisions: decisions,
      metrics: computeMetrics(processes, firstRun, finish)
    };
  }

  // ---------- SJF：最短作业优先（非抢占） ----------
  function simulateSJF(processes) {
    assertValid(processes);
    var ps = processes.slice().sort(function (a, b) { return a.id - b.id; });
    var firstRun = {}, finish = {}, decisions = [];
    var state = { t: 0, gantt: [] };
    var done = {};
    var remaining = ps.length;

    while (remaining > 0) {
      var candidates = ps.filter(function (p) { return !done[p.id] && p.arrival <= state.t; });

      // 没有任何进程到达：跳到最近的到达时刻（这段就是 CPU 空闲）
      if (candidates.length === 0) {
        var next = Math.min.apply(null, ps.filter(function (p) { return !done[p.id]; }).map(function (p) { return p.arrival; }));
        decisions.push({ time: state.t, type: 'idle', to: next, note: '没有已到达进程，CPU 空闲到 ' + next });
        while (state.t < next) state.gantt.push({ time: state.t++, pid: -1 });
        continue;
      }

      candidates.sort(function (a, b) {
        return a.burst - b.burst || a.arrival - b.arrival || a.id - b.id;
      });
      var chosen = candidates[0];
      var minBurst = chosen.burst;
      var ties = candidates.filter(function (p) { return p.burst === minBurst; });

      var reason = '候选集中执行时长最短（' + minBurst + '）';
      if (ties.length > 1) {
        var sameArrival = ties.filter(function (p) { return p.arrival === chosen.arrival; });
        reason = sameArrival.length > 1
          ? '时长同为 ' + minBurst + '、到达同为 ' + chosen.arrival + ' → 按编号升序取 P' + chosen.id
          : '时长同为 ' + minBurst + ' → 取先到达者 P' + chosen.id + '（到达 ' + chosen.arrival + '）';
      }

      firstRun[chosen.id] = state.t;
      decisions.push({
        time: state.t,
        type: 'run',
        chosen: chosen.id,
        candidates: candidates.map(function (p) { return p.id; }),
        reason: reason
      });
      runBurst(state, chosen);
      finish[chosen.id] = state.t;
      done[chosen.id] = true;
      remaining--;
    }

    return {
      algorithm: ALGO_NAME.SJF,
      gantt: state.gantt,
      firstRun: firstRun,
      finish: finish,
      decisions: decisions,
      metrics: computeMetrics(processes, firstRun, finish)
    };
  }

  // 统一入口，签名与成员三引擎一致；RR 不由本文件负责
  function simulate(algorithm, processes, quantum) {
    if (algorithm === 'FCFS') return simulateFCFS(processes);
    if (algorithm === 'SJF') return simulateSJF(processes);
    throw new Error('本引擎只实现 FCFS 与 SJF，收到：' + algorithm);
  }

  var api = {
    simulate: simulate,
    simulateFCFS: simulateFCFS,
    simulateSJF: simulateSJF,
    validate: validate,
    computeMetrics: computeMetrics,
    ganttToString: ganttToString
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else global.FcfsSjf = api;
})(typeof window !== 'undefined' ? window : globalThis);
