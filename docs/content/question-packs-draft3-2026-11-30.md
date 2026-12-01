# 2010–2025 题包 draft.3 与学习包重新绑定

2026-11-30，16 套本地候选已用 Gemini 原稿重建并通过本地发布演练。原稿有 97 道题、140 个题干图片块，其中 89 个加框、51 个保留整页。当前候选已删除 163 行页脚，并恢复两道题的文字选项。独立裁切复核完成后，由组长用下列命令重建最终候选。2009 仍为 `2009.0-draft.3`，其正式模考沿用原绑定。本次涉及内容版本，应用、数据库 schema、用户数据版本与备份格式均沿用现行合同。

## 每年实际差异

基线的每年 manifest SHA-256 均由原始内容重新计算，并与 11-30 学习包发布前的生产目录快照核对。公开副本和本地生成副本改前、改后分别逐字相等。每年 47 道题和 manifest 从 `YYYY.0-draft.2` 升到 `YYYY.0-draft.3`。下表标记数仅指质量记录中由 `false` 改为 `true` 的 `verifiedAgainstRebuild`。

| 年份 | 新增标记 | 修正答案 locator | 年份 | 新增标记 | 修正答案 locator |
|---|---:|---:|---|---:|---:|
| 2010 | 0 | 0 | 2018 | 5 | 0 |
| 2011 | 0 | 0 | 2019 | 1 | 0 |
| 2012 | 0 | 0 | 2020 | 0 | 0 |
| 2013 | 6 | 0 | 2021 | 0 | 0 |
| 2014 | 5 | 0 | 2022 | 1 | 0 |
| 2015 | 5 | 0 | 2023 | 7 | 0 |
| 2016 | 10 | 0 | 2024 | 1 | 40 |
| 2017 | 5 | 0 | 2025 | 0 | 40 |

46 个标记与 11-25 独立复核记录逐题匹配了题号和答案字母。每年质量报告明确区分原生成器对照和独立读图补核，16 年合计 594 + 46 = 640。题目答案、整题审核状态和扫描图均保持基线值。[复核表与读图依据](../content-answer-verification-2026-11-25.md)

旧待办写了 13 套含推断定位，基线中实际只有 2024、2025 两套，与 11-25 清单相符。已将两年的选择题 `source.answer.locator` 改为 `answers-1.jpg (printed page 84); answer N` 和 `answers-1.jpg (printed page 85); answer N`。`pages: [1]` 仍指扫描序号。补丁逐年还原允许的差异后深比全部题包及质量记录，详细题号、候选内容摘要和文件摘要见[机器报告](../../output/question-packs-draft3-2026-11-30/report.json)。

## 页脚和文字选项

工具对题干和选项的文本、表头和单元格、代码等逐行匹配三种原卷页脚。长标题加括号页码共 101 行，短标题加括号页码共 52 行，长标题加紧凑页码共 10 行。只处理整行及紧邻的空白；页脚若在正文中间，保留上下文及下一行缩进。生成后逐题重扫，残留 0 行。163 行来自 163 题，其中题干 111 行、选项 52 行。报告的 `years[].footers` 逐题列出 ID 与行数。

| 年份 | 删除行数 | 年份 | 删除行数 | 年份 | 删除行数 | 年份 | 删除行数 |
|---|---:|---|---:|---|---:|---|---:|
| 2010 | 10 | 2014 | 10 | 2018 | 10 | 2022 | 10 |
| 2011 | 9 | 2015 | 10 | 2019 | 10 | 2023 | 10 |
| 2012 | 10 | 2016 | 11 | 2020 | 11 | 2024 | 11 |
| 2013 | 10 | 2017 | 10 | 2021 | 10 | 2025 | 11 |

以下两题原先每个选项都是 `选项 X 为图示，请通过来源页对照原卷作答。`，其中 X 为 A、B、C、D。逐题覆盖先校验四段占位原文和题干末行，再去掉末行并写入四个选项。报告的 `optionOverrides` 保留逐项原文、新文和答案 ID。

| 题目 | 从题干移出的原文 | 新 A / B / C / D | 答案 ID |
|---|---|---|---|
| 2011 Q10 | `A. 顺序存储B. 散列存储C. 链式存储D. 索引存储` | 顺序存储 / 散列存储 / 链式存储 / 索引存储 | A |
| 2019 Q24 | `A. 仅I B. 仅III C. 仅I、II D ．I、II、III` | 仅I / 仅III / 仅I、II / I、II、III | C |

两题的整页图片由裁切清单控制，Gemini 原稿对它们均为 `[null]`。复核稿可用 `["remove"]` 去掉整页。2010 Q03 和 2017 Q08 仍用图示选项。裁切复核者已对照原卷确认这两题的选项文字。

逐题文字修正（`textRepairs`）在页脚清理之后执行，每条要求原文在题面文字里恰好出现一次，报告字段为 `textRepairs`。目前只有一条，来自裁切复核：2023 Q33 题干的 `（注：M=106）` 是 OCR 丢了上标，原卷第 3 页为 `（注：M=10⁶）`。改正后，该题第 3 页整页图不再需要。

## 综合题科目

导入器原先默认综合题按 41–42 数据结构、43–44 组成原理、45–46 操作系统、47 网络排列，但 2014、2016、2019 三年的原卷顺序不同。组长 11-30 23:20 浏览器验收时发现 2014 Q43（OSPF 路由表）标成了组成原理。成员学习包的映射科目来自概念，一直正确；题库筛选、错题本、统计和每日四科轮换读的是题包 `subject`，所以会错。

draft.3 一并修正 11 题，目标科目与已复核的映射逐一相同。每题改 `subject` 与 `knowledgePointIds` 里的科目节点，本题 `topic-YYYY-qNN` 知识点改 `subject` 和 `parentId`，质量记录的 `subject` 同步。报告字段为 `subjectRepairs`。修正后 17 套 799 题的题包科目与映射科目全部一致。`build-year.mjs` 的 `subjectOf` 也按年份写入这三年的顺序，以后重新导入不会再错。

| 年份 | 题号与新科目 |
|---|---|
| 2014 | Q43 网络、Q45 组成原理、Q47 操作系统 |
| 2016 | Q41 网络、Q43 数据结构、Q45 组成原理、Q47 操作系统 |
| 2019 | Q43、Q44 操作系统，Q45、Q46 组成原理 |

## 学习包和进度

与冻结的生产成员 `.5` 逐字段比对，752 条映射连同内层 `source` 重新绑定，152/156 张卡、102/102 篇讲解引用了新版题目。所有卡片和讲解沿用原条目版本。生成器仅在比较 `sources[]` 时忽略 `questionContentVersion`；来源题号、顺序、文档摘要、页码、locator 和正文仍参与比较。`parseLearningPack` 继续逐条校验引用必须匹配包内映射。112 条补充条目（80 条补充解析、32 条勘误）及各自来源重新绑定，条目版本统一为 `2026.11.30.7`。2023 Q40 引文与修订文字均沿用 `.5`。

| 用途 | 版本 | 包内 SHA-256 |
|---|---|---|
| 成员候选 v2 | `2026.11.30.7` | `0183ec867c8efccfeda83594854eeeb72c364d8f564c85985adb359c99e405b9` |
| 静态候选 v1（32 篇） | `2026.11.30.3` | `02fb083123ba779f299ef4238cf41bb15ef40d7302d2102633063186391c7233` |
| 成员回退 v2 | `2026.11.30.8` | `fe21febd32c98ca6e725ef5b92025e9634bd7cb50716745d438d5c67614c300a` |

客户端按 `(cardId, cardVersion)` 回放评分。用实际 `.5 → .7 → .8` 的 IndexedDB 仓储安装测试中，`card-ds-01` 保留评分事件、复习间隔和次日到期安排。以上针对公共卡；历史作答仍绑定原题版，维护者已接受旧题版作答不计入新题版。已保存的个人副本同样保留其原来源绑定，本次没有迁移用户数据。[客户端回执](../../output/question-release-2026-11-30/local-client.json)

## 裁切复核后重建

从仓库根用 PowerShell 7 运行，任一步失败即停止。复核人确认图号、图例、条件均可判读后，组长使用同一路径上的复核稿执行全段。

```powershell
$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true
node --import tsx tools/content-importer/src/question-packs-draft3.mjs --crops content/question-crops.json
npm run content:validate
npm run learning:build
npm run learning:check
node --import tsx output/question-release-2026-11-30/prepare.mjs
node --import tsx output/question-release-2026-11-30/rehearse.mjs
```

清单以题目 ID 为键，数组按冻结 draft.2 题干里的图片块顺序填写，每图一项。未列出的题保留基线图片。

| 清单项 | 对原图片块的操作 |
|---|---|
| `null` | 保留整页及原 alt。 |
| `{assetId,x,y,width,height}` | 原 `assetId` 加框；可另给非空字符串 `alt`。 |
| `{assetId,x,y,width,height,alt}`，指定本年另一资产 | 改指并加框，必填新页的 `alt`。例如 2014 Q43 可改指题 42 图。 |
| `"remove"` | 删除该题干图片块。 |

矩形坐标归一化到 `[0,1]`，宽高必须为正且矩形完全落在页面内。未知题号、错误数量、未知资产、多余字段和非法坐标均在写盘前报错。改指或删除只调整本题的 `assetIds`，旧页仍被题干、选项、答案参考、解析或提示引用时继续保留，同一个新页只声明一次。逐题 `images` 以原图的零基 `imageIndex` 分列 `cropped`、`repointed`、`removed` 和 `altChanged`。改指且加框的图计入前两列。

每次从 `output/question-packs-draft3-2026-11-30/baseline/` 的 draft.2 和原质量记录生成。工具先核验生产目录的基线摘要和本机目标文件摘要，计算所有年份并逐题逆序还原获准改动，然后记录目标摘要、逐文件原子替换。相同基线和清单生成相同候选；中断后用同一清单重跑全段即可。遇到外部修改报错时先核对该文件，不覆盖回执或基线。`prepare.mjs` 会核对当前清单字节摘要，再从基线推导允许改动，对实际候选逐字段还原比对；若清单在生成后变化，从第一条命令重跑。每次 `rehearse.mjs` 都使用新的本机临时库。正式发布后的题面变动须另升题版。

## 发布与回退

发布材料在 [question-release-2026-11-30](../../output/question-release-2026-11-30/) 中。`candidate/` 与 `rollback/` 各有 16 套题包和 1 套成员包；静态 `apps/web/public/content/learning.json` 由 Pages 构建使用。准备脚本从 `.5` 独立推导两种成员包，并针对静态 `.2` 的冻结提交比对 `.3`。Gemini 裁切原稿 SHA-256 为 `0c41d74fb6036689a2ba8287406d29ace3130bef2134b9828c826728f34aeb46`，对应发布清单 SHA-256 为 `c38771cf6ef8f8aec9151c795e164bebd16b55e4993b10876df7678403ba3e4c`。复核稿重建后使用新的清单摘要。最终裁切清单 `9f0e6444f8b3ede29cefcfe7654943853edd1c0a66d6d1907206bc0932323630`，加科目修正后的发布清单为 `4e15c3980c2fd1aa8ec29852dfe099da31f6b7a825e8d2e0b894786946318713`，三个学习包摘要不变。[清单](../../output/question-release-2026-11-30/manifest.json) · [严格差异](../../output/question-release-2026-11-30/strict-diff.json)

1. 组长核对最终裁切报告与 `strict-diff.json`，在本地完成部署前 E2E。记录最终清单摘要。通过已有受保护 SSH 通道将 `production.mjs`、`manifest.json`、`candidate/`、`rollback/` 放在同一应用专用暂存目录，限制为发布账号可读，保留一份本机回退材料。
2. 检查独立备份最近成功收据。用现有备份流程运行本批 `snapshot.py`，保留成功 JSON。该脚本按交接中现网应用路径检查指针，验证加密快照、SQLite、对象摘要，以及 16 个 `.3/.4` 和成员 `.7/.8` 版本空闲。若应用先与 UI 一起更版，须核对并更新快照脚本中的预期应用路径。此脚本本轮只做了 Python 语法检查。
3. 在应用主机上以 BitAtlas 服务账号运行下列驱动。使用当前 `apps/server` 目录和其 Node/tsx 运行时。管理员登录 JSON（仅 `username`、`password`）由本机受保护配置通过 SSH 标准输入提供；每阶段将标准输出另存回执。驱动从清单核对 18 个目录项，以及发布前成员 `.5` 的真实摘要。每个目标执行原有鉴权、预览、发布和回读接口。`preview` 将所有步骤演练后撤销，先核对回执 17 步及空 blockers，再执行 `publish`。下面是参数形式，`$stage`、`$phase` 和 `$approved_manifest_sha256` 由组长赋值。

   ```sh
   cd /srv/bitatlas/current/apps/server
   node --import tsx "$stage/production.mjs" "$phase" /srv/bitatlas/current /var/lib/bitatlas "$approved_manifest_sha256"
   ```

4. `publish` 在同一个 `BEGIN IMMEDIATE` 内按 2010 至 2025 发布题包（`kind: 'questions'`），最后发布成员 `.7`。每份题包检查 47 道可练习题、0 个缺失图片、版本摘要与全量回读；学习包检查 799 映射、`unavailableMappings=[]`、112 条补充条目和前一版摘要。完整目录、v1 兼容回读及摘要校验通过才提交。独立 SQLite 连接在提交前可读旧目录，提交后可读新目录，生产目录的部分发布窗口为零。先读旧目录再跨提交点下载的客户端仍可能需要刷新。同一事务持有短时写锁，选低流量时段发布。
5. 运行 `verify`，逐个回读 17 个完整对象，再核对目录中 2009 的原摘要、学习包 v2 和兼容 v1。由组长从正式服务单独检查健康路由、匿名内容接口 401、已登录 `?learningFormat=2` 目录与最终清单，以及新版题图的实际显示。生产读者、GCP 快照和公网验收尚待执行。
6. 任一步在提交前失败，驱动整批撤销。若连接在提交边界断开，组长先运行 `verify` 或读取现网目录判定实际状态，再决定重试。服务器发布 API 用 `CONTENT_DOWNGRADE` 拒绝 `draft.3 → draft.2`，同版本不同摘要会触发 `VERSION_CONFLICT`。已提交的批次需回退时，运行 `rollback` 再运行 `verify-rollback`。该事务把原 `.2` 题面作为 16 套 `draft.4`，并把原 `.5` 成员内容重新绑定到 `.4`，以成员 `.8` 发布；112 条补充项也升为 `.8`。回退只写内容，保留账号及学习记录。旧作答仍保留原题版绑定。整库快照用于灾难恢复，本流程无需恢复用户库。

## 本地验证

| 实际命令或路径 | 结果 |
|---|---|
| `npm run content:validate` | 17/17 套通过，共 799 题，含资产核验与生成副本对照 |
| `npm run learning:build`、`npm run learning:check` | 静态与成员产物确定性一致 |
| `npm run test:year -w @408os/content-importer` | 45/45，含 9 个 draft.3 测试，覆盖改指、删除、alt、页脚、选项覆盖、文字修正、科目修正及越权差异拒绝 |
| `npx vitest run packages/content-schema/src/integrity.test.ts packages/content-schema/src/learning.test.ts packages/storage/src/learning-repository.test.ts apps/server/src/learning-release.test.ts --reporter=dot` | 4 个文件，199/199 通过 |
| `prepare.mjs`、`rehearse.mjs` | 两套候选严格比对通过；真实 Fastify/SQLite 临时库的预演、发布、验证、回退和回退验证通过。第 8 年后注入异常，撤销后仍为原 18 条；第二个 WAL 连接全程看不到中间目录。[演练回执](../../output/question-release-2026-11-30/local-rehearsal.json) |
| 首轮无框候选的 `rehearse-client.mjs` 与全量 Vitest | 当时的客户端安装保留公共卡评分与次日到期；139 个文件、1544/1544。此次扩展仅运行上述定向测试。[首轮完整日志](../../output/question-packs-draft3-2026-11-30/vitest-full.log) |

以上为本地验证记录。生产发布、最终裁切验收及发布前全量门禁由组长执行。发布成功后按现有流程更新 `published/member.json` 基线，本轮仍保留 `.5` 原件。
