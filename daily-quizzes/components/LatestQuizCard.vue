<script setup>
import { withBase } from 'vitepress'
import dashboard from '../../data/dashboard.json'

const latest = dashboard.quizzes.latest
const base = (path) => withBase(path)
</script>

<template>
  <section class="latest-card" aria-label="最近正式测验">
    <div class="latest-card__copy">
      <span class="latest-card__eyebrow">最近已归档的正式卷</span>
      <template v-if="latest">
        <strong class="latest-card__date">{{ latest.date }}</strong>
        <p>{{ latest.status }}</p>
        <small class="latest-card__note">这里显示已归档记录；聊天中的发布计划与网页归档分别统计。</small>
      </template>
      <template v-else>
        <strong class="latest-card__date">暂无正式测验记录</strong>
        <p>打开测验目录查看已发布的试卷。</p>
      </template>
    </div>
    <div class="latest-card__actions">
      <a v-if="latest?.testUrl" class="latest-card__primary" :href="base(latest.testUrl)">{{ latest.status.startsWith('待作答') ? '打开试卷' : '回看试卷' }}</a>
      <a v-if="latest?.reviewUrl && !latest.status.startsWith('待作答')" class="latest-card__secondary" :href="base(latest.reviewUrl)">回看复盘</a>
      <a class="latest-card__secondary" :href="base('/daily-quizzes/#quiz-records-heading')">查看全部测验记录</a>
    </div>
  </section>
</template>

<style scoped>
.latest-card {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-6);
  margin: var(--space-6) 0 var(--space-6);
  padding: var(--space-6) var(--space-6);
  border: 1px solid var(--vp-c-divider);
  border-radius: var(--radius-md);
  background: linear-gradient(115deg, var(--vp-c-bg-soft), var(--vp-c-bg));
}
.latest-card__eyebrow { color: var(--vp-c-text-2); font-size: var(--text-xs); }
.latest-card__date { display: block; margin: var(--space-1) 0 var(--space-1); font-size: var(--text-lg); line-height: 1.35; font-variant-numeric: tabular-nums; }
.latest-card p { margin: 0; font-size: var(--text-sm); }
.latest-card__note { display: block; margin-top: var(--space-1); color: var(--vp-c-text-2); font-size: var(--text-xs); line-height: 1.5; }
.latest-card__actions { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-4); }
.latest-card__actions a { text-decoration: none; font-size: var(--text-sm); font-weight: 700; }
.latest-card__primary { padding: var(--space-3) var(--space-4); border-radius: var(--radius-sm); color: #fff !important; background: var(--action-fill); }
.latest-card__primary:hover { background: #4338ca; }
.latest-card__secondary { color: var(--vp-c-brand-1); }
:global(.dark .latest-card){ border-color: var(--vp-c-divider); }
:global(.dark .latest-card__secondary){ color: #b8b5ff; }
@media (max-width: 640px) {
  .latest-card { align-items: stretch; flex-direction: column; gap: var(--space-4); margin: var(--space-4) 0 var(--space-6); padding: var(--space-4); }
  .latest-card__actions { align-items: flex-start; }
}
</style>
