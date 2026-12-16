<script setup>
import { nextTick, onMounted, onUnmounted, ref } from 'vue'

const headings = ref([])
const menu = ref()
const close = () => { if (menu.value) menu.value.open = false }
function outside(event) {
  if (!menu.value?.contains(event.target)) close()
}
function reveal(id) {
  const target = document.getElementById(id)
  if (!target) return
  let changed = false
  for (let node = target.parentElement; node; node = node.parentElement) {
    if (node.tagName === 'DETAILS' && !node.open) { node.open = true; changed = true }
  }
  if (changed) requestAnimationFrame(() => target.scrollIntoView({block:'start'}))
}
function revealHash() {
  if (!location.hash) return
  try { reveal(decodeURIComponent(location.hash.slice(1))) } catch { /* 无效片段 */ }
}
onMounted(async () => {
  document.addEventListener('pointerdown', outside)
  window.addEventListener('hashchange', revealHash)
  await nextTick()
  const list = [...document.querySelectorAll('.vp-doc h1[id], .vp-doc h2[id], .vp-doc h3[id]')]
  if (list[0]?.tagName === 'H1' && document.querySelector('.vp-doc h1') === list[0]) list.shift()
  headings.value = list.map(h => ({
    id: h.id, level: Number(h.tagName[1]),
    title: h.textContent.replace(/[\u200b-\u200d]/g, '').trim(),
  }))
  revealHash()
})
onUnmounted(() => {
  document.removeEventListener('pointerdown', outside)
  window.removeEventListener('hashchange', revealHash)
})
function jump(id) {
  close()
  reveal(id)
}
</script>

<template>
  <details v-if="headings.length >= 2" ref="menu" class="page-jump" @keydown.esc="close">
    <summary>本页目录</summary>
    <nav aria-label="本页目录">
      <a v-for="h in headings" :key="h.id" :href="'#' + encodeURIComponent(h.id)"
        :class="'level-' + h.level" @click="jump(h.id)">{{ h.title }}</a>
    </nav>
  </details>
</template>

<style scoped>
.page-jump { position:relative; z-index:12; margin:0 0 var(--space-4); width:fit-content; }
summary { cursor:pointer; padding:var(--space-2) var(--space-3); font-size:var(--text-md); line-height:24px; color:var(--vp-c-text-2); border-radius:var(--radius-sm); background:var(--vp-c-bg-soft); }
nav { position:absolute; left:0; top:calc(100% + 5px); max-height:50vh; width:min(450px, 86vw); overflow:auto; overscroll-behavior:contain; background:var(--vp-c-bg); padding:var(--space-2); box-shadow:var(--vp-shadow-3); border:1px solid var(--vp-c-divider); border-radius:var(--radius-md); }
nav a { display:block; padding:var(--space-2) var(--space-3); line-height:1.5; font-size:var(--text-md); overflow-wrap:anywhere; border-radius:var(--radius-sm); }
nav a:hover, nav a:focus-visible { background:var(--vp-c-brand-soft); color:var(--vp-c-brand-1); }
.level-1 { font-weight:700 }
.level-2 { margin-left:var(--space-2) }
.level-3 { margin-left:var(--space-6); color:var(--vp-c-text-2); }
@media print{.page-jump{display:none}}
</style>
