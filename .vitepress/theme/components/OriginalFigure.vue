<script setup>
import { onMounted, ref } from 'vue'
import { withBase } from 'vitepress'
const props = defineProps({ src: { type: String, required: true }, detail: { type: String, default: '' }, alt: { type: String, required: true }, caption: { type: String, default: '' } })
const zoom = ref(100)
onMounted(() => { if (matchMedia('(max-width: 640px)').matches) zoom.value = 125 })
const adjust = amount => { zoom.value = Math.max(100, Math.min(250, zoom.value + amount)) }
</script>

<template>
  <figure class="original-figure">
    <div v-if="detail" class="original-figure__label">原笔记图形局部放大</div>
    <div class="original-figure__stage" tabindex="0" :aria-label="`${alt}，放大后可左右滚动`">
      <img :src="withBase(detail || src)" :alt="alt" :style="{ width: `${zoom}%` }" loading="lazy" />
    </div>
    <div class="original-figure__controls" aria-label="图像缩放">
      <button type="button" :disabled="zoom <= 100" :aria-label="`缩小${alt}`" @click="adjust(-25)">−</button>
      <span>{{ zoom }}%</span>
      <button type="button" :disabled="zoom >= 250" :aria-label="`放大${alt}`" @click="adjust(25)">＋</button>
      <span class="original-figure__hint">放大后可左右滑动</span>
    </div>
    <details v-if="detail" class="original-figure__full">
      <summary>查看完整原图与原文字说明</summary>
      <div class="original-figure__original"><img :src="withBase(src)" :alt="`${alt}，原笔记完整局部`" loading="lazy" /></div>
    </details>
    <figcaption>{{ caption }}</figcaption>
  </figure>
</template>
