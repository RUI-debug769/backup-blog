---
title: "一个内核，多种学习法：把学习场景做成可热插拔的「Region」"
published: 2026-10-18
category: "项目"
tags: ["项目", "AI", "学习"]
description: "Seeker / Learning Region Market：基于 dsh 二次开发的自学环境——完整学习场景封装成可热插拔的 Region，由市场按谱系策展。用两个异质 Region 证明同一内核能承载完全不同的学习法。"
lang: "zh-CN"
draft: false
epigraph:
  original: "What must a classroom leave behind so that another can take its place?"
  translation: "一间教室要留下些什么，下一间教室才能接着上课？"
  author: "Murdo"
---

学机器学习论文用一个 App，刷题用一个 App，辩论练思维再换一个 App——每个学习产品都从零重造模型接入、记忆、UI，而"学法"本身反而被钉死在产品里。换个学法，就得换整个世界。

**Learning Region Market**（Seeker，2026AIC 参赛作品）把这件事反过来：造一个自学环境**内核**，把完整的学习场景——人格、协议、工具、布局——封装成可热插拔的 **Learning Region**，由 Region Market 按谱系策展。学法变成插件，内核只负责装载、隔离、记忆。

## 核心思路：内核与学法分离

怎么证明内核真的能承载"异质"学习法，而不是只能套一类模板？答案是初赛内置两个故意差别巨大的 Region：

- **Paper Debugging（做深）**：给你一篇经典论文的可运行复现，但里面埋了错。你调试它、对照论文数值修好它——在"修"的过程中把论文吃透。
- **Olympia（做窄）**：异见辩论圈（后来独立成了[奥林匹亚项目](/posts/2026-10-18-olympia)），只练一件事：和一个总是反对你的院友把问题吵清楚。

演示链路的题眼在**跨区连续性**：在 Paper 区读论文时产生一个 claim，带着它切到 Olympia 区开辩论，学习者档案（Learner Profile）和收件箱全程跟随——学法可以切，学习记忆不断线。

## 具体实现步骤

**1. M0 Spike 先问四个生死问题。** 大项目第一天不写功能，先验证：fork dsh 在 monorepo 内增量开发可不可行？Cordis 插件机制能不能直接当 Region 边界？浏览器内 Pyodide 跑论文复现兼不兼容构建？热切换的"冻结—恢复"能不能做？四个 GO 拿到才排后面的一切。

**2. fork dsh → 同一 pnpm monorepo 增量开发。** 代码级勘察先行：dsh vendored 的 Cordis 4 提供 `ctx.isolate()` 作用域隔离（Region 边界的原生抓手）、Schemastery 配置 schema、plugin-hmr 热替换基座。Region = Cordis 插件包（manifest + 人格 + 协议 + 工具 + 布局），不引入第二套插件机制；manifest 双轨定义（Schemastery 运行时 + JSON Schema 对外规范）。

**3. 快照与确定性回放。** Region 切换不是关掉重开：事件流持久化 + 冻结快照，切走再切回状态无损；同一份事件流可以确定性回放——这也是评测和调试的基座。

**4. 浏览器内复现三篇经典论文（Pyodide）。** 三篇演示候选包，数值全部本地实测对账：Sutton 1988（TD 学习 RMS 0.053 < 监督学习 0.093）、Ng & Jordan 2002（小样本生成式胜、大样本判别式反超）、Vermorel & Mohri 2005（ε-greedy 0.606 > UCB 0.579，与论文"UCB 经验不占优"一致）。每个包附"可争议点"和诚实标注（自撰简化复现），浏览器里一键批跑对照。

**5. 故障注入 + eval，不信"能跑就行"。** 5 类故障注入（模型超时、格式错误、快照损坏等）全部验证降级正确；75 个测试全过；Vite 生产构建通过。

## 参考了什么思想

- **插件化架构**：VS Code 与 Cordis 式插件模型——内核极小、能力皆插件，Region 是这一思想在"学习法"上的投影。
- **Learning by doing / 费曼学习法**：Paper Debugging 的底层信念是"我不能修好的，我不理解"——复现—破坏—调试—对账，比逐页精读更接近真懂。
- **异见学习**：Olympia 区把"被反驳"设计成学习机制（详见 Olympia 篇）。
- **事件溯源与确定性回放**：学习过程是事件流，快照可冻结、过程可重放——从金融系统和游戏引擎借来的工程思想。
- **混沌工程**：故障注入不是找茬，是给"演示当天不出事"买保险。

## 现状与待补

M0–M5 里程碑全部完成（一天冲刺完 12 天的排期，留给评审前缓冲）：内核、市场层、双 Region、回放、评测全部就绪，视频分镜与解说词已备。待补：演示论文三选一定稿、3 分钟录屏（无需出镜，旁白+字幕）、竞赛平台提交。

---

学习法的战场不该在 App Store，该在一个能热插拔的内核里。
