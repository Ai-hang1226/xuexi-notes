<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { withBase } from 'vitepress'
import questions from '../review-catalog.json'
import searchText from '../../data/review-search.json'
import { reviewModules, moduleFromSearch } from './review-filters.mjs'

const modules = reviewModules
const types = ['错题', '不确定', '猜题', '耗时较长', '未作答', '答对复习', '待复盘']
const module = ref('全部')
const type = ref('全部')
const keyword = ref('')
const pendingFilter = ref('')
const sort = ref('date-desc')
const filterStorageKey = 'xuexi-notes:review-filters:v1'
let filtersRestored = false
const restoreFilters = () => {
  const params = new URLSearchParams(window.location.search)
  let saved
  try {
    const stored = JSON.parse(sessionStorage.getItem(filterStorageKey) || 'null')
    // Keep each matching entry's filters even when the router replaces browser history state.
    // A link for a different module starts with that module's default filters.
    saved = window.history.state?.reviewCatalogFilters || ((!params.has('module') || stored?.search === window.location.search) ? stored : null)
  } catch { saved = null }
  // Without saved filters for this entry, start with the requested module.
  if (!saved && params.has('module')) {
    module.value = moduleFromSearch(window.location.search)
    type.value = '全部'; keyword.value = ''; pendingFilter.value = ''; sort.value = 'date-desc'
    return
  }
  if (saved) {
    module.value = modules.includes(saved.module) ? saved.module : '全部'
    type.value = types.includes(saved.type) ? saved.type : '全部'
    keyword.value = typeof saved.keyword === 'string' ? saved.keyword : ''
    pendingFilter.value = ['transfer', 'review'].includes(saved.pendingFilter) ? saved.pendingFilter : ''
    sort.value = ['date-desc', 'date-asc', 'time-desc'].includes(saved.sort) ? saved.sort : 'date-desc'
  }
}
onMounted(() => { restoreFilters(); filtersRestored = true; window.addEventListener('popstate', restoreFilters) })
onUnmounted(() => window.removeEventListener('popstate', restoreFilters))
watch([module, type, keyword, pendingFilter, sort], () => {
  if (!filtersRestored) return
  const saved = { module: module.value, type: type.value, keyword: keyword.value, pendingFilter: pendingFilter.value, sort: sort.value, search: window.location.search }
  try { sessionStorage.setItem(filterStorageKey, JSON.stringify(saved)) } catch { /* Filters remain usable without storage. */ }
  try { window.history.replaceState({ ...window.history.state, reviewCatalogFilters: saved }, '') } catch { /* Browsing remains available. */ }
})

const isTransferPending = q => /待验证|未验证|独立迁移/.test(q.note || '')
const isReviewPending = q => q.types.includes('待复盘')
const stats = computed(() => ({
  total: questions.length,
  wrong: questions.filter(q => q.types.includes('错题')).length,
  guess: questions.filter(q => q.types.includes('猜题')).length,
  slow: questions.filter(q => q.types.includes('耗时较长')).length,
  pendingVerification: questions.filter(isTransferPending).length,
  awaitingReview: questions.filter(isReviewPending).length,
}))
const moduleBars = computed(() => {
  const max = Math.max(...modules.map(n => questions.filter(q => q.module === n).length))
  return modules.map(name => {
    const count = questions.filter(q => q.module === name).length
    return { name, count, pct: Math.round((count / max) * 100) }
  }).sort((a, b) => b.count - a.count)
})
const filtered = computed(() => {
  const kw = keyword.value.trim().toLowerCase()
  const list = questions.filter(q =>
    (module.value === '全部' || q.module === module.value) &&
    (type.value === '全部' || q.types.includes(type.value)) &&
    (!pendingFilter.value || (pendingFilter.value === 'transfer' ? isTransferPending(q) : isReviewPending(q))) &&
    (!kw || [q.title, q.note, searchText[q.id]].filter(Boolean).join(' ').toLowerCase().includes(kw)))
  const sorted = [...list]
  if (sort.value === 'date-asc') sorted.sort((a, b) => (a.date || '').localeCompare(b.date || ''))
  else if (sort.value === 'time-desc') sorted.sort((a, b) => (b.seconds || 0) - (a.seconds || 0))
  else sorted.sort((a, b) => (b.date || '').localeCompare(a.date || ''))
  return sorted
})
const groups = computed(() => modules.map(name => ({
  name, questions: filtered.value.filter(q => q.module === name),
})).filter(g => g.questions.length))
const title = q => q.title.replace(/^\d+ 粉笔专项-(?:数量关系|判断推理|资料分析)-/, '').replace(/（原卷第(\d+)题）/, '（第$1题）')
const tagClass = t => ({ 错题: 'wrong', 不确定: 'uncertain', 猜题: 'guess', 耗时较长: 'slow' }[t] || 'neutral')
const togglePendingFilter = value => { pendingFilter.value = pendingFilter.value === value ? '' : value }
const reset = () => { module.value = '全部'; type.value = '全部'; keyword.value = ''; pendingFilter.value = ''; sort.value = 'date-desc' }
</script>

<template>
  <section class="review-catalog" aria-label="行测复盘题目">
    <div class="filters">
      <label class="search-field">搜索题目 / 错因
        <input v-model="keyword" type="search" placeholder="如：分母、交叉关系、独立迁移" aria-label="搜索题目与错因" />
      </label>
      <label>模块
        <select v-model="module" aria-label="按模块筛选">
          <option>全部</option><option v-for="name in modules" :key="name">{{ name }}</option>
        </select>
      </label>
      <label>复盘类型
        <select v-model="type" aria-label="按复盘类型筛选">
          <option>全部</option><option v-for="name in types" :key="name">{{ name }}</option>
        </select>
      </label>
      <label>排序
        <select v-model="sort" aria-label="按日期或用时排序">
          <option value="date-desc">日期 · 新到旧</option>
          <option value="date-asc">日期 · 旧到新</option>
          <option value="time-desc">用时 · 长到短</option>
        </select>
      </label>
      <button class="pending-toggle" :class="{ active: pendingFilter === 'transfer' }" :aria-pressed="pendingFilter === 'transfer'" type="button" @click="togglePendingFilter('transfer')">
        只看待独立验证
      </button>
      <button class="pending-toggle pending-review-toggle" :class="{ active: pendingFilter === 'review' }" :aria-pressed="pendingFilter === 'review'" :disabled="!stats.awaitingReview" type="button" @click="togglePendingFilter('review')">
        只看待复盘（{{ stats.awaitingReview }}）
      </button>
      <button v-if="module !== '全部' || type !== '全部' || keyword || pendingFilter" class="reset" type="button" @click="reset">清除筛选</button>
    </div>
    <details class="totals">
      <summary>复盘统计与待验证原题练习</summary>
    <div class="catalog-stats">
      <div><b>{{ stats.total }}</b><span>题记录</span></div>
      <div><b>{{ stats.wrong }}</b><span>错题</span></div>
      <div><b>{{ stats.guess }}</b><span>猜题</span></div>
      <div><b>{{ stats.slow }}</b><span>慢题</span></div>
      <div class="is-pending"><b>{{ stats.pendingVerification }}</b><span>独立运用待验证</span></div>
    </div>
    <p class="pending-note"><strong>先看当前待办：</strong>{{ stats.awaitingReview }} 条尚未单独复盘；{{ stats.pendingVerification }} 条已复盘、仍待陌生真题独立验证。可用下方两个筛选分别查看；其余记录保留为历史。看过解析或重做原题都不自动记为已掌握。</p>
    <div v-if="stats.pendingVerification" class="pending-practice">
      <span>想先检查原题回忆？可以从待验证记录对应的原题中抽取最多 20 道复做。</span>
      <a :href="withBase('/retest/') + '?scope=pending-originals&start=1'">复做待验证原题 →</a>
      <small>这只是原题复做，不代表完成陌生真题迁移验证；复测状态会继续保留。</small>
    </div>

    <div class="module-bars" aria-label="模块沉淀分布">
      <span v-for="m in moduleBars" :key="m.name" class="module-bar" :title="`${m.name} ${m.count} 条`">
        <i :style="{ height: m.pct + '%' }"></i>
        <small>{{ m.name.slice(0, 2) }} {{ m.count }}</small>
      </span>
    </div>

    </details>

    <p class="result-count" role="status" aria-live="polite">
      当前 {{ filtered.length }} 条 / 共 {{ stats.total }} 条 · 按模块展开。标签可叠加，条目数不等于新做题量。
    </p>
    <p v-if="!filtered.length" class="empty">这一类暂时没有记录，可以换关键词或清除筛选。</p>

    <details v-for="group in groups" :key="group.name" class="review-group" :open="module !== '全部' || type !== '全部' || !!pendingFilter || !!keyword">
      <summary>{{ group.name }} <span>{{ group.questions.length }} 条</span></summary>
      <ul class="question-list">
        <li v-for="q in group.questions" :key="q.id">
          <div class="question-tags"><span v-for="tag in q.types" :key="tag" :class="['review-tag', tagClass(tag)]">{{ tag }}</span></div>
          <a class="question-link" :href="withBase(q.url)">{{ title(q) }}</a>
          <div class="question-meta">{{ q.date }} 记录<span aria-hidden="true"> · </span>用时：{{ q.time }}</div>
          <p v-if="q.note" class="question-note">{{ q.note }}</p>
        </li>
      </ul>
    </details>
  </section>
</template>

<style scoped>
.review-catalog { margin: var(--space-8) 0; font-family: var(--vp-font-family-base); }
.catalog-stats { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: var(--space-3); margin-bottom: var(--space-4); }
.catalog-stats div { display: grid; gap: var(--space-1); padding: var(--space-3) var(--space-4); border: 1px solid var(--vp-c-divider); border-radius: var(--radius-md); background: var(--vp-c-bg-soft); }
.catalog-stats b { font-size: var(--text-lg); font-variant-numeric: tabular-nums; line-height: 1.1; }
.catalog-stats span { color: var(--vp-c-text-2); font-size: var(--text-xs); }
.catalog-stats .is-pending { border-color: var(--vp-c-divider); background: rgba(245, 158, 11, .09); }
.catalog-stats .is-pending b { color: var(--ink-warn); }
.pending-note { margin: -2px 0 var(--space-4); color: var(--vp-c-text-2); font-size: var(--text-xs); line-height: 1.65; }
.pending-note strong { color: var(--vp-c-text-1); }
.pending-practice { display: grid; grid-template-columns: 1fr auto; align-items: center; gap: var(--space-1) var(--space-4); margin: 0 0 var(--space-4); padding: var(--space-3) var(--space-4); border: 1px solid color-mix(in srgb, var(--vp-c-brand-1) 24%, var(--vp-c-divider)); border-radius: var(--radius-md); background: color-mix(in srgb, var(--vp-c-brand-soft) 55%, var(--vp-c-bg)); }
.pending-practice > span { color: var(--vp-c-text-1); font-size: var(--text-xs); line-height: 1.6; }
.pending-practice > a { grid-column: 2; grid-row: 1; color: var(--vp-c-brand-1); font-size: var(--text-xs); font-weight: 750; text-decoration: none; white-space: nowrap; }
.pending-practice > a:hover { text-decoration: underline; }
.pending-practice > small { grid-column: 1 / -1; color: var(--vp-c-text-2); font-size: var(--text-xs); line-height: 1.55; }
.module-bars { display: flex; align-items: end; gap: var(--space-3); height: 78px; margin: 0 0 var(--space-6); padding: var(--space-3) var(--space-4) 0; border: 1px solid var(--vp-c-divider); border-radius: var(--radius-md); }
.module-bar { position: relative; display: flex; flex: 1; align-items: end; justify-content: center; height: 100%; }
.module-bar i { display: block; width: 100%; max-width: 46px; min-height: 4px; border-radius: 6px 6px 0 0; background: linear-gradient(180deg, #6d64f0, #4f46e5); opacity: .82; }
.module-bar small { position: absolute; bottom: -2px; color: var(--vp-c-text-2); font-size: var(--text-xs); white-space: nowrap; }

.filters { display: flex; align-items: end; flex-wrap: wrap; gap: var(--space-4) var(--space-6); padding-bottom: var(--space-4); border-bottom: 1px solid var(--vp-c-divider); }
.filters label { display: grid; gap: var(--space-2); font-size: var(--text-md); font-weight: 700; }
.search-field { flex: 1 1 220px; }
.filters input, .filters select { min-width: 150px; padding: var(--space-2) var(--space-3); border: 1px solid var(--vp-c-text-2); border-radius: var(--radius-sm); color: var(--vp-c-text-1); background: var(--vp-c-bg); font: inherit; font-size: var(--text-md); }
.search-field input { width: 100%; }
.pending-toggle { padding: var(--space-3) var(--space-4); border: 1px solid var(--vp-c-divider); border-radius: var(--radius-sm); color: #92400e; background: #fff8e8; font: inherit; font-size: var(--text-md); font-weight: 700; cursor: pointer; }
.pending-toggle.active { color: #fff; background: #b45309; border-color: var(--vp-c-divider); }
.pending-toggle:disabled { opacity: 1; color: var(--vp-c-text-2); background: var(--vp-c-bg-soft); cursor: not-allowed; }
.reset { color: var(--vp-c-brand-1); padding: var(--space-3) 0; font: inherit; font-size: var(--text-md); text-decoration: underline; cursor: pointer; }
.filters :focus-visible, summary:focus-visible, .question-link:focus-visible { outline: 3px solid var(--vp-c-brand-1); outline-offset: 4px; }
.result-count { color: var(--vp-c-text-2); font-size: var(--text-md); }
.empty { padding: var(--space-6); color: var(--vp-c-text-2); text-align: center; }
.review-group { margin: 0; border-bottom: 1px solid var(--vp-c-divider); }
.review-group summary { cursor: pointer; padding: var(--space-6) var(--space-2); font-size: var(--text-lg); font-weight: 700; }
.review-group summary span { margin-left: var(--space-3); color: var(--vp-c-text-2); font-size: var(--text-md); font-weight: 400; }
.question-list { list-style: none; margin: 0; padding: 0 var(--space-2) var(--space-3); }
.question-list li { padding: var(--space-6) 0; margin: 0; border-top: 1px solid var(--vp-c-divider); }
.question-tags { display: flex; flex-wrap: wrap; gap: var(--space-2); margin-bottom: var(--space-2); }
.review-tag { display: inline-block; padding: var(--space-1) var(--space-2); border: 1px solid var(--ui-current); border-radius: var(--radius-sm); font-size: var(--text-md); line-height: 1.6; font-weight: 700; }
.wrong { color: #b42318; }.uncertain { color: #7a4d00; }.guess { color: #6b46a1; }.slow { color: #175d64; }.neutral { color: var(--vp-c-text-2); }
.question-link { display: block; font-size: var(--text-lg); line-height: 1.65; overflow-wrap: anywhere; }
.question-link:hover { color: var(--vp-c-brand-1); }
.question-meta, .question-note { color: var(--vp-c-text-2); font-size: var(--text-md); line-height: 1.7; margin: var(--space-2) 0 0; }
.dark .wrong { color: #ffb4ab; }.dark .uncertain { color: #f4ce83; }.dark .guess { color: #d4b8ff; }.dark .slow { color: #97d7dc; }
.dark .pending-toggle { color: #f4ce83; background: rgba(245, 158, 11, .12); }
.dark .pending-toggle.active { color: #1f1a10; }

@media (max-width: 900px) {
  .catalog-stats { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .module-bars { overflow-x: auto; }
  .module-bar { min-width: 58px; }
}
@media (max-width: 640px) {
  .catalog-stats { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .filters { display: grid; grid-template-columns: 1fr 1fr; gap: var(--space-4) var(--space-3); }
  .search-field { grid-column: 1 / -1; }
  .pending-toggle, .reset { text-align: left; }
  .pending-review-toggle { grid-column: 1 / -1; }
  .filters select, .filters input { width: 100%; min-width: 0; }
  .pending-practice { grid-template-columns: 1fr; gap: var(--space-2); }
  .pending-practice > a { grid-column: 1; grid-row: auto; white-space: normal; }
  .review-group summary { padding: var(--space-4) var(--space-1); }
  .question-list { padding-left: var(--space-1); padding-right: var(--space-1); }
}
.totals summary { cursor: pointer; padding: 12px 0; font-size: var(--text-sm); color: var(--vp-c-brand-1); }
.filters select, .filters input, .filters button, .totals summary { min-height: 44px; }
@media (max-width: 640px) {
  .filters { grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
  .filters label { min-width: 0; font-size: var(--text-sm); }
  .filters .search-field { grid-column: 1 / -1; }
  .filters select { font-size: var(--text-sm); padding-inline: 4px; }
  .filters .pending-toggle { grid-column: auto; padding: 4px; text-align: center; font-size: var(--text-xs); }
  .filters .pending-toggle:first-of-type { padding-inline: 0; }
  .filters select { padding-inline: 0; }
  .filters .pending-review-toggle { grid-column: span 2; }
}
</style>
