import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { calculateComposite, compositeScales } from '../src/composite-score.js'

const root = new URL('../src/data/', import.meta.url)
const read = (path) => JSON.parse(readFileSync(new URL(path, root), 'utf8'))
const definitions = read('benchmarks.json')
const ids = new Set()
const memoryTypes = new Set([
  'DDR3',
  'DDR3L',
  'DDR4',
  'DDR5',
  'LPDDR3',
  'LPDDR4',
  'LPDDR4X',
  'LPDDR5',
  'LPDDR5X',
])
const isText = (value) => typeof value === 'string' && Boolean(value.trim())
const secureUrl = (value) =>
  isText(value) && URL.canParse(value) && new URL(value).protocol === 'https:'
const isDate = (value) =>
  /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  !Number.isNaN(Date.parse(value)) &&
  new Date(value).toISOString().startsWith(value)

for (const kind of ['cpu', 'gpu']) {
  const keys = new Set()
  const counts = { desktop: 0, mobile: 0 }
  const coverage = new Set()
  const compositeCounts = { ranked: 0, reference: 0, missing: 0 }
  for (const metric of definitions[kind]) {
    assert.match(metric.id, /^[a-z0-9-]+$/)
    assert(!keys.has(metric.id), `重复测试 ID：${metric.id}`)
    assert(
      [
        metric.label,
        metric.short,
        metric.description,
        metric.workload,
        metric.interpretation,
      ].every(isText) &&
        secureUrl(metric.url) &&
        secureUrl(metric.officialUrl),
      `测试定义不完整：${metric.id}`,
    )
    const { medium, high, sample } = metric.reference ?? {}
    assert(
      !metric.reference ||
        (Number.isFinite(medium) &&
          Number.isFinite(high) &&
          medium > 0 &&
          high > medium &&
          isText(sample)),
      `分数档位参考无效：${metric.id}`,
    )
    keys.add(metric.id)
  }

  const scales = Object.entries(compositeScales[kind])
  assert.deepEqual(new Set(scales.map(([id]) => id)), keys, `${kind} 综合分项目与测试定义不符`)
  assert(
    scales.every(
      ([, { weight, baseline }]) =>
        Number.isInteger(weight) && weight > 0 && Number.isFinite(baseline) && baseline > 0,
    ),
  )
  assert.equal(
    scales.reduce((sum, [, { weight }]) => sum + weight, 0),
    100,
  )

  for (const folder of readdirSync(new URL(`${kind}/`, root), { withFileTypes: true })) {
    assert(folder.isDirectory(), `品牌必须使用目录：${kind}/${folder.name}`)
    for (const file of readdirSync(new URL(`${kind}/${folder.name}/`, root))) {
      const path = `${kind}/${folder.name}/${file}`
      assert(file.endsWith('.json'), `不是 JSON：${path}`)
      const item = read(path)
      assert.match(item.id, /^[a-z0-9]+(?:-[a-z0-9]+)*$/)
      assert(file === `${item.id}.json` && !ids.has(item.id), `文件名不符或 ID 重复：${path}`)
      ids.add(item.id)
      assert(
        [item.brand, item.model, item.gen].every(isText) && Number.isFinite(item.series),
        `缺少型号或代际字段：${path}`,
      )
      assert(item.brand.toLowerCase() === folder.name, `品牌目录不符：${path}`)
      assert(Object.hasOwn(counts, item.platform), `非法平台：${path}`)
      assert(
        secureUrl(item.officialUrl) && ['model', 'catalog'].includes(item.officialScope),
        `无效官网：${path}`,
      )
      assert(
        item.specs &&
          !Array.isArray(item.specs) &&
          typeof item.specs === 'object' &&
          Object.values(item.specs).every(isText),
        `规格格式错误：${path}`,
      )
      if (kind === 'cpu') {
        assert(
          Array.isArray(item.memory) &&
            item.memory.length > 0 &&
            new Set(item.memory).size === item.memory.length &&
            item.memory.every((value) => memoryTypes.has(value)),
          `内存规格错误：${path}`,
        )
      }
      assert(Object.keys(item.scores).length > 0, `无跑分：${path}`)
      for (const [key, score] of Object.entries(item.scores)) {
        assert(
          keys.has(key) && Number.isFinite(score.value) && score.value > 0,
          `非法跑分：${path}/${key}`,
        )
        assert(
          secureUrl(score.url) &&
            isText(score.publisher) &&
            isText(score.method) &&
            isDate(score.collected),
          `跑分来源不完整：${path}/${key}`,
        )
        assert(
          score.samples === undefined ||
            (Number.isInteger(score.samples) && score.samples > 0),
          `非法样本数量：${path}/${key}`,
        )
        coverage.add(key)
      }
      counts[item.platform]++
      const composite = calculateComposite(item.scores, kind)
      if (composite)
        assert(composite.value > 0 && Number.isFinite(composite.value), `无效综合分：${path}`)
      compositeCounts[
        !composite ? 'missing' : composite.referenceOnly ? 'reference' : 'ranked'
      ]++
    }
  }
  assert(counts.desktop && counts.mobile, `${kind} 的桌面端与移动端都应有数据`)
  assert.deepEqual(coverage, keys, `${kind} 有定义但没有成绩的测试`)
  console.log(
    `${kind.toUpperCase()}：桌面端 ${counts.desktop} 款，移动端 ${counts.mobile} 款，${keys.size} 种测试；综合分 ${compositeCounts.ranked} 款排名，${compositeCounts.reference} 款参考，${compositeCounts.missing} 款未出分`,
  )
}
