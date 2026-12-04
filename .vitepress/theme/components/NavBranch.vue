<script setup>
import { inject, computed } from 'vue'
import { withBase } from 'vitepress'
const props = defineProps({ node: Object, depth: Number, nodeKey: String })
const nav = inject('unified-navigation')
const children = computed(() => props.node.items || [])
const open = computed(() => nav.expanded.value.has(props.nodeKey))
const isCurrent = computed(() => nav.isCurrent(props.node))
const href = computed(() => props.node.link?.startsWith('http') ? props.node.link : withBase(props.node.link || '/'))
const style = computed(() => ({ '--nav-depth': Math.min(props.depth, 5) }))
</script>

<template>
  <li class="unified-node" :class="{ 'is-current': isCurrent, 'is-heading': node.heading }">
    <div class="unified-row" :style="style">
      <button v-if="children.length" class="unified-toggle" type="button" :aria-expanded="open" :aria-label="`${open ? '收起' : '展开'}${node.text}`" @click="nav.toggle(nodeKey)">
        <span aria-hidden="true">{{ open ? '▾' : '▸' }}</span>
      </button>
      <span v-else class="unified-spacer" aria-hidden="true"></span>
      <a v-if="node.link" class="unified-label" :href="href" :aria-current="isCurrent ? (node.heading ? 'location' : 'page') : undefined" :target="node.target" :rel="node.rel" @click="nav.navigate($event, node)">{{ node.text }}</a>
      <button v-else class="unified-label unified-group" type="button" :aria-expanded="open" @click="nav.toggle(nodeKey)">{{ node.text }}</button>
    </div>
    <ul v-if="children.length && open" class="unified-children">
      <NavBranch v-for="(child, index) in children" :key="`${nodeKey}-${index}`" :node="child" :depth="depth + 1" :node-key="`${nodeKey}-${index}`" />
    </ul>
  </li>
</template>
