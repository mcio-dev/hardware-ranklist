<script setup>
import { usePopover } from '../composables/usePopover.js'

const zoom = defineModel({ type: Number, required: true })
const presets = [50, 100, 200, 300]
const { id, root, trigger, open, offset, top, panel, toggle, close } = usePopover(320, {
  floating: true,
})
</script>

<template>
  <div
    ref="root"
    class="zoom-popover"
    @keydown.esc="open && close(true)"
  >
    <button
      ref="trigger"
      type="button"
      class="zoom-trigger"
      :aria-expanded="open"
      :aria-controls="id"
      @click="toggle"
    >
      纵向缩放 {{ zoom }}%
    </button>
    <Teleport to="body">
      <Transition name="zoom-panel">
        <div
          v-show="open"
          :id="id"
          ref="panel"
          class="zoom-panel"
          :style="{ left: `${offset}px`, top: `${top}px` }"
          @keydown.esc="close(true)"
        >
          <input
            v-model.number="zoom"
            type="range"
            min="50"
            max="300"
            step="5"
            aria-label="纵向缩放"
            :aria-valuetext="`${zoom}%`"
          />
          <div
            class="presets"
            role="group"
            aria-label="缩放快捷选项"
          >
            <button
              v-for="preset in presets"
              :key="preset"
              type="button"
              :aria-pressed="zoom === preset"
              @click="zoom = preset"
            >
              {{ preset }}%
            </button>
          </div>
        </div>
      </Transition>
    </Teleport>
  </div>
</template>

<style scoped>
.zoom-popover {
  position: relative;
}
.zoom-trigger,
.presets button {
  padding: 5px 9px;
  background: var(--surface-inset);
  color: var(--accent);
  border: 1px solid var(--border);
  border-radius: 6px;
  font-size: 13px;
  font-weight: 650;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.zoom-trigger:hover,
.zoom-trigger[aria-expanded='true'],
.presets button:hover,
.presets button[aria-pressed='true'] {
  background: var(--accent-bg);
  border-color: var(--accent-border);
}
.zoom-panel {
  position: fixed;
  z-index: 30;
  width: min(320px, calc(100vw - 24px));
  padding: 12px;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 9px;
  box-shadow: 0 6px 20px #12172a28;
}
.zoom-panel input {
  display: block;
  width: 100%;
  margin: 2px 0 10px;
  accent-color: var(--accent);
  cursor: pointer;
}
.presets {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 4px;
}
.presets button {
  padding-inline: 4px;
}
.zoom-panel-enter-active,
.zoom-panel-leave-active {
  transition:
    opacity 0.14s ease,
    transform 0.14s ease;
}
.zoom-panel-enter-from,
.zoom-panel-leave-to {
  opacity: 0;
  transform: translateY(-4px);
}
</style>
