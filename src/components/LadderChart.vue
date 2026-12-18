<script setup>
import { computed, nextTick, onMounted, onUnmounted, ref, shallowRef, watch } from 'vue'
import { Crown } from 'lucide-vue-next'
import { groupGeneration } from '../data/lane-groups.js'
import { buildLanes, formatScore, laneKey, layoutLadder, platformLabel } from '../ranking.js'
import { collectVisibleNodes, columnBounds } from '../viewport-motion.js'
import { compositeId } from '../composite-score.js'
const props = defineProps({
  kind: String,
  hardware: Array,
  ranked: Array,
  zoom: Number,
  current: Object,
  brands: Array,
  toolbar: HTMLElement,
  linearScale: Boolean,
})
const emit = defineEmits(['select'])
const colors = { Intel: 'intel', AMD: 'amd', NVIDIA: 'nvidia' }
const activeBrands = computed(() => new Set(props.ranked.map((item) => item.brand)))
const groupItem = (item) => groupGeneration(item, props.kind)
const displayKey = (item) => laneKey(groupItem(item))
const lanes = computed(() => {
  const active = new Set(props.ranked.map(displayKey))
  return buildLanes(props.hardware.map(groupItem), {
    rightmostBrand: props.kind === 'gpu' ? 'Intel' : undefined,
  }).map((lane) => ({
    ...lane,
    visible: lane.key === 'axis' || active.has(lane.key),
  }))
})
const layout = computed(() =>
  layoutLadder(props.ranked, {
    zoom: props.zoom / 100,
    keyOf: displayKey,
    reference: props.current.reference,
    integerTicks: props.current.id === compositeId,
    linearScale: props.linearScale,
  }),
)
const axisIndex = computed(() => lanes.value.findIndex((l) => l.key === 'axis'))
const tierBoundaries = computed(() =>
  layout.value.tiers.slice(1).map((tier) => {
    const tick = layout.value.ticks.reduce((nearest, candidate) => {
      const distance = Math.abs(candidate.y - tier.top)
      const halfHeight = ((candidate.minor ? 14 : 17) * 1.15) / 2
      if (distance > halfHeight + 1) return nearest
      return !nearest || distance < Math.abs(nearest.y - tier.top) ? candidate : nearest
    }, null)
    return { ...tier, tick }
  }),
)
const tip = shallowRef(null)
const tipElement = ref(null)
const tipStyle = ref({})
let activeChip = null

function hideTip() {
  activeChip = null
  tip.value = null
}

function selectNode(node) {
  hideTip()
  emit('select', node)
}

function toggleGenerationTip(lane, event) {
  if (activeChip === event.currentTarget && tip.value?.generationLabel) hideTip()
  else showTip({ generationLabel: lane.gen }, event)
}

function dismissGenerationTip(event) {
  if (tip.value?.generationLabel && !activeChip?.contains(event.target)) hideTip()
}

async function showTip(node, event) {
  const chip = event.currentTarget
  activeChip = chip
  const anchor = chip.getBoundingClientRect()
  tipStyle.value = { visibility: 'hidden' }
  tip.value = node
  await nextTick()
  if (activeChip !== chip || !tipElement.value) return
  const { width, height } = tipElement.value.getBoundingClientRect()
  const viewport = document.documentElement
  const left = Math.max(8, Math.min(anchor.left, viewport.clientWidth - width - 8))
  const above = anchor.top - height - 6
  const top = Math.max(
    8,
    Math.min(
      node.generationLabel || above < 8 ? anchor.bottom + 6 : above,
      viewport.clientHeight - height - 8,
    ),
  )
  tipStyle.value = { left: `${left}px`, top: `${top}px` }
}

watch(layout, hideTip)
onMounted(() => {
  window.addEventListener('scroll', hideTip, true)
  window.addEventListener('resize', hideTip)
  document.addEventListener('pointerdown', dismissGenerationTip)
})
onUnmounted(() => {
  window.removeEventListener('scroll', hideTip, true)
  window.removeEventListener('resize', hideTip)
  document.removeEventListener('pointerdown', dismissGenerationTip)
})
const leftBrand = computed(
  () => lanes.value.slice(0, axisIndex.value).findLast((lane) => lane.visible)?.brand,
)
const rightBrand = computed(
  () => lanes.value.slice(axisIndex.value + 1).find((lane) => lane.visible)?.brand,
)
const axisShape = computed(() => {
  if (!leftBrand.value) return 'left-edge'
  if (!rightBrand.value) return 'right-edge'
  return 'center'
})
const brandBackground = (brand) => `var(--brand-${colors[brand] ?? 'default'}-bg)`
const column = (key) => lanes.value.findIndex((l) => l.key === key) + 1
const connectorRun = 15

function nodeStyle(node) {
  const delta = node.label - node.anchor
  return {
    gridColumn: column(node.key),
    '--label-y': `${node.label}px`,
    '--anchor-y': `${node.anchor}px`,
    '--connector-length': `${Math.hypot(connectorRun, delta)}px`,
    '--connector-angle': `${Math.atan2(delta, connectorRun)}rad`,
  }
}
const brandSpans = computed(() =>
  props.brands.map((name) => ({
    name,
    visible: activeBrands.value.has(name),
    start: lanes.value.findIndex((l) => l.brand === name) + 1,
    size: lanes.value.filter((l) => l.brand === name).length,
  })),
)
const grid = computed(() => {
  const left = lanes.value.slice(0, axisIndex.value).filter((lane) => lane.visible).length
  const right = lanes.value.slice(axisIndex.value + 1).filter((lane) => lane.visible).length
  const twoSides = left > 0 && right > 0
  const slots = twoSides ? 2 * Math.max(left, right) : left + right
  const minLaneWidth = props.kind === 'gpu' ? 156 : 190

  const axisWidth = twoSides ? [106, 0.08, 160] : [126, 0.15, 210]
  return {
    left,
    right,
    twoSides,
    minContentWidth: slots * minLaneWidth,
    axisWidth,
    lanes: lanes.value,
  }
})
const chartStyle = computed(() => {
  const { left, right, twoSides, minContentWidth, axisWidth } = grid.value
  const axisTrack = `clamp(${axisWidth[0]}px, ${axisWidth[1] * 100}vw, ${axisWidth[2]}px)`
  return {
    '--axis-width': axisTrack,
    '--columns': lanes.value
      .map((lane, index) => {
        if (lane.key === 'axis') return axisTrack
        if (!lane.visible) return 'minmax(0, 0fr)'
        const share = twoSides ? (index < axisIndex.value ? right : left) : 1
        return `minmax(0, ${share}fr)`
      })
      .join(' '),
    minWidth: `calc(${minContentWidth}px + ${axisTrack})`,
  }
})

const scrollArea = ref(null)
const chartHead = ref(null)
const toolbarHeight = ref(0)
const axisHead = ref(null)
const plot = ref(null)
let headerFrame = 0
let headerObserver
function measureToolbar() {
  toolbarHeight.value = props.toolbar?.getBoundingClientRect().height ?? 0
}

function queueHeaderSync() {
  if (!headerFrame) headerFrame = requestAnimationFrame(syncPinnedHeaders)
}

function syncPinnedHeaders() {
  headerFrame = 0
  const area = scrollArea.value
  const head = chartHead.value
  const axis = axisHead.value
  if (!area || !head || !axis) return

  const areaLeft = area.getBoundingClientRect().left + area.clientLeft
  const left = Math.max(0, areaLeft)
  const right = Math.min(document.documentElement.clientWidth, areaLeft + area.clientWidth)
  const axisRect = axis.getBoundingClientRect()
  // 贴边标尺覆盖的区域也从品牌与代际可用空间中扣除。
  const labelLeft = axisRect.left <= left + 0.5 ? axisRect.right : left
  const labelRight = axisRect.right >= right - 0.5 ? axisRect.left : right
  const labels = [...head.querySelectorAll('.header-label')].map((label) => {
    const cell = label.parentElement.getBoundingClientRect()
    const visibleLeft = Math.max(labelLeft, cell.left)
    const visibleRight = Math.min(labelRight, cell.right)
    return { label, cell, visibleLeft, visibleRight }
  })

  for (const { label, cell, visibleLeft, visibleRight } of labels) {
    const width = visibleRight - visibleLeft
    const partial = width > 0 && width < cell.width - 0.5
    const properties = {
      '--label-width': partial ? `${Math.max(0, width - 8)}px` : '',
      '--label-offset': partial
        ? `${(visibleLeft + visibleRight - cell.left - cell.right) / 2}px`
        : '',
    }
    for (const [property, value] of Object.entries(properties)) {
      if (label.style.getPropertyValue(property) !== value)
        label.style.setProperty(property, value)
    }
  }
}

function observeHeaders() {
  headerObserver.disconnect()
  headerObserver.observe(scrollArea.value)
  if (props.toolbar) headerObserver.observe(props.toolbar)
  for (const cell of chartHead.value.children) headerObserver.observe(cell)
  measureToolbar()
  queueHeaderSync()
}

onMounted(() => {
  headerObserver = new ResizeObserver(() => {
    queueHeaderSync()
    measureToolbar()
  })
  observeHeaders()
  window.addEventListener('resize', queueHeaderSync)
})
watch([chartHead, grid, () => props.toolbar], () => headerObserver && observeHeaders(), {
  flush: 'post',
})
onUnmounted(() => {
  headerObserver?.disconnect()
  cancelAnimationFrame(headerFrame)
  window.removeEventListener('resize', queueHeaderSync)
})
const moving = shallowRef(new Set())
const entering = shallowRef(new Set())

watch(
  [layout, grid],
  ([next, nextGrid], [previous, previousGrid]) => {
    if (
      !plot.value ||
      !scrollArea.value ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      moving.value = new Set()
      entering.value = new Set()
      return
    }
    // 每次切换只读取容器的几何信息，不逐节点查询或执行 FLIP 测量。
    const plotRect = plot.value.getBoundingClientRect()
    const scrollRect = scrollArea.value.getBoundingClientRect()
    const viewportWidth = document.documentElement.clientWidth
    const viewportHeight = document.documentElement.clientHeight
    const scrollWidth = scrollArea.value.clientWidth
    const currentScroll = scrollArea.value.scrollLeft
    const visibleAt = (state, tracks) => {
      const [min, factor, max] = tracks.axisWidth
      const axisWidth = Math.min(max, Math.max(min, window.innerWidth * factor))
      const width = Math.max(scrollWidth, tracks.minContentWidth + axisWidth)
      const scrollLeft = Math.min(currentScroll, Math.max(0, width - scrollWidth))
      const viewport = {
        left: Math.max(0, scrollRect.left) - scrollRect.left + scrollLeft,
        right:
          Math.min(viewportWidth, scrollRect.left + scrollWidth) -
          scrollRect.left +
          scrollLeft,
        top: Math.max(0, -plotRect.top),
        bottom: Math.min(state.height, viewportHeight - plotRect.top),
      }
      const columns = columnBounds(tracks.lanes, axisWidth, width, tracks.left, tracks.right)
      return collectVisibleNodes(state.nodes, viewport, columns)
    }
    const before = visibleAt(previous, previousGrid)
    const after = visibleAt(next, nextGrid)
    const previousIds = new Set(previous.nodes.map((node) => node.id))
    moving.value = new Set([...before, ...after])
    entering.value = new Set([...after].filter((id) => !previousIds.has(id)))
  },
  { flush: 'pre' },
)
</script>

<template>
  <div
    ref="scrollArea"
    class="ladder-chart chart-scroll"
    :style="{
      '--toolbar-height': `${toolbarHeight}px`,
      '--plot-height': `${layout.height}px`,
    }"
    tabindex="0"
    aria-label="天梯图，可横向滚动"
    @scroll.passive="queueHeaderSync"
  >
    <div
      :style="chartStyle"
      class="chart chart-track"
      :key="kind"
    >
      <div
        ref="chartHead"
        class="chart-head sticky-chart-head"
      >
        <div
          v-for="b in brandSpans"
          :key="b.name"
          :class="['brand-head', colors[b.name], { 'lane-hidden': !b.visible }]"
          :aria-hidden="!b.visible"
          :style="{ gridColumn: `${b.start} / span ${b.size}` }"
        >
          <span
            class="header-label"
            :title="b.name"
            >{{ b.name }}</span
          >
        </div>
        <div
          ref="axisHead"
          class="axis-head"
          :data-shape="axisShape"
          :style="{
            gridColumn: axisIndex + 1,
            '--axis-left-bg': brandBackground(leftBrand || rightBrand),
            '--axis-right-bg': brandBackground(rightBrand || leftBrand),
          }"
        >
          <span>分数标尺</span>
          <small :title="current.label">{{ current.short }}</small>
        </div>
        <template
          v-for="(l, i) in lanes"
          :key="l.key"
        >
          <div
            v-if="l.key !== 'axis'"
            class="generation-cell"
            :style="{ gridColumn: i + 1 }"
            :class="{ 'lane-hidden': !l.visible }"
            :aria-hidden="!l.visible"
          >
            <button
              type="button"
              class="header-label generation-label"
              :disabled="!l.visible"
              @click="toggleGenerationTip(l, $event)"
              @keydown.esc="hideTip"
            >
              {{ l.gen }}
            </button>
          </div>
        </template>
      </div>
      <div
        ref="plot"
        class="plot"
        :style="{ height: `${layout.height}px` }"
      >
        <div
          v-for="(l, i) in lanes"
          :key="l.key"
          class="lane-bg"
          :style="{ gridColumn: i + 1 }"
          :class="{ 'lane-hidden': !l.visible }"
        ></div>
        <div
          class="axis-bg"
          :style="{ gridColumn: axisIndex + 1 }"
        >
          <template v-if="!layout.tiers.length">
            <span
              class="axis-end axis-high"
              aria-hidden="true"
              >高分</span
            >
            <span
              class="axis-end axis-low"
              aria-hidden="true"
              >低分</span
            >
          </template>
          <template v-else>
            <span
              v-for="tier in layout.tiers"
              :key="tier.key"
              class="tier-label"
              :style="{
                '--tier-center': `${(tier.top + tier.bottom) / 2}px`,
                '--tier-font-limit': `${(tier.bottom - tier.top) / 2.4}px`,
              }"
              >{{ tier.label }}</span
            >
          </template>
          <div
            v-for="tier in tierBoundaries"
            :key="tier.key"
            class="tier-boundary tier-boundary-on-scale"
            :style="{ top: `${tier.top}px` }"
            aria-hidden="true"
          >
            <span
              v-if="tier.tick"
              class="tier-boundary-gap score-label"
              :class="{ 'tick-minor': tier.tick.minor }"
              >{{ formatScore(tier.tick.value) }}</span
            >
          </div>
          <div
            v-for="(tick, i) in layout.ticks"
            :key="i"
            class="tick"
            :style="{ '--y': `${tick.y}px` }"
            aria-hidden="true"
          >
            <span
              class="score-label"
              :class="[
                tick.y / layout.height < 0.45 ? 'tick-warm' : 'tick-cool',
                { 'tick-minor': tick.minor },
              ]"
              >{{ formatScore(tick.value) }}</span
            >
          </div>
        </div>
        <div
          v-for="tier in layout.tiers.slice(1)"
          :key="tier.key"
          class="tier-boundary axis-tier-boundary"
          :style="{ top: `${tier.top}px` }"
          aria-hidden="true"
        ></div>
        <div
          v-for="(tick, i) in layout.ticks"
          :key="i"
          class="tick-line"
          :style="{ '--y': `${tick.y}px` }"
          aria-hidden="true"
        ></div>
        <div
          v-for="n in layout.nodes"
          :key="n.id"
          :class="[
            'node',
            n.platform,
            {
              'node-estimated': n.estimate,
              'node-moving': moving.has(n.id),
              'node-entering': entering.has(n.id),
            },
          ]"
          :data-rank="n.rank"
          :style="nodeStyle(n)"
        >
          <i
            class="connector"
            aria-hidden="true"
          ></i
          ><i
            class="anchor"
            aria-hidden="true"
          ></i>
          <button
            class="chip"
            @click="selectNode(n)"
            @mouseenter="showTip(n, $event)"
            @mouseleave="hideTip"
            @focus="showTip(n, $event)"
            @blur="hideTip"
            @keydown.esc="hideTip"
            :aria-label="`${n.brand} ${n.model}，${platformLabel[n.platform]}，${n.composite?.referenceOnly ? '综合分参考' : n.estimate ? '估算参考' : `第 ${n.rank} 名`}，${formatScore(n.score)} 分`"
          >
            <Crown
              v-if="n.rank <= 3"
              class="rank-crown"
              :size="14"
              aria-hidden="true"
            />
            <strong>{{ n.model }}</strong>
          </button>
        </div>
      </div>
    </div>
  </div>
  <Teleport to="body">
    <Transition name="chip-tip">
      <div
        v-if="tip"
        ref="tipElement"
        class="chip-tooltip"
        :style="tipStyle"
        aria-hidden="true"
      >
        <span
          v-if="tip.generationLabel"
          class="tooltip-model generation-tooltip"
          >{{ tip.generationLabel }}</span
        >
        <template v-else>
          <span class="tooltip-model">{{ tip.model }}</span>
          <b>{{
            tip.composite?.referenceOnly
              ? '综合分参考'
              : tip.estimate
                ? '估算参考'
                : `第 ${tip.rank} 名`
          }}</b>
          <span
            >{{ tip.estimate && !tip.composite ? '约 ' : ''
            }}{{ formatScore(tip.score) }} 分</span
          >
        </template>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.chart-scroll {
  overflow: auto;
  overscroll-behavior-x: contain;
  scrollbar-color: light-dark(#aab6d0, #596981) var(--surface-inset);
}
.chart-head,
.plot {
  display: grid;
  grid-template-columns: var(--columns);
  transition: grid-template-columns 0.28s ease;
}
.chart-track {
  transition: min-width 0.28s ease;
}
.sticky-chart-head {
  z-index: 6;
  background: var(--surface);
  translate: 0 var(--header-offset, 0px);
}
@supports (animation-timeline: view()) {
  .chart-scroll {
    /* 以页视口为参照，只在图表覆盖标题下方的表头区域时跟随。 */
    view-timeline: --ladder-scroll block;
    view-timeline-inset: var(--toolbar-height) calc(100% - var(--toolbar-height) - 86px);
  }
  .sticky-chart-head {
    animation: ladder-sticky linear both;
    animation-duration: auto !important;
    animation-timeline: --ladder-scroll;
    animation-range: contain;
  }
}
@keyframes ladder-sticky {
  from {
    translate: 0 0;
  }
  to {
    translate: 0 var(--header-travel, var(--plot-height));
  }
}
.brand-head,
.generation-cell,
.lane-bg {
  min-width: 0;
  overflow: hidden;
  transition:
    opacity 0.2s ease,
    visibility 0s;
}
.chart-head .lane-hidden,
.plot .lane-hidden {
  opacity: 0;
  visibility: hidden;
  padding-inline: 0;
  border-inline-width: 0;
  transition:
    opacity 0.2s ease,
    visibility 0s 0.2s;
}
.chart-head {
  --brand-row-height: 49px;
  --brand-default-bg: var(--surface-alt);
  --brand-intel-bg: light-dark(#eef5ff, #1c3252);
  --brand-amd-bg: light-dark(#fff0f1, #42252e);
  --brand-nvidia-bg: light-dark(#edf7eb, #243d2e);
  grid-template-rows: var(--brand-row-height) 37px;
  position: relative;
  text-align: center;
}
.brand-head {
  grid-row: 1;
  display: flex;
  justify-content: center;
  align-items: center;
  gap: 6px;
  font-size: 20px;
  font-weight: 850;
  letter-spacing: 0.025em;
  background: var(--brand-default-bg);
  color: var(--text);
}
.brand-head i {
  margin: 0;
  background: currentColor;
}
.brand-head.intel {
  color: light-dark(#1c58a4, #a7cbff);
  background: var(--brand-intel-bg);
}
.brand-head.amd {
  color: light-dark(#a43541, #ffacb5);
  background: var(--brand-amd-bg);
}
.brand-head.nvidia {
  color: light-dark(#366623, #b8e7a2);
  background: var(--brand-nvidia-bg);
}
.axis-head {
  z-index: 3;
  isolation: isolate;
  grid-row: 1 / 3;
  min-width: 0;
  display: flex;
  flex-direction: column;
  justify-content: flex-start;
  align-items: center;
  gap: 3px;
  padding: 32px 5px 0;
  color: #fff;
  font-size: 16px;
  font-weight: 750;
  line-height: 1.2;
  background: linear-gradient(to right, var(--axis-left-bg) 50%, var(--axis-right-bg) 50%);
}
.axis-head > span {
  white-space: nowrap;
}
.axis-head::before {
  position: absolute;
  z-index: -1;
  inset: 0;
  content: '';
  background: linear-gradient(110deg, #8e3018, #aa3d18);
  clip-path: polygon(
    50% 0,
    100% var(--brand-row-height),
    100% 100%,
    0 100%,
    0 var(--brand-row-height)
  );
  transition: clip-path 0.28s ease;
}
.axis-head[data-shape='right-edge']::before {
  clip-path: polygon(50% 0, 100% 0, 100% 100%, 0 100%, 0 var(--brand-row-height));
}
.axis-head[data-shape='left-edge']::before {
  clip-path: polygon(50% 0, 100% var(--brand-row-height), 100% 100%, 0 100%, 0 0);
}
.axis-head small {
  max-width: 100%;
  font-size: 14px;
  line-height: 15px;
  overflow-wrap: anywhere;
  color: #ffe8d5;
}
.generation-cell {
  grid-row: 2;
  min-width: 0;
  border-inline-end: 1px solid var(--border);
  border-bottom: 1px solid var(--border);
  background: var(--surface-alt);
  padding: 0 4px;
  color: var(--muted);
  font-size: 14px;
  font-weight: 700;
  display: grid;
  place-items: center;
  line-height: 1.25;
}
.header-label {
  display: block;
  min-width: 0;
  width: var(--label-width, 100%);
  max-width: 100%;
  translate: var(--label-offset, 0px) 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.generation-label {
  padding: 0;
  border: 0;
  background: transparent;
  font: inherit;
}
.generation-label:focus-visible {
  outline-offset: -2px;
}
.generation-tooltip {
  white-space: normal;
  overflow-wrap: anywhere;
  max-width: calc(100vw - 40px);
}
.axis-head,
.axis-bg {
  position: sticky;
  inset-inline: 0;
}
.plot {
  position: relative;
  isolation: isolate;
  grid-template-rows: 1fr;
  background: var(--surface);
  transition:
    height 0.38s ease,
    grid-template-columns 0.28s ease;
  /* 裁剪图层，但让标尺继续以外层横向滚动容器为准。 */
  overflow: clip;
}
.lane-bg {
  grid-row: 1;
  border-inline-end: 1px solid var(--border-soft);
}
.lane-bg:nth-child(even) {
  background: var(--surface-stripe);
}
.axis-bg {
  grid-row: 1;
  z-index: 3;
  pointer-events: none;
  background-color: var(--surface);
  background-image: linear-gradient(
    180deg,
    light-dark(#ff984d, #72391f) 0%,
    light-dark(#ffd18a, #644629) 34%,
    light-dark(#f5e6ad, #514b2e) 52%,
    light-dark(#b6e2db, #254a4d) 73%,
    light-dark(#a9c9f8, #223b64) 100%
  );
  border-inline: 1px solid #b58b7770;
  box-shadow: inset 0 0 20px light-dark(#ffffff36, #090c1855);
}
.axis-end {
  position: absolute;
  inset-inline: 0;
  text-align: center;
  font-size: 13px;
  font-weight: 800;
  color: light-dark(#4d2315, #ffdfbe);
}
.axis-high {
  inset-block-start: 11px;
}
.axis-low {
  inset-block-end: 11px;
  color: light-dark(#163367, #d9eaff);
}
.tier-boundary {
  position: absolute;
  z-index: 1;
  inset-inline: 0;
  border-top: 2px solid light-dark(#53647f, #8394b0);
  transform: translateY(-50%);
  transition: top 0.38s ease;
  pointer-events: none;
}
.tier-boundary-on-scale {
  display: flex;
  align-items: center;
  height: 2px;
  border: 0;
}
.tier-boundary-on-scale::before,
.tier-boundary-on-scale::after {
  content: '';
  flex: 1;
  border-top: 2px solid light-dark(#53647f, #8394b0);
}
.tier-boundary-gap {
  flex: none;
  padding-inline: 4px;
  visibility: hidden;
}
.tier-label {
  position: absolute;
  z-index: 0;
  left: 50%;
  top: var(--tier-center);
  transform: translate(-50%, -50%);
  writing-mode: vertical-rl;
  text-orientation: upright;
  white-space: nowrap;
  font-size: min(88px, calc(var(--axis-width) - 40px), var(--tier-font-limit));
  font-weight: 900;
  line-height: 1;
  color: light-dark(rgb(35 54 83 / 13%), rgb(225 235 255 / 16%));
  transition: top 0.38s ease;
  pointer-events: none;
  user-select: none;
}
.tick,
.tick-line {
  position: absolute;
  inset-inline: 0;
  top: var(--y);
  height: 0;
  pointer-events: none;
  transition: top 0.38s ease;
}
.tick {
  z-index: 1;
  display: flex;
  justify-content: center;
  align-items: flex-start;
}
.tick-line {
  border-top: 1px dashed light-dark(#bac5d9, #46536d);
}
.tick span {
  transform: translateY(-50%);
}
.score-label {
  font-size: 17px;
  font-weight: 800;
  font-variant-numeric: tabular-nums;
  line-height: 1.15;
}
.score-label.tick-minor {
  font-size: 14px;
  font-weight: 650;
}
.tick-warm {
  color: light-dark(#5d2915, #ffdfbe);
}
.tick-cool {
  color: light-dark(#183954, #d9eaff);
}
.node {
  position: relative;
  grid-row: 1;
  height: 0;
  z-index: 2;
  color: var(--desktop);
  pointer-events: none;
}
.node.mobile {
  color: var(--mobile);
}
.anchor,
.connector {
  position: absolute;
  left: 9px;
  background: currentColor;
}
.anchor {
  top: var(--anchor-y);
  width: 9px;
  height: 9px;
  border-radius: 50%;
  transform: translate(-50%, -50%);
  box-shadow: 0 0 0 2px var(--surface);
}
.node-moving :is(.anchor, .chip) {
  transition: top 0.43s cubic-bezier(0.2, 0.75, 0.23, 1);
}
.connector {
  top: var(--anchor-y);
  height: 1px;
  width: var(--connector-length);
  transform: translateY(-50%) rotate(var(--connector-angle));
  transform-origin: left center;
  opacity: 0.6;
}
.node-moving .connector {
  transition:
    top 0.43s cubic-bezier(0.2, 0.75, 0.23, 1),
    width 0.43s cubic-bezier(0.2, 0.75, 0.23, 1),
    transform 0.43s cubic-bezier(0.2, 0.75, 0.23, 1);
}
.chip {
  color: inherit;
  pointer-events: auto;
  position: absolute;
  top: var(--label-y);
  left: 24px;
  right: 5px;
  transform: translateY(-50%);
  display: block;
  text-align: left;
  line-height: 1.2;
  height: 22px;
  padding: 0 6px;
  border: 1px solid transparent;
  background: transparent;
  border-radius: 6px;
}
.chip strong {
  display: block;
  font-size: 15px;
  line-height: 20px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.node:has(.chip:hover),
.node:has(.chip:focus-visible) {
  z-index: 5;
}
.node:has(.chip:hover) .connector,
.node:has(.chip:focus-visible) .connector {
  height: 2px;
  opacity: 1;
}
.chip-tooltip {
  position: fixed;
  z-index: 100;
  display: grid;
  grid-template-columns: max-content max-content;
  gap: 3px 8px;
  padding: 5px 8px;
  white-space: nowrap;
  background: light-dark(#172037, #080e1a);
  color: white;
  border-radius: 6px;
  box-shadow: 0 3px 10px #12172a35;
  font-size: 12px;
  font-variant-numeric: tabular-nums;
  pointer-events: none;
}
.chip-tip-enter-active,
.chip-tip-leave-active {
  transition:
    opacity 0.15s ease,
    transform 0.15s ease;
}
.chip-tip-enter-from,
.chip-tip-leave-to {
  opacity: 0;
  transform: translateY(4px);
}
.tooltip-model {
  grid-column: 1 / -1;
  max-width: 155px;
  white-space: normal;
  overflow-wrap: anywhere;
}
.node-estimated :is(.chip, .anchor, .connector) {
  opacity: 0.5;
}
.chip:has(.rank-crown) {
  display: flex;
  align-items: center;
  gap: 5px;
}
.rank-crown {
  flex: none;
  transform: rotate(-18deg);
}
.node[data-rank='1'] .rank-crown {
  color: var(--gold);
}
.node[data-rank='2'] .rank-crown {
  color: var(--silver);
}
.node[data-rank='3'] .rank-crown {
  color: var(--bronze);
}
.chip:hover strong,
.chip:focus-visible strong {
  text-decoration: underline;
  text-underline-offset: 2px;
}
.node-entering {
  animation: node-appear 0.2s ease-out;
}
@keyframes node-appear {
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
}
.brand-head i {
  width: 7px;
  height: 7px;
  border-radius: 50%;
}
</style>
