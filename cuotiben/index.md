---
title: 行测错题本
outline: false
---

<script setup>
import { useData, withBase } from 'vitepress'
import ReviewCatalog from './components/ReviewCatalog.vue'
const { frontmatter } = useData()
</script>

# 行测错题本

错题、不确定、猜题和耗时较长的题统一收录。先用下方筛选定位题目，再看原答、讨论结论和复测状态。

<div class="retest-entry">
  <div><strong>想直接做一组题？</strong><span>从可判分真题中抽20题，交卷后自动看分数和答案。</span></div>
  <a href="/xuexi-notes/retest/">开始行测复测 →</a>
</div>

<style>
.retest-entry { display:flex; align-items:center; justify-content:space-between; gap:var(--space-4); margin:var(--space-6) 0; padding:var(--space-4) var(--space-4); border:1px solid var(--vp-c-divider); border-radius:var(--radius-md); background:linear-gradient(120deg,var(--vp-c-bg-soft),var(--vp-c-bg)); }
.retest-entry div { display:grid; gap:var(--space-1); }
.retest-entry strong { font-size:var(--text-md); }
.retest-entry span { color:var(--vp-c-text-2); font-size:var(--text-xs); line-height:1.5; }
.vp-doc .retest-entry a,
.vp-doc .retest-entry a:visited { flex:0 0 auto; padding:var(--space-3) var(--space-4); border-radius:var(--radius-sm); color:#fff; background:var(--action-fill); font-size:var(--text-sm); font-weight:700; text-decoration:none; }
.vp-doc .retest-entry a:hover { color:#fff; background:#4338ca; }
@media(max-width:560px) { .retest-entry { align-items:flex-start; flex-direction:column; } }
</style>

<details class="review-archive">
<summary>按模块浏览专题复盘与归档</summary>
<section v-for="group in frontmatter.reviewGroups" :key="group.label">
  <strong>{{ group.label }}</strong>
  <ul><li v-for="item in group.links" :key="item.link"><a :href="withBase(item.link)">{{ item.text }}</a></li></ul>
</section>
</details>

<ReviewCatalog />

## 专题复习与记录说明


<details>
<summary>看图复习的三个步骤</summary>

先回看原题，再看图解，最后选另一道真题验证。

![复习路线：回看原题、看图解、另找真题验证](/question-review-20261108/review-q-study-flow.svg)

**先从一组看图复习：** [资料分析七题](/cuotiben/资料分析专项复盘-2026-11-02) · [数量关系六题](/cuotiben/数量关系专项复盘-2026-11-04) · [图形推理两题](/cuotiben/图形推理专项复盘-2026-11-02)

</details>

<details>
<summary>标签与记录说明</summary>

- 类型可叠加；猜对仍保留原卷答对，不确定不等于答错。
- 耗时标签依据既有慢题记录、本人反馈及各卷已记录用时；类比与逻辑判断严格超过60秒、图推严格超过90秒自动纳入；数量本套按本人要求严格超过90秒纳入，答对也标。未知用时不推定，恰好等于阈值不自动触发；不据用时推断猜题或不会。
- 用时不明标“未记录”；未答题的平台0秒不当作思考用时。
- “待复盘”和“未单独讨论”继续保留，归档不等于独立掌握。
- 日期为记录日期或整理日期，不自动当作实际作答日期。条目数不当作新做题量或正确率。

</details>
