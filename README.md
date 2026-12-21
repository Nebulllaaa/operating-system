# 进程调度策略的比较与验证（题目一）

单 CPU 离散时间模型下，比较 FCFS、非抢占 SJF 与 RR，回答两个问题：平均等待更优是否意味着每个进程都更好？时间片大小如何影响首次响应与完成时间？

## 一、目录结构

```
src/                        演示页面与引擎（部署用，仅这三个文件）
  index.html                三视图页面：调参运行 / 逐进程对照 / 结论与证据
  rr_engine.js              RR 引擎（成员三），提供 Scheduler，含就绪队列轨迹
  fcfs_sjf_engine.js        FCFS/SJF 正式引擎（成员二），提供 FcfsSjf
tools/                      自测、反例扫描与参照实现（不部署）
  self_test_成员二.js        109 项断言 + 2000 例随机对拍
  self_test_成员三.js        RR 手算样例断言 + 两时间片对比
  counterexample_scan.js     确定性穷举反例扫描
  fcfs_sjf_engine.js         供上述脚本 require 的副本
  rr_engine.js               供上述脚本 require 的副本
  rr_engine_参照_成员三.js    对拍参照实现
report/                     小组报告.docx
experiments/                案例数据、人工核对、程序原始输出
llm_records/                大模型交互记录
individual/                 个人分析
```

## 二、演示

- **本地**：双击 `src/index.html`（三个 js 与它在同一目录，无需服务器）。
- **在线**：把 `src/` 下三个文件上传到 Cloudflare Pages（Workers 和 Pages → 创建 → Pages → 上传资产），得到 `*.pages.dev` 网址。
- **页面功能**：载入四个内置案例或自定义进程表（案例1/2/3 默认 q₁=2、q₂=4；案例4「成员一手算核对」自动设为 q₁=2、q₂=3，切换案例会带回各自默认时间片）；切换 FCFS / SJF / RR(q1) / RR(q2)；查看甘特图、就绪队列轨迹、逐进程指标与四算法对照矩阵；导出证据 JSON。
- **现场验收玩法**：改一个到达时间或时间片 → 先口头预测 → 运行 → 用「与上次运行对比」表逐进程核对。

## 三、实验复现（命令行）

需要 Node.js（已在 v22 验证），在 `tools/` 目录执行：

```bash
node self_test_成员二.js        # 期望：断言通过 109 项，失败 0 项
node self_test_成员三.js        # 期望：手算样例、两时间片对比全部 PASS
node counterexample_scan.js    # 穷举 3,111,696 组输入
```

原始输出已归档在 `experiments/自测与反例输出/`。

**依赖说明**：无第三方依赖，纯原生 JavaScript。浏览器为 ES5+ 即可；Node 脚本用 CommonJS，无需 npm install。

## 四、模型与规则约定

- 输入：`[{id, arrival, burst}]`，id 正整数、arrival 非负整数、burst 正整数，每例 3–6 个进程。时间片为正整数。
- 输出：甘特轨迹、首次运行、完成时刻、逐进程指标（响应／周转／等待）、平均值、最大等待、makespan。
- 指标：响应 = 首次运行 − 到达；周转 = 完成 − 到达；等待 = 周转 − 执行时长。
- 平局：同时到达按编号升序；SJF 时长相同先到先服务、再按编号；RR 到期与到达同为「时刻 t 入队」，按编号升序合并接队尾。
- RR 每时刻固定四步：到期入队 → 新到达入队 → 合并排序 → 运行一个 tick。到达不抢占。
- 简化：无 I/O、无切换开销、执行时长已知。结论仅在已测输入与穷举范围内成立。

## 五、源码一致性

`src/` 中两个引擎与成员二、成员三原始交付逐字节一致（已用 sha256 核对），`index.html` 通过两行覆盖把 FCFS/SJF 切到成员二正式实现，RR 仍用成员三引擎。`tools/` 中的副本仅供脚本 require，不参与页面部署。
