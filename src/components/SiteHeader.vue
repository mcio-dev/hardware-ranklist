<script setup>
import { computed, nextTick, onMounted, onUnmounted, ref } from 'vue'
import { BookOpen, Github, Moon, Sun } from 'lucide-vue-next'
import { site } from '../../site.config.js'

defineEmits(['sources'])
const root = document.documentElement
const system = window.matchMedia('(prefers-color-scheme: dark)')
const preference = ref(root.dataset.theme)
const systemDark = ref(system.matches)
const dark = computed(() =>
  preference.value ? preference.value === 'dark' : systemDark.value,
)
const themeLabel = computed(() => (dark.value ? '切换到浅色主题' : '切换到暗色主题'))
const syncSystem = (event) => (systemDark.value = event.matches)
onMounted(() => system.addEventListener('change', syncSystem))
onUnmounted(() => system.removeEventListener('change', syncSystem))

let themeTransition

function toggleTheme() {
  const theme = dark.value ? 'light' : 'dark'
  function apply() {
    preference.value = theme
    root.dataset.theme = theme
    try {
      localStorage.setItem('hardware-ranklist-theme', theme)
    } catch {
      // 存储不可用时仍可切换当前页面的配色。
    }
    return nextTick()
  }

  themeTransition?.skipTransition()
  if (
    !document.startViewTransition ||
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  ) {
    apply()
    return
  }
  themeTransition = document.startViewTransition(apply)
  const current = themeTransition
  current.finished.finally(() => {
    if (themeTransition === current) themeTransition = null
  })
}
</script>

<template>
  <header class="topbar">
    <div class="shell nav">
      <a
        class="wordmark"
        href="#top"
        ><span
          >{{ site.name }}<small v-if="site.englishName"> {{ site.englishName }}</small></span
        ></a
      >
      <nav aria-label="站点导航">
        <button
          class="icon-btn"
          type="button"
          aria-label="数据来源"
          title="数据来源"
          @click="$emit('sources')"
        >
          <BookOpen
            :size="19"
            aria-hidden="true"
          />
        </button>
        <button
          class="icon-btn"
          type="button"
          :aria-label="themeLabel"
          :title="themeLabel"
          @click="toggleTheme"
        >
          <Sun
            v-if="dark"
            :size="19"
            aria-hidden="true"
          />
          <Moon
            v-else
            :size="19"
            aria-hidden="true"
          />
        </button>
        <a
          v-if="site.githubUrl"
          class="icon-btn"
          :href="site.githubUrl"
          aria-label="GitHub"
          title="GitHub"
        >
          <Github
            :size="19"
            aria-hidden="true"
          />
        </a>
        <button
          v-else
          class="icon-btn"
          type="button"
          aria-label="GitHub"
          title="尚未配置 GitHub 仓库"
          disabled
        >
          <Github
            :size="19"
            aria-hidden="true"
          />
        </button>
      </nav>
    </div>
  </header>
</template>

<style scoped>
.shell {
  width: min(1460px, calc(100% - 64px));
  margin-inline: auto;
}
.topbar {
  background: #12172a;
  color: #e3e8fc;
  border-bottom: 1px solid #292f45;
}
.nav {
  min-height: 61px;
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 14px;
}
.nav a,
.nav button {
  color: inherit;
}
.wordmark {
  display: flex;
  align-items: center;
  font-size: 20px;
  font-weight: 800;
  white-space: nowrap;
}
.wordmark:hover {
  text-decoration: none;
}
.wordmark small {
  margin-left: 9px;
  font-size: 10px;
  letter-spacing: 0.14em;
  color: #a8b1d4;
  vertical-align: middle;
}
.nav nav {
  display: flex;
  align-items: center;
  gap: 6px;
}
.nav .icon-btn {
  width: 36px;
  height: 36px;
}
.nav .icon-btn:hover:not(:disabled) {
  background: #ffffff1a;
}
.nav .icon-btn:disabled {
  opacity: 0.45;
  cursor: default;
}
@media (max-width: 620px) {
  .shell {
    width: calc(100% - 20px);
  }
  .wordmark small {
    display: none;
  }
  .nav nav {
    gap: 10px;
  }
}
</style>
