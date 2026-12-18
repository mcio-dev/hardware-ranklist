export const site = {
  url: 'https://rank.mcio.dev/',
  githubUrl: 'https://github.com/mcio-dev/hardware-ranklist',
  name: '硬件排行榜',
  copyrightHtml: `© ${new Date().getFullYear()} <a href="https://www.mrxiaom.top" target="_blank">人间工作</a>`,
  englishName: 'HARDWARE RANKLIST',
  defaultRoute: 'cpu',
  routes: [
    {
      path: 'cpu',
      kind: 'cpu',
      label: '处理器',
      heading: 'CPU 处理器天梯图',
      title: 'CPU 天梯图 / 桌面端与移动端处理器排行榜',
      description:
        '查看桌面端与移动端 CPU 跑分排行榜。按 Intel、AMD、代际和内存类型筛选，比较 Cinebench、Geekbench 与 PassMark 成绩。',
      keywords: 'CPU 天梯图,处理器天梯图,桌面端 CPU,移动端 CPU,笔记本处理器,处理器跑分排行榜',
    },
    {
      path: 'gpu',
      kind: 'gpu',
      label: '显卡',
      heading: 'GPU 显卡天梯图',
      title: 'GPU 天梯图 / 桌面端与移动端显卡排行榜',
      description:
        '查看桌面端与移动端 GPU 跑分排行榜。比较 NVIDIA、AMD 和 Intel 的独显与核显，支持 3DMark 11、Time Spy 等跑分项目。',
      keywords:
        'GPU 天梯图,显卡天梯图,桌面端 GPU,移动端 GPU,笔记本显卡,核显,独显,显卡跑分排行榜',
    },
  ],
}
