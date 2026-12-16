<script setup>
import { useData, withBase } from 'vitepress'

const { page, frontmatter } = useData()
const entries = [
  ['学习首页', '/'],
  ['每日测验', '/daily-quizzes/'],
  ['复盘题库', '/retest/library/'],
  ['做题记录', '/retest/records'],
  ['工具与资料', '/guide/'],
]
</script>

<template>
  <nav v-if="frontmatter.sidebar === false" class="study-nav" aria-label="学习主导航">
    <a v-for="[name, path] in entries" :key="path" :href="withBase(path)"
      :aria-current="page.relativePath === (path.endsWith('/') ? path.slice(1) + 'index.md' : path.slice(1) + '.md') ? 'page' : undefined">
      {{ name }}
    </a>
  </nav>
</template>
