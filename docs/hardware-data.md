# 硬件数据维护指南

## 搜索与核对

1. 明确品牌、完整型号、代际和平台。笔记本 GPU 与同名桌面 GPU 必须分别记录，显存不同的变体也不能合并。
2. 优先使用 Intel ARK、AMD 产品规格和 NVIDIA GeForce 产品页核实规格。若只有系列或产品目录，设置 `officialScope: "catalog"`，不要拼猜型号页。CPU 的 `memory` 是支持规格，不是测试配置。
3. 以型号全名和具体测试名检索。CPU 可查 [Notebookcheck CPU 榜](https://www.notebookcheck.net/Mobile-Processors-Benchmark-List.2436.0.html) 和 [PassMark](https://www.cpubenchmark.net/)。GPU 可查 [UL Solutions](https://benchmarks.ul.com/compare/best-gpus) 和 [Notebookcheck GPU 榜](https://www.notebookcheck.net/Mobile-Graphics-Cards-Benchmark-List.844.0.html)。先用 `curl` 将页面保存到 `.cache/` 再定向解析，不复制整页，也不绕过访问限制。
4. 核对测试版本、子项、分数、来源和样本口径。不要混用 Time Spy 总分与图形分，或 Steel Nomad 标准版与 Light 版。对不同来源的同项目分数，如无法确认可比性，应放在不同的测试键中。不确定的分数直接省略，不填零，不从其他测试推算。
5. 仅记录可引用的必要字段。详情来源尽量指向型号结果页，记录采集日期和统计口径；可用 `samples` 记录样本量。保留原始分数的小数，不自行归一化。

## 文件结构

- `src/data/cpu/<brand>/<id>.json` 和 `src/data/gpu/<brand>/<id>.json`：一个文件一个型号，`brand` 目录为品牌的小写短名。
- `src/data/benchmarks.json`：类别下可用的单项测试定义，页面默认使用综合分。新增跑分类型必须先注册，填写 `officialUrl`（工具官网）、`url`（本榜单的数据来源）、`workload`（测试内容）和 `interpretation`（分数解读及局限）。
- `src/data/lane-groups.js`：只控制天梯图显示分栏。每个品牌按 `series` 从新到旧匹配，最后一组接纳更早型号；调整这里不会改变原始代际筛选。
- `src/data/catalog.js` 与 `src/data/packs/`：按类别和品牌异步加载。已有品牌中的新型号由 Vite 自动发现；新增品牌时注册对应的数据包。

现有示例：`src/data/cpu/intel/intel-core-ultra-9-285k.json`、`src/data/gpu/nvidia/nvidia-geforce-rtx-5090-laptop.json`。

`id` 必须唯一且与文件名一致；`series` 为同品牌代际的排序数值（越大越新）。`platform` 可选 `desktop` 或 `mobile`。`officialUrl` 使用 HTTPS，并以 `officialScope` 区分 `model` 和 `catalog`。`specs` 是可展示的规格映射。`scores` 的键为测试 ID，值包含 `value`、`publisher`、`method`、`url`、`collected`，以及可选的 `samples`。

## 历史覆盖与成绩估算

历史扩充以 2011 年起的消费级桌面和笔记本型号为目标，使用 Notebookcheck 分平台榜单、UL Solutions 图形榜单和 Intel ARK 系列页。覆盖范围以来源公开了可对应到具体型号的成绩为准，不是完整产品库。新增旧型号时应核对上市时间，特别注意同系列跨年、桌面和笔记本同名、核显和独显组合成绩。GPU 用 `gpuType` 区分 `integrated`（核显）和 `discrete`（独显）。CPU 的 `memoryScope: "family"` 表示按系列整理的内存参考。

`scripts/import-notebookcheck.mjs` 读取 `.cache/` 下的本地榜单文件。输入文件名见脚本的 `sources` 列表；CPU 使用带型号与架构的桌面／笔记本榜单，旧分使用 Cinebench R15 多核列。GPU 使用分平台榜单，旧分使用 3DMark 11 图形、Fire Strike 图形和 3DMark06 列。辅助数据为 `ul.html`（UL Steel Nomad 榜）和 `ark-series-<系列编号>.html`（Intel ARK 系列页）。先运行 `node scripts/import-notebookcheck.mjs YYYY-MM-DD` 预览数量，核对后添加 `--write` 保存。脚本保留已有成绩，链接按明确的型号标识匹配；抽查新增记录再提交。

跨测试估算在页面运行时生成，仅用同平台、同显卡类型、同时具有两项实测成绩的近邻样本。样本不足或超出已知分数范围时留空。估算不写入 `scores`，也不参与正式榜单名次。

## 综合分

`src/composite-score.js` 集中维护 CPU 与 GPU 各自的测试权重和固定基准。基准取建立规则时完整实测样本（38 款 CPU、93 条 GPU 型号记录）的各项中位数并取整，日常补录或筛选无需重算基准。CPU 较侧重 R23 与 Geekbench，GPU 较侧重 Steel Nomad 和 Time Spy；旧测试保留较低权重，以便参考历史型号。

每项实测除以基准再乘 10,000，按已有项目的权重取几何平均（`exp(Σ w × ln(归一分) / Σ w)`），四舍五入取整。同一类别内共用一套基准与权重，不按平台或筛选结果重新计算。缺项不填零、不插入跨测试估算；覆盖权重是参与项目的原始权重之和。至少 2 项实测且覆盖权重达到 60% 才进入综合排名，低覆盖只作为天梯参考，无实测则不出分。不同型号可能使用不同的实测组合，比较接近的综合分时也应查看覆盖率与单项成绩。

综合分是运行时派生指标，不写进型号的 `scores`。新增测试时需同时维护综合分的基准和权重，各类别权重合计为 100%。

## 提交前

运行 `npm run format`、`npm run check:data`、`npm test` 和 `npm run build`，并在页面检查新增型号的分组、排名和链接。提交说明写明新增型号、测试口径、资料来源和仍缺失的字段。
