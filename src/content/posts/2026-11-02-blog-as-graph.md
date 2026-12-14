---
title: "五十四个提交之后，博客变成了一张可以互相引用的图"
published: 2026-11-02
category: "项目"
tags: ["建站", "知识管理", "自动化", "开源"]
description: "这一周没有写几篇文章，主要在改房子：换主题、上思考专栏、做全站双链、把日报搬进 Actions，还有两个静默失败教给我的事。"
lang: "zh-CN"
draft: false
epigraph:
  original: "The oldest page on this site acquired a new neighbour this morning."
  translation: "今天早上，站里最老的那一页多了个新邻居。"
  author: "Murdo"
---

这一周 `backup-blog` 仓库里落了五十四个提交，但没有几篇是"写作"——大部分时间在改房子。博客换了一套新主题（Shirone，Astro 7 + Svelte 5，按 Material 3 Extended 的规范重搭组件），名字没变，还是 MUR DOS LOG。10 月 27 日的 moment 里只留了一句：博客搬进了新房子。雨还在下。

下面按四段写：这周改了什么、一个反复权衡过的决策、两个静默失败的坑、下周要补的洞。

## 一、这周改了什么

**「思考」专栏上线。** 102 篇：50 位思想家，每人两篇，《什么是学习》和《怎么学习》；另外两篇的主角不是人，是一个叫「装不懂的听众」的角色——费曼学习法的另一半。名单跨度很大：西蒙、费曼、图灵、冯·诺依曼、香农、明斯基，也有孔子、王阳明、华罗庚，还有 Karpathy、LeCun、Hinton、梁文锋这些当代名字。

**全站双链。** `[[wikilink]]` 现在会渲染成站内链接，文章底部有反链面板，`/graph/` 是一张全站关系图。这个写法受 Karpathy 那套 LLM wiki 的启发：知识不该只是一排按时间倒序的日志，而是一张能互相指认的网。导航里的 Wiki 入口现在直接落到图谱页。

**前沿日报搬进站点，也搬进了云端。** 新增 `/reports/` 专栏，日报和周报按日期归档，详情页用和邮件一致的暖陶暗色面板。生成逻辑从本机挪到 GitHub Actions：每天定时抓 RSS，交给 ARK 模型整理，再通过 QQ SMTP 发一封 HTML 邮件。顺手补了三样东西——赛事板块（Devpost 与赛氪，黑客松只挑线上和杭州附近的）、`--catchup` 补漏、`--resend` 重发已归档的报告。

**frontier-report 一周从 0.2.2 走到 0.4.3。** 七个版本：HN 抓取换成 Algolia API（AI 关键词 + 24 小时时间窗，Firebase 兜底）、接入豆包搜索 MCP、抓取与生成分离开、断网兜底与生成重试降级、恢复赛事板块、外国专有名词保留原文不做音译。

**边角几件事。** 评论区换成黑白漫画手账主题，明暗两版各写了一套 CSS；访问统计从不蒜子换到自建 GoatCounter 信标；新仓库 `backup-shared-memory` 给 Claude Code 和 WSL 里的 dsh 建了一层共享记忆（7 个关于"我这个人"的事实，加一份桥接协议）；《解密 DeepSeek》课程的期末大作业也在这周交了——实验报告、制作说明、AI 交互记录一起归档，GitHub Pages 镜像同步上线。

## 二、一个决策：让思想家说第一人称，但不许伪造

思考专栏最容易被质疑的地方不是文笔，是声音。

让模型模仿一位已经去世的人写"我"，稍不注意就变成替他发言。所以专栏从第一篇起就有一条硬规则，印在每篇开头的「阅读约定」里：

> 本篇第一人称叙事是视角重构，用于组织其思想，不是本人原话；引用块中的引语才有可溯源出处。

落到结构上是三件事：frontmatter 里写 `voice: reconstructed-first-person`；`source` 字段注明依据的是哪批著作与演讲；引语一律进引用块，中英对照，标书名和年份。正文可以是"我想告诉你的不是机器有多神奇"，但只有引用块里的话，才允许被当成"他说过"。

这条规则不是提示词里写一句"请不要编造"就够的。提示词是软约束，模型会在两千字之后忘掉它；结构是硬约束——哪一段允许重构、哪一段必须原文，渲染层和审稿时都能查。

网上现在有大量"某某说"其实是模型写的。把重构关进一个明确标注的区块里，比事后道歉便宜得多。

## 三、两个静默失败的坑

**坑一：push 成功不等于上线。** Actions 里用 `GITHUB_TOKEN` 提交日报，这个 push 事件不会触发另一个部署 workflow——GitHub 的防递归规则。于是每天日报都"提交成功"，站点却停在前一天。修法是提交之后显式派发一次部署（`workflow_dispatch`）。这件事改了我一个习惯：自动化流水线里，每一步都要有一个能被看见的结果，"命令没报错"不算结果。

**坑二：统计脚本放错地方，等于没放。** 访问统计先是不蒜子出故障，换 GoatCounter 之后发现 `gc.zgo.at` 在国内打不开，只好自建信标。更隐蔽的是第二个问题：把统计脚本注入进文章 HTML 里，它根本不执行——那个位置不会跑 script。脚本最后挪进 `Footer.astro`，全站每页才真的开始计数。顺带修了 Giscus 自定义主题被 CORS 拦掉的问题，改走 jsDelivr。

两件事的共同点：失败没有声音。页面还是 200，提交还是绿的，只有数字不对。

## 四、下周

不是许愿，是待办：

- 给 `/reports/` 加 RSS。日报现在只能刷网页、不能订阅，这不对。
- 把思考专栏的引语核验表公开：哪一句、出自哪本书、哪一版、哪一页。核过的才标"已核实"。
- 日报去重：同一篇论文被三家媒体转述时只留一手来源，其余降为脚注。
- 收掉主题里几处移动端排版问题。

## 项目地图

| 项目 | 一句话 | 仓库 |
| --- | --- | --- |
| open-cognitive-os | 开放认知操作系统：把认知架构写成可运行的规范 | [open-cognitive-os](https://github.com/RUI-debug769/open-cognitive-os)（私有，整理后公开） |
| cria-research-lab | 科研论五步法的 AI 研究实验室 | [cria-research-lab](https://github.com/RUI-debug769/cria-research-lab) |
| ai-brain-tools | 数学 × 脑科学的五个小工具 | [backup-ai-brain-tools-v2](https://github.com/RUI-debug769/backup-ai-brain-tools-v2) |
| frontier-report | AI 前沿日报/周报：自动抓取、整理、发信 | [frontier-report](https://github.com/RUI-debug769/frontier-report) |

博客本身在 [murdok.me](https://murdok.me)，源码在 [backup-blog](https://github.com/RUI-debug769/backup-blog)。
