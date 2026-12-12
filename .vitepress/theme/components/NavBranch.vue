<script setup>
import { useData, withBase } from 'vitepress'
defineProps({ item: Object })
const { frontmatter } = useData()
const icons = {
  每日测验: 'M6 5h12a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2ZM8 3v4m8-4v4M4 10h16m-11 5 2 2 4-4',
  原题复测: 'M20 10a8 8 0 0 0-14-3L3 10m0-6v6h6m-5 4a8 8 0 0 0 14 3l3-3m0 6v-6h-6',
  错题本: 'M6 3h12v18H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2ZM4 17h14M9 8l4 4m0-4-4 4',
  做题记录: 'M3 11a9 9 0 1 1 2 7M3 5v6h6m3-4v6l4 2',
  行测: 'M12 6q-4-3-10-2v15q6-1 10 2 4-3 10-2V4q-6-1-10 2v15',
  申论: 'm4 16 13-13 4 4-13 13-5 1 1-5Zm10-10 4 4m-5 11h8',
  图解速查: 'M3 4h18v16H3ZM3 10h18M10 10v10m4-4 2-2 2 2',
  工具与资料: 'M3 5h18v5H3Zm2 5v10h14V10m-9 4h4',
}
</script>

<template>
  <a class="study-jump" :href="withBase(item.link)" :aria-current="frontmatter.studySection === item.text ? 'page' : undefined">
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8"
      stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path :d="icons[item.text]" /></svg>
    {{ item.text }}
  </a>
</template>
