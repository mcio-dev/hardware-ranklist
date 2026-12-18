<script setup>
import { computed } from 'vue'
import { BarChart3, Info, List } from 'lucide-vue-next'
import ZoomPopover from './ZoomPopover.vue'
const props = defineProps({
  kind: String,
  ranked: Array,
  missing: Number,
  estimatedCount: Number,
  ready: Boolean,
})
defineEmits(['stats'])
const zoom = defineModel('zoom', { type: Number, required: true })
const view = defineModel('view', { type: String, required: true })
const hideEstimated = defineModel('hideEstimated', { type: Boolean, required: true })
const linearScale = defineModel('linearScale', { type: Boolean, required: true })
const visibleEstimates = computed(() =>
  view.value === 'ladder' && !hideEstimated.value ? props.estimatedCount : 0,
)
</script>

<template>
  <div class="chart-toolbar">
    <div class="chart-heading">
      <h1 id="ladder-title">
        {{ kind.toUpperCase() }} 性能天梯
        <span
          class="count"
          aria-live="polite"
          >{{ ranked.length + visibleEstimates }} 款型号</span
        >
        <template v-if="ready">
          <span class="count omitted"
            >未展示 {{ missing + estimatedCount - visibleEstimates }} 款</span
          >
          <button
            type="button"
            class="icon-btn stats-button"
            aria-label="查看型号统计"
            @click="$emit('stats')"
          >
            <Info
              :size="17"
              aria-hidden="true"
            />
          </button>
        </template>
      </h1>
      <div class="legend">
        <span><i class="desktop-dot"></i> 桌面端</span>
        <span><i class="mobile-dot"></i> 移动端</span>
      </div>
    </div>
    <div class="chart-controls">
      <div
        v-if="view === 'ladder' && ready"
        class="ladder-tools"
      >
        <ZoomPopover
          v-if="ranked.length || estimatedCount"
          v-model="zoom"
        />
        <button
          class="estimate-toggle"
          type="button"
          :aria-pressed="hideEstimated"
          @click="hideEstimated = !hideEstimated"
        >
          隐藏估算
        </button>
        <button
          class="estimate-toggle"
          type="button"
          :aria-pressed="linearScale"
          @click="linearScale = !linearScale"
        >
          等距标尺
        </button>
      </div>
      <div
        class="segment view-switch"
        role="group"
        aria-label="显示方式"
      >
        <button
          :aria-pressed="view === 'ladder'"
          @click="view = 'ladder'"
        >
          <BarChart3 :size="15" /> 天梯</button
        ><button
          :aria-pressed="view === 'list'"
          @click="view = 'list'"
        >
          <List :size="15" /> 榜单
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.chart-toolbar {
  position: relative;
  padding-block: 7px;
  flex-wrap: wrap;
  gap: 7px 12px;
}
.chart-heading,
.chart-controls {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 7px;
}
.chart-heading {
  gap: 7px 16px;
}
.ladder-tools {
  display: flex;
  align-items: center;
  gap: 7px;
}
.estimate-toggle {
  padding: 6px 9px;
  border: 1px solid var(--border);
  border-radius: 7px;
  background: var(--surface);
  color: var(--muted);
  font-size: 13px;
  font-weight: 650;
  white-space: nowrap;
}
.estimate-toggle:hover,
.estimate-toggle[aria-pressed='true'] {
  border-color: var(--accent-border);
  background: var(--accent-bg);
  color: var(--accent);
}
.chart-toolbar h1 {
  font-size: 19px;
  letter-spacing: -0.01em;
  display: flex;
  gap: 9px;
  align-items: center;
  flex-wrap: wrap;
}
.count {
  padding: 3px 7px;
  background: var(--accent-bg);
  color: var(--accent);
  border-radius: 5px;
  font-size: 11px;
  white-space: nowrap;
}
.legend {
  display: flex;
  align-items: center;
  gap: 10px;
  white-space: nowrap;
  font-size: 12px;
  color: var(--muted);
}
.legend i.desktop-dot {
  background: var(--desktop);
}
.legend i.mobile-dot {
  background: var(--mobile);
}
.omitted {
  background: light-dark(#fff3df, #3d3022);
  color: light-dark(#80500f, #f2c583);
}
.stats-button {
  color: var(--accent);
}
.segment {
  display: flex;
  gap: 3px;
  background: var(--surface-inset);
  border: 1px solid var(--border-soft);
  border-radius: 9px;
  padding: 3px;
}
.segment button {
  border: 0;
  background: transparent;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  color: var(--muted);
  white-space: nowrap;
  border-radius: 6px;
  font-size: 13px;
  font-weight: 650;
  padding: 5px 8px;
}
.segment button[aria-pressed='true'] {
  background: var(--surface);
  color: var(--accent);
  box-shadow: 0 1px 4px #252b5120;
}
.chart-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding-inline: 14px;
}
@media (max-width: 620px) {
  .chart-controls {
    width: 100%;
    min-width: 0;
    flex-wrap: nowrap;
  }
  .ladder-tools {
    flex: 0 1 auto;
    min-width: 0;
    overflow-x: auto;
    overscroll-behavior-x: contain;
    scrollbar-width: none;
    padding: 2px;
  }
  .ladder-tools > * {
    flex: none;
  }
  .view-switch {
    flex: none;
    margin-inline-start: auto;
  }
}
.legend i {
  display: inline-block;
  width: 7px;
  height: 7px;
  border-radius: 50%;
}
</style>
