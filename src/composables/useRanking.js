import { computed, ref, shallowRef, watch } from 'vue'
import { loadCatalog } from '../data/catalog.js'
import benchmarks from '../data/benchmarks.json'
import { laneKey, rankHardware } from '../ranking.js'
import { compositeBenchmark } from '../composite-score.js'

const memoryOrder = [
  'DDR5',
  'LPDDR5X',
  'LPDDR5',
  'DDR4',
  'LPDDR4X',
  'LPDDR4',
  'DDR3L',
  'DDR3',
  'LPDDR3',
]
const memoryPriority = new Map(memoryOrder.map((type, index) => [type, index]))

export function useRanking(initialKind = 'cpu') {
  const kind = ref(initialKind),
    platform = ref(''),
    memory = ref([]),
    brand = ref([]),
    generation = ref([]),
    query = ref(''),
    view = ref('ladder')
  const metric = ref(compositeBenchmark.id)
  const zoom = ref(100)
  const catalogs = shallowRef({})
  const progress = ref(0)
  const loading = ref(true)
  const loadError = ref(false)
  let request = 0
  const hardware = computed(() => catalogs.value[kind.value] ?? [])

  async function load() {
    const category = kind.value
    const token = ++request
    loadError.value = false
    loading.value = !catalogs.value[category]
    progress.value = loading.value ? 0 : 100
    if (!loading.value) return
    try {
      const items = await loadCatalog(category, (done, total) => {
        if (token === request) progress.value = Math.round((done / total) * 100)
      })
      if (token === request) catalogs.value = { ...catalogs.value, [category]: items }
    } catch (error) {
      if (token === request) loadError.value = true
      console.error('硬件数据加载失败', error)
    } finally {
      if (token === request) loading.value = false
    }
  }

  watch(kind, load, { immediate: true })
  const metrics = computed(() => benchmarks[kind.value])
  const benchmarkOptions = computed(() => [compositeBenchmark, ...metrics.value])
  const current = computed(() => benchmarkOptions.value.find((m) => m.id === metric.value))
  const brands = computed(() => [...new Set(hardware.value.map((i) => i.brand))])
  const generations = computed(() => {
    const options = new Map()
    for (const item of hardware.value) {
      if (brand.value.length && !brand.value.includes(item.brand)) continue
      const key = laneKey(item)
      const previous = options.get(key)
      if (!previous || item.series > previous.series) {
        options.set(key, { key, brand: item.brand, gen: item.gen, series: item.series })
      }
    }
    // 不同品牌的代际编号各自独立，只在同品牌内比较。
    return brands.value.flatMap((name) =>
      [...options.values()]
        .filter((option) => option.brand === name)
        .sort((a, b) => b.series - a.series || a.gen.localeCompare(b.gen, 'zh-CN')),
    )
  })
  const memoryTypes = computed(() =>
    [...new Set((catalogs.value.cpu ?? []).flatMap((item) => item.memory ?? []))].sort(
      (a, b) =>
        (memoryPriority.get(a) ?? Infinity) - (memoryPriority.get(b) ?? Infinity) ||
        a.localeCompare(b, 'zh-CN'),
    ),
  )
  const ranked = computed(() => result.value.ranked)
  const estimated = computed(() => result.value.estimated)
  const ladderItems = computed(() =>
    [...ranked.value, ...estimated.value].sort(
      (a, b) => b.score - a.score || a.id.localeCompare(b.id),
    ),
  )
  const missing = computed(() => result.value.missing - estimated.value.length)
  const result = computed(() =>
    rankHardware(hardware.value, {
      benchmark: metric.value,
      kind: kind.value,
      includeEstimates: true,
      platform: platform.value,
      brand: brand.value,
      memory: memory.value,
      generation: generation.value,
      query: query.value,
    }),
  )
  watch(
    generations,
    (options) => {
      const allowed = new Set(options.map((option) => option.key))
      generation.value = generation.value.filter((key) => allowed.has(key))
    },
    { flush: 'sync' },
  )
  const hasFilters = computed(
    () =>
      !!(
        platform.value ||
        memory.value.length ||
        brand.value.length ||
        generation.value.length ||
        query.value
      ),
  )
  function reset() {
    platform.value = ''
    query.value = ''
    memory.value = []
    brand.value = []
    generation.value = []
  }
  return {
    kind,
    loading,
    progress,
    loadError,
    load,
    platform,
    memory,
    brand,
    generation,
    query,
    view,
    metric,
    zoom,
    hardware,
    metrics,
    benchmarkOptions,
    current,
    brands,
    generations,
    memoryTypes,
    ranked,
    estimated,
    ladderItems,
    missing,
    hasFilters,
    reset,
  }
}
