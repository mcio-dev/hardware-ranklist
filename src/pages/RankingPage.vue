<script setup>
import { computed, ref } from 'vue'
import { site } from '../../site.config.js'
import { Database, LoaderCircle, SlidersHorizontal } from 'lucide-vue-next'
import { useRanking } from '../composables/useRanking.js'
import { useLoadingProgress } from '../composables/useLoadingProgress.js'
import { compositeId } from '../composite-score.js'
import SiteHeader from '../components/SiteHeader.vue'
import RankingFilters from '../components/RankingFilters.vue'
import RankingControls from '../components/RankingControls.vue'
import LadderChart from '../components/LadderChart.vue'
import RankingTable from '../components/RankingTable.vue'
import RankingDialog from '../components/RankingDialog.vue'

const props = defineProps({ initialKind: String, routePrefix: String })

const {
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
} = useRanking(props.initialKind)
const { displayed, finishing } = useLoadingProgress(progress, loading)
const hideEstimated = ref(false)
const linearScale = ref(false)
const visibleLadderItems = computed(() =>
  hideEstimated.value ? ranked.value : ladderItems.value,
)
const dialog = ref(null)
const toolbar = ref(null)
const show = (value) => dialog.value.show(value)
const year = new Date().getFullYear()

function measureResults(element) {
  if (element.classList.contains('catalog-results')) {
    const height = element.firstElementChild.getBoundingClientRect().height
    element.style.setProperty('--catalog-result-height', `${height}px`)
  }
}
</script>
<template>
  <SiteHeader @sources="show('sources')" />
  <main id="top">
    <section
      class="workspace"
      id="ladder"
      aria-labelledby="ladder-title"
    >
      <RankingFilters
        :kind="kind"
        :route-prefix="routePrefix"
        v-model:platform="platform"
        v-model:memory="memory"
        v-model:brand="brand"
        v-model:generation="generation"
        v-model:query="query"
        v-model:metric="metric"
        :metrics="benchmarkOptions"
        :brands="brands"
        :generations="generations"
        :memory-types="memoryTypes"
        :has-filters="hasFilters"
        @reset="reset"
        @benchmark-info="show({ benchmark: current })"
      />
      <RankingControls
        ref="toolbar"
        :class="{ 'ladder-toolbar': view === 'ladder' }"
        v-model:view="view"
        v-model:zoom="zoom"
        v-model:hide-estimated="hideEstimated"
        v-model:linear-scale="linearScale"
        :kind="kind"
        :ranked="ranked"
        :estimated-count="estimated.length"
        :missing="missing"
        :ready="!loading && !loadError"
        @stats="
          show({
            stats: {
              benchmark: current.label,
              composite: current.id === compositeId,
              view: view === 'ladder' ? '天梯图' : '榜单',
              matched: ranked.length + estimated.length + missing,
              measured: ranked.length,
              estimated: estimated.length,
              hiddenEstimates: view === 'list' || hideEstimated ? estimated.length : 0,
              missing,
            },
          })
        "
      />
      <Transition
        name="catalog-height"
        mode="out-in"
        appear
        @enter="measureResults"
      >
        <div
          v-if="loading || finishing"
          class="empty catalog-loading"
          role="status"
        >
          <LoaderCircle
            class="loading-spinner"
            :size="30"
            aria-hidden="true"
          />
          <h3>正在加载 {{ kind.toUpperCase() }} 数据</h3>
          <div
            class="catalog-progress"
            role="progressbar"
            aria-valuemin="0"
            aria-valuemax="100"
            :aria-valuenow="progress"
            aria-label="硬件数据加载进度"
          >
            <span
              class="catalog-progress-fill"
              :style="{ width: `${displayed}%` }"
            ></span>
          </div>
          <p
            class="catalog-percent"
            aria-hidden="true"
          >
            {{ displayed }}%
          </p>
        </div>
        <div
          v-else
          class="catalog-results"
        >
          <div class="catalog-results-content">
            <div
              v-if="loadError"
              class="empty"
              role="alert"
            >
              <h3>硬件数据加载失败</h3>
              <button
                class="text-btn"
                type="button"
                @click="load"
              >
                重新加载
              </button>
            </div>
            <div
              v-else-if="!(view === 'ladder' ? visibleLadderItems.length : ranked.length)"
              class="empty"
            >
              <SlidersHorizontal :size="28" />
              <h3>没有可排名的型号</h3>
              <p>试试更换跑分类型，或放宽筛选条件。</p>
              <button
                v-if="hasFilters"
                class="text-btn"
                @click="reset"
              >
                清空筛选
              </button>
            </div>
            <LadderChart
              v-else-if="view === 'ladder'"
              :kind="kind"
              :current="current"
              :brands="brands"
              :hardware="hardware"
              :ranked="visibleLadderItems"
              :zoom="zoom"
              :linear-scale="linearScale"
              :toolbar="toolbar?.$el"
              @select="show"
            />
            <RankingTable
              v-else
              :ranked="ranked"
              @select="show"
            />
          </div>
        </div>
      </Transition>
      <div class="chart-note">
        <Database :size="15" /><span>{{
          kind === 'cpu'
            ? '按支持的内存类型筛选处理器，点击型号可查看规格和成绩来源。'
            : '比较笔记本显卡时，也可以看看整机评测里的功耗和散热表现。'
        }}</span>
      </div>
    </section>
    <footer>
      <small>© {{ year }} {{ site.name }}</small>
    </footer>
  </main>
  <RankingDialog
    ref="dialog"
    :metrics="metrics"
    :kind="kind"
  />
</template>
<style scoped>
.empty.catalog-loading {
  height: var(--catalog-loading-height);
  min-height: 0;
  padding-block: 0;
  overflow: hidden;
}
.catalog-height-enter-active.catalog-loading,
.catalog-height-enter-active.catalog-results {
  overflow: clip;
  transition:
    height 260ms cubic-bezier(0.2, 0.75, 0.25, 1),
    opacity 220ms ease;
}
.catalog-height-leave-active.catalog-loading {
  transition: opacity 150ms ease;
}
.catalog-height-enter-from.catalog-loading {
  height: 0;
  opacity: 0;
}
.catalog-height-leave-to.catalog-loading {
  opacity: 0;
}
.catalog-results-content {
  display: flow-root;
}
.catalog-height-enter-active.catalog-results {
  height: var(--catalog-result-height, auto);
}
.catalog-height-enter-from.catalog-results {
  height: var(--catalog-loading-height);
  opacity: 0;
}
.catalog-progress {
  width: min(280px, 75vw);
  height: 8px;
  overflow: hidden;
  border-radius: 999px;
  background: var(--border);
}
.catalog-progress-fill {
  position: relative;
  display: block;
  height: 100%;
  overflow: hidden;
  border-radius: inherit;
  background: linear-gradient(90deg, var(--accent), light-dark(#6b7bea, #838ff4));
}
.catalog-progress-fill::after {
  position: absolute;
  inset: 0;
  background: linear-gradient(90deg, transparent 20%, #ffffff52, transparent 80%);
  content: '';
  animation: catalog-sweep 1.5s ease-in-out infinite;
}
.catalog-percent {
  font-variant-numeric: tabular-nums;
}
@keyframes catalog-sweep {
  from {
    transform: translateX(-100%);
  }
  to {
    transform: translateX(100%);
  }
}
.loading-spinner {
  color: var(--accent);
  animation: catalog-spin 1s linear infinite;
}
@keyframes catalog-spin {
  to {
    transform: rotate(360deg);
  }
}
.workspace {
  --catalog-loading-height: 200px;
  background: var(--surface);
  border-block: 1px solid var(--border);
  overflow: clip;
}
.workspace .ladder-toolbar {
  position: sticky;
  top: 0;
  z-index: 10;
  background: var(--surface);
}
.chart-note {
  border-top: 1px solid var(--border);
  padding-block: 13px;
  display: flex;
  align-items: flex-start;
  gap: 8px;
  line-height: 1.55;
}
.chart-note svg {
  flex: none;
  margin-top: 2px;
}
.empty {
  min-height: 200px;
  display: grid;
  align-content: center;
  justify-items: center;
  gap: 9px;
  text-align: center;
  padding: 12px;
  background: var(--surface-stripe);
  color: var(--muted);
}
.empty h3 {
  color: var(--text);
}
.empty p {
  font-size: 13px;
}
footer {
  text-align: center;
  padding: 16px 12px;
}
.chart-note {
  padding-inline: 14px;
  font-size: 12px;
  color: var(--muted);
}
footer {
  color: var(--muted);
}
</style>
