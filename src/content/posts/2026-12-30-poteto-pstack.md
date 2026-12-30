---
published: 2026-12-30
title: "Lauren Tan 的 pstack 里，有个只写了一句话的 Skill"
description: "从 Lauren Tan 的几次访谈聊到 pstack。让 AI 复述一遍需求，然后拿 36 组输入试试，看看一句听起来完全正确的话能放过什么样的 Bug。"
category: "笔记/AI"
tags: ["AI", "Agent", "pstack", "软件测试"]
image: "https://gcore.jsdelivr.net/gh/RUI-debug769/image-host@ec271b31eb5d083de21f47d116d0ba4ffa5ee1f7/images/post-covers/neuro-evil-through-screen-owo-uou.jpg"
epigraph: {"author": "Lauren Tan", "work": "pstack README", "url": "https://github.com/cursor/plugins/blob/main/pstack/README.md#pstack", "original": "if you want to go fast, go deep first.", "translation": "想做得快，先把问题钻透。"}
---

假设我跟 AI 说，帮我修一下缓存，时钟往回拨以后，后写进去的东西不能比先写进去的更早过期。

它复述了一遍，理解得完全正确。然后交给我这么一行代码。

```python
second.expires = first.expires
```

我好像也没法说它没听懂。两个东西同时过期，后面那个当然不会更早过期。

麻烦的是，假如第一项还有一秒过期，我刚存进去的东西也就只能活一秒了。

## 她为什么还在让 AI 复述

[Lauren Tan](https://x.com/poteto) 在网上叫 poteto，中文社区一般叫她土豆姐。她参与过 React Compiler 的开发，最近几次访谈聊得比较多的是她和团队在 Grok Bot 上怎么用 AI 写代码。大家说的那个 poteto 库叫 [pstack](https://github.com/cursor/plugins/tree/main/pstack)，放在 Cursor 的插件仓库里。

她在 [9 月的演讲](https://x.com/poteto/status/2102050467505430555)里说自己上个月把 2,500 个 PR 发到了生产环境。到了 [12 月的 Latent Space 访谈](https://latent.space/p/deep_dive_on_grok_bot_1_0_lauren_tan_matt_palmer_spacexsi/)，数字变成了一万一。这里得停一下。后一个数统计的是整个团队一个月合并的 PR。按她的估计，花在新功能上的还不到两成。修 Bug、磨细节、提高可靠性、做性能优化，才占了大头。

我对这两个数没什么直觉。把一个改动拆成十个 PR，和把十个改动攒成一个 PR，到底哪个快，光数 PR 也看不出来。倒是节目从 15 分 27 秒聊到 17 分 22 秒，话题从一万一千个 PR 转到了一个一句话就能写完的 Skill。

我去翻了下 [`in-your-own-words` 的源码](https://github.com/cursor/plugins/blob/main/pstack/skills/in-your-own-words/SKILL.md)。去掉文件头，正文翻译过来就是这么一句。

> 用你自己的话说一遍，你觉得用户的目标是什么，他想解决什么问题。

我感觉这里有个很微妙的区别。假如让 AI 重复我刚才说的话，它很容易把“不能更早过期”原封不动地还给我。我读着挺顺，毕竟这句话就是我写的。

但假如它说，**我准备让这两项同时过期**，我马上就知道少说了一件事。

所以我会更愿意在她这句话后面再加一句。

> 给我举一个例子。按你的理解，改完以后，用户在这个例子里会看到什么？先别写代码。

假设缓存原本是按写入时刻加上存活时间来算的。第一项第 0 秒写入，第二项第 9 秒写入，存活时间都是 10 秒。第二项第几秒过期？

这时候回答 10 还是 19，比问它三遍有没有理解我的需求都管用。

## 把时钟往两个方向各拨一次

这个例子有个原型。我在[上一篇工作流实验](https://murdok.me/posts/2026-12-14-agent-workflow-verification/)里拿 Python 的 `cachetools` 做过一道回归题。它清理过期项时顺着链表往后走，遇到第一项还没过期就停下来。之所以敢停，是因为后面那一串东西的到期时间都不会更早。

现在把时钟从第 5 秒拨回第 0 秒。第一项的到期时间是 15，第二项按写入时间加 10 算出来是 10。到第 12 秒，清理程序看见第一项还活着就停了。第二项明明已经过期，却躲在了第一项后面。

只要拿这个回拨的例子去试，开头那行代码修得相当漂亮。第二项也在第 15 秒过期，恰好符合原来那道题的要求。**得把钟往前拨一次，才知道这个修回拨的补丁有问题。**

12 月 10 日，Lauren 和 Matt Palmer [聊软件工厂和反馈](https://www.youtube.com/watch?v=7_kbBlaCQ9k&t=2103s)。聊到第 35 分钟，她举了个例子，假设数据库延迟原来是 100 毫秒，想降到 10 毫秒，Agent 得有办法自己量出动手前后的差别。再过一分钟，两人聊到了基于性质的测试。你可以告诉程序，无论喂进去什么样的输入，有些事情都应该成立，然后让它自己去找反例。

我把刚才的问题缩小了一点。只写两项，计时器两次读数都只能取 0 到 5 的整数，一共 36 种情况。检查两件事。

1. 第二项的到期时间不能排到第一项前面，否则清理程序可能提前停下。
2. 第二项的到期时间不能早于它自己的写入时刻加 10，否则正常走动的钟也会平白吃掉一截存活时间。

```python
from itertools import product

def check(adjust):
    bad_order = early = 0
    for a, b in product(range(6), repeat=2):
        first = a + 10
        second = adjust(b + 10, first)
        bad_order += second < first
        early += second < b + 10
    return bad_order, early

print(check(lambda due, prev: due))
print(check(lambda due, prev: prev))
print(check(max))
```

跑出来的两列数，分别是违反这两条要求的次数。

| 怎么定第二项的到期时间 | 顺序颠倒 | 存活时间缩水 |
| --- | ---: | ---: |
| 自己的写入时刻加 10 | 15 | 0 |
| 照抄第一项 | 0 | 15 |
| 取两者中较晚的时间 | 0 | 0 |

我挺喜欢这两个 15。36 种情况里有 6 种两次读数相同，剩下的一半往前走，一半往回走。修完以后，Bug 从表格左边挪到了右边。假如我只把第一列交给 AI 做优化目标，它已经可以跟我报喜了。

再看一眼最后一行。把 `max` 换成一个足够大的常数，比如每一项都在第十亿秒过期，这 36 组也能全过。

还少了一句话。**在满足前两条的前提下，尽早过期。** 这才把答案限定到了两个下界中较大的那一个。至于时钟回拨时究竟该不该延长存活时间，得看缓存打算怎么定义过期。这里沿用了原题的约定。

这次跑的是三种到期时间算法，没跑整个缓存库，也没拿 pstack 和别的工具做对照。开头的坏补丁是我为这个例子写的。

## 翻一遍 pstack，我会先拿走哪几样

她在 [pstack 的 README](https://github.com/cursor/plugins/blob/main/pstack/README.md) 里给的上手顺序很短。先用 `/setup-pstack` 选模型和推理预算，再把具体任务交给 `/poteto-mode`。想看看它怎么修 Bug，可以直接读[这份操作说明](https://github.com/cursor/plugins/blob/main/pstack/skills/poteto-mode/playbooks/bug-fix.md)，从复现一路读到怎么拿运行结果证明修好了。

如果用 Cursor，可以在对话里输入 `/add-plugin pstack`。Claude Code 里分两步装。

```text
/plugin marketplace add cursor/plugins
/plugin install pstack@cursor-plugins
```

Claude Code 会给命令加上插件名，比如 `/pstack:poteto-mode`。下面沿用 Cursor 里的短名字。

**还说不清要做什么的时候**，我会先用 `/in-your-own-words`。如果连我自己也不知道该把哪些条件写进去，就用 `/sharpen`。这个 Skill 有一点我很喜欢，它改完提示词就停。能做个小实验决定的事，留给 Agent 去试。碰到两种结果都讲得通的地方，才轮到我选。比如时钟回拨以后，我愿不愿意让一条缓存多活五秒。

**已经有补丁的时候**，我会跳过让它再写一版的步骤，直接试 `/interrogate`。它让不同模型去找这个改动哪里会坏，要求把怀疑跑出来。拿上面的例子，我会把任务写成这样。

> 这份补丁已经通过了时钟回拨的回归测试。请找一组不回拨的输入，让新旧版本表现不同。给出两次写入的时刻、读取时刻和实际读到的值。如果有差异，对照原有接口约定判断哪一个行为应该保留。

如果我手里连一个解法都没有，想让几个 Agent 分头试同一道题，再从各自的方案里挑有用的部分，才会用到 `/arena`。不过，让三个模型各写一个补丁，最后都只拿表格左边那一列打分，我觉得还不如匀出一个来想想右边那一列。

**同一个毛病第二次出现的时候**，我会回头看她 [9 月演讲的末尾](https://blog.hyperindex.org/poteto-2000-prs-a-month-trust-agents/)。能不能换个数据结构，让这种错误根本写不出来？如果做不到，静态检查能不能拦住？剩下的再考虑放进规则、代码评审和 Skill。项目里连怎么验证都还得靠人一遍遍解释，可以从 `/create-verification-skill` 开始，把跑哪条路径、看什么结果留在项目里。

拿缓存来说，写入和更新如果各算一次到期时间，我就得提醒 AI 两次。把它们收进同一个函数，再把刚才那两个方向的例子留在函数旁边的测试里，下次换个根本没装 pstack 的 Agent，也能知道自己改坏了什么。

开头说，假如 AI 把两项的到期时间设成一样，我没法说它没听懂。

现在我倒希望它早点把这句话说出来。最好在我还来得及补一句“等一下”的时候。
