export const compositeId = 'composite'
export const compositeBase = 10000
export const compositeBenchmark = {
  id: compositeId,
  label: '综合分',
  short: '综合分',
}

export const minimumCoverage = 60
export const minimumTests = 2

// 基准取完整实测样本各项的中位数，取整后固定，避免筛选或补录型号改变分数。
export const compositeScales = {
  cpu: {
    'r23-multi': { weight: 30, baseline: 25542 },
    'r23-single': { weight: 25, baseline: 2031 },
    'geekbench-6-7-multi': { weight: 25, baseline: 17430 },
    'cpu-mark': { weight: 15, baseline: 42022 },
    'r15-multi': { weight: 5, baseline: 3954 },
  },
  gpu: {
    'steel-nomad': { weight: 25, baseline: 2268 },
    'time-spy': { weight: 25, baseline: 10313 },
    'fire-strike-graphics': { weight: 20, baseline: 27194 },
    '3dmark11-graphics': { weight: 15, baseline: 36970 },
    'steel-nomad-light': { weight: 10, baseline: 9653 },
    '3dmark06': { weight: 5, baseline: 55753 },
  },
}

export function calculateComposite(scores, kind) {
  const parts = []
  let coverage = 0
  let sum = 0
  for (const [id, { weight, baseline }] of Object.entries(compositeScales[kind])) {
    const raw = scores[id]?.value
    if (!Number.isFinite(raw) || raw <= 0) continue
    const normalized = (compositeBase * raw) / baseline
    parts.push({ id, raw, normalized, weight })
    coverage += weight
    sum += weight * Math.log(normalized)
  }
  if (!coverage) return null
  return {
    value: Math.round(Math.exp(sum / coverage)),
    coverage,
    parts,
    referenceOnly: parts.length < minimumTests || coverage < minimumCoverage,
  }
}
