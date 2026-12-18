import assert from 'node:assert/strict'
import { test } from 'node:test'
import { buildLanes, layoutLadder, rankHardware } from '../../src/ranking.js'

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

test('非等距标尺展开密集的低分段，并与型号圆点共用坐标', () => {
  const scores = [900, 750, 280, 260, 240, 220, 200, 180, 160]
  const examples = scores.map((score) => ({ ...intel, id: String(score), score }))
  const { ticks, nodes } = layoutLadder(examples)
  const spans = ticks.slice(1).map((tick, index) => ({
    low: tick.value,
    high: ticks[index].value,
    length: tick.y - ticks[index].y,
  }))
  const dense = spans.find(({ low, high }) => low <= 220 && 220 < high)
  const sparse = spans.find(({ low, high }) => low <= 650 && 650 < high)
  assert(dense.length > sparse.length)
  for (const node of nodes) {
    const index = spans.findIndex(({ low, high }) => node.score >= low && node.score <= high)
    const { low, high, length } = spans[index]
    const anchor = ticks[index].y + ((high - node.score) / (high - low)) * length
    assert(Math.abs(anchor - node.anchor) < 1e-8)
  }
  for (let i = 1; i < nodes.length; i++) assert(nodes[i].anchor > nodes[i - 1].anchor)
})

test('默认高度根据同列近分区间调整，不为同分或极小分差过度拉伸', () => {
  const makeItems = (scores) => scores.map((score, i) => ({ ...intel, id: String(i), score }))
  const spaced = layoutLadder(makeItems([1000, 800, 600, 400, 100]))
  const crowded = layoutLadder(makeItems([1000, 700, 665, 630, 100]))
  const tied = layoutLadder(makeItems([1000, 700.01, 700, 700, 100]))
  assert.equal(spaced.height, 536)
  assert(crowded.height > spaced.height)
  assert.equal(tied.height, spaced.height)
  assert.equal(tied.nodes.length, 5)
  assert.equal(tied.nodes[2].anchor, tied.nodes[3].anchor)
  for (const [i, node] of tied.nodes.entries()) {
    if (i) assert(node.label - tied.nodes[i - 1].label >= 24)
  }
})
