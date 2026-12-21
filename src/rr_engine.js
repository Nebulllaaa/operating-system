/*
 * 进程调度引擎 —— 成员三负责部分：RR 时间片处理与就绪队列轨迹
 *
 * 统一模型（全组约定）：
 *   - 单 CPU，离散时间（时间取整数，一个 tick 为 [t, t+1) 一个时间单位）
 *   - 每个进程一段 CPU 执行（burst 已知），无 I/O、无切换开销
 *   - arrival 为非负整数，burst、时间片为正整数
 *
 * 平局 / 事件顺序（全组约定）：
 *   - 同时到达        ：按进程编号升序
 *   - SJF 时长相同    ：先到者先服务；到达也相同才按编号升序
 *   - RR 同时事件     ：按进入就绪队列的时刻排序；时刻相同按编号升序
 *   - RR 本身        ：时间片到期换下一个，没跑完的排到队尾
 *   - 全局           ：进程到达不打断当前运行进程（RR 只在时间片到期时抢占）
 *
 * RR 每个整数时刻 t 的处理顺序（成员三核心，固定四步）：
 *   1) 到期：上一 tick 有进程跑满 quantum 且未完成 → 该进程此刻入队尾；
 *   2) 到达：arrival == t 的进程此刻入队；
 *   3) 合并：1、2 都是“时刻 t 进入就绪队列”，按编号升序合并，接到队列尾部；
 *   4) 运行：CPU 空闲取队头跑一个 tick；运行中不被打断。
 */

(function (global) {
  'use strict';

  // 指标：响应 = 首次运行 - 到达；周转 = 完成 - 到达；等待 = 周转 - burst
  function computeMetrics(processes, firstRun, finish) {
    const rows = processes
      .slice()
      .sort((a, b) => a.id - b.id)
      .map((p) => {
        const response = firstRun[p.id] - p.arrival;
        const turnaround = finish[p.id] - p.arrival;
        const waiting = turnaround - p.burst;
        return {
          id: p.id,
          arrival: p.arrival,
          burst: p.burst,
          firstRun: firstRun[p.id],
          finish: finish[p.id],
          response: response,
          turnaround: turnaround,
          waiting: waiting,
        };
      });
    const n = rows.length;
    const avg = (a) => a.reduce((s, x) => s + x, 0) / n;
    return {
      rows: rows,
      avgResponse: avg(rows.map((r) => r.response)),
      avgTurnaround: avg(rows.map((r) => r.turnaround)),
      avgWaiting: avg(rows.map((r) => r.waiting)),
      maxWaiting: Math.max(...rows.map((r) => r.waiting)),
      makespan: Math.max(...rows.map((r) => r.finish)),
    };
  }

  // 甘特图转字符串，便于手算核对（空闲显示为 '-'）
  function ganttToString(gantt) {
    return gantt.map((g) => (g.pid === -1 ? '-' : 'P' + g.pid)).join(' ');
  }

  // ---------- FCFS（先来先服务，非抢占） ----------
  // 就绪队列按到达顺序（同时到达按编号）排队，一次跑完。
  function simulateFCFS(processes) {
    const ps = processes.slice().sort((a, b) => a.arrival - b.arrival || a.id - b.id);
    const firstRun = {};
    const finish = {};
    const gantt = [];
    let t = 0;
    for (const p of ps) {
      const start = Math.max(t, p.arrival);
      firstRun[p.id] = start;
      while (t < start) gantt.push({ time: t++, pid: -1 }); // 空闲
      for (let k = 0; k < p.burst; k++) gantt.push({ time: t++, pid: p.id });
      finish[p.id] = t;
    }
    return { gantt, firstRun, finish, metrics: computeMetrics(processes, firstRun, finish) };
  }

  // ---------- SJF（最短作业优先，非抢占） ----------
  // 在已到达且未完成的进程中选 burst 最短者；平局先到，再平局按编号。
  function simulateSJF(processes) {
    const done = new Set();
    const firstRun = {};
    const finish = {};
    const gantt = [];
    let t = 0;
    while (done.size < processes.length) {
      const candidates = processes.filter((p) => !done.has(p.id) && p.arrival <= t);
      if (candidates.length === 0) {
        gantt.push({ time: t++, pid: -1 }); // 空闲
        continue;
      }
      candidates.sort((a, b) => a.burst - b.burst || a.arrival - b.arrival || a.id - b.id);
      const p = candidates[0];
      firstRun[p.id] = t;
      for (let k = 0; k < p.burst; k++) gantt.push({ time: t++, pid: p.id });
      finish[p.id] = t;
      done.add(p.id);
    }
    return { gantt, firstRun, finish, metrics: computeMetrics(processes, firstRun, finish) };
  }

  // ---------- RR（时间片轮转，抢占） ----------
  function simulateRR(processes, quantum) {
    const ps = processes.slice().sort((a, b) => a.id - b.id);
    const rem = {};       // 剩余执行时间
    const arrival = {};
    ps.forEach((p) => { rem[p.id] = p.burst; arrival[p.id] = p.arrival; });

    const firstRun = {};
    const finish = {};
    const ready = [];     // 就绪队列（FIFO，存进程 id）
    const gantt = [];
    const trace = [];     // 就绪队列轨迹：每个时刻的快照

    let running = null;   // 当前运行进程 id，null 表示空闲
    let used = 0;         // 当前进程在本时间片内已用时间
    let doneCount = 0;
    let t = 0;

    while (doneCount < ps.length) {
      const expired = [];
      const arrived = [];

      // 1) 时间片到期：上一 tick 跑满 quantum 且未完成
      if (running !== null && used === quantum) {
        expired.push(running);
        running = null;
        used = 0;
      }

      // 2) 新进程到达
      for (const p of ps) if (arrival[p.id] === t) arrived.push(p.id);

      // 3) 到期进程 + 新到达进程，都是“时刻 t 入队”，按编号升序合并，接到队尾
      const entering = expired.concat(arrived).sort((a, b) => a - b);
      for (const id of entering) ready.push(id);

      // 4) CPU 空闲则取队头
      if (running === null && ready.length > 0) {
        running = ready.shift();
        used = 0;
        if (firstRun[running] === undefined) firstRun[running] = t;
      }

      // 记录本时刻快照（运行者 + 就绪队列）
      trace.push({ time: t, arrived: arrived, expired: expired, runningPid: running, ready: ready.slice() });

      // 执行一个 tick
      if (running !== null) {
        gantt.push({ time: t, pid: running });
        rem[running]--;
        used++;
        if (rem[running] === 0) {
          finish[running] = t + 1;
          doneCount++;
          running = null;
          used = 0;
        }
      } else {
        gantt.push({ time: t, pid: -1 }); // 空闲
      }
      t++;
    }

    return {
      gantt,
      firstRun,
      finish,
      trace,
      metrics: computeMetrics(ps, firstRun, finish),
    };
  }

  // 统一入口
  function simulate(algorithm, processes, quantum) {
    if (algorithm === 'FCFS') return simulateFCFS(processes);
    if (algorithm === 'SJF') return simulateSJF(processes);
    if (algorithm === 'RR') return simulateRR(processes, quantum);
    throw new Error('未知算法: ' + algorithm);
  }

  const api = { simulate, simulateFCFS, simulateSJF, simulateRR, computeMetrics, ganttToString };

  // 支持浏览器 <script src> 与 Node require 两种加载方式
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else global.Scheduler = api;

  // Node 下直接运行本文件时，执行自测（手算核对样例）
  if (typeof require !== 'undefined' && typeof module !== 'undefined' && require.main === module) {
    const cases = require('./self_test_成员三.js');
    cases.run();
  }
})(typeof window !== 'undefined' ? window : globalThis);
