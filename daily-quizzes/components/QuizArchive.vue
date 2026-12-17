<script setup>
import { withBase } from 'vitepress'
import archive from '../archive-data.json'

const { assessments: assessmentRecords, months } = archive

const statusClass = (status) => status === '已批改' ? 'is-reviewed' : status === '休息存档' ? 'is-rest' : 'is-pending'
</script>

<template>
  <div class="quiz-archive">
    <section aria-labelledby="assessment-heading">
      <h2 id="assessment-heading">阶段测评与整卷结果</h2>
      <div class="assessment-grid">
        <article v-for="item in assessmentRecords" :key="item.date" class="assessment-card">
          <header class="assessment-card__heading">
            <div><time :datetime="item.date">{{ item.date }}</time><h3>{{ item.title }}</h3></div>
            <strong>{{ item.result }}</strong>
          </header>
          <p class="assessment-card__time">{{ item.time }}</p>
          <p class="assessment-card__note">{{ item.note }}</p>
          <nav class="record-links" :aria-label="`${item.title}相关记录`">
            <a v-for="link in item.links" :key="link.href" :href="withBase(link.href)">{{ link.label }}</a>
          </nav>
        </article>
      </div>
    </section>

    <section aria-labelledby="quiz-records-heading">
      <h2 id="quiz-records-heading">正式测验</h2>
      <p class="archive-note">按归档日期查看。未作答旧卷不记零分，也不形成补答任务。</p>
      <section v-for="month in months" :key="month.label" class="month-section" :aria-label="month.label">
        <h3>{{ month.label }}</h3>
        <div class="quiz-grid">
          <article v-for="item in month.records" :key="item.date" class="quiz-card">
            <div class="quiz-card__heading">
              <time :datetime="item.date">{{ item.date }}</time>
              <span class="quiz-status" :class="statusClass(item.status)">{{ item.status }}</span>
            </div>
            <p v-if="item.detail" class="quiz-card__detail">{{ item.detail }}</p>
            <nav class="record-links" :aria-label="`${item.date}测验相关记录`">
              <a v-for="[label, href] in item.links" :key="href" :href="withBase(href)">{{ item.status === '待作答' && label === '结果与解析' ? '等待交卷' : item.status === '待作答' && label === '试卷' ? '打开试卷' : label }}</a>
            </nav>
          </article>
        </div>
      </section>
    </section>
  </div>
</template>

<style scoped>
.quiz-archive { display: grid; gap: var(--space-8); margin: var(--space-6) 0 var(--space-8); }
.quiz-archive h2 { margin: 0 0 var(--space-3); border: 0; padding: 0; }
.assessment-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--space-3); }
.assessment-card, .quiz-card { min-width: 0; padding: var(--space-4); border: 1px solid var(--vp-c-divider); border-radius: var(--radius-md); background: var(--vp-c-bg-soft); }
.assessment-card__heading { display: grid; gap: var(--space-2); }
.assessment-card__heading > div { display: flex; align-items: baseline; flex-wrap: wrap; gap: var(--space-1) var(--space-3); }
.assessment-card__heading time, .quiz-card__heading time { color: var(--vp-c-text-2); font-size: var(--text-sm); font-variant-numeric: tabular-nums; }
.assessment-card__heading h3 { margin: 0; font-size: var(--text-md); line-height: 1.45; }
.assessment-card__heading strong { color: var(--vp-c-brand-1); font-size: var(--text-md); line-height: 1.55; }
.assessment-card__time { margin: var(--space-2) 0 var(--space-1); font-size: var(--text-sm); font-weight: 650; line-height: 1.55; }
.assessment-card__note { margin: 0; color: var(--vp-c-text-2); font-size: var(--text-sm); line-height: 1.65; }
.archive-note { margin: 0 0 var(--space-3); color: var(--vp-c-text-2); font-size: var(--text-sm); line-height: 1.6; }
.month-section + .month-section { margin-top: var(--space-4); }
.month-section > h3 { margin: 0 0 var(--space-3); font-size: var(--text-md); }
.quiz-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--space-3); }
.quiz-card__heading { display: flex; align-items: center; justify-content: space-between; gap: var(--space-2); }
.quiz-status { display: inline-flex; align-items: center; min-height: 26px; padding: var(--space-1) var(--space-2); border-radius: var(--radius-sm); font-size: var(--text-xs); font-weight: 650; white-space: nowrap; }
.quiz-status::before { width: 6px; height: 6px; margin-right: var(--space-2); border-radius: 50%; background: currentColor; content: ""; }
.quiz-status.is-reviewed { color: #236b4f; background: #e4f4eb; }
.quiz-status.is-pending { color: var(--vp-c-text-2); background: var(--vp-c-default-soft); }
.quiz-status.is-rest { color: #445995; background: #e9edfa; }
.quiz-card__detail { margin: var(--space-2) 0 0; font-size: var(--text-md); font-weight: 650; line-height: 1.5; }
.record-links { display: flex; flex-wrap: wrap; gap: var(--space-2) var(--space-3); margin-top: var(--space-3); padding-top: var(--space-3); border-top: 1px solid var(--vp-c-divider); }
.record-links a { color: var(--vp-c-brand-1); font-size: var(--text-sm); font-weight: 650; line-height: 1.5; text-decoration: none; }
.record-links a:hover { text-decoration: underline; text-underline-offset: 3px; }
.record-links a:focus-visible { outline: 2px solid var(--vp-c-brand-1); outline-offset: 3px; border-radius: var(--radius-sm); }
.dark .quiz-status.is-reviewed { color: #bce6cf; background: #244936; }
.dark .quiz-status.is-rest { color: #cbd6ff; background: #293458; }

@media (max-width: 700px) {
  .assessment-grid, .quiz-grid { grid-template-columns: minmax(0, 1fr); }
  .assessment-card, .quiz-card { padding: var(--space-4); }
}
</style>
