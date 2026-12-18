import { readFileSync, writeFileSync, readdirSync, mkdirSync } from 'node:fs'

// 输入为维护指南中的本地榜单快照；脚本不访问网络。
const date = process.argv[2]
if (!/^\d{4}-\d{2}-\d{2}$/.test(date ?? '')) throw new Error('请提供采集日期 YYYY-MM-DD')
const write = process.argv.includes('--write')
const read = (name) => readFileSync(`.cache/${name}.html`, 'utf8')
const clean = (value = '') =>
  value
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&/g, '&')
    .replace(/&#8209;/g, '-')
    .replace(/\s+/g, ' ')
    .trim()
const slug = (name) =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
const records = { cpu: new Map(), gpu: new Map() }
const files = new Map()
const cpuCatalog = 'https://www.amd.com/en/products/processors.html'
const excludedGpu =
  /\b(?:SLI|Crossfire|Dual Graphics)\b|\s\+\s|\bHD 6370M\b|^HD 6370M$|\bHD \d{4}G2\b/i
const gpuCatalog = {
  Intel: 'https://www.intel.com/content/www/us/en/products/details/discrete-gpus/arc.html',
  AMD: 'https://www.amd.com/en/products/graphics.html',
  NVIDIA: 'https://www.nvidia.com/en-us/geforce/graphics-cards/',
}
const ark = new Map()
function cpuKey(name) {
  const modern = name.match(/\b(Ultra|Core)\s+(x?[3579])\s+(\d{3}[a-z]*(?:\s+Plus)?)(?=\b|$)/i)
  if (modern) return slug(modern.slice(1).join(' '))
  const classic = name.match(/\b([im][3579])-?(\d{3,5}[a-z]*)\b/i)
  if (classic) return `${classic[1]}-${classic[2]}`.toLowerCase()
  return name.match(/\b[nx]\d{3,4}[a-z]*\b/i)?.[0]?.toLowerCase()
}
for (const file of readdirSync('.cache').filter((name) =>
  /^ark-series-\d+\.html$/.test(name),
)) {
  for (const [, href, tail] of readFileSync(`.cache/${file}`, 'utf8').matchAll(
    /href="((?:https:\/\/www\.intel\.com)?\/content\/www\/us\/en\/(?:ark\/)?products\/sku\/\d+\/([^"/]+)\/specifications\.html)"/g,
  )) {
    const key = cpuKey(
      tail
        .replace(/(ultra|core)-([x]?[3579])-processor-/g, '$1 $2 ')
        .replace(/-(plus)(?=-)/g, ' $1'),
    )
    if (key) ark.set(key, new URL(href, 'https://www.intel.com').href)
  }
}

const cpuFamily = (model, arch, platform) => {
  if (/Core Ultra/i.test(model)) {
    const series = Number(model.match(/\b([123])\d\d[A-Z]/)?.[1])
    if (!series) return null
    const memory = /Lunar|Panther/i.test(arch)
      ? ['LPDDR5X']
      : platform === 'desktop' || /HX\b/.test(model)
        ? ['DDR5']
        : ['DDR5', 'LPDDR5X']
    return [20 + series, `Core Ultra ${series} 系列`, memory]
  }
  if (/^Core [3579] /i.test(model)) {
    const series = Number(model.match(/\b([123])\d\d[A-Z]/)?.[1])
    return series ? [17 + series, `Core ${series} 系列`, ['DDR4', 'DDR5']] : null
  }
  const core = model.match(/^Core (?:i[3579]-|m[357]-)(\d{3,5})/i)
  if (core) {
    const series =
      core[1].length === 5
        ? Number(core[1].slice(0, 2))
        : core[1].length === 4
          ? Number(core[1][0])
          : 0
    if (series < 2 || series > 14) return null
    const memory =
      series >= 12
        ? ['DDR4', 'DDR5']
        : series >= 7
          ? ['DDR4']
          : series === 6
            ? ['DDR3L', 'DDR4']
            : series === 5
              ? ['DDR3L']
              : ['DDR3']
    if (/\b(?:Ice Lake|Tiger Lake|Comet Lake-U)/i.test(arch))
      memory.push(/Comet/.test(arch) ? 'LPDDR3' : 'LPDDR4X')
    return [series, `酷睿 ${series} 代`, memory]
  }
  if (/^Ryzen/i.test(model)) {
    const zen = arch.match(/\bZen\s*([2345]?)(\+)?\b/i)
    if (!zen) return null
    const series = Number(zen[1] || 1)
    if (series >= 4) {
      const memory = /Halo/.test(arch)
        ? ['LPDDR5X']
        : platform === 'desktop' || /HX(?:3D)?$/.test(model)
          ? ['DDR5']
          : /Mendocino/i.test(arch)
            ? ['LPDDR5']
            : ['DDR5', 'LPDDR5X']
      return [series, `Zen ${series}`, memory]
    }
    if (/Rembrandt/.test(arch)) return [3.5, 'Zen 3+', ['DDR5', 'LPDDR5']]
    if (/Mendocino/i.test(arch)) return [2, 'Zen 2', ['LPDDR5']]
    return [zen[2] && series === 1 ? 1.5 : series, `Zen ${series}${zen[2] ?? ''}`, ['DDR4']]
  }
  if (/^(FX-|A[4689]-|A1[02]-|E[12]-|Athlon)/.test(model)) {
    if (
      /Vishera|Zambezi|Llano|Trinity|Richland|Kaveri|Kabini|Beema|Mullins|Temash|Brazos|Carrizo-L|Godavari/i.test(
        arch,
      )
    )
      return [0, arch, ['DDR3']]
    if (/Bristol Ridge|Stoney Ridge|Carrizo|Dali|Raven Ridge|Picasso|Summit Ridge/i.test(arch))
      return [0.5, arch, ['DDR4']]
  }
  if (/^(Pentium|Celeron|Atom|Processor N)/.test(model)) {
    const group = [
      [/Alder Lake-N|Twin Lake/i, 12, ['DDR4', 'DDR5', 'LPDDR5']],
      [/Jasper|Elkhart/i, 11, ['DDR4', 'LPDDR4X']],
      [/Gemini/i, 8, ['DDR4', 'LPDDR4']],
      [/Apollo/i, 7, ['DDR3L', 'LPDDR4']],
      [/Braswell|Cherry Trail/i, 6, ['DDR3L']],
      [/Bay Trail|Silvermont|Avoton/i, 4, ['DDR3L']],
      [/Sandy|Ivy|Haswell/i, 2, ['DDR3']],
      [/Kaby|Coffee|Comet|Broadwell|Skylake/i, 7, ['DDR4']],
      [/Tiger/i, 11, ['DDR4', 'LPDDR4X']],
    ].find(([pattern]) => pattern.test(arch))
    if (group) return [group[1], `${model.split(' ')[0]} / ${arch}`, group[2]]
  }
  return null
}

function classifyGpu(brand, model, arch) {
  if (brand === 'Intel') {
    if (
      /^(HD Graphics|UHD Graphics|Iris|Arc Graphics|Arc [78]-Core|Arc B[23]\d0)/i.test(
        model,
      ) &&
      !/Iris Xe MAX/i.test(model)
    ) {
      if (/^HD Graphics$|GMA/i.test(model) || /Ironlake|Arrandale/i.test(arch)) return null
      return [
        /Arc/.test(model) ? 3 : /Iris/.test(model) ? 2 : 1,
        arch || 'Intel 核显',
        'integrated',
      ]
    }
    if (/^Arc |Iris Xe MAX|^DG1/i.test(model))
      return [/^Arc B/.test(model) ? 2 : 1, arch || 'Arc', 'discrete']
    return null
  }
  if (brand === 'AMD') {
    if (
      /^Radeon (?:\d{3,4}[MS]|(?:RX )?Vega \d+(?:$| Graphics)|R[2-7](?: \([^)]*\)| Graphics)$)/i.test(
        model,
      )
    )
      return [5, arch || 'Radeon 核显', 'integrated']
    const rx = model.match(/^Radeon RX (\d{3,4})/)
    if (rx) {
      const series = Number(rx[1][0])
      return [
        series,
        rx[1].length === 4 ? `RX ${series}000 系列` : `RX ${series}00 系列`,
        'discrete',
      ]
    }
    const hd = model.match(/^Radeon HD (\d{4})([MG])?/i)
    if (hd && Number(hd[1]) >= 6300 && (Number(hd[1]) >= 7000 || hd[2]))
      return [1, `HD ${hd[1][0]}000 系列`, hd[2] === 'G' ? 'integrated' : 'discrete']
    if (/^Radeon (?:R[579] [234][0-9]{2}|(?:RX )?Vega (?:56|64)|VII\b)/i.test(model))
      return [2, arch || 'Radeon R 系列', 'discrete']
    if (/^Radeon (?:R[579] M\d+|\d[2345]0X?$)/i.test(model))
      return [2, arch || 'Radeon 移动独显', 'discrete']
    return null
  }
  const geforce = model.match(/^GeForce (RTX|GTX|GTS|GT|MX|G) (\d{3,4})(.*)/i)
  if (geforce) {
    const [, prefix, number, suffix] = geforce
    if (Number(number) < 500 && prefix !== 'MX') return null
    if (
      Number(number) >= 500 &&
      Number(number) < 600 &&
      !/M\b/i.test(suffix) &&
      ![510, 520, 530, 545, 550, 555, 560, 580, 590].includes(Number(number))
    )
      return null
    if (Number(number) === 580 && !/M\b/i.test(suffix)) return null // 桌面 GTX 580 于 2010 年上市。
    const series = number.length === 4 ? Number(number.slice(0, 2)) : Number(number[0])
    return [
      prefix === 'RTX' ? series / 10 : series / 100,
      `${prefix} ${number.length === 4 ? `${series} 系列` : `${series}00 系列`}`,
      'discrete',
    ]
  }
  if (/^Titan\b/i.test(model)) return [0.9, 'TITAN 系列', 'discrete']
  return null
}

const keys = {
  '244_706': 'r15-multi',
  '768_2370': 'r23-multi',
  '768_2371': 'r23-single',
  '967_2919': 'geekbench-6-7-multi',
  '73_295': '3dmark11-graphics',
  '201_607': 'fire-strike-graphics',
  '4_16': '3dmark06',
  '201_1067': 'time-spy',
  '201_3227': 'steel-nomad-light',
  '201_3226': 'steel-nomad',
}
const sources = [
  ['cpu', 'desktop', 'cpu-desktop'],
  ['cpu', 'mobile', 'cpu-mobile'],
  ['cpu', 'desktop', 'cpu-legacy-d'],
  ['cpu', 'mobile', 'cpu-legacy-m'],
  ['gpu', 'desktop', 'gpu-desktop'],
  ['gpu', 'mobile', 'gpu-history'],
  ['gpu', 'desktop', 'gpu-legacy-d'],
  ['gpu', 'mobile', 'gpu-legacy-m'],
]
const identity = (item, kind) => {
  const name = item.model
    .replace(/\s+\(Desktop\)|\s+Laptop GPU$/gi, '')
    .replace(/\s+Laptop$/i, '')
  return `${item.brand}:${slug(name)}:${kind === 'gpu' ? item.platform : ''}`
}
for (const kind of ['cpu', 'gpu']) {
  for (const brand of readdirSync(`src/data/${kind}`)) {
    for (const file of readdirSync(`src/data/${kind}/${brand}`)) {
      const path = `src/data/${kind}/${brand}/${file}`
      const item = JSON.parse(readFileSync(path, 'utf8'))
      if (kind === 'gpu' && excludedGpu.test(item.model)) continue
      records[kind].set(identity(item, kind), item)
      files.set(item, path)
    }
  }
}

for (const [kind, platform, file] of sources) {
  const legacy = file.includes('legacy')
  for (const [, html] of read(file).matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)) {
    if (!html.includes('class="specs poslabel"')) continue
    const row = [...html.matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)].map((match) => match[1])
    const url = row[1]?.match(/href="(https:\/\/www\.notebookcheck\.net\/[^"#]+)"/)?.[1]
    const name = clean(row[1])
    const parsed = name.match(/^(Intel|AMD|NVIDIA|ATI) (.+)$/i)
    if (!url || !parsed) continue
    const brand = { intel: 'Intel', amd: 'AMD', nvidia: 'NVIDIA', ati: 'AMD' }[
      parsed[1].toLowerCase()
    ]
    const full = parsed[2]
    if (kind === 'gpu' && excludedGpu.test(full)) continue
    if (
      /Quadro|FirePro|Radeon Pro|Arc Pro|RTX A\d|Embedded|Xeon|Engineering Sample/i.test(full)
    )
      continue
    const arch = clean(row[2])
    const model =
      kind === 'gpu'
        ? full
            .replace(/^GeForce /i, '')
            .replace(/^Radeon (?=RX |HD |R[579] |VII\b)/i, '')
            .replace(/ \(Desktop\)$/i, '')
            .replace(/ Laptop GPU$/i, ' Laptop')
        : full
    const lookup = identity({ brand, model, platform }, kind)
    let item = records[kind].get(lookup)
    const family =
      kind === 'cpu' ? cpuFamily(model, arch, platform) : classifyGpu(brand, full, arch)
    if (!family && !item) continue
    const scoreData = {}
    for (let i = 0; i < row.length; i++) {
      const value = row[i].match(/bl_med_val_(\d+_\d+)">([\d.]+)/)
      if (!value) continue
      const key = keys[value[1]]
      if (!key || !(Number(value[2]) > 0)) continue
      const samples = Number(row[i].match(/<sup>n(\d+)/)?.[1])
      scoreData[key] = {
        value: Number(value[2]),
        url,
        publisher: 'Notebookcheck',
        method: samples > 1 ? '样本中位数' : '单样本',
        ...(samples ? { samples } : {}),
        collected: date,
      }
    }
    if (!Object.keys(scoreData).length) continue
    if (!item) {
      const [series, gen, type] = family
      const id = slug(
        `${brand} ${kind === 'gpu' ? full : model}${kind === 'gpu' ? ` ${platform}` : ''}`,
      )
      item = {
        id,
        model,
        brand,
        gen,
        series,
        platform,
        ...(kind === 'cpu' ? { memory: type, memoryScope: 'family' } : { gpuType: type }),
        officialUrl:
          kind === 'gpu'
            ? gpuCatalog[brand]
            : brand === 'Intel'
              ? 'https://www.intel.com/content/www/us/en/ark.html'
              : cpuCatalog,
        officialScope: 'catalog',
        specs: {},
        scores: {},
      }
      records[kind].set(lookup, item)
      files.set(item, `src/data/${kind}/${brand.toLowerCase()}/${id}.json`)
    }
    if (kind === 'gpu' && family) item.gpuType ??= family[2]
    if (arch) item.specs['架构'] ??= arch
    const cores = clean(row[legacy ? 3 : 8])
    if (kind === 'cpu' && /^\d+\/\d+$/.test(cores)) item.specs['核心 / 线程'] ??= cores
    const vram = clean(row[legacy ? 3 : row.length - 8])
    if (kind === 'gpu' && /^GDDR\dX?$|^HBM\d?$/i.test(vram)) item.specs['显存类型'] ??= vram
    for (const [key, score] of Object.entries(scoreData)) item.scores[key] ??= score
  }
}

for (const item of records.cpu.values()) {
  const official = item.brand === 'Intel' && ark.get(cpuKey(item.model))
  if (official) {
    item.officialUrl = official
    item.officialScope = 'model'
  }
}
// UL 明确区分桌面 Radeon 780M 和同名笔记本核显；这里只补源榜单可辨认的型号。
const ulModels = new Map([
  ['Intel Arc B580', ['Intel', 'Arc B580', 'desktop', 'discrete']],
  ['Intel Arc B570', ['Intel', 'Arc B570', 'desktop', 'discrete']],
  ['Intel Arc A770', ['Intel', 'Arc A770', 'desktop', 'discrete']],
  ['Intel Arc A750', ['Intel', 'Arc A750', 'desktop', 'discrete']],
  ['Intel Arc A580', ['Intel', 'Arc A580', 'desktop', 'discrete']],
  ['Intel Arc A380', ['Intel', 'Arc A380', 'desktop', 'discrete']],
  ['AMD Radeon 780M (desktop)', ['AMD', 'Radeon 780M', 'desktop', 'integrated']],
  ['AMD Radeon 780M', ['AMD', 'Radeon 780M', 'mobile', 'integrated']],
])
const ul = read('ul')
const ulHeader = ul.match(/<thead\b[^>]*>([\s\S]*?)<\/thead>/i)?.[1]
const ulColumns = [...(ulHeader ?? '').matchAll(/<th\b[^>]*>([\s\S]*?)<\/th>/gi)].map(
  (match) => clean(match[1]),
)
if (ulColumns[3] !== '3DMark Steel Nomad') throw new Error('UL 测试列标题已变化')
for (const [, html] of ul.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)) {
  const row = [...html.matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)].map((match) => match[1])
  const metadata = ulModels.get(clean(row[1]))
  const href = row[1]?.match(/href=['"](\/hardware\/gpu\/[^'"]+)['"]/)?.[1]
  const value = Number(clean(row[3]))
  if (!metadata || !href || !Number.isFinite(value) || value <= 0) continue
  const [brand, model, platform, gpuType] = metadata
  const lookup = identity({ brand, model, platform }, 'gpu')
  let item = records.gpu.get(lookup)
  if (!item) {
    const id = slug(`${brand} ${model} ${platform}`)
    const gen =
      brand === 'Intel' ? (/Arc B/.test(model) ? 'Battlemage' : 'Alchemist') : 'RDNA 3'
    item = {
      id,
      brand,
      model,
      platform,
      gpuType,
      gen,
      series: brand === 'AMD' ? 5 : /Arc B/.test(model) ? 2 : 1,
      officialUrl: gpuCatalog[brand],
      officialScope: 'catalog',
      specs: {},
      scores: {},
    }
    records.gpu.set(lookup, item)
    files.set(item, `src/data/gpu/${brand.toLowerCase()}/${id}.json`)
  }
  item.scores['steel-nomad'] ??= {
    value,
    url: new URL(href, 'https://benchmarks.ul.com').href,
    publisher: 'UL Solutions',
    method: '公开聚合分',
    collected: date,
  }
}
for (const item of records.gpu.values()) item.gpuType ??= 'discrete'

const outputPaths = new Set()
for (const [kind, items] of Object.entries(records)) {
  const counts = {}
  for (const item of items.values()) {
    const path = files.get(item)
    if (outputPaths.has(path)) throw new Error(`型号文件冲突：${path}`)
    outputPaths.add(path)
    const key = `${item.brand} ${item.platform} ${item.gpuType ?? ''}`.trim()
    counts[key] = (counts[key] ?? 0) + 1
    if (write) {
      mkdirSync(path.slice(0, path.lastIndexOf('/')), { recursive: true })
      writeFileSync(path, JSON.stringify(item, null, 2) + '\n')
    }
  }
  console.log(kind, items.size, counts)
  console.log(
    '官方型号页',
    [...items.values()].filter((i) => i.brand === 'Intel' && i.officialScope === 'model')
      .length,
  )
}
