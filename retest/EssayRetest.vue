<script setup>
import { computed, onMounted, ref } from 'vue'
import { withBase } from 'vitepress'
import { essayLength, essayLimit } from './practice-rules.mjs'
import bank from './essay-review.json'
import RecordBackup from './components/RecordBackup.vue'
import { saveStudyAttempt, syncCurrentDeviceInBackground } from './sync/study-records.js'

const storageKey = 'xuexi-notes:essay-retest:v1'
const essays = bank.essays.filter((essay) => essay.sourceKind !== '历史自编题')
const mode = ref('intro')
const selectedEssay = ref(null)
const answerText = ref('')
const latestRecord = ref(null)
const drafts = ref({})
const attemptsByEssay = ref({})
const storageWarning = ref(false)
const validationMessage = ref('')
const startedAt = ref(0)
const submittedAt = ref(0)
const limit = computed(() => essayLimit(selectedEssay.value?.stemHtml))
const answerLength = computed(() => essayLength(answerText.value))

function safeUrl(url) {
  if (!url || /^(?:[a-z]+:|\/\/|#)/i.test(url)) return url || '#'
  if (!url.startsWith('/')) return url
  const normalized = url.replace(/^\/xuexi-notes(?=\/)/, '')
  return withBase(normalized.endsWith('/') || /\.[a-z0-9]+$/i.test(normalized) ? normalized : normalized + '.html')
}

function persist() {
  try {
    localStorage.setItem(storageKey, JSON.stringify({ drafts: drafts.value, attemptsByEssay: attemptsByEssay.value }))
  } catch {
    storageWarning.value = true
  }
}

function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) || '{}')
    if (saved.drafts && typeof saved.drafts === 'object') drafts.value = saved.drafts
    if (saved.attemptsByEssay && typeof saved.attemptsByEssay === 'object') attemptsByEssay.value = saved.attemptsByEssay
  } catch {
    storageWarning.value = true
  }
}

function historyFor(essay) {
  return attemptsByEssay.value[essay.id] || []
}

function startRetest(essay) {
  selectedEssay.value = essay
  answerText.value = drafts.value[essay.id] || ''
  latestRecord.value = null
  validationMessage.value = ''
  startedAt.value = Date.now()
  submittedAt.value = 0
  mode.value = 'answer'
  window.scrollTo({ top: 0, behavior: 'smooth' })
}

function saveDraft() {
  if (!selectedEssay.value) return
  drafts.value = { ...drafts.value, [selectedEssay.value.id]: answerText.value }
  persist()
}

function submitAnswer() {
  if (!selectedEssay.value || !answerText.value.trim()) {
    validationMessage.value = '先写下本次作答，再查看原答和批改记录。'
    return
  }
  submittedAt.value = Date.now()
  const record = {
    id: `${submittedAt.value}-${Math.random().toString(36).slice(2, 8)}`,
    startedAt: startedAt.value ? new Date(startedAt.value).toISOString() : '',
    submittedAt: new Date(submittedAt.value).toISOString(),
    durationSeconds: Math.max(0, Math.floor((submittedAt.value - startedAt.value) / 1000)),
    answer: answerText.value.trim(),
    characterCount: essayLength(answerText.value),
    essayTitle: selectedEssay.value.title,
    source: selectedEssay.value.source,
  }
  attemptsByEssay.value = {
    ...attemptsByEssay.value,
    [selectedEssay.value.id]: [...historyFor(selectedEssay.value), record],
  }
  drafts.value = { ...drafts.value, [selectedEssay.value.id]: '' }
  latestRecord.value = record
  validationMessage.value = ''
  persist()
  saveStudyAttempt({
    id: `essay:${record.id}`,
    kind: 'essay_retest',
    startedAt: record.startedAt,
    finishedAt: record.submittedAt,
    durationSeconds: record.durationSeconds,
    payload: { essayId: selectedEssay.value.id, essayTitle: selectedEssay.value.title, attempt: record },
  })
  mode.value = 'result'
  window.scrollTo({ top: 0, behavior: 'smooth' })
}

function formatDate(value) {
  return new Date(value).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
}

function formatDuration(seconds) {
  const minutes = Math.floor(seconds / 60)
  const remainder = seconds % 60
  return `${String(minutes).padStart(2, '0')}:${String(remainder).padStart(2, '0')}`
}

onMounted(async () => {
  load()
  await syncCurrentDeviceInBackground()
  load()
})
</script>

<template>
  <div class="essay-retest" :class="{ writing: mode === 'answer' }">
    <template v-if="mode === 'intro'">
      <header class="essay-hero">
        <span class="eyebrow">申论复测 · 已复盘题目</span>
        <h1>申论原题重写</h1>
        <p>这里只收录有本人首答和复盘记录的申论题。你可以随时选题重写，提交后保存本次答案，并打开此前的首答、评分和解析；申论主观题不做自动判分。</p>
        <div class="essay-stats">
          <div><strong>{{ essays.length }}</strong><span>道已复盘题</span></div>
          <div><strong>{{ Object.values(attemptsByEssay).reduce((sum, rows) => sum + rows.length, 0) }}</strong><span>次复测记录</span></div>
          <div><strong>自动保存</strong><span>草稿留在当前浏览器</span></div>
        </div>
      </header>

      <RecordBackup />

      <section class="essay-list-section">
        <div class="list-heading"><div><span class="eyebrow">题目清单</span><h2>选择一道已复盘的题</h2></div><a :href="safeUrl('/retest/')">返回行测复测</a></div>
        <div class="essay-list">
          <article v-for="essay in essays" :key="essay.id" class="essay-card">
            <div class="essay-card__copy">
              <div class="essay-tags"><span>{{ essay.category }}</span><span>{{ essay.sourceKind }}</span></div>
              <h3>{{ essay.title }}</h3>
              <p>{{ essay.excerpt }}</p>
              <small>{{ essay.source }} · 已复测 {{ historyFor(essay).length }} 次<template v-if="historyFor(essay).length"> · 最近一次 {{ formatDate(historyFor(essay).at(-1).submittedAt) }}</template></small>
            </div>
            <button class="action-button" type="button" @click="startRetest(essay)">{{ drafts[essay.id] ? '继续草稿' : '复测此题' }} <span aria-hidden="true">→</span></button>
          </article>
        </div>
      </section>

      <aside class="essay-note">
        <strong>记录说明</strong>
        <p>原首答、历次复测和评分分别保留。历史自编题仍可从原测验回看。登录同一邮箱后可跨设备查看已提交的作答，草稿保存在当前浏览器。</p>
      </aside>
    </template>

    <template v-else-if="mode === 'answer' && selectedEssay">
      <header class="answer-head">
        <button class="text-button" type="button" @click="mode = 'intro'">← 返回题目清单</button>
        <span class="eyebrow">申论复测 · {{ selectedEssay.category }}</span>
        <h1>{{ selectedEssay.title }}</h1>
        <p>{{ selectedEssay.source }} · 已复测 {{ historyFor(selectedEssay).length }} 次</p>
      </header>
      <div class="writing-desk">
        <section class="prompt-card">
          <div class="prompt-heading"><strong>原题材料与作答要求</strong><span>先独立作答，不查看旧解析</span></div>
          <div class="prompt-content" tabindex="0" role="region" aria-label="阅读原题材料" v-html="selectedEssay.stemHtml"></div>
        </section>
        <section class="writing-card">
          <div class="writing-heading"><div><strong>本次作答</strong><small>本机自动保存 · 计数不含空白</small></div><span>{{ answerLength }} 字<template v-if="limit"> / 限 {{ limit }} 字{{ answerLength > limit ? ' · 已超出' : '' }}</template></span></div>
          <textarea aria-label="本次申论答案" v-model="answerText" rows="15" placeholder="在这里写下本次答案……" @input="saveDraft"></textarea>
          <p v-if="validationMessage" class="validation-message" role="alert">{{ validationMessage }}</p>
          <div class="writing-actions">
            <small>提交后会保存本次作答，并开放原首答与评分入口。</small>
            <button class="action-button" type="button" @click="submitAnswer">提交复测 →</button>
          </div>
        </section>
      </div>
    </template>

    <template v-else-if="mode === 'result' && selectedEssay && latestRecord">
      <header class="result-head">
        <span class="eyebrow">申论复测已保存 · 第 {{ historyFor(selectedEssay).length }} 次</span>
        <h1>{{ selectedEssay.title }}</h1>
        <p>提交时间 {{ formatDate(latestRecord.submittedAt) }} · 用时 {{ formatDuration(latestRecord.durationSeconds) }} · {{ latestRecord.characterCount }} 字符</p>
        <p class="no-auto-score">这次作答已保存。系统不对申论主观题自动打分，请结合老师参考答案和原评分查看变化；登录后可在做题记录中跨设备复盘。</p>
      </header>
      <section class="submitted-answer">
        <div class="writing-heading"><strong>你刚提交的答案</strong><span>{{ latestRecord.characterCount }} 字符</span></div>
        <div class="answer-copy">{{ latestRecord.answer }}</div>
      </section>
      <section class="after-submit-links">
        <a class="action-button" :href="safeUrl(selectedEssay.answerUrl)">查看此前首答</a>
        <a class="secondary-button" :href="safeUrl(selectedEssay.analysisUrl)">打开评分与解析</a>
      </section>
      <section v-if="historyFor(selectedEssay).length > 1" class="essay-history">
        <div class="list-heading"><div><span class="eyebrow">本机复测档案</span><h2>历次提交</h2></div><span>{{ historyFor(selectedEssay).length }} 次</span></div>
        <details v-for="(record, index) in [...historyFor(selectedEssay)].reverse()" :key="record.id" class="essay-attempt">
          <summary>第 {{ historyFor(selectedEssay).length - index }} 次 · {{ formatDate(record.submittedAt) }} · {{ record.characterCount }} 字符 · {{ formatDuration(record.durationSeconds) }}</summary>
          <div class="answer-copy">{{ record.answer }}</div>
        </details>
      </section>
      <div class="result-actions">
        <button class="action-button" type="button" @click="startRetest(selectedEssay)">再写一次 →</button>
        <button class="secondary-button" type="button" @click="mode = 'intro'">返回题目清单</button>
      </div>
    </template>

    <p v-if="storageWarning" class="storage-warning">浏览器未能保存本地记录；请先复制你的作答内容，再关闭页面。</p>
  </div>
</template>

<style scoped>
.essay-retest { --essay-accent: var(--vp-c-brand-1); --essay-action: var(--action-fill); width: min(1080px, 100%); margin: 0 auto; padding: var(--space-6) var(--space-4) 52px; color: var(--vp-c-text-1); font-family: var(--vp-font-family-base); }
.essay-retest h1, .essay-retest h2, .essay-retest h3, .essay-retest p { margin-top: 0; }
.eyebrow { color: var(--essay-accent); font-size: var(--text-xs); font-weight: 750; letter-spacing: .07em; }
.essay-hero, .result-head { padding: var(--space-4); border: 1px solid color-mix(in srgb, var(--essay-accent) 20%, var(--vp-c-divider)); border-radius: var(--radius-md); background: radial-gradient(circle at 92% 8%, color-mix(in srgb, var(--essay-accent) 12%, transparent), transparent 32%), var(--vp-c-bg-soft); }
.essay-hero h1, .answer-head h1, .result-head h1 { margin: var(--space-2) 0; border: 0; padding: 0; font-size: var(--text-xl); line-height: 1.23; letter-spacing: -.025em; }
.essay-hero > p, .answer-head > p, .result-head > p { max-width: 820px; color: var(--vp-c-text-2); font-size: var(--text-sm); line-height: 1.8; }
.essay-stats { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: var(--space-3); max-width: 620px; margin-top: var(--space-6); }
.essay-stats > div { display: grid; gap: var(--space-1); min-height: 73px; align-content: center; padding: var(--space-3) var(--space-4); border: 1px solid var(--vp-c-divider); border-radius: var(--radius-md); background: var(--vp-c-bg); }
.essay-stats strong { color: var(--essay-accent); font-size: var(--text-lg); }
.essay-stats span { color: var(--vp-c-text-2); font-size: var(--text-xs); }
.essay-list-section, .essay-history { margin-top: var(--space-6); }
.list-heading { display: flex; align-items: end; justify-content: space-between; gap: var(--space-4); margin-bottom: var(--space-3); }
.list-heading h2 { margin: var(--space-1) 0 0; border: 0; padding: 0; font-size: var(--text-lg); }
.list-heading > a { color: var(--essay-accent); font-size: var(--text-xs); font-weight: 700; text-decoration: none; }
.essay-list { display: grid; gap: var(--space-3); }
.essay-card { display: flex; align-items: center; justify-content: space-between; gap: var(--space-4); padding: var(--space-4) var(--space-4); border: 1px solid var(--vp-c-divider); border-radius: var(--radius-md); background: var(--vp-c-bg); }
.essay-card__copy { min-width: 0; }
.essay-tags { display: flex; flex-wrap: wrap; gap: var(--space-2); margin-bottom: var(--space-2); }
.essay-tags span { padding: var(--space-1) var(--space-2); border-radius: var(--radius-sm); color: var(--essay-accent); background: var(--vp-c-brand-soft); font-size: var(--text-xs); font-weight: 750; }
.essay-card h3 { margin: 0 0 var(--space-1); font-size: var(--text-md); }
.essay-card p { display: -webkit-box; overflow: hidden; margin: 0 0 var(--space-2); color: var(--vp-c-text-2); font-size: var(--text-xs); line-height: 1.7; -webkit-box-orient: vertical; -webkit-line-clamp: 2; }
.essay-card small { color: var(--vp-c-text-2); font-size: var(--text-xs); }
.action-button, .secondary-button { display: inline-flex; flex: 0 0 auto; align-items: center; justify-content: center; gap: var(--space-2); min-height: var(--target-size); padding: 0 var(--space-4); border: 1px solid var(--ui-clear); border-radius: var(--radius-md); font: inherit; font-size: var(--text-xs); font-weight: 750; text-decoration: none; cursor: pointer; }
.action-button { color: #fff; background: var(--essay-action); box-shadow: 0 6px 16px color-mix(in srgb, var(--essay-action) 20%, transparent); }
.action-button:hover { background: #274eae; }
.secondary-button { border-color: var(--vp-c-divider); color: var(--vp-c-text-1); background: var(--vp-c-bg); }
.action-button:hover, .secondary-button:hover { transform: translateY(-1px); }
.essay-note { margin-top: var(--space-4); padding: var(--space-4) var(--space-4); border: 1px solid var(--vp-c-divider); border-left: 1px solid var(--essay-accent); border-radius: var(--radius-md); background: var(--vp-c-bg-soft); }
.essay-note strong { font-size: var(--text-xs); }
.essay-note p { margin: var(--space-2) 0 0; color: var(--vp-c-text-2); font-size: var(--text-xs); line-height: 1.75; }
.answer-head { margin-bottom: var(--space-4); }
.text-button { display: block; margin: 0 0 var(--space-6); padding: 0; border: 0; color: var(--essay-accent); background: none; font: inherit; font-size: var(--text-xs); font-weight: 700; cursor: pointer; }
.prompt-card, .writing-card, .submitted-answer { margin-top: var(--space-4); padding: var(--space-4); border: 1px solid var(--vp-c-divider); border-radius: var(--radius-md); background: var(--vp-c-bg); }
.prompt-heading, .writing-heading { display: flex; align-items: center; justify-content: space-between; gap: var(--space-3); color: var(--vp-c-text-1); font-size: var(--text-xs); }
.prompt-heading span, .writing-heading > span { color: var(--vp-c-text-2); font-size: var(--text-xs); }
.prompt-content { margin-top: var(--space-3); color: var(--vp-c-text-1); font-size: var(--text-sm); line-height: 1.85; }
.prompt-content :deep(img) { display: block; max-width: 100%; height: auto; margin: var(--space-3) auto; }
.writing-heading small { display: block; margin-top: var(--space-1); color: var(--vp-c-text-2); font-size: var(--text-xs); }
.writing-card textarea { display: block; width: 100%; min-height: 340px; margin-top: var(--space-3); padding: var(--space-4); resize: vertical; border: 1px solid var(--vp-c-divider); border-radius: var(--radius-md); color: var(--vp-c-text-1); background: var(--vp-c-bg); font: inherit; font-size: var(--text-md); line-height: 1.9; }
.writing-card textarea:focus-visible { outline: 3px solid color-mix(in srgb, var(--essay-accent) 30%, transparent); border-color: var(--essay-accent); }
.writing-actions, .after-submit-links, .result-actions { display: flex; align-items: center; justify-content: space-between; gap: var(--space-3); margin-top: var(--space-4); }
.writing-actions > small { color: var(--vp-c-text-2); font-size: var(--text-xs); line-height: 1.6; }
.validation-message, .storage-warning { color: var(--ink-warn); font-size: var(--text-xs); }
.no-auto-score { padding: var(--space-3) var(--space-3); border-radius: var(--radius-sm); background: var(--vp-c-brand-soft); }
.answer-copy { white-space: pre-wrap; overflow-wrap: anywhere; margin-top: var(--space-3); color: var(--vp-c-text-1); font-size: var(--text-sm); line-height: 1.9; }
.essay-attempt { margin-top: var(--space-2); padding: var(--space-3) var(--space-4); border: 1px solid var(--vp-c-divider); border-radius: var(--radius-md); background: var(--vp-c-bg); }
.essay-attempt summary { color: var(--vp-c-text-1); font-size: var(--text-xs); font-weight: 700; cursor: pointer; }
.essay-attempt .answer-copy { padding-top: var(--space-3); border-top: 1px solid var(--vp-c-divider); }
.storage-warning { margin: var(--space-4) 0 0; }
.dark .essay-retest { --essay-accent: var(--vp-c-brand-1); --essay-action: var(--action-fill); }
.dark .action-button:hover { background: #274eae; }
.dark .essay-hero, .dark .result-head { border-color: color-mix(in srgb, var(--essay-accent) 35%, var(--vp-c-divider)); }
@media (max-width: 620px) {
  .essay-retest { padding: var(--space-4) var(--space-3) var(--space-8); }
  .essay-card { align-items: flex-start; flex-direction: column; padding: var(--space-4); }
  .essay-card .action-button { width: 100%; }
  .essay-stats { gap: var(--space-2); }
  .essay-stats > div { padding: var(--space-2); }
  .essay-stats span { font-size: var(--text-xs); }
  .list-heading { align-items: flex-start; }
  .writing-card textarea { min-height: 280px; font-size: var(--text-sm); }
  .writing-actions { align-items: flex-start; flex-direction: column; }
  .after-submit-links, .result-actions { align-items: stretch; flex-direction: column; }
  .after-submit-links > a, .result-actions > button { width: 100%; }
}

.essay-retest.writing { width: min(1360px, 100%); padding-top: var(--space-3); }
.answer-head .text-button { margin-bottom: var(--space-1); font-size: var(--text-sm); }
.writing-desk .prompt-content, .writing-desk textarea { font-size: var(--text-md); line-height: 1.9; }
.writing-desk .prompt-heading, .writing-desk .writing-heading { font-size: var(--text-md); }
.writing-desk .writing-heading > span { color: var(--essay-accent); font-size: var(--text-md); font-weight: 700; }
.writing-desk .prompt-heading, .writing-desk .writing-heading { flex-wrap: wrap; gap: var(--space-2); }
.writing-desk .prompt-content :deep(p) { margin: 0 0 var(--space-4); line-height: 1.9; }
.writing-desk textarea:focus, .prompt-content:focus-visible { outline: 2px solid var(--essay-accent); outline-offset: 2px; }
@media (min-width: 900px) {
  .writing-desk {
    display: grid;
    grid-template-columns: minmax(0, 1.1fr) minmax(0, 1fr);
    gap: var(--space-6);
    height: max(440px, calc(100dvh - 280px));
  }
  .writing-desk > section { margin: 0; min-height: 0; min-width: 0; display: flex; flex-direction: column; }
  .writing-desk .prompt-content, .writing-desk textarea {
    flex: 1;
    min-height: 0;
    overflow: auto;
    scrollbar-gutter: stable;
    resize: none;
    padding-inline-end: var(--space-3);
  }
  .prompt-heading { min-height: var(--target-size); border-bottom: 1px solid var(--vp-c-divider); }
  .answer-head .text-button { float: right; margin-left: var(--space-4); }
  .answer-head h1 { font-size: var(--text-lg); }
}
@media (max-width: 899px) {
  .writing-desk .prompt-content { max-height: 52dvh; overflow: auto; }
}
</style>
