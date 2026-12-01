# 人工复核队列（review queue）

更新日期：2026-11-30。基线数据：17 套题包、799 道题（2009–2025），学习包 `2026.11.26.1`（156 张记忆卡、47 篇短讲解、799 条概念映射、80 条补充解析、1 条勘误）。

## 用途与规则

本队列汇总目前所有"待人工复核"事项，供维护者安排 AI 逐项复核使用。规则如下：

- **维护者决定（2026-11-25）：独立 AI 复核通过即视同人工复核**，可以把对应内容的 `reviewStatus` 提升为已审核，也可以据此打开依赖人工复核的门槛（例如 2009 正式模考）。不能自审：写内容的 AI 或会话不能复核自己写的内容。
- 本队列只汇总已有文档写明的事实，不新增对错判断；各条目的"当前状态"均引自下列证据文件。
- 复核时先记录结论，再按项目流程修改：题包与学习包的改动走正常的升版与发布，不在复核过程中直接改线上文件。
- 发现疑似错误，把结论、证据位置和修订建议写进复核结论，由团队按流程修订。

## 一、题目与原卷

| 编号 | 对象 | 要核什么 | 证据位置 | 当前状态 | 引入来源 |
| --- | --- | --- | --- | --- | --- |
| R1-1 | cn408-2009 全部 47 题 | 逐题核对题干、选项、解析与原卷扫描件 | [逐题来源页与结论](2009-source-audit-2026-10-04.md)；[审核决定](review-results/2026-11-29-cn408-2009.md) | 已解决：维护者采纳 47/47 来源核对，仅 `2009.0-draft.3` 整包有效状态为 verified | Codex 2026-10-04/05（0c5a03c）；维护者决定 2026-11-29，本地未提交 |
| R1-2 | cn408-2022-q17 | DRAM 地址引脚数解析：来源解析把内存条总字节地址位数（512MB=2^29B → 29 位）当成单片 DRAM 地址引脚数，单片 8192×8192×8（行列复用 13+13）应为 13 根；两种口径均不含答案选项 C(26)，需对原答案页人工确认 | docs/content-quality-backlog.md（P2 未解项）；docs/learning/article-drafts-2026-11-25.md | R1-17 已处理，29 位整条字节地址、26 位单片地址、13 根复用引脚已核准，见 [review-results/2026-11-30-member-drafts.md](review-results/2026-11-30-member-drafts.md) | docs/content-quality-backlog.md、docs/learning/article-drafts-2026-11-25.md |
| R1-3 | cn408-2023-q40 | 解析称 IPv6 与 IPv4 地址空间"相差 64 位/2^64"是否为原资料错误；正确口径应为 128−32=96 位、2^96；核对勘误的地址位数之差、理论地址空间之比、原段引文和答案卷定位 | `cn408-2023/source/answers-11.jpg`（PDF page 11; answer 40）；docs/content-quality-backlog.md（P2）；勘误 `erratum:cn408-2023-q40`（私有输入 `output/supplements-release/input.json`；题版 2023.0-draft.2，段 q40-analysis，答案卷第 11 页） | 独立复核完成，见 [review-results/2026-11-30-articles-47.md](review-results/2026-11-30-articles-47.md)。通过 1，修正 0，存疑 0。 | docs/content-quality-backlog.md、docs/learning/supplements-release-2026-11-25.md、提交 6b497ef |
| R1-4 | 2024/2025 年 80 道选择题（各 40） | 逐题补写解析；2024、2025 年各 40 条补充解析已上线（批次见 R1-15、R1-16） | docs/learning/missing-explanations-2026-11-25.tsv（逐题概念对应）；docs/learning/question-supplements-design-2026-11-25.md（补充方案）；docs/learning/supplements-release-2026-11-25.md | 80 条均已上线；已由批次 R1-15、R1-16 独立复核完成（2026-11-30），修正已随成员包 2026.11.30.3 发布 | docs/content-quality-backlog.md、README.md、docs/learning/supplements-release-2026-11-25.md |
| R1-5 | cn408-2023-q05 | 来源解析文字错误：后序序列 `f, d, b, e, c, a` 中结点 `e` 左子树 2 结点（f, d）、右子树 1 结点（b），解析第 4 句误写"`fdb` 属于左子树，`e` 属于右子树" | docs/learning/article-drafts-2026-11-25-b.md"本轮新发现的题包题干与解析错误汇总" | R1-17 已处理，fd 与 b 的子树划分已核准，见 [review-results/2026-11-30-member-drafts.md](review-results/2026-11-30-member-drafts.md) | docs/learning/article-drafts-2026-11-25-b.md |
| R1-6 | cn408-2016-q27 | 来源解析概念错误：TSL 自旋锁退出临界区执行 `lock=FALSE` 时，解析写"会负责唤醒处于就绪状态的进程"；唤醒只针对阻塞态进程，解锁只是普通写内存 | docs/learning/article-drafts-2026-11-25-b.md"本轮新发现的题包题干与解析错误汇总" | R1-17 已处理，TSL 释放与自旋说明已核准，见 [review-results/2026-11-30-member-drafts.md](review-results/2026-11-30-member-drafts.md) | docs/learning/article-drafts-2026-11-25-b.md |
| R1-7 | cn408-2013-q42 | 题干漏小数点：4 元素折半查找成功 ASL 应为 `2.2`，题包题干误作"平均查找长度为 22" | docs/learning/article-drafts-2026-11-25-b.md"本轮新发现的题包题干与解析错误汇总" | R1-17 已处理，题图 22 应为 2.2；顺查 2.1，见 [review-results/2026-11-30-member-drafts.md](review-results/2026-11-30-member-drafts.md) | docs/learning/article-drafts-2026-11-25-b.md |
| R1-8 | cn408-2017-q40 | 来源解析漏判关键错点：TCP 20 是服务器端数据端口而非客户端端口，原解析仅讨论主动/被动模式，漏指端口所属端写反 | docs/learning/article-drafts-2026-11-25-b.md"本轮新发现的题包题干与解析错误汇总" | R1-17 已处理，主动模式服务器默认数据端口 20 已核准，见 [review-results/2026-11-30-member-drafts.md](review-results/2026-11-30-member-drafts.md) | docs/learning/article-drafts-2026-11-25-b.md |
| R1-9 | cn408-2020-q25 与 cn408-2022-q31 | 跨题解析口径冲突："保存 PSW"的职责归属（中断服务程序 vs CPU）两题解析说法不一致 | docs/learning/article-drafts-2026-11-25-b.md"本轮新发现的题包题干与解析错误汇总" | R1-17 已处理，2020 Q25 增澄清；2022 Q31 按本题模型成立，不增勘误，见 [review-results/2026-11-30-member-drafts.md](review-results/2026-11-30-member-drafts.md) | docs/learning/article-drafts-2026-11-25-b.md |
| R1-10 | cn408-2013-q44 | 解析将无符号数减法借位口语化写成"相减结果为负数" | docs/learning/article-drafts-2026-11-25-b.md"本轮新发现的题包题干与解析错误汇总" | R1-17 已处理，无符号比较使用 CF、ZF 已核准，见 [review-results/2026-11-30-member-drafts.md](review-results/2026-11-30-member-drafts.md) | docs/learning/article-drafts-2026-11-25-b.md |
| R1-11 | cn408-2013-q41 | 开头串行噪声（已知） | docs/learning/article-drafts-2026-11-25-b.md"本轮新发现的题包题干与解析错误汇总" | R1-17 已处理，前题图签及投票计数已核准，见 [review-results/2026-11-30-member-drafts.md](review-results/2026-11-30-member-drafts.md) | docs/learning/article-drafts-2026-11-25-b.md |
| R1-12 | cn408-2016-q20 | 解析末句"控制信号即指 PC 中的内容"疑为明显笔误 | docs/learning/article-drafts-2026-11-25.md | R1-17 已处理，PC 与控制信号的区分已核准，见 [review-results/2026-11-30-member-drafts.md](review-results/2026-11-30-member-drafts.md) | docs/learning/article-drafts-2026-11-25.md |
| R1-13 | 2019/2021/2024/2025 年 OCR 恢复解析 | I/O 误作 VO、帧误作顿、页码碎片、全半角标点等 OCR 噪声逐处核对 | docs/content-quality-backlog.md（P3） | R1-18 已处理本批四卷 23 道命中题，22 条清读已核准，2021 Q44 为虚页号误报，见 [review-results/2026-11-30-member-drafts.md](review-results/2026-11-30-member-drafts.md) | docs/content-quality-backlog.md |
| R1-14 | 2010–2025 题干配图 | 逐图检查裁切后能否判读，按图片次序核对 assetId | docs/content-quality-backlog.md（P3） | 已复核（2026-11-30 21:57，GPT 独立会话；Gemini 标注）：140 块全部处理，本页裁切 89、改指 3、移除 48、整页 0；组长补边距并限制小图放大，已重建 draft.3 本地候选，待随题包发布 | [复核报告](review-results/2026-11-30-question-crops.md)；GPT，2026-11-30 本地候选；[重跑方法](content/question-packs-draft3-2026-11-30.md) |
| R1-15（批次） | 2024 年 40 条补充解析（Q01–Q40，摩卡编写） | 逐条核对答案、逐题推导、干扰项及页码；Q20 核带宽计算口径，Q36 核来源卷时间单位错印；组长已抽查 Q05、Q12 | 私有输入 `output/supplements-release/input.json` 的 40 条 supplement（各自绑定题页和答案总表第 1 页）；草稿 `content/learning/drafts/supplements-2024-draft-2026-11-25.mjs`；草稿说明 `docs/learning/supplements-2024-draft-2026-11-25.md` | 独立复核完成，见 [review-results/2026-11-30-supplements-2024-2025.md](review-results/2026-11-30-supplements-2024-2025.md)。25 条通过，15 条草稿已修正，0 条存疑。成员包旧版摘要校验阻塞，待组长整合。 | docs/learning/supplements-release-2026-11-25.md、提交 6b497ef |
| R1-16（批次） | 2025 年 40 条补充解析（Q01–Q40，拿铁编写） | 逐条核对答案、推导和干扰项辨析；6 条 doubts 重点核：Q12、Q13、Q33 的上标在题包被展平，Q20 的 MT/s 口径，Q36 的 DHCPREQUEST yiaddr，Q37 的端口转换与 UDP 校验惯例；组长已抽查 Q07、Q23、Q38 | 草稿 `content/learning/drafts/supplements-2025-draft-2026-11-26.mjs`（每条带 sources 与 doubts）；草稿说明 `docs/learning/supplements-2025-draft-2026-11-26.md`；答案总表 `apps/web/public/content/cn408-2025/source/answers-1.jpg` | 独立复核完成，见 [review-results/2026-11-30-supplements-2024-2025.md](review-results/2026-11-30-supplements-2024-2025.md)。38 条通过，2 条草稿已修正，0 条存疑。成员包旧版摘要校验阻塞，待组长整合。 | docs/learning/supplements-release-2026-11-26.md、提交 ebd3357 |

| R1-17 | R1-2、R1-5～R1-12 所列 10 题 | 对照原图与推导；9 条新勘误，2022 Q31 原解析可成立、不增条。2013 Q42 改的是题干数字，借答案段定位；PSW 不作跨架构断言 | [逐题页码与结论](learning/member-drafts-2026-11-30.md)；`content/learning/drafts/errata-2026-11-30.mjs` 的 `sourceNotes` | 8 条通过，1 条修正通过；2022 Q31 不增勘误。本地候选可升格，字段仍为 needs-review | 作者 GPT，`86bff55`。GPT-6.2 Astra T3 子会话独立复核完成，见 [review-results/2026-11-30-member-drafts.md](review-results/2026-11-30-member-drafts.md) |
| R1-18 | R1-13 的 2019/2021/2024/2025 四卷 | 22 条 OCR 清读，用逐题原图核字符、数值与图表，不把检出标点都当错误 | [扫描范围和逐题页码](learning/member-drafts-2026-11-30.md)；同一草稿文件 `ocrNotes` | 14 条通过，8 条修正通过；2021 Q44 为误报。本地候选可升格，字段仍为 needs-review | 作者 GPT，`86bff55`。GPT-6.2 Astra T3 子会话独立复核完成，见 [review-results/2026-11-30-member-drafts.md](review-results/2026-11-30-member-drafts.md) |

## 二、答案键

| 编号 | 对象 | 要核什么 | 证据位置 | 当前状态 | 引入来源 |
| --- | --- | --- | --- | --- | --- |
| R2-1 | 46 道未标记 verifiedAgainstRebuild 的选择题（2013–2019、2022–2024 年） | 独立 AI 于 2026-11-25 对照答案页扫描图，46/46 一致，按维护者规则认作已人工复核 | [逐题证据](content-answer-verification-2026-11-25.md)、[名单](content-unverified-answers-2026-11-25.md) | 本地质量记录已补 46 个标记，640/640 已标记；只核答案键 | GPT，2026-11-30 本地候选；[逐年统计](content/question-packs-draft3-2026-11-30.md) |
| R2-2 | 答案来源 locator 与质量报告 | 在生产摘要对应的 16 套基线中查到 2 套含 assumed，2024/2025 各 40 条；答案扫描图序号 1，印刷页分别为 84、85 | [扫描图定位](content-answer-verification-2026-11-25.md)、[逐年清单](content-unverified-answers-2026-11-25.md) | 本地已修 80 条 locator；16 份质量报告分列原提取对照与独立读图补核（总计 594 + 46） | GPT，2026-11-30 本地候选；[差异报告](content/question-packs-draft3-2026-11-30.md) |
| R2-3 | cn408-2025-q6 | 图示关键词扫描误报：选项含"带权图中"被命中，实际无需配图；确认生成器按题干判定、未嵌图的处理正确 | docs/content-quality-backlog.md | 已知扫描误报，生成器处理正确 | docs/content-quality-backlog.md |

## 三、记忆卡

| 编号 | 对象 | 要核什么 | 证据位置 | 当前状态 | 引入来源 |
| --- | --- | --- | --- | --- | --- |
| R3-1（批次） | 156 张卡（80 旧卡 + 76 新卡） | 逐卡核对问答、概念及据题改写，核清 12 张已发布存疑卡与 4 个未发布候选 | content/learning/cards.tsv；原始草稿与答案页详见复核报告 | 独立复核完成，见 [review-results/2026-11-30-cards.md](review-results/2026-11-30-cards.md)。142 张直接通过、14 张修正后通过、0 张存疑。成员包构建被 11 月 26 日基线收据校验阻止，修正尚未发布 | 旧卡 `0e788a6`、新卡 `857af17`；GPT-6.2 Astra（T3 子会话），2026-11-30 本地复核与修正 |

## 四、短讲解

| 编号 | 对象 | 要核什么 | 证据位置 | 当前状态 | 引入来源 |
| --- | --- | --- | --- | --- | --- |
| R4-1 | 原 20 篇 | 正文、workedExample、commonMistake 与依据题、题包解析的一致性 | content/learning/articles.mjs | 独立复核完成，见 [review-results/2026-11-30-articles-47.md](review-results/2026-11-30-articles-47.md)。通过 14，修正 6，存疑 0。修正已随成员包 2026.11.30.5 发布（11-30 20:32）。 | docs/server/content-review.md |
| R4-2 | 第一批 12 篇（已并入，学习包 2026.11.25.3，共 32 篇） | 逐篇核对正文、示例与依据题；10 条存疑逐项确认；7 个 labPath 已随学习包 2026.11.25.5 恢复实验链接并升版 | docs/learning/article-drafts-2026-11-25.md；发布记录 docs/learning/article-release-2026-11-25.md、docs/learning/supplements-release-2026-11-25.md | 独立复核完成，见 [review-results/2026-11-30-articles-47.md](review-results/2026-11-30-articles-47.md)。通过 2，修正 10，存疑 0。修正已随成员包 2026.11.30.5 发布（11-30 20:32）。 | docs/learning/article-release-2026-11-25.md |
| R4-3 | 第二批 15 篇（已随学习包 2026.11.25.5 上线） | 逐篇核对例题、推导、引用题面和实验链接；逐条处理草稿 doubts（10 篇含存疑说明共 12 条） | docs/learning/article-drafts-2026-11-25-b.md；草稿 content/learning/drafts/articles-draft-2026-11-25-b.mjs；发布记录 docs/learning/supplements-release-2026-11-25.md | 独立复核完成，见 [review-results/2026-11-30-articles-47.md](review-results/2026-11-30-articles-47.md)。通过 2，修正 13，存疑 0。修正已随成员包 2026.11.30.5 发布（11-30 20:32）。 | docs/learning/article-drafts-2026-11-25-b.md、docs/learning/supplements-release-2026-11-25.md、提交 6b497ef |

| R4-4 | 数据结构 16 篇 | 核对例题、边界、来源映射，特别是 KMP 下标和外部归并两种模型 | `content/learning/drafts/articles-2026-11-30-ds.mjs`；每篇第 2 列为依据题，生成包 article.sources 有题版与页码 | 13 篇通过，3 篇修正通过。本地候选可升格，字段仍为 needs-review | 作者 GPT，`86bff55`。GPT-6.2 Astra T3 子会话独立复核完成，见 [review-results/2026-11-30-member-drafts.md](review-results/2026-11-30-member-drafts.md) |
| R4-5 | 组成原理 9 篇、操作系统 9 篇 | 核对计时单位、管程语义、寻道等距规则与原题适用条件 | `content/learning/drafts/articles-2026-11-30-systems.mjs`；来源同上 | 16 篇通过，2 篇修正通过。本地候选可升格，字段仍为 needs-review | 作者 GPT，`86bff55`。GPT-6.2 Astra T3 子会话独立复核完成，见 [review-results/2026-11-30-member-drafts.md](review-results/2026-11-30-member-drafts.md) |
| R4-6 | 计算机网络 21 篇 | 核对协议分层和示例；重点检查 2012 Q33 新增的 PPP 次映射、2025 Q47 仅支持安全背景而非认证原理 | `content/learning/drafts/articles-2026-11-30-network.mjs`；[外部依据和证据边界](learning/member-drafts-2026-11-30.md) | 16 篇通过，5 篇修正通过。本地候选可升格，字段仍为 needs-review | 作者 GPT，`86bff55`。GPT-6.2 Astra T3 子会话独立复核完成，见 [review-results/2026-11-30-member-drafts.md](review-results/2026-11-30-member-drafts.md) |

## 五、概念映射

| 编号 | 对象 | 要核什么 | 证据位置 | 当前状态 | 引入来源 |
| --- | --- | --- | --- | --- | --- |
| R5-1（批次） | 799 条映射，humanReviewedMappings: 0，mappedCoverage: 1 | 逐条核对 questionId→conceptIds 与题干、解析内容一致，多概念映射题重点核对 | content/learning/mappings.json；逐题证据 docs/learning/question-mapping-2026-11-20.tsv；数字 docs/learning/coverage.json（version 2026.11.25.3） | 独立复核完成，见 [review-results/2026-11-30-mappings.md](review-results/2026-11-30-mappings.md)。核对 480/799 题，397 通过、59 完整修正、24 存疑（含 1 题部分修正），实际改 60 条。组成原理、网络均扩至全科。存疑已由组长裁决（见报告“组长裁决”一节），合计改 80 条，随成员包 2026.11.30.5 发布（11-30 20:32）。 | question-mapping-2026-11-20.tsv、coverage.json |

## 六、实验预设

| 编号 | 对象 | 要核什么 | 证据位置 | 当前状态 | 引入来源 |
| --- | --- | --- | --- | --- | --- |
| R6-1 | cn408-2009-q44 | 只认原卷 parallel-5 / split-6；不声称穷尽，不实现任意微操作评分器 | [审核决定与页码](review-results/2026-11-29-cn408-2009.md) | 已解决：随指定版本整包通过，保留对照自评提示 | Codex 十月来源核对；维护者决定 2026-11-29，本地未提交 |
| R6-2 | cn408-2009-q42、q44–q47 | 采用本地自评分规则，不作官方逐分标准；Q43 的来源特例仍由使用者判断 | [审核决定与依据](review-results/2026-11-29-cn408-2009.md) | 已解决：维护者接受本地自评，不实现自动评分器 | Codex 十月来源核对；维护者决定 2026-11-29，本地未提交 |
| R6-3 | 各实验页预设徽标 | 展示关联题目的有效审核状态，不把来源题已审核当成对教学模型的认证 | `apps/web/src/components/LabExhibit.tsx`、`apps/web/src/pages/CpuLabPage.tsx` | 已按 R1-1 更新 2009 徽标 | Codex 2026-11-29，本地未提交 |

## 七、其他

| 编号 | 对象 | 要核什么 | 证据位置 | 当前状态 | 引入来源 |
| --- | --- | --- | --- | --- | --- |
| R7-1 | 题包与学习包整体状态 | 区分原始 reviewStatus 和版本绑定决定 | docs/server/content-review.md；docs/learning/coverage.json；R1-1 | 原始状态未改；2009 指定版本整包有效状态为 verified，其余题包及学习包不沿用 | docs/server/content-review.md、docs/learning/coverage.json；维护者决定 2026-11-29 |
| R7-2 | README 口径 | README"内容复核与学习分析"节写"799 道题、156 张记忆卡和 20 篇原创短讲解"，与 article-release-2026-11-25.md/coverage.json 记录的 32 篇不一致 | README.md；docs/learning/article-release-2026-11-25.md；docs/learning/coverage.json | 已更新（2026-11-30，README 与学习包 2026.11.30.1 一致） | 本清单对比 |

## 如何复核

复核 AI 应读的文件（按类别）：

- 规则与总览：`AGENTS.md`、`docs/server/content-review.md`、`docs/content-quality-backlog.md`
- 题目：`apps/web/public/content/<年份>.json`（大文件，先确认字段再用脚本取数，勿整篇打印）；线上 `/review/2009` 工作台；`docs/2009-source-audit-2026-10-04.md`
- 答案键：`docs/content-answer-verification-2026-11-25.md`、`docs/content-unverified-answers-2026-11-25.md`
- 记忆卡：`content/learning/cards.tsv` 及上表引用的卡片文档
- 短讲解：`content/learning/articles.mjs`、`content/learning/drafts/articles-draft-2026-11-25*.mjs` 及上表引用的讲解文档
- 概念映射：`content/learning/mappings.json`、`docs/learning/question-mapping-2026-11-20.tsv`、`docs/learning/coverage.json`

结论写到哪里：建议在 `docs/review-results/` 目录下按日期命名新建文件（如 `docs/review-results/2026-11-25-<主题>.md`），逐条写明：编号（对应本队列）、对象、结论（一致 / 不一致 / 无法判定）、证据（文件路径与来源页/locator）。此为建议，本清单不创建该目录。

必须遵守的规则：

1. 复核结论写入 `docs/review-results/`，写明复核者（模型或会话）、时间和结论。复核通过视同人工复核；提升 `reviewStatus`、修订题包或学习包时，按项目流程发版（学习包与题包都有独立版本，修改须升版）。不能自审。
2. 不修改题包（`apps/web/public/content/*.json`）与学习包源文件（`content/learning/`）。
3. 改答案键必须有两份独立证据，例如原卷答案页加上独立推导，并写进复核结论；其余疑似错误写清修订建议。
4. 引用证据必须给出文件路径与来源页/locator。
5. 大 JSON 不整篇打印，数字用脚本计算。
