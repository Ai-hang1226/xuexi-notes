<script setup>
import { nextTick, onMounted, onUnmounted, ref } from 'vue'

const headings = ref([])
const menu = ref()
const current = ref('')
let stopFollowing = () => {}
// 原卷图片可能在路由滚动之后才撑开正文。只在首次定位时跟随上方图片，用户开始阅读就停止。
function followReviewTarget(target) {
  const doc = target.closest('.vp-doc')
  if (!doc || !location.pathname.includes('/cuotiben/')) return
  const controller = new AbortController()
  const options = { signal: controller.signal, once: true }
  const pending = [...doc.querySelectorAll('img')].filter(img =>
    !img.complete && img.loading !== 'lazy' && (img.compareDocumentPosition(target) & Node.DOCUMENT_POSITION_FOLLOWING))
  let frame
  function align() {
    cancelAnimationFrame(frame)
    frame = requestAnimationFrame(() => {
      if (!target.isConnected) return
      const top = target.getBoundingClientRect().top
      if (top < 76 || top > window.innerHeight * 0.42) target.scrollIntoView({ block: 'start', behavior: 'instant' })
      if (pending.every(img => img.complete)) controller.abort()
    })
  }
  stopFollowing = () => {
    controller.abort()
    cancelAnimationFrame(frame)
    target.removeAttribute('data-review-target')
  }
  target.setAttribute('data-review-target', '')
  for (const type of ['wheel', 'pointerdown', 'keydown', 'touchstart']) {
    window.addEventListener(type, () => { cancelAnimationFrame(frame); controller.abort() }, { ...options, passive: true })
  }
  for (const img of pending) {
    img.addEventListener('load', align, options)
    img.addEventListener('error', align, options)
  }
  frame = requestAnimationFrame(align)
}
const close = () => { if (menu.value) menu.value.open = false }
function outside(event) {
  if (!menu.value?.contains(event.target)) close()
}
function reveal(id) {
  stopFollowing()
  const target = document.getElementById(id)
  if (!target) return
  let changed = false
  for (let node = target.parentElement; node; node = node.parentElement) {
    if (node.tagName === 'DETAILS' && !node.open) { node.open = true; changed = true }
  }
  followReviewTarget(target)
  if (changed) requestAnimationFrame(() => target.scrollIntoView({block:'start'}))
}
function revealHash() {
  current.value = ''
  if (!location.hash) return stopFollowing()
  try { current.value = decodeURIComponent(location.hash.slice(1)); reveal(current.value) } catch { /* 无效片段 */ }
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
  stopFollowing()
  document.removeEventListener('pointerdown', outside)
  window.removeEventListener('hashchange', revealHash)
})
function jump(id) {
  close()
  current.value = id
  reveal(id)
}
</script>

<template>
  <details v-if="headings.length >= 2" ref="menu" class="page-jump" @keydown.esc="close">
    <summary>本页目录</summary>
    <nav aria-label="本页目录">
      <a v-for="h in headings" :key="h.id" :href="'#' + encodeURIComponent(h.id)"
        :aria-current="current === h.id ? 'location' : undefined" :class="'level-' + h.level" @click="jump(h.id)">{{ h.title }}</a>
    </nav>
  </details>
</template>

<style scoped>
.page-jump { position:relative; z-index:12; margin:0 0 var(--space-4); width:fit-content; }
summary { cursor:pointer; padding:var(--space-2) var(--space-3); font-size:var(--text-md); line-height:24px; color:var(--vp-c-text-2); border-radius:var(--radius-sm); background:var(--vp-c-bg-soft); }
nav { position:absolute; left:0; top:calc(100% + 5px); max-height:50vh; width:min(450px, calc(100vw - 56px)); overflow:auto; overscroll-behavior:contain; background:var(--vp-c-bg); padding:var(--space-2); box-shadow:var(--vp-shadow-3); border:1px solid var(--vp-c-divider); border-radius:var(--radius-md); }
nav a { display:block; overflow-wrap:anywhere; padding:var(--space-2) var(--space-3); line-height:1.5; font-size:var(--text-md); overflow-wrap:anywhere; border-radius:var(--radius-sm); }
nav a[aria-current], nav a:hover, nav a:focus-visible { background:var(--vp-c-brand-soft); color:var(--vp-c-brand-1); }
.level-1 { font-weight:700 }
.level-2 { margin-left:var(--space-2) }
.level-3 { margin-left:var(--space-6); color:var(--vp-c-text-2); }
@media print{.page-jump{display:none}}
</style>
