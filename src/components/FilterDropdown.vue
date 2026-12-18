<script setup>
import { computed } from 'vue'
import { ChevronDown } from 'lucide-vue-next'
import { usePopover } from '../composables/usePopover.js'

const props = defineProps({
  label: String,
  placeholder: String,
  options: Array,
  multiple: Boolean,
})
const model = defineModel({ type: [String, Array], required: true })
const { id, root, trigger, open, offset, toggle, close } = usePopover(260)
const selected = (value) =>
  props.multiple ? model.value.includes(value) : model.value === value
const summary = computed(() => {
  const matches = props.options.filter((option) => selected(option.value))
  if (matches.length > 1) return `已选 ${matches.length} 项`
  return matches[0]?.label ?? props.placeholder
})

function choose(value) {
  if (props.multiple) {
    model.value = selected(value)
      ? model.value.filter((item) => item !== value)
      : [...model.value, value]
  } else {
    model.value = value
    close(true)
  }
}
</script>

<template>
  <div
    ref="root"
    class="dropdown"
    @keydown.esc="open && close(true)"
  >
    <button
      ref="trigger"
      type="button"
      class="dropdown-trigger"
      :aria-label="`${label}：${summary}`"
      :aria-expanded="open"
      :aria-controls="id"
      @click="toggle"
    >
      <slot name="icon" />
      <span>{{ summary }}</span>
      <ChevronDown
        :size="14"
        aria-hidden="true"
      />
    </button>
    <Transition name="filter-panel">
      <div
        v-show="open"
        :id="id"
        class="dropdown-panel"
        role="group"
        :aria-label="`${label}选项`"
        :style="{ left: `${offset}px` }"
      >
        <button
          v-if="multiple"
          type="button"
          class="option reset-option"
          :aria-pressed="!model.length"
          @click="model = []"
        >
          {{ placeholder }}
        </button>
        <template
          v-for="option in options"
          :key="option.value"
        >
          <label
            v-if="multiple"
            class="option"
          >
            <input
              type="checkbox"
              :checked="selected(option.value)"
              @change="choose(option.value)"
            />
            {{ option.label }}
          </label>
          <button
            v-else
            type="button"
            class="option"
            :aria-pressed="selected(option.value)"
            @click="choose(option.value)"
          >
            {{ option.label }}
          </button>
        </template>
      </div>
    </Transition>
  </div>
</template>

<style scoped>
.dropdown {
  position: relative;
  max-width: 100%;
}
.dropdown-trigger {
  display: flex;
  gap: 7px;
  align-items: center;
  max-width: 100%;
  min-height: 35px;
  padding: 4px 9px;
  font-size: 13px;
  color: var(--text);
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 8px;
}
.dropdown-trigger span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.dropdown-trigger svg {
  flex: none;
}
.dropdown-trigger:hover,
.dropdown-trigger[aria-expanded='true'] {
  border-color: var(--focus);
  background: var(--surface-alt);
}
.dropdown-panel {
  position: absolute;
  z-index: 20;
  top: calc(100% + 6px);
  width: min(260px, calc(100vw - 24px));
  max-height: 260px;
  overflow: auto;
  padding: 5px;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--surface);
  box-shadow: 0 6px 20px #12172a28;
}
.option {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  padding: 7px 8px;
  text-align: start;
  font-size: 13px;
  cursor: pointer;
  border: 0;
  border-radius: 5px;
  background: transparent;
}
.option:hover,
.option:focus-within,
.option[aria-pressed='true'] {
  background: var(--accent-bg);
  color: var(--accent);
}
.option input {
  margin: 0;
  accent-color: var(--accent);
}
.reset-option {
  margin-bottom: 3px;
}
.filter-panel-enter-active,
.filter-panel-leave-active {
  transition:
    opacity 0.14s ease,
    transform 0.14s ease;
}
.filter-panel-enter-from,
.filter-panel-leave-to {
  opacity: 0;
  transform: translateY(-4px);
}
</style>
