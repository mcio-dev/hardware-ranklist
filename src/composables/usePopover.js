import { onMounted, onUnmounted, ref, useId } from 'vue'

export function usePopover(width, { floating = false } = {}) {
  const id = useId()
  const root = ref(null)
  const trigger = ref(null)
  const open = ref(false)
  const offset = ref(0)
  const top = ref(0)
  const panel = ref(null)

  function reposition() {
    if (!root.value) return
    const rect = root.value.getBoundingClientRect()
    const available = document.documentElement.clientWidth
    const panelWidth = Math.min(width, available - 24)
    const left = Math.min(Math.max(12, rect.left), available - panelWidth - 12)
    offset.value = floating ? left : left - rect.left
    top.value = rect.bottom + 7
  }

  function close(restoreFocus = false) {
    open.value = false
    if (restoreFocus) trigger.value?.focus()
  }

  function toggle() {
    if (open.value) return close()
    reposition()
    open.value = true
  }

  function dismissOutside(event) {
    if (
      open.value &&
      !root.value?.contains(event.target) &&
      !panel.value?.contains(event.target)
    )
      close()
  }

  function onScroll(event) {
    if (!open.value) return
    if (event.target === document || event.target.contains?.(root.value)) reposition()
  }

  onMounted(() => {
    document.addEventListener('pointerdown', dismissOutside)
    window.addEventListener('resize', reposition)
    if (floating) window.addEventListener('scroll', onScroll, true)
  })
  onUnmounted(() => {
    document.removeEventListener('pointerdown', dismissOutside)
    window.removeEventListener('resize', reposition)
    if (floating) window.removeEventListener('scroll', onScroll, true)
  })

  return { id, root, trigger, open, offset, top, panel, toggle, close }
}
