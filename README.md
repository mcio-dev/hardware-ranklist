# 硬件天梯图

使用 Vite、Vue 3 和 Lucide 图标构建的静态网页。用于展示各硬件的跑分天梯图。

> 该项目由 GPT 主要开发并收集数据，后续也会由 Agent 去不定期更新数据。

```sh
npm ci
npm run dev
```

## 检查

```sh
npm run format:check
npm run check:data
npm test
npm run build
npx playwright install chromium
npm run test:e2e
```

## 构建发布

先编辑配置 `site.config.js`。

```sh
npm install
npm run build
```

构建产物会出现在 `./dist` 目录中，将其部署到静态网页服务器即可。

## 鸣谢

数据来源：
+ [Notebookcheck](https://www.notebookcheck.net/) - Cinebench R23/R15、Geekbench、3DMark (部分) 跑分数据源
+ [CPU Benchmark Charts](https://www.cpubenchmark.net/) - PassMark 跑分数据源
+ [Benchmarks (ul)](https://benchmarks.ul.com/) - 3DMark (Steel Nomad) 跑分数据源
