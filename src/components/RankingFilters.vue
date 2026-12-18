<script setup>
import { BarChart3, Cpu, Info, Laptop, Monitor, Search, X } from 'lucide-vue-next'
import { platformLabel } from '../ranking.js'
import FilterDropdown from './FilterDropdown.vue'
import { site } from '../../site.config.js'

const categoryIcons = { cpu: Cpu, gpu: Monitor }
const metric = defineModel('metric', { type: String, required: true })
const platform = defineModel('platform', { type: String, required: true })
const memory = defineModel('memory', { type: Array, required: true })
const brand = defineModel('brand', { type: Array, required: true })
const generation = defineModel('generation', { type: Array, required: true })
const query = defineModel('query', { type: String, required: true })
defineProps({
  kind: String,
  routePrefix: String,
  metrics: Array,
  brands: Array,
  generations: Array,
  memoryTypes: Array,
  hasFilters: Boolean,
})
const emit = defineEmits(['reset', 'benchmark-info'])
const reset = () => emit('reset')
</script>

<template>
  <div
    class="toolbar"
    role="group"
    aria-label="筛选条件"
  >
    <nav
      class="category"
      aria-label="硬件类别"
    >
      <a
        v-for="route in site.routes"
        :key="route.path"
        :href="`${routePrefix}${route.path}/`"
        :aria-current="kind === route.kind ? 'page' : undefined"
      >
        <component
          :is="categoryIcons[route.kind]"
          :size="17"
        />
        {{ route.kind.toUpperCase() }} <span>{{ route.label }}</span>
      </a>
    </nav>
    <label class="search"
      ><Search :size="17" /><input
        v-model="query"
        type="search"
        aria-label="搜索硬件型号"
        placeholder="搜索型号，例如 9800X3D" /><button
        v-if="query"
        class="icon-btn"
        aria-label="清空搜索"
        @click="query = ''"
      >
        <X :size="15" /></button
    ></label>

    <div class="benchmark-filter">
      <FilterDropdown
        v-model="metric"
        label="跑分类型"
        :options="metrics.map((m) => ({ value: m.id, label: m.label }))"
      >
        <template #icon
          ><BarChart3
            :size="16"
            aria-hidden="true"
        /></template>
      </FilterDropdown>
      <button
        class="icon-btn benchmark-info"
        type="button"
        aria-label="当前跑分项目说明"
        title="当前跑分项目说明"
        @click="$emit('benchmark-info')"
      >
        <Info :size="19" />
      </button>
    </div>
    <div
      class="segment"
      role="group"
      aria-label="平台"
    >
      <button
        v-for="p in ['', 'desktop', 'mobile']"
        :key="p"
        :aria-pressed="platform === p"
        @click="platform = p"
      >
        <component
          v-if="p"
          :is="p === 'desktop' ? Monitor : Laptop"
          :size="14"
        />{{ platformLabel[p] || '全部平台' }}
      </button>
    </div>
    <div class="extra-filters">
      <FilterDropdown
        v-if="kind === 'cpu'"
        v-model="memory"
        label="CPU 支持内存"
        placeholder="全部内存"
        :options="memoryTypes.map((value) => ({ value, label: value }))"
        multiple
      />
      <FilterDropdown
        v-model="brand"
        label="品牌"
        placeholder="全部品牌"
        :options="brands.map((value) => ({ value, label: value }))"
        multiple
      />
      <FilterDropdown
        v-model="generation"
        label="代际"
        placeholder="全部代际"
        :options="generations.map((g) => ({ value: g.key, label: g.gen }))"
        multiple
      />
    </div>
    <button
      v-if="hasFilters"
      class="text-btn"
      @click="reset"
    >
      重置筛选
    </button>
  </div>
</template>

<style scoped>
.toolbar {
  justify-content: flex-start;
  flex-wrap: wrap;
  gap: 6px;
  padding-block: 7px;
  border-bottom: 1px solid var(--border);
}
.category,
.segment {
  display: flex;
  gap: 3px;
  background: var(--surface-inset);
  border: 1px solid var(--border-soft);
  border-radius: 9px;
  padding: 3px;
}
.category a,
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
.category a {
  padding: 5px 9px;
  text-decoration: none;
}
.category a[aria-current='page'] {
  color: white;
  background: #4556cd;
  box-shadow: 0 2px 5px #364bc34a;
}
.segment button[aria-pressed='true'] {
  background: var(--surface);
  color: var(--accent);
  box-shadow: 0 1px 4px #252b5120;
}
.search {
  display: flex;
  align-items: center;
  gap: 7px;
  border: 1px solid var(--border);
  background: var(--surface);
  border-radius: 8px;
  color: var(--muted);
  padding-inline: 10px;
}
.search {
  width: min(225px, 100%);
  height: 33px;
}
.search input {
  width: 100%;
  min-width: 0;
  color: var(--text);
  border: 0;
  background: transparent;
  font-size: 13px;
  padding: 7px 0;
}
.search input::-webkit-search-cancel-button {
  display: none;
}
.search:focus-within {
  border-color: light-dark(#6476ed, #a5b2ff);
  box-shadow: 0 0 0 2px light-dark(#6476ed35, #a5b2ff40);
}
.search input:focus-visible {
  outline: none;
}
.toolbar {
  display: flex;
  align-items: center;
  padding-inline: 14px;
}
.benchmark-info {
  color: var(--accent);
  margin-inline-start: -4px;
}
.benchmark-filter,
.extra-filters {
  display: contents;
}
@media (max-width: 620px) {
  .toolbar {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    align-items: stretch;
    padding-inline: 8px;
  }
  .category a,
  .segment button {
    flex: 1 1 0;
    padding-inline: 4px;
  }
  .search {
    width: 100%;
  }
  .benchmark-filter,
  .extra-filters {
    display: grid;
    gap: 6px;
  }
  .benchmark-filter {
    grid-template-columns: minmax(0, 1fr) 36px;
  }
  .benchmark-info {
    margin-inline-start: 0;
    border: 1px solid var(--border);
  }
  .extra-filters {
    grid-auto-flow: column;
    grid-auto-columns: minmax(0, 1fr);
  }
  .toolbar :deep(.dropdown-trigger) {
    width: 100%;
  }
  .toolbar :deep(.dropdown-trigger span) {
    flex: 1;
    text-align: start;
  }
  .extra-filters > :last-child :deep(.dropdown-panel) {
    inset-inline-end: 0;
  }
  .extra-filters > :nth-child(2):not(:last-child) :deep(.dropdown-panel) {
    inset-inline-start: 50%;
    translate: -50% 0;
  }
  .toolbar > .text-btn {
    display: none;
  }
}
</style>
