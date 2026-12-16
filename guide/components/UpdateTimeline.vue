<script setup>
import { computed, ref } from 'vue'
import { withBase } from 'vitepress'
import updates from '../../data/updates.json'

const base = (p) => withBase(p)
const active = ref('全部')
const tags = computed(() => ['全部', ...new Set(updates.map((u) => u.tag))])
const shown = computed(() => active.value === '全部' ? updates : updates.filter((u) => u.tag === active.value))
const months = computed(() => {
  const map = new Map()
  for (const u of shown.value) {
    const key = u.date.slice(0, 7)
    if (!map.has(key)) map.set(key, [])
    map.get(key).push(u)
  }
  return [...map.entries()].map(([key, list]) => {
    const [y, m] = key.split('-')
    return { key, label: `${y} 年 ${Number(m)} 月`, list }
  })
})
</script>

<template>
  <section class="changelog" aria-label="全站更新日志">
    <div class="cl-head">
      <div>
        <span class="cl-kicker">CHANGELOG</span>
        <h1>更新日志</h1>
        <p>按月份查看知识笔记、测验与复盘的更新，共 <b>{{ updates.length }}</b> 条。</p>
      </div>
      <div class="cl-note">数据源 · <code>data/updates.json</code><br />由 <code>node scripts/build-dashboard.mjs</code> 生成</div>
    </div>

    <div class="cl-tags" role="group" aria-label="按标签筛选更新">
      <button v-for="t in tags" :key="t" type="button" :class="{ active: active === t }" @click="active = t">{{ t }}</button>
      <span>{{ shown.length }} 条</span>
    </div>

    <div v-for="month in months" :key="month.key" class="cl-month">
      <h2>{{ month.label }} <small>{{ month.list.length }} 条</small></h2>
      <ul>
        <li v-for="(u, i) in month.list" :key="u.date + u.title + i">
          <div class="cl-meta">
            <time>{{ u.date }}</time>
            <span class="cl-tag" :class="'t-' + u.tone">{{ u.tag }}</span>
          </div>
          <div class="cl-body">
            <a :href="base(u.links[0]?.url || '/guide/')">{{ u.title }}</a>
            <p>{{ u.summary }}</p>
            <div v-if="u.links.length > 1" class="cl-links">
              <a v-for="(l, j) in u.links.slice(1)" :key="l.url + j" :href="base(l.url)">{{ l.text }}</a>
            </div>
          </div>
        </li>
      </ul>
    </div>
  </section>
</template>

<style scoped>
.changelog { font-family: var(--vp-font-family-base); color: var(--vp-c-text-1); }
.cl-head { display: flex; align-items: end; justify-content: space-between; gap: var(--space-6); margin-bottom: var(--space-6); padding: 0 0 var(--space-6); border-bottom: 1px solid var(--vp-c-divider); }
.cl-kicker { color: var(--vp-c-brand-1); font-size: var(--text-xs); font-weight: 700; letter-spacing: .14em; }
.cl-head h1 { margin: var(--space-2) 0 var(--space-3); font-size: var(--text-xl); }
.cl-head p { margin: 0; color: var(--vp-c-text-2); font-size: var(--text-sm); }
.cl-head p b { color: var(--vp-c-brand-1); }
.cl-note { color: var(--vp-c-text-2); font-size: var(--text-xs); line-height: 1.8; text-align: right; }
.cl-note code { font-size: var(--text-xs); }
.cl-tags { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-2); margin-bottom: var(--space-8); }
.cl-tags button { padding: var(--space-2) var(--space-3); border: 1px solid var(--vp-c-divider); border-radius: var(--radius-sm); background: var(--vp-c-bg-soft); color: var(--vp-c-text-2); font: inherit; font-size: var(--text-xs); cursor: pointer; }
.cl-tags button:hover { border-color: var(--vp-c-divider); color: var(--vp-c-brand-1); }
.cl-tags button.active { border-color: var(--vp-c-divider); background: var(--action-fill); color: #fff; }
.cl-tags span { margin-left: auto; color: var(--vp-c-text-2); font-size: var(--text-xs); }
.cl-month { margin-bottom: var(--space-8); }
.cl-month h2 { margin: 0 0 var(--space-3); font-size: var(--text-lg); }
.cl-month h2 small { margin-left: var(--space-2); color: var(--vp-c-text-2); font-size: var(--text-xs); font-weight: 400; }
.cl-month ul { margin: 0; padding: 0; list-style: none; }
.cl-month li { display: grid; grid-template-columns: 128px minmax(0, 1fr); gap: var(--space-4); padding: var(--space-4) 0; border-top: 1px dashed var(--vp-c-divider); }
.cl-meta { display: grid; justify-items: start; gap: var(--space-2); }
.cl-meta time { color: var(--vp-c-text-2); font-size: var(--text-xs); font-variant-numeric: tabular-nums; }
.cl-tag { padding: var(--space-1) var(--space-2); border-radius: var(--radius-sm); background: rgba(79, 70, 229, .1); color: var(--vp-c-brand-1); font-size: var(--text-xs); font-weight: 700; white-space: nowrap; }
.cl-tag.t-shenlun { background: #e0f2fe; color: #0369a1; }
.cl-tag.t-quiz { background: #fef3c7; color: #92400e; }
.cl-tag.t-tool { background: #dcfce7; color: #166534; }
.cl-tag.t-judge { background: #f3e8ff; color: #7e22ce; }
.cl-tag.t-math, .cl-tag.t-data { background: #ffedd5; color: #9a3412; }
.cl-body a { color: var(--vp-c-text-1); font-size: var(--text-md); font-weight: 700; }
.cl-body a:hover { color: var(--vp-c-brand-1); }
.cl-body p { margin: var(--space-2) 0 0; color: var(--vp-c-text-2); font-size: var(--text-xs); line-height: 1.75; }
.cl-links { display: flex; flex-wrap: wrap; gap: var(--space-2) var(--space-4); margin-top: var(--space-2); }
.cl-links a { color: var(--vp-c-brand-1); font-size: var(--text-xs); font-weight: 600; }
.dark .cl-tags button.active { background: var(--action-fill); }
@media (max-width: 720px) {
  .cl-head { flex-direction: column; align-items: flex-start; }
  .cl-note { text-align: left; }
  .cl-month li { grid-template-columns: 1fr; gap: var(--space-2); }
  .cl-meta { display: flex; align-items: center; gap: var(--space-3); }
}
</style>
