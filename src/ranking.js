import { buildEstimator } from './score-estimates.js'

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
  const ranked = matches
    .filter((item) => item.scores[benchmark])
    .map((item) => ({ ...item, score: item.scores[benchmark].value }))
    .sort((a, b) => b.score - a.score || a.id.localeCompare(b.id))
  const estimate = includeEstimates ? buildEstimator(items, benchmark) : null
  const estimated = estimate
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

// 每段在同一分数坐标内线性插值，但各段按最拥挤的一列分配空间。
function buildScoreScale(columns, min, max, step, top, span) {
  const count = Math.round((max - min) / step)
  const weights = Array(count).fill(0)
  const bandOf = (score) => Math.min(count - 1, Math.max(0, Math.floor((max - score) / step)))

  for (const items of columns.values()) {
    const counts = Array(count).fill(0)
    for (const { score } of items) counts[bandOf(score)]++
    counts.forEach((total, index) => {
      weights[index] = Math.max(weights[index], total)
    })
  }

  const density = weights.map((weight) => Math.max(0, weight - 1) ** 0.85)
  const total = density.reduce((sum, value) => sum + value, 0)
  // 连续稀疏区只占一个短段。段内仍共用斜率，首尾数字之间可以线性读数。
  const segments = []
  for (let start = 0; start < count;) {
    let end = start + 1
    if (density[start] === 0) {
      while (end < count && density[end] === 0) end++
    }
    segments.push({ start, end, weight: density[start] })
    start = end
  }
  const floor = Math.min(22, (span * 0.45) / segments.length)
  const extra = span - floor * segments.length
  const edges = [top]
  for (const { start, end, weight } of segments) {
    const length = total ? floor + (extra * weight) / total : span
    for (let index = start; index < end; index++) {
      edges.push(edges.at(-1) + length / (end - start))
    }
  }

  return {
    edges,
    weights,
    position(score) {
      const band = bandOf(score)
      const fraction = (max - band * step - score) / step
      return edges[band] + fraction * (edges[band + 1] - edges[band])
    },
  }
}

export function layoutLadder(items, { zoom = 1, keyOf = laneKey, reference } = {}) {
  const baseHeight = 380
  if (!items.length)
    return { height: Math.round(baseHeight * 1.5 * zoom), ticks: [], nodes: [], tiers: [] }
  const highest = items[0].score
  const lowest = items.at(-1).score
  const padding = Math.max((highest - lowest) * 0.07, highest === lowest ? highest * 0.09 : 1)
  // 先用较细的分段统计密度，避免一个高分离群值把低分型号挤入同一段。
  const roughRange = highest - lowest + 2 * padding
  const rawStep = Math.max(0.01, roughRange / (roughRange > 20000 ? 96 : 28))
  const unit = 10 ** Math.floor(Math.log10(rawStep))
  const step = ([1, 2, 2.5, 5, 10].find((n) => n >= rawStep / unit) ?? 10) * unit
  const max = Math.ceil((highest + padding) / step) * step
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
  const defaultHeight = 2 * edge + Math.round(preferredSpan * 1.5)
  const height = Math.max(2 * edge + collisionFloor, Math.round(defaultHeight * zoom))
  const scale = buildScoreScale(columns, min, max, step, edge, height - 2 * edge)
  const nodes = []
  for (const [key, list] of columns) {
    const anchors = list.map((item) => scale.position(item.score))
    const labels = placeLabels(anchors, gap, edge, height - edge)
    list.forEach((item, i) => {
      nodes.push({ ...item, key, anchor: anchors[i], label: labels[i] })
    })
  }
  const ticks = []
  // 用默认高度决定刻度数量，拖动滑块时只移动刻度。
  const resize = (defaultHeight - 2 * edge) / (height - 2 * edge)
  for (let i = 0; i < scale.edges.length - 1; i++) {
    const start = max - i * step
    const top = scale.edges[i]
    const length = scale.edges[i + 1] - top
    const defaultLength = length * resize
    // 稀疏段内部边界已合并，只显示首尾两端。
    const mergedGap = i > 0 && scale.weights[i - 1] <= 1 && scale.weights[i] <= 1
    const divisions =
      scale.weights[i] >= 3
        ? ([10, 5, 4, 2].find((n) => defaultLength / n >= 80 && step / n >= 0.01) ?? 1)
        : 1
    for (let j = mergedGap ? 1 : 0; j < divisions; j++) {
      const fraction = j / divisions
      ticks.push({
        value: Number((start - fraction * step).toPrecision(12)),
        y: top + fraction * length,
        minor: j > 0,
      })
    }
  }
  ticks.push({ value: Number(min.toPrecision(12)), y: scale.edges.at(-1), minor: false })
  const tiers = []
  if (reference) {
    const boundary = (score) =>
      score >= max ? 0 : score <= min ? height : scale.position(score)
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
    ticks,
    tiers,
    nodes: nodes.sort((a, b) => b.score - a.score || a.id.localeCompare(b.id)),
  }
}
