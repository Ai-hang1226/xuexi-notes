<script setup>
import { withBase } from 'vitepress'
import { subjects } from '../../study-nav.mjs'

const hints = {
  政治理论: '按考查范围梳理重点概念，核对政策原文的用词。',
  言语理解: '从上下文辨析近义词，找到文段真正要表达的观点。',
  数量关系: '筛选有用条件，判断何时设未知数、何时用比例。',
  判断推理: '看图形规律，拆定义要件，辨词项关系与论证条件。',
  资料分析: '先认清时间和统计对象，再选增长、比重或平均数公式。',
  常识判断: '对照法律、科技、文史、经济与地理中的易混概念。',
  归纳概括: '从案例提炼特点，分清做法、成效和问题。',
  综合分析: '解释题干中的观点，从材料中找出支持它的事实。',
  问题对策: '把措施逐条对应到问题，写清谁来做、怎样做。',
  公文写作: '根据身份和行文对象，核对文种、格式和语气。',
  文章写作: '从题干确定总论点，用材料中的事例支撑分论点。',
}
</script>

<template>
  <div class="knowledge-home">
    <header class="home-intro">
      <p class="home-position">面向公务员考试备考者的真题与复盘笔记</p>
      <h1>行测与申论学习目录</h1>
      <p>这里按题型整理做过的真题、第一次作答和复盘时用到的方法，适合刷完题后回查，也适合隔几天再做一次。想检验自己还会不会，先合上解析独立作答。只想弄清某一步，直接从下方目录查公式、图解或材料原文。</p>
    </header>

    <nav class="home-practices" aria-label="做题与复盘">
      <a class="practice-card" :href="withBase('/retest/?start=1')">
        <strong>行测原题复测</strong>
        <svg class="practice-figure" viewBox="0 0 96 88" aria-hidden="true">
          <g transform="rotate(8 49 43)">
            <rect x="24" y="10" width="54" height="68" rx="6" />
            <path d="M34 22h25M34 29h14M35 40l3 3 6-7m-9 16 3 3 6-7m-9 16 3 3 6-7M51 41h15M51 53h15M51 65h9"/>
          </g>
        </svg>
        <span>每次最多 20 题，交卷后自动判分。把猜对和做得慢的题也标出来，重做时检查自己能否说清选项依据。</span>
        <b>开始答题</b>
      </a>
      <a class="practice-card essay" :href="withBase('/retest/essay')">
        <strong>申论原题重写</strong>
        <svg class="practice-figure" viewBox="0 0 96 88" aria-hidden="true">
          <g transform="rotate(8 49 43)">
            <path d="M67 24v-8a6 6 0 0 0-6-6H19a6 6 0 0 0-6 6v56a6 6 0 0 0 6 6h42a6 6 0 0 0 6-6v-9M25 23h29M25 33h22M25 43h15M25 65h9"/>
            <path d="m41 66 3-13 32-39q3-3 6 0l3 3q3 2 0 6L53 61Zm3-13 9 8m18-40 9 8"/>
          </g>
        </svg>
        <span>选一道复盘过的小题，按字数要求重新组织答案。写完再对照首答和评分，看看哪些要点仍然漏掉了。</span>
        <b>选择题目</b>
      </a>
    </nav>

    <nav class="home-tools" aria-label="复习工具">
      <a :href="withBase('/retest/library/')">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 4h4v16H3zM10 4h4v16h-4zM16 5l3-1 3 15-3 1zM4 8h2m5 0h2"/></svg>
        复盘题库
      </a>
      <a :href="withBase('/tools/')">
        <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="2" width="16" height="20" rx="3"/><path d="M8 7h8M8 12h1m3 0h1m3 0h.1M8 17h1m3 0h1m3 0h.1"/></svg>
        速算工具箱
      </a>
    </nav>

    <section class="home-library" aria-labelledby="library-title">
      <h2 id="library-title">知识库目录</h2>
      <div class="library-grid">
        <section v-for="(items, subject) in subjects" :key="subject" :class="{ essay: subject === '申论' }">
          <h3>{{ subject === '行测' ? '行测模块' : '申论题型' }}</h3>
          <nav :aria-label="subject + '知识目录'">
            <a v-for="[name, path] in items" :key="name" :href="withBase(path)" class="knowledge-link">
              <strong>{{ name }}</strong><span>{{ hints[name] }}</span>
            </a>
          </nav>
        </section>
      </div>
    </section>
  </div>
</template>

<style scoped>
.knowledge-home {
  --accent: var(--tone-xingce);
  --tint: var(--tone-xingce-soft);
  max-width: 1120px;
  margin: 0 auto;
  padding: var(--space-8) var(--space-6);
  color: var(--vp-c-text-1);
  font-size: var(--text-md);
  line-height: 1.65;
}
.essay { --accent: var(--tone-shenlun); --tint: var(--tone-shenlun-soft); }
.knowledge-home :is(h1, h2, h3, p) { margin: 0; padding: 0; border: 0; letter-spacing: 0; }
.home-intro .home-position { color: var(--accent); font-size: var(--text-sm); font-weight: 600; }
.home-intro h1 { margin: var(--space-2) 0 var(--space-3); font-size: var(--text-xl); line-height: 1.35; }
.home-intro p:last-child { max-width: 58em; color: var(--vp-c-text-2); font-size: var(--text-md); line-height: 1.8; }
.knowledge-home a { text-decoration: none; font-weight: 400; color: inherit; }
.knowledge-home svg { fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }
.home-practices, .library-grid { display: grid; grid-template-columns: repeat(2,minmax(0,1fr)); gap: var(--space-6); }
.home-practices { margin-top: var(--space-6); }
.practice-card {
  display: flex;
  flex-direction: column;
  position: relative;
  gap: var(--space-2);
  padding: var(--space-6);
  border: 1px solid var(--vp-c-divider);
  border-radius: var(--radius-md);
  background: color-mix(in srgb, var(--tint) 52%, var(--vp-c-bg));
}
.practice-card strong, .home-library h2 { font-size: var(--text-lg); line-height: 1.4; }
.practice-card span { font-size: var(--text-sm); color: var(--vp-c-text-2); max-width: calc(100% - 80px); }
.practice-figure { position: absolute; top: 16px; right: 16px; width: 80px; color: var(--accent); }
.practice-card b { margin-top: auto; padding-top: var(--space-2); font-size: var(--text-md); color: var(--accent); }
.practice-card:hover { border-color: var(--accent); background: var(--tint); }
.home-tools { display: flex; flex-wrap: wrap; gap: 0 var(--space-6); margin: var(--space-2) 0 var(--space-6); }
.home-tools a { display: flex; align-items: center; gap: var(--space-2); min-height: 44px; font-size: var(--text-sm); font-weight: 600; color: var(--vp-c-text-2); }
.home-tools svg { width: 20px; height: 20px; color: var(--accent); }
.home-tools a:hover { color: var(--accent); text-decoration: underline; }
.home-library h3 { margin: var(--space-4) 0 var(--space-1); color: var(--accent); font-size: var(--text-md); }
.knowledge-link { display: grid; grid-template-columns: 4.5em minmax(0,1fr); align-items: baseline; gap: var(--space-3); padding: var(--space-3) 0; border-bottom: 1px solid var(--vp-c-divider); min-height: 44px; }
.knowledge-link span { color: var(--vp-c-text-2); font-size: var(--text-sm); }
.knowledge-link:hover strong { color: var(--accent); text-decoration: underline; }
.knowledge-home a:focus-visible { outline: 2px solid var(--accent); outline-offset: 4px; }
@media (max-width: 820px), (min-width: 960px) and (max-width: 1080px) {
  .knowledge-home { padding: var(--space-6) 0; }
  .home-practices, .library-grid { grid-template-columns: 1fr; gap: var(--space-3); }
  .practice-card { padding: var(--space-4); }
  .practice-figure { width: 56px; right: 12px; top: 12px; }
  .practice-card span { max-width: calc(100% - 56px); }
  .home-tools { margin-bottom: var(--space-4); }
}
@media (max-width: 480px) {
  .home-intro h1 { font-size: var(--text-lg); }
  .practice-card span { max-width: none; }
  .practice-figure { width: 40px; top: 8px; }
  .knowledge-link { grid-template-columns: 1fr; gap: var(--space-1); }
}
</style>
