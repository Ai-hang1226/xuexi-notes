<script setup>
import { nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute } from 'vitepress'

const progress = ref(0)
const showTop = ref(false)
const route = useRoute()

const onScroll = () => {
  const h = document.documentElement
  const max = h.scrollHeight - h.clientHeight
  progress.value = max > 0 ? Math.min(100, (h.scrollTop / max) * 100) : 0
  showTop.value = h.scrollTop > 420
}
const reset = () => {
  progress.value = 0
  showTop.value = false
  requestAnimationFrame(onScroll)
}
const toTop = () => window.scrollTo({ top: 0, behavior: 'smooth' })

const enhanceChecklists = async () => {
  await nextTick()
  const storageKey = `xuexi-notes:checklist:${route.path}`
  let saved = {}
  try { saved = JSON.parse(localStorage.getItem(storageKey) || '{}') } catch { saved = {} }
  const items = document.querySelectorAll('.vp-doc li')
  let idx = 0
  for (const li of items) {
    if (li.dataset.taskEnhanced) { idx++; continue }
    const first = li.firstChild
    if (!first || first.nodeType !== Node.TEXT_NODE) continue
    const match = first.textContent?.match(/^\[( |x|X)\]\s+(.*)$/)
    if (!match) continue
    const itemIndex = idx++
    const defaultChecked = match[1].toLowerCase() === 'x'
    const checked = typeof saved[itemIndex] === 'boolean' ? saved[itemIndex] : defaultChecked
    li.dataset.taskEnhanced = '1'
    li.classList.add('study-task-li')
    first.textContent = match[2]
    const checkbox = document.createElement('input')
    checkbox.type = 'checkbox'
    checkbox.className = 'study-task-checkbox'
    checkbox.checked = checked
    checkbox.setAttribute('aria-label', match[2].slice(0, 40) || `自检项 ${itemIndex + 1}`)
    checkbox.addEventListener('change', () => {
      saved[itemIndex] = checkbox.checked
      try { localStorage.setItem(storageKey, JSON.stringify(saved)) } catch {}
    })
    const target = document.createElement('label')
    target.className = 'study-task-target'
    target.append(checkbox)
    li.insertBefore(target, first)
  }
}

onMounted(() => {
  window.addEventListener('scroll', onScroll, { passive: true })
  window.addEventListener('resize', onScroll, { passive: true })
  onScroll()
  enhanceChecklists()
})
watch(() => route.path, () => {
  reset()
  enhanceChecklists()
}, { flush: 'post' })
onUnmounted(() => {
  window.removeEventListener('scroll', onScroll)
  window.removeEventListener('resize', onScroll)
})
</script>

<template>
  <div class="site-progress" :style="{ transform: `scaleX(${progress / 100})` }" aria-hidden="true"></div>
  <button class="back-top" :class="{ show: showTop }" type="button" aria-label="返回顶部" @click="toTop">↑</button>
</template>
