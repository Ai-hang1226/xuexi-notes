<script setup>
import { useData, withBase } from 'vitepress'
import { computed } from 'vue'

const { theme, page, frontmatter } = useData()

const normalize = (value) => {
  try { value = decodeURIComponent(value || '') } catch { value = value || '' }
  return value.split('#')[0].split('?')[0].replace(/\.html$/, '').replace(/\/index$/, '/').replace(/\/$/, '') || '/'
}

const currentPath = computed(() =>
  normalize('/' + (page.value.relativePath || 'index.md').replace(/(?:^|\/)index\.md$/, '/').replace(/\.md$/, ''))
)

const isHidden = computed(() =>
  currentPath.value === '/' ||
  frontmatter.value?.pageClass === 'dashboard-page' ||
  frontmatter.value?.breadcrumb === false
)

function findTrail(nodes, target, trail = []) {
  for (const node of nodes || []) {
    const nextTrail = [...trail, { text: node.text, link: node.link }]
    if (node.link && !node.link.includes('#') && normalize(node.link) === target) {
      return nextTrail
    }
    if (node.items?.length) {
      const found = findTrail(node.items, target, nextTrail)
      if (found) return found
    }
  }
  return null
}

const crumbs = computed(() => {
  if (isHidden.value) return []
  const trail = findTrail(theme.value.sidebar || [], currentPath.value)
  const items = [{ text: '首页', link: '/' }]
  if (trail?.length) {
    items.push(...trail)
  } else if (page.value.title) {
    items.push({ text: page.value.title, link: null })
  }
  return items
})
</script>

<template>
  <nav v-if="crumbs.length > 1" class="doc-breadcrumb" aria-label="面包屑导航">
    <ol>
      <li v-for="(item, idx) in crumbs" :key="`${idx}-${item.text}`">
        <a v-if="item.link && idx < crumbs.length - 1" :href="withBase(item.link)">{{ item.text }}</a>
        <span v-else :aria-current="idx === crumbs.length - 1 ? 'page' : undefined">{{ item.text }}</span>
      </li>
    </ol>
  </nav>
</template>

<style scoped>
.doc-breadcrumb {
  margin: 0 0 14px;
  font-size: 13px;
  line-height: 1.5;
  color: var(--vp-c-text-2);
}
.doc-breadcrumb ol {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 6px;
  margin: 0;
  padding: 0;
  list-style: none;
}
.doc-breadcrumb li {
  display: inline-flex;
  align-items: center;
  gap: 6px;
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
