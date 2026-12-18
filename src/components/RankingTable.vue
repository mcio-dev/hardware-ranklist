<script setup>
import { Crown } from 'lucide-vue-next'
import { formatScore, platformLabel } from '../ranking.js'
defineProps({ ranked: Array })
defineEmits(['select'])
</script>

<template>
  <div
    class="ranking"
    role="table"
    aria-label="跑分排名"
  >
    <div
      class="rank-row rank-header"
      role="row"
    >
      <span role="columnheader">名次</span><span role="columnheader">型号</span
      ><span role="columnheader">平台</span><span role="columnheader">跑分</span>
    </div>
    <TransitionGroup
      name="rank"
      tag="div"
      role="rowgroup"
      class="rank-group"
      ><div
        v-for="n in ranked"
        :key="n.id"
        class="rank-row"
        :data-rank="n.rank"
        role="row"
      >
        <span
          role="cell"
          class="rank-no"
          ><Crown
            v-if="n.rank <= 3"
            class="rank-crown"
            :size="14"
            aria-hidden="true"
          />
          #{{ n.rank }}</span
        ><span role="cell"
          ><button
            class="rank-model"
            @click="$emit('select', n)"
          >
            {{ n.brand }} {{ n.model }} <small>{{ n.gen }}</small>
          </button></span
        ><span role="cell">{{ platformLabel[n.platform] }}</span
        ><strong role="cell">{{ formatScore(n.score) }}</strong>
      </div></TransitionGroup
    >
  </div>
</template>

<style scoped>
.rank-crown {
  flex: none;
  transform: rotate(-18deg);
}
[data-rank='1'] .rank-crown {
  color: var(--gold);
}
[data-rank='2'] .rank-crown {
  color: var(--silver);
}
[data-rank='3'] .rank-crown {
  color: var(--bronze);
}
.rank-move {
  transition: transform 0.43s cubic-bezier(0.2, 0.75, 0.23, 1);
}
.rank-leave-active {
  position: absolute;
  inset-inline: 0;
  pointer-events: none;
}
.rank-group {
  position: relative;
}
.rank-row {
  display: grid;
  grid-template-columns: 70px minmax(0, 1fr) 93px 88px;
  gap: 9px;
  align-items: center;
  padding: 9px 22px;
  border-top: 1px solid var(--border);
  background: var(--surface);
  font-size: 15px;
}
.rank-row > strong {
  text-align: right;
  font-variant-numeric: tabular-nums;
}
.rank-header {
  background: var(--surface-alt);
  color: var(--muted);
}
.rank-header span:last-child {
  text-align: right;
}
.rank-no {
  justify-self: start;
  display: inline-flex;
  align-items: center;
  gap: 3px;
  color: var(--accent);
  font-weight: 800;
  font-variant-numeric: tabular-nums;
}
.rank-model {
  background: none;
  border: 0;
  padding: 4px 0;
  text-align: left;
  color: var(--text);
  font-weight: 700;
  overflow-wrap: anywhere;
}
.rank-model:hover {
  text-decoration: underline;
}
.rank-model small {
  color: var(--muted);
  font-weight: 450;
  margin-left: 4px;
}
.rank-enter-active,
.rank-leave-active {
  transition: opacity 0.25s ease;
}
.rank-enter-from,
.rank-leave-to {
  opacity: 0;
}
@media (max-width: 620px) {
  .rank-row {
    grid-template-columns: 35px minmax(0, 1fr) 54px 62px;
    padding-inline: 10px;
    gap: 4px;
    font-size: 12px;
  }
  .rank-model small {
    display: block;
    margin-left: 0;
  }
}
</style>
