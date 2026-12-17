<script setup>
import { useData, withBase } from 'vitepress'
import { computed, defineAsyncComponent } from 'vue'
import { studyLinks, subjects } from '../../study-nav.mjs'
import PageOutline from './PageOutline.vue'

const AnswerPad = defineAsyncComponent(() => import('../../../daily-quizzes/components/AnswerPad.vue'))
const { page, frontmatter } = useData()
const path = computed(() => '/' + page.value.relativePath.replace(/index\.md$/, '').replace(/\.md$/, ''))
const section = computed(() => studyLinks.find(s => s.text === frontmatter.value.studySection))
const tabs = computed(() => subjects[frontmatter.value.studySection] || [])
const subject = computed(() => tabs.value.find(([name]) => frontmatter.value.studySubject === name))
const showTrail = computed(() => path.value !== '/' && frontmatter.value.pageClass !== 'dashboard-page' && frontmatter.value.breadcrumb !== false)
const crumbs = computed(() => {
  const items = [{ text: '首页', link: '/' }]
  if (section.value) items.push(section.value)
  if (subject.value) items.push({ text: subject.value[0], link: subject.value[1] })
  if (items.at(-1).link !== path.value) {
    const title = page.value.title
    items.push({ text: title === items.at(-1).text ? '知识正文' : title })
  }
  return items
})
</script>

<template>
  <nav v-if="showTrail" class="doc-breadcrumb" aria-label="面包屑导航">
    <ol>
      <li v-for="(item, idx) in crumbs" :key="idx">
        <a v-if="item.link && idx < crumbs.length - 1" :href="withBase(item.link)">{{ item.text }}</a>
        <span v-else aria-current="page">{{ item.text }}</span>
      </li>
    </ol>
  </nav>
  <nav v-if="tabs.length" class="study-tabs" :aria-label="section.text + '分类'">
    <a v-for="[label,url] in tabs" :key="url" :href="withBase(url)"
      :aria-current="subject?.[0] === label ? 'location' : undefined">{{ label }}</a>
  </nav>
  <nav v-if="frontmatter.studySection === '做题记录'" class="study-tabs" aria-label="做题记录分类">
    <a :href="withBase('/retest/records')" :aria-current="path === '/retest/records' ? 'page' : undefined">按日期查看</a>
    <a :href="withBase('/shenlun/scores')" :aria-current="path === '/shenlun/scores' ? 'page' : undefined">申论评分与进步</a>
  </nav>
  <PageOutline v-if="showTrail && !frontmatter.studyHub" :key="path" />
  <ClientOnly><AnswerPad v-if="frontmatter.paperDate" :key="frontmatter.paperDate" :date="frontmatter.paperDate" /></ClientOnly>
</template>

<style scoped>
.doc-breadcrumb {
  margin: 0 0 var(--space-4);
  font-size: var(--text-sm);
  line-height: 1.5;
  color: var(--vp-c-text-2);
}
.doc-breadcrumb ol {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-1) var(--space-2);
  margin: 0;
  padding: 0;
  list-style: none;
}
.doc-breadcrumb li {
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
  margin: 0;
}
.doc-breadcrumb li + li::before {
  content: "/";
  color: var(--vp-c-text-3);
}
.doc-breadcrumb a {
  color: var(--vp-c-text-2);
  text-decoration: none;
}
.doc-breadcrumb a:hover {
  color: var(--vp-c-brand-1);
  text-decoration: underline;
  text-underline-offset: 3px;
}
.doc-breadcrumb span[aria-current="page"] {
  color: var(--vp-c-text-1);
  font-weight: 600;
}
</style>
