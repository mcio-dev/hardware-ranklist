import assert from 'node:assert/strict'
import { test } from 'node:test'
import { buildLanes, layoutLadder, rankHardware } from '../../src/ranking.js'
import { calculateComposite } from '../../src/composite-score.js'

const intel = { brand: 'Intel', gen: 'Core', series: 1, memory: ['DDR4', 'DDR5'] }
const amd = { brand: 'AMD', gen: 'Zen 5', series: 5, memory: ['DDR5'] }
const items = [
  {
    ...intel,
    id: 'a',
    model: 'A',
    platform: 'desktop',
    scores: { multi: { value: 500 }, single: { value: 20 } },
  },
  {
    ...intel,
    id: 'b',
    model: 'B',
    platform: 'mobile',
    scores: { multi: { value: 499 }, single: { value: 30 } },
  },
  {
    ...amd,
    id: 'c',
    model: 'C',
    platform: 'desktop',
    scores: { multi: { value: 499 }, single: { value: 40 } },
  },
  { ...amd, id: 'd', model: 'D', platform: 'desktop', scores: { multi: { value: 300 } } },
]

test('切换测试后重新排序，缺分不计入排名且同分并列', () => {
  const multi = rankHardware(items, { benchmark: 'multi' })
  assert.deepEqual(
    multi.ranked.map((item) => item.rank),
    [1, 2, 2, 4],
  )
  const single = rankHardware(items, { benchmark: 'single' })
  assert.equal(single.missing, 1)
  assert.deepEqual(
    single.ranked.map((item) => item.id),
    ['c', 'b', 'a'],
  )
})

test('综合分重新分摊缺项权重，低覆盖仅供参考，无实测不出分', () => {
  const scores = {
    'r23-multi': { value: 51084 },
    'r23-single': { value: 2031 },
    'r15-multi': { value: 3954 },
  }
  const score = calculateComposite(scores, 'cpu')
  assert.equal(score.coverage, 60)
  assert.equal(score.value, 14142)
  assert.equal(score.referenceOnly, false)
  const examples = [
    { ...items[0], scores },
    { ...items[1], scores: { 'r23-multi': scores['r23-multi'] } },
    { ...items[2], scores: {} },
  ]
  const options = { benchmark: 'composite', kind: 'cpu', includeEstimates: true }
  const result = rankHardware(examples, options)
  assert.equal(result.ranked[0].score, score.value)
  assert.equal(result.ranked[0].rank, 1)
  assert.equal(result.estimated[0].score, 20000)
  assert.equal(result.estimated[0].rank, undefined)
  assert.equal(result.missing, 2)
  assert.equal(
    rankHardware(examples, { ...options, platform: 'desktop' }).ranked[0].score,
    score.value,
  )
  assert.equal(calculateComposite({}, 'cpu'), null)
})

test('平台、支持内存、品牌、代际与搜索条件取交集', () => {
  const filtered = rankHardware(items, {
    benchmark: 'multi',
    platform: 'mobile',
    memory: 'DDR4',
    brand: 'Intel',
    generation: 'Intel:Core',
    query: 'intel b',
  })
  assert.deepEqual(
    filtered.ranked.map((item) => item.id),
    ['b'],
  )
})

test('中轴居中分隔品牌，共用标尺且同分圆点等高，近分标签不重叠', () => {
  assert.deepEqual(
    buildLanes(items).map((lane) => lane.key),
    ['Intel:Core', 'axis', 'AMD:Zen 5'],
  )
  const { nodes } = layoutLadder(rankHardware(items, { benchmark: 'multi' }).ranked)
  const [first, second, third, fourth] = nodes
  assert.equal(second.anchor, third.anchor)
  assert(first.anchor < second.anchor && third.anchor < fourth.anchor)
  assert(second.label - first.label >= 24)
  assert.deepEqual(layoutLadder([]).nodes, [])
})

test('刻度格等高，空档并入相邻格，格内仍线性', () => {
  const scores = [900, 750, 280, 260, 240, 220, 200, 180, 160]
  const examples = scores.map((score) => ({ ...intel, id: String(score), score }))
  const { ticks, nodes } = layoutLadder(examples)
  const spans = ticks.slice(1).map((tick, index) => ({
    low: tick.value,
    high: ticks[index].value,
    length: tick.y - ticks[index].y,
  }))
  const sparse = spans.find(({ low, high }) => low <= 650 && 650 < high)
  const dense = spans.find(({ low, high }) => low < 220 && 220 <= high)
  assert(sparse.high - sparse.low > dense.high - dense.low)
  for (const [index, { low, high, length }] of spans.entries()) {
    assert(Math.abs(length - spans[0].length) < 1e-8)
    assert(
      scores.some(
        (score) =>
          score <= high && (score > low || (index === spans.length - 1 && score === low)),
      ),
    )
  }
  assert(ticks[0].value - scores[0] <= 50)
  const zoomed = layoutLadder(examples, { zoom: 2 })
  assert.deepEqual(
    zoomed.ticks.map(({ value }) => value),
    ticks.map(({ value }) => value),
  )
  for (const node of nodes) {
    const index = spans.findIndex(({ low, high }) => node.score >= low && node.score <= high)
    const { low, high, length } = spans[index]
    const anchor = ticks[index].y + ((high - node.score) / (high - low)) * length
    assert(Math.abs(anchor - node.anchor) < 1e-8)
  }
  for (let i = 1; i < nodes.length; i++) assert(nodes[i].anchor > nodes[i - 1].anchor)
})

test('高分离群值不挤压靠近空档的密集分数区，综合分刻度均为整数', () => {
  const scores = [
    24900, 19400, 17700, 14600, 14200, 13900, 13700, 13500, 13200, 12700, 12500, 12000,
  ]
  const examples = scores.map((score, index) => ({
    ...(index < 3 ? amd : intel),
    id: String(score),
    score,
  }))
  const { ticks, nodes } = layoutLadder(examples, { integerTicks: true })
  assert(ticks.every(({ value }) => Number.isInteger(value)))
  assert(nodes.slice(0, 3).every(({ anchor }) => anchor >= ticks[0].y && anchor < ticks[1].y))
  assert(ticks.filter(({ value }) => value <= 14600 && value >= 12000).length >= 2)
})

test('等距模式中，同样的分差对应同样的像素距离', () => {
  const examples = [25000, 20000, 15000, 3000].map((score) => ({
    ...intel,
    id: String(score),
    score,
  }))
  const { ticks, nodes } = layoutLadder(examples, { integerTicks: true, linearScale: true })
  assert(
    Math.abs(nodes[1].anchor - nodes[0].anchor - (nodes[2].anchor - nodes[1].anchor)) < 1e-8,
  )
  const step = ticks[0].value - ticks[1].value
  assert(ticks[0].value >= nodes[0].score && ticks[1].value < nodes[0].score)
  assert(ticks.slice(1).every((tick, index) => ticks[index].value - tick.value === step))
})

test('少量近分或同分型号不会撑高整图，标签仍避让', () => {
  const makeItems = (scores) => scores.map((score, i) => ({ ...intel, id: String(i), score }))
  const spaced = layoutLadder(makeItems([1000, 800, 600, 400, 100]))
  const crowded = layoutLadder(makeItems([1000, 700, 665, 630, 100]))
  const tied = layoutLadder(makeItems([1000, 700.01, 700, 700, 100]))
  assert.equal(spaced.height, 536)
  assert.equal(crowded.height, spaced.height)
  assert.equal(tied.height, spaced.height)
  assert.equal(tied.nodes.length, 5)
  for (let i = 1; i < crowded.nodes.length; i++) {
    assert(crowded.nodes[i].label - crowded.nodes[i - 1].label >= 24)
  }
  assert.equal(tied.nodes[2].anchor, tied.nodes[3].anchor)
  for (const [i, node] of tied.nodes.entries()) {
    if (i) assert(node.label - tied.nodes[i - 1].label >= 24)
  }
})
