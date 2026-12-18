# Agent 工作说明

维护硬件资料前，先阅读 `docs/hardware-data.md`。每个型号独占一个 JSON 文件，不维护手写汇总表。改动后运行 `npm run format`、`npm run check:data`、`npm test` 和 `npm run build`。改动交互时运行 `npm run test:e2e`。

资料搜索优先用 `curl` 保存到忽略提交的 `.cache/`，在本地解析，仅输出目标行和字段。需要浏览器时使用本地 Playwright。由于单页面内容可能会非常多，可能会大量占用上下文，所以不建议使用 MCP Playwright。不要提交网页缓存或把未核实数据放入排行。
