<script setup>
import { useData } from 'vitepress'
import NavBranch from './NavBranch.vue'
const { theme } = useData()
</script>

<template>
  <div class="study-rail">
    <section v-for="([label, start, end]) in [['做题与复盘',0,4], ['查知识与方法',4,7], ['',7,8]]"
      :key="start" :aria-label="label || '辅助入口'">
      <div v-if="label" class="study-label">{{ label }}</div>
      <NavBranch v-for="item in theme.sidebar.slice(start, end)" :key="item.link" :item="item" />
    </section>
  </div>
</template>
