<script setup>
import { nextTick, ref } from 'vue'
import { Database, ExternalLink, X } from 'lucide-vue-next'
import benchmarks from '../data/benchmarks.json'
import { formatScore, platformLabel } from '../ranking.js'
import {
  compositeBase,
  compositeId,
  compositeScales,
  minimumCoverage,
  minimumTests,
} from '../composite-score.js'
defineProps({ metrics: Array, kind: String })
const detail = ref(null),
  dialog = ref(null),
  lastFocus = ref(null)
const closing = ref(false)
async function show(item) {
  lastFocus.value = document.activeElement
  detail.value = item
  await nextTick()
  dialog.value.showModal()
}
function requestClose() {
  if (!dialog.value?.open || closing.value) return
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    dialog.value.close()
    return
  }
  closing.value = true
}

function onAnimationEnd(event) {
  if (closing.value && !event.pseudoElement) dialog.value.close()
}

function onClose() {
  closing.value = false
  detail.value = null
  lastFocus.value?.focus()
}
defineExpose({ show })
</script>

<template>
  <dialog
    ref="dialog"
    class="detail"
    :class="{ 'is-closing': closing }"
    aria-labelledby="detail-title"
    @close="onClose"
    @cancel.prevent="requestClose"
    @click.self="requestClose"
    @animationend.self="onAnimationEnd"
  >
    <div
      v-if="detail"
      class="detail-layout"
    >
      <header class="detail-header">
        <button
          class="icon-btn dialog-close"
          type="button"
          aria-label="关闭详情"
          autofocus
          @click="requestClose"
        >
          <X :size="20" />
        </button>
        <template v-if="detail === 'sources'">
          <div class="eyebrow"><Database :size="15" /> 榜单说明</div>
          <h2 id="detail-title">分数从哪来</h2>
        </template>
        <template v-else-if="detail.stats">
          <h2 id="detail-title">{{ detail.stats.view }}型号统计</h2>
          <p>{{ detail.stats.benchmark }}</p>
        </template>
        <template v-else-if="detail.benchmark">
          <div class="eyebrow">跑分项目说明</div>
          <h2 id="detail-title">{{ detail.benchmark.label }}</h2>
        </template>
        <template v-else>
          <div class="eyebrow">{{ detail.brand }} / {{ detail.gen }}</div>
          <h2 id="detail-title">{{ detail.model }}</h2>
          <p v-if="!detail.estimate">
            {{ platformLabel[detail.platform] }} / 当前排名 #{{ detail.rank }}
          </p>
          <p v-else-if="detail.composite">{{ platformLabel[detail.platform] }} / 综合分参考</p>
          <p v-else>{{ platformLabel[detail.platform] }} / 估算参考，正式名次按实测成绩计算</p>
        </template>
      </header>
      <div
        class="detail-body"
        tabindex="0"
        role="region"
        aria-label="详情正文"
      >
        <template v-if="detail === 'sources'">
          <p>
            每种测试单独排榜。读图时，沿着型号的连线找到圆点，再看旁边的数字刻度。同分型号的圆点在同一高度。
          </p>
          <ul class="sources">
            <li
              v-for="m in [...benchmarks.cpu, ...benchmarks.gpu]"
              :key="m.id"
            >
              <a
                :href="m.url"
                target="_blank"
                rel="noopener noreferrer"
                >{{ m.label }} <ExternalLink :size="14"
              /></a>
              <p>{{ m.description }}</p>
            </li>
          </ul>
        </template>
        <template v-else-if="detail.stats">
          <dl class="specs">
            <dt>符合筛选</dt>
            <dd>{{ detail.stats.matched }} 款</dd>
            <dt>{{ detail.stats.composite ? '综合分排名' : '实测排名' }}</dt>
            <dd>{{ detail.stats.measured }} 款</dd>
            <dt>{{ detail.stats.composite ? '低覆盖参考' : '估算参考' }}</dt>
            <dd>{{ detail.stats.estimated }} 款</dd>
            <template v-if="detail.stats.hiddenEstimates">
              <dt>{{ detail.stats.composite ? '未展示的参考' : '未展示的估算' }}</dt>
              <dd>{{ detail.stats.hiddenEstimates }} 款</dd>
            </template>
            <dt>暂无可用成绩</dt>
            <dd>{{ detail.stats.missing }} 款</dd>
          </dl>
          <p v-if="detail.stats.composite">
            低覆盖型号在天梯图中以半透明显示。综合分只使用已有实测。
          </p>
          <p v-else>估算型号在天梯图中以半透明显示，正式名次按实测成绩计算。</p>
        </template>
        <template v-else-if="detail.benchmark?.id === compositeId">
          <dl class="benchmark-guide">
            <dt>怎么算</dt>
            <dd>
              每项先用实测分除以固定基准，再乘
              {{ formatScore(compositeBase) }}；随后按权重取几何平均，四舍五入取整。CPU 和 GPU
              分开计算。
            </dd>
            <dt>缺分怎么处理</dt>
            <dd>
              缺项跳过，剩余权重按比例分摊。至少 {{ minimumTests }} 项实测且覆盖原定权重的
              {{ minimumCoverage }}%
              才计入名次。低覆盖分数只在天梯作参考，可用「隐藏估算」隐藏；没有实测则不出分。
            </dd>
          </dl>
          <h3>权重与固定基准</h3>
          <ul class="sources">
            <li
              v-for="(scale, id) in compositeScales[kind]"
              :key="id"
            >
              <div class="score-line">
                <span>{{ metrics.find((metric) => metric.id === id)?.label }}</span>
                <strong>{{ scale.weight }}%</strong>
              </div>
              <p>基准：{{ formatScore(scale.baseline) }} 分</p>
            </li>
          </ul>
        </template>
        <template v-else-if="detail.benchmark">
          <dl class="benchmark-guide">
            <dt>测试什么</dt>
            <dd>{{ detail.benchmark.workload }}</dd>
            <dt>分数怎么看</dt>
            <dd>{{ detail.benchmark.interpretation }}</dd>
          </dl>
          <template v-if="detail.benchmark.reference">
            <h3>分数档位参考</h3>
            <p>按本站收录的近期型号粗分：{{ detail.benchmark.reference.sample }}。</p>
            <dl class="specs">
              <dt>较低</dt>
              <dd>低于 {{ formatScore(detail.benchmark.reference.medium) }} 分</dd>
              <dt>中等</dt>
              <dd>
                {{ formatScore(detail.benchmark.reference.medium) }} 至低于
                {{ formatScore(detail.benchmark.reference.high) }} 分
              </dd>
              <dt>较高</dt>
              <dd>{{ formatScore(detail.benchmark.reference.high) }} 分起</dd>
            </dl>
          </template>
          <p>{{ detail.benchmark.description }}</p>
          <div class="benchmark-links">
            <a
              :href="detail.benchmark.officialUrl"
              target="_blank"
              rel="noopener noreferrer"
              >基准测试官网 <ExternalLink :size="14"
            /></a>
            <a
              :href="detail.benchmark.url"
              target="_blank"
              rel="noopener noreferrer"
              >本榜单的数据来源 <ExternalLink :size="14"
            /></a>
          </div>
        </template>
        <template v-else>
          <p v-if="detail.composite">
            综合分 {{ formatScore(detail.composite.value) }}，实测
            {{ detail.composite.parts.length }} 项，覆盖 {{ detail.composite.coverage }}%
            权重。
            <template v-if="detail.composite.referenceOnly">此分数仅供天梯参考。</template>
          </p>
          <p v-else-if="detail.estimate">
            {{ metrics.find((metric) => metric.id === detail.estimate.target)?.label }}：约
            {{ formatScore(detail.score) }} 分。 依据
            {{ metrics.find((metric) => metric.id === detail.estimate.source)?.label }} 的实测
            {{ formatScore(detail.estimate.input) }} 分，参考
            {{ detail.estimate.samples }} 款同时有两项成绩的相近型号。
          </p>
          <dl class="specs">
            <template v-if="detail.gpuType">
              <dt>显卡类型</dt>
              <dd>{{ detail.gpuType === 'integrated' ? '核显' : '独显' }}</dd>
            </template>
            <template
              v-for="(value, name) in detail.specs"
              :key="name"
              ><dt>{{ name }}</dt>
              <dd>{{ value }}</dd></template
            ><template v-if="detail.memory"
              ><dt>{{ detail.memoryScope === 'family' ? '系列内存参考' : '支持内存' }}</dt>
              <dd>{{ detail.memory.join(' / ') }}</dd></template
            >
          </dl>
          <a
            :href="detail.officialUrl"
            target="_blank"
            rel="noopener noreferrer"
            >{{ detail.officialScope === 'catalog' ? '厂商产品目录' : '官方规格页' }}
            <ExternalLink :size="14"
          /></a>
          <h3>测试成绩</h3>
          <ul class="sources">
            <li
              v-for="m in metrics"
              :key="m.id"
            >
              <div class="score-line">
                <span>{{ m.label }}</span><strong>{{
                  detail.scores[m.id] ? formatScore(detail.scores[m.id].value) : '暂无'
                }}</strong>
              </div>
              <p v-if="detail.composite && detail.scores[m.id]">
                固定权重 {{ compositeScales[kind][m.id].weight }}%，归一分
                {{
                  formatScore(
                    Math.round(
                      detail.composite.parts.find((part) => part.id === m.id).normalized,
                    ),
                  )
                }}
              </p>
              <template v-if="detail.scores[m.id]"
                ><a
                  :href="detail.scores[m.id].url"
                  target="_blank"
                  rel="noopener noreferrer"
                  >{{ detail.scores[m.id].publisher }} <ExternalLink :size="13"
                /></a>
                <p>
                  {{ detail.scores[m.id].method
                  }}<template v-if="detail.scores[m.id].samples">
                    / {{ detail.scores[m.id].samples }} 个样本</template
                  >
                  / 采集于 {{ detail.scores[m.id].collected }}
                </p></template
              >
            </li>
          </ul>
        </template>
      </div>
    </div>
  </dialog>
</template>

<style scoped>
.eyebrow {
  display: flex;
  align-items: center;
  gap: 7px;
  color: var(--accent);
  font-size: 12px;
  font-weight: 750;
  letter-spacing: 0.1em;
}
.detail {
  padding: 0;
  border: 1px solid var(--border);
  border-radius: 15px;
  width: min(560px, calc(100% - 28px));
  max-height: 85dvh;
  overflow: hidden;
  background: var(--surface);
  color: var(--text);
  box-shadow: 0 15px 70px #11183155;
}
.detail::backdrop {
  background: light-dark(#11182f88, #050811bc);
}
@media (prefers-reduced-motion: no-preference) {
  .detail[open] {
    animation: detail-in 240ms cubic-bezier(0.2, 0.75, 0.25, 1) both;
  }
  .detail[open]::backdrop {
    animation: backdrop-in 240ms ease-out both;
  }
  .detail[open].is-closing {
    animation: detail-out 160ms ease-in both;
  }
  .detail[open].is-closing::backdrop {
    animation: backdrop-out 160ms ease-in both;
  }
}
@keyframes detail-in {
  from {
    opacity: 0;
    transform: translateY(12px) scale(0.98);
  }
  to {
    opacity: 1;
    transform: translateY(0) scale(1);
  }
}
@keyframes detail-out {
  to {
    opacity: 0;
    transform: translateY(8px) scale(0.99);
  }
}
@keyframes backdrop-in {
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
}
@keyframes backdrop-out {
  to {
    opacity: 0;
  }
}
.detail[open] {
  display: flex;
  flex-direction: column;
}
.detail-layout {
  display: grid;
  grid-template-rows: auto minmax(0, 1fr);
  min-height: 0;
}
.detail-header {
  position: relative;
  padding: 25px 25px 14px;
  border-bottom: 1px solid var(--border);
}
.detail-body {
  padding: 14px 25px 25px;
  overflow-y: auto;
  overscroll-behavior-y: contain;
}
.detail .detail-body > :first-child {
  margin-top: 0;
}
.detail-body:focus-visible {
  outline-offset: -2px;
}
.dialog-close {
  position: absolute;
  right: 13px;
  top: 13px;
}
.detail h2 {
  margin-top: 8px;
  padding-right: 26px;
}
.detail h3 {
  margin-top: 20px;
}
.detail p {
  color: var(--muted);
  font-size: 13px;
  line-height: 1.55;
  margin-top: 6px;
}
.detail a {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 13px;
}
.specs {
  display: grid;
  grid-template-columns: max-content 1fr;
  gap: 6px 14px;
  font-size: 13px;
}
.specs dt {
  color: var(--muted);
}
.specs dd {
  margin: 0;
}
.sources {
  list-style: none;
  padding: 0;
  margin: 11px 0 0;
}
.sources li {
  border-top: 1px solid var(--border);
  padding: 9px 0;
}
.sources p {
  margin: 2px 0;
}
.score-line {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  font-size: 14px;
  margin-bottom: 4px;
}
.score-line strong {
  color: var(--accent);
}
.benchmark-guide {
  margin: 18px 0 12px;
  display: grid;
  gap: 6px;
  line-height: 1.55;
  font-size: 14px;
}
.benchmark-guide dt {
  font-weight: 750;
}
.benchmark-guide dd {
  margin: 0 0 8px;
}
.benchmark-links {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 16px;
  margin-top: 15px;
}
</style>
