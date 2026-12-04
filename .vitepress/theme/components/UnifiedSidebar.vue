<script setup>
import { useData, useRoute, onContentUpdated } from 'vitepress'
import { computed, nextTick, onMounted, onUnmounted, provide, ref, watch } from 'vue'
import NavBranch from './NavBranch.vue'
import headingIndex from '../../../data/navigation-headings.json'

const { theme, page } = useData()
const route = useRoute()
const expanded = ref(new Set())
const headings = ref([])
const activeHeading = ref('')
let observer
let timer
let scrollTimer
const normalize = (value) => {
  try { value = decodeURIComponent(value || '') } catch { value = value || '' }
  return value.split('#')[0].split('?')[0].replace(/\.html$/, '').replace(/\/index$/, '/').replace(/\/$/, '') || '/'
}
const currentPath = computed(() => normalize('/' + (page.value.relativePath || 'index.md').replace(/(?:^|\/)index\.md$/, '/').replace(/\.md$/, '')))
const outlineTree = (headingsList, path) => {
  const result = []
  const stack = []
  for (const heading of headingsList) {
    const item = { text: heading.text, link: `${path}#${heading.id}`, heading: true, id: heading.id, items: [] }
    while (stack.length && stack[stack.length - 1].level >= heading.level) stack.pop()
    ;(stack.length ? stack[stack.length - 1].item.items : result).push(item)
    stack.push({ level: heading.level, item })
  }
  return result
}
const tree = computed(() => {
  const copy = JSON.parse(JSON.stringify(theme.value.sidebar || []))
  let attached = false
  const visit = (nodes) => nodes.forEach(node => {
    if (node.link && !node.link.includes('#')) {
      const path = normalize(node.link)
      const isPage = path === currentPath.value
      let pageHeadings = isPage ? headings.value : (headingIndex[path] || [])
      // The page link itself already represents an identical H1; keep its child headings.
      if (pageHeadings[0]?.level === 1 && pageHeadings[0].text.trim() === (node.text || '').trim()) pageHeadings = pageHeadings.slice(1)
      if (isPage) attached = true
      const additions = outlineTree(pageHeadings, path)
      if (additions.length) node.items = [...(node.items || []), ...additions]
    }
    if (node.items && !node.heading) visit(node.items)
  })
  visit(copy)
  if (!attached) copy.push({ text: page.value.title || '当前页面', link: currentPath.value, items: outlineTree(headings.value, currentPath.value) })
  return copy
})
const expandActive = () => {
  const open = new Set(expanded.value)
  const walk = (nodes, prefix) => nodes.forEach((node, i) => {
    const key = prefix ? `${prefix}-${i}` : `${i}`
    if (node.link && normalize(node.link) === currentPath.value && (!node.heading || node.id === activeHeading.value)) {
      const parts = key.split('-')
      for (let n = 1; n <= parts.length; n++) open.add(parts.slice(0, n).join('-'))
    }
    if (node.items) walk(node.items, key)
  })
  walk(tree.value, '')
  expanded.value = open
}
const collect = () => {
  const content = document.querySelector('.vp-doc')
  if (!content) { headings.value = []; return }
  const entries = [...content.querySelectorAll('h1[id],h2[id],h3[id]')]
    .map(el => ({ id: el.id, level: Number(el.tagName[1]), text: el.textContent.replace(/[\u200b\u200c\u200d]/g, '').trim() }))
    .filter(item => item.id && item.text)
  if (entries[0]?.level === 1 && entries[0].text === page.value.title) entries.shift()
  headings.value = entries
  nextTick(expandActive)
}
const syncHeading = () => {
  clearTimeout(scrollTimer)
  scrollTimer = setTimeout(() => {
    let current = ''
    for (const h of headings.value) {
      const el = document.getElementById(h.id)
      if (el && el.getClientRects().length) {
        // Anchor navigation respects scroll-margin-top; use the same offset for highlighting.
        const threshold = Math.max(140, parseFloat(getComputedStyle(el).scrollMarginTop) || 0) + 4
        if (el.getBoundingClientRect().top <= threshold) current = h.id
      }
    }
    if (current !== activeHeading.value) { activeHeading.value = current; nextTick(expandActive) }
  }, 60)
}
const refresh = () => {
  observer?.disconnect()
  clearTimeout(timer)
  nextTick(() => {
    collect()
    if (location.hash) {
      let id = location.hash.slice(1)
      try { id = decodeURIComponent(id) } catch {}
      const target = document.getElementById(id)
      let opened = false
      for (let el = target?.parentElement; el; el = el.parentElement) {
        if (el.tagName === 'DETAILS' && !el.open) { el.open = true; opened = true }
      }
      if (opened) requestAnimationFrame(() => target.scrollIntoView({ block: 'start' }))
    }
    const content = document.querySelector('.vp-doc')
    if (content) {
      observer = new MutationObserver(() => { clearTimeout(timer); timer = setTimeout(collect, 100) })
      observer.observe(content, { childList: true, subtree: true })
    }
    syncHeading()
  })
}
const toggle = key => { const next = new Set(expanded.value); next.has(key) ? next.delete(key) : next.add(key); expanded.value = next }
const navigate = (event, node) => {
  if (!node.heading || normalize(node.link) !== currentPath.value) return
  event.preventDefault()
  const target = document.getElementById(node.id)
  if (!target) return
  for (let el = target.parentElement; el; el = el.parentElement) if (el.tagName === 'DETAILS') el.open = true
  activeHeading.value = node.id
  history.replaceState(history.state, '', `${location.pathname}${location.search}#${encodeURIComponent(node.id)}`)
  if (window.innerWidth < 960 && document.querySelector('.VPSidebar.open')) document.querySelector('.VPBackdrop')?.click()
  target.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' })
  nextTick(expandActive)
}
const isCurrent = node => node.heading ? normalize(node.link) === currentPath.value && node.id === activeHeading.value : !!node.link && !node.link.includes('#') && normalize(node.link) === currentPath.value
provide('unified-navigation', { expanded, toggle, navigate, isCurrent })
onContentUpdated(refresh)
onMounted(() => { refresh(); window.addEventListener('scroll', syncHeading, { passive: true }) })
watch(() => route.path, () => { expanded.value = new Set(); activeHeading.value = ''; refresh() }, { flush: 'post' })
onUnmounted(() => { observer?.disconnect(); clearTimeout(timer); clearTimeout(scrollTimer); window.removeEventListener('scroll', syncHeading) })
</script>

<template>
  <div class="unified-navigation">
    <div class="unified-heading"><span>学习目录</span><small>当前页自动展开</small></div>
    <ul class="unified-roots">
      <NavBranch v-for="(item, index) in tree" :key="index" :node="item" :depth="0" :node-key="`${index}`" />
    </ul>
  </div>
</template>
