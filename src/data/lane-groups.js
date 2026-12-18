// 按 series 从新到旧匹配，只改变图表分栏，不改变型号的原始代际。
export const laneGroups = {
  cpu: {
    Intel: [
      { min: 21, label: 'Core Ultra' },
      { min: 12, label: '酷睿 12–14 代' },
      { label: '酷睿 11 代及更早' },
    ],
    AMD: [
      { min: 5, label: 'Zen 5 及更新' },
      { min: 4, label: 'Zen 4' },
      { label: 'Zen 3 及更早' },
    ],
  },
  gpu: {
    Intel: [{ label: '独显与核显' }],
    NVIDIA: [
      { min: 5, label: 'RTX 50 及更新' },
      { min: 4, label: 'RTX 40' },
      { min: 3, label: 'RTX 30' },
      { label: 'RTX 20 / GTX / GT / MX' },
    ],
    AMD: [
      { min: 9, label: 'RX 9000 及更新' },
      { min: 7, label: 'RX 7000 / 8000' },
      { min: 5, label: 'RX 5000 / 6000 与近期核显' },
      { label: '早期 Radeon' },
    ],
  },
}

export function groupGeneration(item, kind) {
  const groups = laneGroups[kind]?.[item.brand]
  if (!groups) return item

  const index = groups.findIndex(({ min }) => min === undefined || item.series >= min)
  if (index === -1) return item

  return { ...item, gen: groups[index].label, series: groups.length - index }
}
