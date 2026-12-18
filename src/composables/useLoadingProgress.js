import { ref, watch } from 'vue'

export function useLoadingProgress(progress, loading) {
  const displayed = ref(0)
  const finishing = ref(false)
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
  let position = 0

  watch(
    [progress, loading],
    ([target, pending], _, onCleanup) => {
      const complete = !pending && target === 100
      finishing.value = false
      if (
        reducedMotion.matches ||
        target <= position ||
        (!pending && (!complete || position === 0))
      ) {
        position = target
        displayed.value = target
        return
      }

      finishing.value = complete
      const start = position
      const started = performance.now()
      const duration = complete ? 140 : 320
      let frame = requestAnimationFrame(update)
      onCleanup(() => cancelAnimationFrame(frame))

      function update(now) {
        const fraction = Math.min(1, Math.max(0, (now - started) / duration))
        position = start + (target - start) * (1 - (1 - fraction) ** 2)
        displayed.value = fraction === 1 ? target : Math.floor(position)
        if (fraction < 1) {
          frame = requestAnimationFrame(update)
        } else if (complete) {
          frame = requestAnimationFrame(() => {
            finishing.value = false
          })
        }
      }
    },
    { immediate: true },
  )

  return { displayed, finishing }
}
