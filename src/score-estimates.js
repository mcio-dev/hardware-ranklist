// 只在同类测试之间，以同时有两项实测成绩的型号作为样本。
const families = [
  ['r15-multi', 'r23-multi', 'geekbench-6-7-multi', 'cpu-mark'],
  [
    '3dmark11-graphics',
    'fire-strike-graphics',
    'time-spy',
    'steel-nomad',
    'steel-nomad-light',
  ],
]

const cohort = (item) => `${item.platform}:${item.gpuType ?? 'cpu'}`
const median = (values) => {
  const ordered = [...values].sort((a, b) => a - b)
  const middle = Math.floor(ordered.length / 2)
  return ordered.length % 2 ? ordered[middle] : (ordered[middle - 1] + ordered[middle]) / 2
}

function nearestPairs(pairs, input) {
  let left = 0
  let right = pairs.length
  while (left < right) {
    const middle = Math.floor((left + right) / 2)
    if (pairs[middle].source < input) left = middle + 1
    else right = middle
  }

  right = left--
  const local = []
  while (local.length < 15) {
    const below = pairs[left]
    const above = pairs[right]
    const belowDistance =
      below?.source >= input / 2 ? Math.log(input / below.source) : Infinity
    const aboveDistance =
      above?.source <= input * 2 ? Math.log(above.source / input) : Infinity
    if (belowDistance === Infinity && aboveDistance === Infinity) break
    local.push(belowDistance <= aboveDistance ? pairs[left--] : pairs[right++])
  }
  return local
}

export function buildEstimator(items, target) {
  const sources = (families.find((family) => family.includes(target)) ?? []).filter(
    (key) => key !== target,
  )
  const groups = new Map()
  for (const item of items) {
    const destination = item.scores[target]?.value
    if (!destination) continue
    for (const key of sources) {
      const source = item.scores[key]?.value
      if (!source) continue
      const group = `${cohort(item)}:${key}`
      if (!groups.has(group)) groups.set(group, [])
      groups.get(group).push({ source, destination })
    }
  }
  for (const pairs of groups.values()) pairs.sort((a, b) => a.source - b.source)

  return (item) => {
    const candidates = []
    for (const key of sources) {
      const input = item.scores[key]?.value
      const pairs = groups.get(`${cohort(item)}:${key}`)
      if (!input || !pairs || input < pairs[0].source || input > pairs.at(-1).source) continue
      const local = nearestPairs(pairs, input)
      if (local.length < 6) continue
      const ratios = local.map(({ source, destination }) => destination / source)
      const ratio = median(ratios)
      const error = median(ratios.map((value) => Math.abs(value / ratio - 1)))
      if (error > 0.25) continue
      const value = input * ratio
      const quantum = 10 ** Math.max(0, Math.floor(Math.log10(value)) - 2)
      candidates.push({
        target,
        source: key,
        input,
        samples: local.length,
        error,
        value: Math.max(1, Math.round(value / quantum) * quantum),
      })
    }
    return candidates.sort((a, b) => a.error - b.error || b.samples - a.samples)[0]
  }
}
