<script setup>
// 题目「破题点」卡片：内联在每道题的题干/选项之后，指出抓什么词、问什么、排除什么。
// 用法（Markdown 里一行）：
//   <BreakPointCard
//     title="先定问法：选非，再回原文比对范围"
//     :points="[
//       { k: '问法', v: '下列说法错误的是 —— 选非，找证据最明确的错误项' },
//       { k: '对象', v: '空气中微塑料的主要驱动因素' },
//       { k: '标志', v: '「可能」表推测；「部分大洲」不可扩大为整体' },
//       { k: '排除', v: 'D 把部分地区＋可能性说成整体、确定，故选 D' },
//     ]" />
// k 会自动按三类着色：问法/问题/要求→绿；对象/范围/主体→蓝；时间/条件/标志/排除→橙。
// 也支持 tone 覆盖整卡左边框颜色：info/good/warn/bad。
import { computed } from 'vue'
import { withBase } from 'vitepress'

const props = defineProps({
  title: { type: String, default: '破题点' },
  points: { type: Array, default: () => [] },
  tone: { type: String, default: '' },
  img: { type: String, default: '' },          // 可选：题干原图缩略，点开放大（图推等题型配图用）
  imgAlt: { type: String, default: '题图' },
})

const KIND = {
  // 绿：问什么
  问法: 'target', 问题: 'target', 要求: 'target', 任务: 'target', 设问: 'target',
  // 蓝：对象/范围
  对象: 'object', 范围: 'object', 主体: 'object', 话题: 'object',
  // 橙：时间/条件/标志/排除
  时间: 'period', 条件: 'period', 标志: 'period', 关联: 'period', 排除: 'period', 陷阱: 'period', 转折: 'period',
}
const toneOf = (k) => KIND[k] || 'plain'

// 有 tone 时用整体色调，否则由各行的 k 决定
const accent = computed(() => props.tone || '')
// 只有一个点时进入「最终解题思路」单段模式：不显示小标签，正文整段铺开
const single = computed(() => props.points.length === 1)
</script>

<template>
  <section v-if="points && points.length" class="bp" :class="[accent ? 'bp--' + accent : '', single ? 'bp--single' : '', img ? 'bp--with-img' : '']" :aria-label="single ? '最终解题思路' : '破题点'">
    <div class="bp__head"><span class="bp__badge">{{ single ? '最终解题思路' : '破题点' }}</span><span class="bp__title">{{ title }}</span></div>
    <div class="bp__body">
      <a v-if="img" class="bp__thumb" :href="withBase(img)" target="_blank" rel="noopener" :title="imgAlt + '（点击放大）'">
        <img :src="withBase(img)" :alt="imgAlt" loading="lazy" />
      </a>
      <ul class="bp__list">
        <li v-for="(p, i) in points" :key="i" class="bp__row" :class="'bp--' + toneOf(p.k)">
          <span v-if="!single" class="bp__key">{{ p.k }}</span>
          <span class="bp__val">{{ p.v }}</span>
        </li>
      </ul>
    </div>
  </section>
</template>

<style scoped>
.bp {
  --bp-tone: var(--vp-c-brand-1);
  margin: var(--space-4) 0 var(--space-6);
  padding: var(--space-3) var(--space-4) var(--space-4);
  border: 1px solid var(--vp-c-divider);
  border-left: 1px solid var(--bp-tone);
  border-radius: var(--radius-md);
  background: var(--vp-c-bg-soft);
  font-family: var(--vp-font-family-base);
  color: var(--vp-c-text-1);
}
.bp--good { --bp-tone: var(--tone-shenlun); }
.bp--warn { --bp-tone: var(--ink-warn); }
.bp--bad  { --bp-tone: var(--ink-danger); }
.bp--single { --bp-tone: var(--tone-shenlun); }       /* 最终解题思路：结论绿 */
.bp--single .bp__row { grid-template-columns: minmax(0, 1fr); }  /* 无标签列，整段铺开 */
.bp--single .bp__val { font-size: var(--text-sm); line-height: 1.85; white-space: pre-line; }

/* 图推等题型：卡片内嵌题干原图缩略，点开放大 */
.bp__body { min-width: 0; }
.bp--with-img .bp__body { display: grid; grid-template-columns: 200px minmax(0, 1fr); gap: var(--space-4); align-items: start; }
.bp__thumb { display: block; margin: 0; padding: 0; border: 1px solid var(--vp-c-divider); border-radius: var(--radius-sm); overflow: hidden; background: #fff; line-height: 0; }
.bp__thumb img { display: block; width: 100%; height: auto; max-height: 260px; object-fit: contain; object-position: top; }
.bp__thumb:hover { border-color: var(--bp-tone); }

.bp__head { display: flex; align-items: center; flex-wrap: wrap; gap: var(--space-2) var(--space-3); margin-bottom: var(--space-3); }
.bp__badge {
  flex: 0 0 auto;
  padding: var(--space-1) var(--space-2);
  border-radius: var(--radius-sm);
  background: var(--bp-tone);
  color: var(--on-accent);
  font-size: var(--text-xs);
  font-weight: 800;
  letter-spacing: .04em;
  line-height: 1.4;
}
.bp__title { font-size: var(--text-sm); font-weight: 700; line-height: 1.5; overflow-wrap: anywhere; }

.bp__list { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--space-2); }
.bp__row {
  --k-color: var(--vp-c-text-2);
  --k-bg: var(--vp-c-divider);
  display: grid;
  grid-template-columns: 42px minmax(0, 1fr);
  gap: var(--space-3);
  align-items: start;
  min-width: 0;
  font-size: var(--text-xs);
  line-height: 1.65;
}
.bp--target { --k-color: #155e4c; --k-bg: #d9f3e7; }   /* 绿 = 问法/要求 */
.bp--object { --k-color: #174887; --k-bg: #e1ecff; }   /* 蓝 = 对象/范围 */
.bp--period { --k-color: #76510d; --k-bg: #ffedc7; }   /* 橙 = 时间/条件/标志/排除 */
.bp__key {
  justify-self: start;
  min-width: 42px;
  padding: var(--space-1) var(--space-2);
  border-radius: var(--radius-sm);
  background: var(--k-bg);
  color: var(--k-color);
  font-size: var(--text-xs);
  font-weight: 800;
  text-align: center;
  white-space: nowrap;
}
.bp__val { color: var(--vp-c-text-1); overflow-wrap: anywhere; }
.bp--plain .bp__key { color: var(--vp-c-text-2); }

:global(.dark .bp--target){ --k-color: #bcefd9; --k-bg: #214c3d; }
:global(.dark .bp--object){ --k-color: #c8ddff; --k-bg: #243e63; }
:global(.dark .bp--period){ --k-color: #ffe4ad; --k-bg: #5d4522; }

@media (max-width: 680px) {
  .bp { padding: var(--space-3); }
  .bp__row { grid-template-columns: 38px minmax(0, 1fr); gap: var(--space-2); font-size: var(--text-xs); }
  .bp__key { min-width: 38px; padding: var(--space-1) var(--space-1); }
  .bp--with-img .bp__body { grid-template-columns: minmax(0, 1fr); gap: var(--space-3); }
  .bp__thumb img { max-height: 200px; }
}
</style>
