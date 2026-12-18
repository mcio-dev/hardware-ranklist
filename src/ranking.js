import { buildEstimator } from './score-estimates.js'
import { calculateComposite, compositeId } from './composite-score.js'

const scoreFormatter = new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 2 })
export const formatScore = (value) => scoreFormatter.format(value)
export const laneKey = (item) => `${item.brand}:${item.gen}`
export const platformLabel = { desktop: '桌面端', mobile: '移动端' }

export function rankHardware(
  items,
  {
    benchmark,
    platform = '',
    memory = '',
    brand = '',
    generation = '',
    query = '',
    includeEstimates = false,
    kind,
  },
) {
  const tokens = query.toLowerCase().trim().split(/\s+/).filter(Boolean)
  const asList = (value) => (Array.isArray(value) ? value : value ? [value] : [])
  const brands = asList(brand)
  const generations = asList(generation)
  const memories = asList(memory)
  const matches = items.filter((item) => {
    const haystack = `${item.brand} ${item.model} ${item.gen}`.toLowerCase()
    return (
      (!platform || item.platform === platform) &&
      (!memories.length || memories.some((type) => item.memory?.includes(type))) &&
      (!brands.length || brands.includes(item.brand)) &&
      (!generations.length || generations.includes(laneKey(item))) &&
      tokens.every((token) => haystack.includes(token))
    )
  })
  const isComposite = benchmark === compositeId
  const composites = isComposite
    ? matches.flatMap((item) => {
        const composite = calculateComposite(item.scores, kind)
        return composite ? [{ ...item, score: composite.value, composite }] : []
      })
    : []
  const eligible = isComposite
    ? composites.filter((item) => !item.composite.referenceOnly)
    : matches
        .filter((item) => item.scores[benchmark])
        .map((item) => ({ ...item, score: item.scores[benchmark].value }))
  const ranked = eligible.sort((a, b) => b.score - a.score || a.id.localeCompare(b.id))
  const estimate = includeEstimates && !isComposite ? buildEstimator(items, benchmark) : null
  const estimated =
    isComposite && includeEstimates
      ? composites
          .filter((item) => item.composite.referenceOnly)
          .map((item) => ({ ...item, estimate: { target: compositeId } }))
      : estimate
        ? matches.flatMap((item) => {
            if (item.scores[benchmark]) return []
            const result = estimate(item)
            return result ? [{ ...item, score: result.value, estimate: result }] : []
          })
        : []
  return {
    estimated,
    missing: matches.length - ranked.length,
    ranked: ranked
      .map((item, i) => ({
        ...item,
        rank: i > 0 && item.score === ranked[i - 1].score ? null : i + 1,
      }))
      .map((item, i, list) => {
        if (item.rank !== null) return item
        while (list[i].rank === null) i--
        return { ...item, rank: list[i].rank }
      }),
  }
}

export function buildLanes(items, { rightmostBrand } = {}) {
  const brands = [...new Set(items.map((item) => item.brand))]
  const groups = brands.map((brand) =>
    [
      ...new Map(
        items
          .filter((i) => i.brand === brand)
          .map((i) => [laneKey(i), { key: laneKey(i), brand, gen: i.gen, series: i.series }]),
      ).values(),
    ].sort((a, b) => b.series - a.series || a.gen.localeCompare(b.gen)),
  )
  // 新代际靠近中轴；至少一组保留在右侧。
  const extra = groups.filter((group) => group[0].brand === rightmostBrand)
  const main = groups.filter((group) => group[0].brand !== rightmostBrand)
  const split = Math.ceil(main.length / 2)
  return [
    ...main.slice(0, split).flat().reverse(),
    { key: 'axis' },
    ...main.slice(split).flat(),
    ...extra.flat(),
  ]
}

// 将标签中心减去最小间距后做保序回归，使相邻标签尽量均匀避让。
function placeLabels(anchors, gap, top, bottom) {
  const blocks = []
  for (const [index, anchor] of anchors.entries()) {
    blocks.push({ sum: anchor - index * gap, count: 1 })
    while (blocks.length > 1) {
      const right = blocks.at(-1)
      const left = blocks.at(-2)
      if (left.sum / left.count <= right.sum / right.count) break
      left.sum += right.sum
      left.count += right.count
      blocks.pop()
    }
  }

  const ceiling = bottom - (anchors.length - 1) * gap
  const labels = []
  for (const { sum, count } of blocks) {
    const center = Math.max(top, Math.min(ceiling, sum / count))
    for (let i = 0; i < count; i++) labels.push(center + labels.length * gap)
  }
  return labels
}

// 按实际型号分段，而不是先按全榜分差平均切格。每格限制最拥挤一列的型号数量。
function buildScoreBoundaries(columns, min, max, step, integerTicks, reference) {
  const byScore = new Map()
  for (const [key, items] of columns) {
    for (const { score } of items) {
      if (!byScore.has(score)) byScore.set(score, new Map())
      const counts = byScore.get(score)
      counts.set(key, (counts.get(key) ?? 0) + 1)
    }
  }
  const groups = [...byScore].sort(([a], [b]) => b - a)
  const precision = integerTicks ? 1 : 0.01
  const round = (value) => Number(value.toPrecision(12))
  const [highest] = groups[0]
  const [lowest] = groups.at(-1)
  const boundaries = [round(Math.min(max, (Math.floor(highest / step) + 1) * step))]
  const counts = new Map()
  let previous = highest
  let distinctScores = 0
  for (const [score, group] of groups) {
    const full = [...group].some(([key, amount]) => (counts.get(key) ?? 0) + amount > 4)
    const threshold = [reference?.high, reference?.medium].find(
      (value) => value >= score && value < previous,
    )
    // 少量离群型号共用一格；大分差本身不值得为单个型号再开一格。
    const wideGap = distinctScores >= 3 && previous - score > 2 * step
    if (previous > score && (full || wideGap || threshold !== undefined)) {
      const interval = Math.max(
        precision,
        10 ** Math.floor(Math.log10((previous - score) / 2)),
      )
      const middle = round(Math.round((previous + score) / (2 * interval)) * interval)
      const boundary = threshold ?? (middle >= score && middle < previous ? middle : score)
      boundaries.push(boundary)
      counts.clear()
      distinctScores = 0
    }
    distinctScores++
    for (const [key, amount] of group) counts.set(key, (counts.get(key) ?? 0) + amount)
    previous = score
  }
  boundaries.push(round(Math.max(min, (Math.ceil(lowest / step) - 1) * step)))
  return boundaries
}

function buildScoreScale(boundaries, top, span) {
  const rowHeight = span / (boundaries.length - 1)
  const ticks = boundaries.map((value, index) => ({ value, y: top + index * rowHeight }))

  return {
    ticks,
    position(score) {
      let left = 0
      let right = boundaries.length - 1
      while (right - left > 1) {
        const middle = (left + right) >> 1
        if (score > boundaries[middle]) right = middle
        else left = middle
      }
      const upper = boundaries[left]
      const lower = boundaries[right]
      const fraction = Math.max(0, Math.min(1, (upper - score) / (upper - lower)))
      return top + (left + fraction) * rowHeight
    },
  }
}

export function layoutLadder(
  items,
  { zoom = 1, keyOf = laneKey, reference, integerTicks = false, linearScale = false } = {},
) {
  const baseHeight = 380
  if (!items.length)
    return { height: Math.round(baseHeight * 1.5 * zoom), ticks: [], nodes: [], tiers: [] }
  const highest = items[0].score
  const lowest = items.at(-1).score
  const padding = Math.max((highest - lowest) * 0.07, highest === lowest ? highest * 0.09 : 1)
  // 先用较细的分段统计密度，避免一个高分离群值把低分型号挤入同一段。
  const roughRange = highest - lowest + 2 * padding
  const rawStep = Math.max(
    integerTicks ? 1 : 0.01,
    roughRange / (roughRange > 20000 ? 96 : 28),
  )
  const unit = 10 ** Math.floor(Math.log10(rawStep))
  const step =
    [1, 2, 2.5, 5, 10]
      .map((factor) => factor * unit)
      .find((value) => value >= rawStep && (!integerTicks || Number.isInteger(value))) ??
    10 * unit
  // 等距模式从能覆盖最高分的首个刻度开始，不为顶部留出整格空档。
  const max = Math.ceil((highest + (linearScale ? 0 : padding)) / step) * step
  const min = Math.max(0, Math.floor((lowest - padding) / step) * step)
  const columns = new Map()
  for (const item of items) {
    const key = keyOf(item)
    if (!columns.has(key)) columns.set(key, [])
    columns.get(key).push(item)
  }
  const gap = 24
  const edge = 34
  const scoreRange = max - min
  const collisionFloor = Math.max(
    ...[...columns.values()].map((list) => (list.length - 1) * gap),
  )
  const minimumSpan = Math.max(baseHeight - 2 * edge, collisionFloor)
  // 用圆点可辨识的间距估算高度，而非把每个点都拉到型号标签的行距。
  // 同分无法靠纵向拉伸分开；极近分若需要超出预算，则交给标签避让。
  const pointGap = 16
  const spanLimit = minimumSpan * 2.2
  let preferredSpan = minimumSpan
  for (const list of columns.values()) {
    for (let first = 0; first < list.length - 1; first++) {
      let distinctIntervals = 0
      for (let last = first + 1; last < list.length; last++) {
        if (list[last - 1].score === list[last].score) continue
        distinctIntervals++
        const difference = list[first].score - list[last].score
        const requiredSpan = (distinctIntervals * pointGap * scoreRange) / difference
        if (requiredSpan <= spanLimit) preferredSpan = Math.max(preferredSpan, requiredSpan)
      }
    }
  }
  const boundaries = linearScale
    ? Array.from({ length: Math.round(scoreRange / step) + 1 }, (_, index) =>
        Number((max - index * step).toPrecision(12)),
      )
    : buildScoreBoundaries(columns, min, max, step, integerTicks, reference)
  const rowCount = boundaries.length - 1
  const defaultSpan = linearScale
    ? Math.max(Math.round(preferredSpan * 1.5), rowCount * 44)
    : Math.max(
        Math.round((baseHeight - 2 * edge) * 1.5),
        collisionFloor,
        rowCount * 104,
        Math.min(Math.round(preferredSpan * 1.5), rowCount * 128),
      )
  const defaultHeight = 2 * edge + defaultSpan
  const height = Math.max(2 * edge + collisionFloor, Math.round(defaultHeight * zoom))
  const scale = buildScoreScale(boundaries, edge, height - 2 * edge)
  const nodes = []
  for (const [key, list] of columns) {
    const anchors = list.map((item) => scale.position(item.score))
    const labels = placeLabels(anchors, gap, edge, height - edge)
    list.forEach((item, i) => {
      nodes.push({ ...item, key, anchor: anchors[i], label: labels[i] })
    })
  }
  const tiers = []
  if (reference) {
    const boundary = (score) =>
      score >= scale.ticks[0].value
        ? 0
        : score <= scale.ticks.at(-1).value
          ? height
          : scale.position(score)
    const high = boundary(reference.high)
    const medium = boundary(reference.medium)
    for (const [key, label, top, bottom] of [
      ['high', '高端', 0, high],
      ['medium', '中端', high, medium],
      ['low', '低端', medium, height],
    ]) {
      if (bottom > top) tiers.push({ key, label, top, bottom })
    }
  }
  return {
    height,
    ticks: scale.ticks,
    tiers,
    nodes: nodes.sort((a, b) => b.score - a.score || a.id.localeCompare(b.id)),
  }
}
