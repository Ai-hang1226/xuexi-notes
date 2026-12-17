<script setup>
import { practiceSummary, practiceBreakdown, reasonKey } from './practice-summary.mjs'
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { withBase } from 'vitepress'
import {
  bootstrapAccountSync,
  collectLocalStudyRecords,
  getCloudUser,
  isCloudSyncConfigured,
  readStudyRecords,
  sendEmailCode,
  signOutCloud,
  syncEventName,
  verifyEmailCode,
} from './study-records.js'

const email = ref('')
const code = ref('')
const step = ref('email')
const user = ref(null)
const records = ref([])
const status = ref(isCloudSyncConfigured ? 'signed-out' : 'unconfigured')
const message = ref('')
const busy = ref(false)
const initializing = ref(true)
const filter = ref('全部')
const search = ref('')
let contextPromise
let refreshTimer

const kindLabels = {
  xingce_round: '行测 · 原题复测',
  xingce_single: '行测 · 单题复测',
  library_answer: '题库作答',
  essay_retest: '申论复测',
}

function recordLabel(record) {
  if (record.kind === 'xingce_single' && (record.payload?.practiceScope === 'topic-new' || record.payload?.answer?.kind === '同考点真题')) return '行测 · 同考点真题'
  return kindLabels[record.kind] || '做题记录'
}
const syncStatusLabels = {
  unconfigured: '云端待连接',
  'signed-out': '仅本机保存',
  'local-only': '记录保存在本机',
  'signed-in': '已登录',
  syncing: '正在同步',
  synced: '已同步',
  offline: '离线待补传',
  error: '同步遇到问题',
}
const syncStatusLabel = computed(() => syncStatusLabels[status.value] || '准备同步')

function loadLocalContext() {
  contextPromise ||= Promise.all([
      import('../questions-metadata.json'),
      import('../full-catalog-metadata.json'),
    import('../essay-review.json'),
  ]).then(([questions, catalogue, essays]) => ({
      questions: questions.default.questions || [],
      catalogue: catalogue.default,
    essays: essays.default.essays || [],
  })).catch((error) => {
    contextPromise = null
    throw error
  })
  return contextPromise
}

const visibleRecords = computed(() => {
  const term = search.value.trim().toLocaleLowerCase()
  return records.value.filter((record) => {
    if (filter.value === '行测' && !record.kind.startsWith('xingce_')) return false
    if (filter.value === '申论' && record.kind !== 'essay_retest') return false
    if (filter.value === '题库作答' && record.kind !== 'library_answer') return false
    if (!term) return true
    return JSON.stringify(record.payload || {}).toLocaleLowerCase().includes(term)
      || recordLabel(record).toLocaleLowerCase().includes(term)
  })
})

const dayGroups = computed(() => {
  const groups = new Map()
  for (const record of visibleRecords.value) {
    const date = record.finishedAt ? shanghaiDayKey(record.finishedAt) : 'unknown'
    groups.set(date, [...(groups.get(date) || []), record])
  }
  return [...groups.entries()].map(([date, items]) => ({ date, items, summary: practiceSummary(items, questionAnswers) }))
})

const reasonStorage = 'xuexi-notes:mistake-reasons:v1'
const reasonOptions = ['审题遗漏', '概念不清', '方法选择', '计算失误', '推理偏差', '时间不足', '其他']
const reasons = ref({})
const reasonWarning = ref(false)
const breakdown = computed(() => practiceBreakdown(visibleRecords.value, questionAnswers, reasons.value))
const chartDays = computed(() => dayGroups.value.filter(g => g.summary.count && g.date !== 'unknown').slice(0,7).reverse())

function tag(record, item, label) {
  const key = reasonKey(record, item)
  if (label) reasons.value[key] = label
  else delete reasons.value[key]
  try {
    localStorage.setItem(reasonStorage, JSON.stringify(reasons.value))
    reasonWarning.value = false
  } catch { reasonWarning.value = true }
}

const summary = computed(() => practiceSummary(visibleRecords.value, questionAnswers))

function shanghaiDayKey(value) {
  const parts = new Intl.DateTimeFormat('en', {
    timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(new Date(value))
  const fields = Object.fromEntries(parts.map(({ type, value: part }) => [type, part]))
  return `${fields.year}-${fields.month}-${fields.day}`
}

function prettyDay(value) {
  if (value === 'unknown') return '日期未记录'
  return new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', month: 'long', day: 'numeric', weekday: 'long' }).format(new Date(`${value}T12:00:00+08:00`))
}

function formatTime(value) {
  if (!value) return '时间未记录'
  return new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }).format(new Date(value))
}

function formatDuration(value) {
  if (value === null || value === undefined || !Number.isFinite(Number(value))) return '用时未记录'
  const seconds = Math.max(0, Math.floor(Number(value)))
  const minutes = Math.floor(seconds / 60)
  return minutes ? `${minutes}分${seconds % 60}秒` : `${seconds}秒`
}

function answerLabel(value) {
  return value === null || value === undefined || value === '' ? '未作答' : String(value)
}

function questionTitle(item) {
  const question = item.question || {}
  if (question.title || item.title) return question.title || item.title
  if (question.module && question.number) return `${question.module} · 第 ${question.number} 题`
  return question.source || item.source || item.questionId || item.id || '题目'
}

function questionUrl(item) {
  const url = item.question?.sourceUrl || item.question?.reviewUrl || item.sourceUrl || ''
  if (!url) return ''
  if (/^(https?:)?\/\//i.test(url)) return url
  return withBase(url.replace(/^\/xuexi-notes(?=\/)/, '').startsWith('/')
    ? url.replace(/^\/xuexi-notes(?=\/)/, '')
    : `/${url}`)
}

function plainText(value) {
  if (!value) return ''
  if (typeof DOMParser === 'undefined') return String(value).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim()
  const documentValue = new DOMParser().parseFromString(String(value), 'text/html')
  return (documentValue.body.textContent || '').replace(/\s+/g, ' ').trim()
}

function questionPrompt(item) {
  return plainText(item.question?.stem || item.question?.excerpt || item.stem || item.excerpt || '')
}

function questionMaterial(item) {
  const title = item.question?.materialTitle || ''
  const text = plainText(item.question?.material || item.question?.materialHtml || '')
  return [title, text].filter(Boolean).join('：')
}

function questionAnswers(record) {
  if (record.kind === 'xingce_round') return record.payload?.attempt?.answers || []
  if (record.kind === 'xingce_single') return [{
    ...(record.payload?.answer || {}),
    id: record.payload?.questionId,
    question: record.payload?.question,
  }]
  if (record.kind === 'library_answer') return [record.payload?.attempt || {}]
  return []
}

function setLocalRecords() {
  records.value = collectLocalStudyRecords()
}

let enriched = false
async function showDetails(event) {
  if (event?.type === 'toggle' && !event.target.open) return
  if (enriched || !records.value.length || user.value) return
  try {
    const context = await loadLocalContext()
    if (!user.value) {
      records.value = collectLocalStudyRecords(context)
      enriched = true
    }
  } catch { message.value = '部分旧题的题干暂时无法读取，原作答仍保留。' }
}

async function refreshRecords() {
  if (busy.value) return
  busy.value = true
  message.value = ''
  try {
    const local = collectLocalStudyRecords()
    const context = local.length && (user.value || enriched) ? await loadLocalContext() : null
    records.value = await readStudyRecords(context ? collectLocalStudyRecords(context) : local)
    if (user.value) {
      status.value = 'synced'
      message.value = `已加载 ${records.value.length} 条账号记录。`
    } else {
      status.value = isCloudSyncConfigured ? 'signed-out' : 'unconfigured'
    }
  } catch (error) {
    status.value = 'error'
    message.value = error.message
    if (!records.value.length) setLocalRecords()
  } finally {
    busy.value = false
  }
}

async function requestCode() {
  if (!email.value.trim()) {
    message.value = '请先填写邮箱地址。'
    return
  }
  busy.value = true
  message.value = ''
  try {
    await sendEmailCode(email.value)
    step.value = 'code'
    message.value = '验证码已发送。请查看邮箱，也检查一下垃圾邮件文件夹。'
  } catch (error) {
    message.value = error.message
  } finally {
    busy.value = false
  }
}

async function confirmCode() {
  if (!code.value.trim()) {
    message.value = '请输入邮箱收到的验证码。'
    return
  }
  busy.value = true
  message.value = ''
  try {
    user.value = await verifyEmailCode(email.value, code.value)
    const context = await loadLocalContext()
    records.value = await bootstrapAccountSync(collectLocalStudyRecords(context))
    status.value = 'synced'
    message.value = `登录成功，已把这台设备的记录与账号合并，共 ${records.value.length} 条。`
  } catch (error) {
    user.value = getCloudUser()
    status.value = user.value ? 'error' : 'signed-out'
    message.value = error.message
  } finally {
    busy.value = false
  }
}

async function logout() {
  await signOutCloud()
  user.value = null
  step.value = 'email'
  code.value = ''
  setLocalRecords()
  status.value = isCloudSyncConfigured ? 'signed-out' : 'unconfigured'
  message.value = '已退出云同步；这台设备的记录仍保留。'
}

function onSyncEvent(event) {
  status.value = event.detail?.state || status.value
  if (event.detail?.message) message.value = event.detail.message
  if (status.value === 'synced' && user.value) records.value = collectLocalStudyRecords()
}

function onFocus() {
  if (!user.value || document.visibilityState !== 'visible') return
  window.clearTimeout(refreshTimer)
  refreshTimer = window.setTimeout(() => { void refreshRecords() }, 180)
}

onMounted(async () => {
  try { reasons.value = JSON.parse(localStorage.getItem(reasonStorage) || '{}') || {} }
  catch { reasonWarning.value = true }
  user.value = isCloudSyncConfigured ? getCloudUser() : null
  window.addEventListener(syncEventName, onSyncEvent)
  window.addEventListener('focus', onFocus)
  document.addEventListener('visibilitychange', onFocus)
  try { await refreshRecords() } finally { initializing.value = false }
})

onBeforeUnmount(() => {
  window.clearTimeout(refreshTimer)
  window.removeEventListener(syncEventName, onSyncEvent)
  window.removeEventListener('focus', onFocus)
  document.removeEventListener('visibilitychange', onFocus)
})
</script>

<template>
  <main class="study-records">
    <header class="records-heading">
      <div>
        <a class="back-link" :href="withBase('/')">← 返回学习首页</a>
        <h1>做题记录</h1>
        <p>按北京时间查看每次行测、题库和申论作答；展开记录可复盘答案、用时与结果。</p>
      </div>
      <div class="record-count"><strong>{{ initializing ? '…' : visibleRecords.length }}</strong><span>{{ initializing ? '正在读取' : (user ? '账号记录' : '本机记录') }}</span></div>
    </header>

    <section class="sync-panel" aria-label="跨设备记录同步">
      <div class="sync-copy">
        <div class="sync-copy__heading"><strong>{{ initializing ? '正在确认登录与记录状态' : (user ? `已登录：${user.email}` : '让不同设备的记录汇总到一起') }}</strong><span v-if="!initializing" class="sync-state" :data-state="status">{{ syncStatusLabel }}</span></div>
        <p v-if="initializing">正在读取本机记录，并确认当前账号状态。</p>
        <p v-else-if="!isCloudSyncConfigured">云端同步还未连接；目前继续保存在当前设备。连接云端后，可用同一邮箱验证码登录并合并旧记录。</p>
        <p v-else-if="user">本机新记录会在联网后补传；同一邮箱在 iPad 或电脑登录后即可查看。提交的答案文本也会保存在你的账号中。</p>
        <p v-else>用同一邮箱接收验证码登录。首次登录会合并这台设备已有记录，其他设备也需要各登录一次来上传各自旧记录。</p>
      </div>
      <div v-if="!initializing && isCloudSyncConfigured && !user" class="login-form">
        <template v-if="step === 'email'">
          <label class="sr-only" for="sync-email">邮箱地址</label>
          <input id="sync-email" v-model="email" type="email" autocomplete="email" placeholder="输入邮箱地址" @keydown.enter="requestCode">
          <button type="button" :disabled="busy" @click="requestCode">{{ busy ? '正在发送…' : '发送验证码' }}</button>
        </template>
        <template v-else>
          <label class="sr-only" for="sync-code">邮箱验证码</label>
          <input id="sync-code" v-model="code" type="text" inputmode="numeric" autocomplete="one-time-code" placeholder="输入邮箱验证码" @keydown.enter="confirmCode">
          <button type="button" :disabled="busy" @click="confirmCode">{{ busy ? '正在验证…' : '登录并同步' }}</button>
          <button class="quiet-button" type="button" :disabled="busy" @click="step = 'email'; code = ''">改邮箱</button>
        </template>
      </div>
      <div v-else-if="!initializing && user" class="account-actions">
        <button type="button" :disabled="busy" @click="refreshRecords">{{ busy ? '正在同步…' : '立即同步' }}</button>
        <button class="quiet-button" type="button" @click="logout">退出登录</button>
      </div>
      <p v-if="message" class="sync-message" role="status" aria-live="polite">{{ message }}</p>
    </section>

    <div class="records-tools">
      <div class="record-filters" aria-label="记录类别">
        <button v-for="item in ['全部', '行测', '题库作答', '申论']" :key="item" type="button" :class="{ active: filter === item }" :aria-pressed="filter === item" @click="filter = item">{{ item }}</button>
      </div>
      <label class="search-records"><span class="sr-only">搜索做题记录</span><input v-model="search" @focus="showDetails" type="search" placeholder="搜索题目、模块或来源"></label>
    </div>

    <section v-if="!initializing && summary.count" class="practice-summary" aria-label="筛选范围内的客观题记录">
      <div><span>作答正确率</span><strong>{{ summary.rate }}%</strong><small>答对 {{ summary.correct }} 次，共判分 {{ summary.count }} 次</small></div>
      <div><span>平均每题用时</span><strong>{{ formatDuration(summary.mean) }}</strong><small>{{ summary.timed }} 次有单题计时</small></div>
      <div><span>反复出错的题</span><strong>{{ summary.repeated }} 道</strong><small>同一题答错两次及以上</small></div>
      <p>仅统计当前筛选中已作答并判分的客观题。重复作答按次计，未记录的用时不参与平均。<template v-if="breakdown.blank">另有 {{ breakdown.blank }} 题未答。</template></p>
    </section>
    <details v-if="!initializing && summary.count" class="insights" @toggle="showDetails">
      <summary>按模块看表现、反复错题与错因</summary>
      <h3>模块表现</h3>
      <div class="meter-row" v-for="m in breakdown.subjects" :key="m.name">
        <strong>{{ m.name }}</strong>
        <div class="meter" aria-hidden="true"><i :style="{ width: m.rate + '%' }"></i></div>
        <span>{{ m.rate }}% · 答对 {{ m.correct }}/{{ m.count }}</span>
        <small>{{ m.timed ? '平均 ' + formatDuration(m.mean) + '（' + m.timed + ' 次计时）' : '未记单题用时' }}</small>
      </div>
      <template v-if="chartDays.length >= 2">
        <h3>最近 {{ chartDays.length }} 个练习日</h3>
        <div class="meter-row" v-for="day in chartDays" :key="day.date">
          <strong>{{ day.date.slice(5) }}</strong>
          <div class="meter" aria-hidden="true"><i :style="{ width: day.summary.rate + '%' }"></i></div>
          <span>{{ day.summary.rate }}% · 答对 {{ day.summary.correct }}/{{ day.summary.count }}</span>
          <small>{{ day.summary.timed ? '平均 ' + formatDuration(day.summary.mean) : '未记单题用时' }}</small>
        </div>
        <p>各天的题目和题量会变化，百分比仅反映当日作答。</p>
      </template>
      <template v-if="breakdown.repeated.length">
        <h3>反复出错的原题</h3>
        <div v-for="row in breakdown.repeated" :key="row.id" class="repeat-entry">
          <b>错 {{ row.count }} 次</b>
          <a v-if="questionUrl(row.item)" :href="questionUrl(row.item)">{{ questionTitle(row.item) }}</a>
          <span v-else>{{ questionTitle(row.item) }}</span>
        </div>
      </template>
      <h3>我标注的错因</h3>
      <p v-if="!breakdown.reasons.length">展开下方的详细作答，在答错的题目旁选择错因。标注仅存本机。</p>
      <div v-for="[reason, n] in breakdown.reasons" :key="reason">{{ reason }} · {{ n }} 次</div>
    </details>
    <p v-if="reasonWarning" role="alert">未能读写本机错因标注。</p>

    <p v-if="initializing || (busy && !records.length)" class="empty-records" role="status">正在读取做题记录…</p>
    <section v-else-if="status === 'error' && !visibleRecords.length" class="empty-records">
      <strong>暂时无法确认全部记录</strong>
      <p>请检查网络和登录状态后重试；不要清除浏览器数据。</p>
    </section>
    <section v-else-if="!visibleRecords.length" class="empty-records">
      <strong>{{ records.length ? '没有符合筛选条件的记录' : '这里还没有已保存的作答' }}</strong>
      <p>{{ records.length ? '换一个类别或关键词试试。' : '完成一轮行测、题库作答或申论复测后，记录会自动出现在这里。' }}</p>
    </section>

    <section v-for="group in dayGroups" :key="group.date" class="day-group">
      <div class="day-heading"><h2>{{ prettyDay(group.date) }}</h2><span>{{ group.items.length }} 次作答</span></div>
      <div v-if="group.summary.count" class="daily-results">
        <span>正确率 {{ group.summary.rate }}%（{{ group.summary.correct }}/{{ group.summary.count }}）</span>
        <span v-if="group.summary.timed">平均每题 {{ formatDuration(group.summary.mean) }}（{{ group.summary.timed }} 次计时）</span>
      </div>
      <article v-for="record in group.items" :key="record.id" class="attempt-row">
        <time class="attempt-time">{{ formatTime(record.finishedAt) }}</time>
        <span class="timeline-mark" aria-hidden="true"></span>
        <div class="attempt-content">
          <div class="attempt-summary">
            <strong>{{ recordLabel(record) }}</strong>
            <span v-if="record.score !== null && record.total !== null">{{ record.score }} 分 · {{ record.total }} 题</span>
            <span v-else-if="record.kind === 'xingce_single' || record.kind === 'library_answer'">1 题</span>
            <span v-else-if="record.kind === 'essay_retest'">{{ record.payload?.attempt?.characterCount ?? record.payload?.attempt?.answer?.length ?? 0 }} 字</span>
            <span>{{ formatDuration(record.durationSeconds) }}</span>
          </div>
          <details class="attempt-details" @toggle="showDetails">
            <summary>查看本次详细作答</summary>
            <p v-if="record.startedAt" class="attempt-range">开始 {{ formatTime(record.startedAt) }} · 交卷 {{ formatTime(record.finishedAt) }}</p>
            <p v-else class="attempt-range">开始时间未保存在历史记录中 · 交卷 {{ formatTime(record.finishedAt) }}</p>
            <div v-if="record.kind === 'essay_retest'" class="essay-answer">
              <strong>{{ record.payload?.essayTitle || record.payload?.attempt?.title || '申论作答' }}</strong>
              <pre>{{ record.payload?.attempt?.answer || '' }}</pre>
            </div>
            <ol v-else-if="questionAnswers(record).length" class="answer-list">
              <li v-for="(item, index) in questionAnswers(record)" :key="item.id || index">
                <div class="answer-title"><b>{{ String(index + 1).padStart(2, '0') }}</b><span>{{ questionTitle(item) }}</span><small v-if="item.question?.module || item.module">{{ item.question?.module || item.module }}</small></div>
                <p v-if="questionPrompt(item)" class="question-prompt">{{ questionPrompt(item) }}</p>
                <p v-if="questionMaterial(item)" class="question-options">材料：{{ questionMaterial(item) }}</p>
                <p v-if="typeof item.answer !== 'string' || item.answer.length <= 180">你的答案：{{ answerLabel(item.answer) }}<template v-if="item.correct"> · 参考答案：{{ item.correct }}</template><template v-if="item.answer && item.isCorrect !== undefined && item.isCorrect !== null"> · {{ item.isCorrect ? '答对' : '答错' }}</template><template v-if="item.answer && item.isGuess"> · 猜题</template><template v-else-if="item.answer && item.isUncertain"> · 不确定</template><template v-if="item.answer && item.isSlow"> · 耗时较长</template></p>
                <pre v-else class="long-answer">{{ item.answer }}</pre>
                <p v-if="item.question?.options?.length" class="question-options">选项：<span v-for="option in item.question.options" :key="option.label">{{ option.label }} {{ plainText(option.text || option.html) }}； </span></p>
                <small v-if="item.durationSeconds !== null && item.durationSeconds !== undefined">本题用时 {{ formatDuration(item.durationSeconds) }}</small>
                <label v-if="item.answer && item.isCorrect === false && item.isScored !== false && !item.isEssay" class="reason">
                  错因（仅本机）
                  <select :value="reasons[reasonKey(record, item)] || ''" @change="tag(record, item, $event.target.value)">
                    <option value="">未标注</option><option v-for="name in reasonOptions" :key="name">{{ name }}</option>
                  </select>
                </label>
                <a v-if="questionUrl(item)" class="original-link" :href="questionUrl(item)" target="_blank" rel="noopener">打开原题</a>
              </li>
            </ol>
            <p v-else class="attempt-range">这条是旧版本机记录，当时只保存了最近一次选择或提交时间。</p>
          </details>
        </div>
      </article>
    </section>
  </main>
</template>

<style scoped>
.study-records { --record-ink: var(--vp-c-text-1); --record-blue: var(--vp-c-brand-1); --record-soft: var(--vp-c-bg-soft); --record-line: var(--vp-c-divider); --record-warn: #ad5a12; width: min(1060px, 100%); margin: 0 auto; padding: var(--space-8) var(--space-4) 64px; color: var(--vp-c-text-1); }
.records-heading { display: flex; justify-content: space-between; align-items: end; gap: var(--space-6); padding: var(--space-1) 0 var(--space-6); border-bottom: 1px solid var(--record-line); }
.back-link { color: var(--record-blue); font-size: var(--text-xs); font-weight: 700; text-decoration: none; }
.records-heading h1 { margin: var(--space-3) 0 var(--space-2); border: 0; padding: 0; color: var(--record-ink); font-size: var(--text-xl); line-height: 1.2; }
.records-heading p { max-width: 720px; margin: 0; color: var(--vp-c-text-2); font-size: var(--text-sm); line-height: 1.7; }
.record-count { display: grid; min-width: 100px; justify-items: end; padding-bottom: var(--space-1); }
.record-count strong { color: var(--record-blue); font-size: var(--text-xl); font-variant-numeric: tabular-nums; }
.record-count span { color: var(--vp-c-text-2); font-size: var(--text-xs); }
.sync-panel { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; gap: var(--space-3) var(--space-6); margin: var(--space-4) 0 var(--space-6); padding: var(--space-4) var(--space-4); border: 1px solid color-mix(in srgb, var(--record-blue) 22%, var(--record-line)); border-left: 1px solid var(--record-blue); border-radius: var(--radius-md); background: var(--record-soft); }
.sync-copy { min-width: 0; }
.sync-copy__heading { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-2) var(--space-3); }
.sync-copy strong { color: var(--record-ink); font-size: var(--text-sm); }
.sync-state { padding: var(--space-1) var(--space-2); border-radius: var(--radius-sm); color: #5b6474; background: #e9ebf1; font-size: var(--text-xs); font-weight: 750; }
.sync-state[data-state="synced"] { color: #126b4f; background: #e1f3eb; }
.sync-state[data-state="syncing"], .sync-state[data-state="offline"], .sync-state[data-state="error"] { color: #95500b; background: #fff0d8; }
.sync-copy p { max-width: 700px; margin: var(--space-1) 0 0; color: var(--vp-c-text-2); font-size: var(--text-xs); line-height: 1.65; }
.login-form, .account-actions { display: flex; flex-wrap: wrap; gap: var(--space-2); align-items: center; }
.login-form input { width: 210px; min-height: 39px; padding: 0 var(--space-3); border: 1px solid var(--record-line); border-radius: var(--radius-sm); color: var(--vp-c-text-1); background: var(--vp-c-bg); font: inherit; font-size: var(--text-xs); }
.login-form button, .account-actions button { min-height: var(--target-size); padding: 0 var(--space-3); border: 1px solid var(--record-blue); border-radius: var(--radius-sm); color: #fff; background: var(--action-fill); font: inherit; font-size: var(--text-xs); font-weight: 750; cursor: pointer; }
.login-form button:disabled, .account-actions button:disabled { opacity: .55; cursor: wait; }
.login-form .quiet-button, .account-actions .quiet-button { border-color: var(--record-line); color: var(--record-ink); background: var(--vp-c-bg); }
.sync-message { grid-column: 1 / -1; margin: 0; color: var(--record-warn); font-size: var(--text-xs); line-height: 1.5; }
.records-tools { display: flex; align-items: center; justify-content: space-between; gap: var(--space-3); margin-bottom: var(--space-2); }
.record-filters { display: flex; flex-wrap: wrap; gap: var(--space-2); }
.record-filters button { min-height: var(--target-size); padding: 0 var(--space-3); border: 1px solid var(--record-line); border-radius: var(--radius-sm); color: var(--vp-c-text-2); background: var(--vp-c-bg); font: inherit; font-size: var(--text-xs); cursor: pointer; }
.record-filters button.active { border-color: var(--record-blue); color: var(--record-blue); background: color-mix(in srgb, var(--record-blue) 7%, var(--vp-c-bg)); font-weight: 750; }
.search-records { width: min(300px, 100%); }
.search-records input { width: 100%; min-height: var(--target-size); padding: 0 var(--space-3); border: 1px solid var(--record-line); border-radius: var(--radius-sm); color: var(--vp-c-text-1); background: var(--vp-c-bg); font: inherit; font-size: var(--text-xs); }
.day-group { margin-top: var(--space-6); }
.day-heading { display: flex; align-items: baseline; gap: var(--space-3); margin-bottom: var(--space-1); }
.day-heading h2 { margin: 0; border: 0; padding: 0; color: var(--record-ink); font-size: var(--text-md); font-weight: 750; }
.day-heading > span { color: var(--vp-c-text-2); font-size: var(--text-xs); }
.attempt-row { display: grid; grid-template-columns: 76px 14px minmax(0, 1fr); gap: 0 var(--space-3); }
.attempt-time { padding-top: var(--space-4); color: var(--vp-c-text-2); font-size: var(--text-xs); font-variant-numeric: tabular-nums; text-align: right; }
.timeline-mark { position: relative; display: block; width: 14px; min-height: 100%; }
.timeline-mark::before { position: absolute; top: 20px; left: 4px; width: 7px; height: 7px; border: 1px solid var(--record-blue); border-radius: 50%; background: var(--vp-c-bg); content: ''; }
.timeline-mark::after { position: absolute; top: 32px; bottom: 0; left: 7px; width: 1px; background: var(--record-line); content: ''; }
.attempt-row:last-child .timeline-mark::after { display: none; }
.attempt-content { min-width: 0; margin-bottom: var(--space-2); padding: var(--space-3) var(--space-4) var(--space-3); border: 1px solid var(--record-line); border-radius: var(--radius-md); background: var(--vp-c-bg); }
.attempt-summary { display: flex; flex-wrap: wrap; align-items: baseline; gap: var(--space-1) var(--space-4); }
.attempt-summary strong { color: var(--record-ink); font-size: var(--text-sm); }
.attempt-summary span { color: var(--vp-c-text-2); font-size: var(--text-xs); }
.attempt-details { margin-top: var(--space-2); }
.attempt-details summary { width: fit-content; color: var(--record-blue); font-size: var(--text-xs); font-weight: 700; cursor: pointer; }
.attempt-range { margin: var(--space-2) 0; color: var(--vp-c-text-2); font-size: var(--text-xs); line-height: 1.55; }
.answer-list { display: grid; gap: var(--space-2); margin: var(--space-3) 0 var(--space-1); padding: 0; list-style: none; }
.answer-list li { padding: var(--space-2) var(--space-3); border-left: 1px solid var(--record-line); background: var(--record-soft); }
.answer-title { display: flex; flex-wrap: wrap; gap: var(--space-2); align-items: baseline; }
.answer-title b { color: var(--record-blue); font-size: var(--text-xs); font-variant-numeric: tabular-nums; }
.answer-title span { color: var(--record-ink); font-size: var(--text-xs); font-weight: 700; }
.answer-title small, .answer-list li > small { color: var(--vp-c-text-2); font-size: var(--text-xs); }
.answer-list li p { margin: var(--space-1) 0 var(--space-1); color: var(--vp-c-text-2); font-size: var(--text-xs); line-height: 1.55; }
.answer-list li .question-prompt { color: var(--record-ink); }
.answer-list li .question-options { color: var(--vp-c-text-2); font-size: var(--text-xs); }
.answer-list li .long-answer { overflow-wrap: anywhere; white-space: pre-wrap; margin: var(--space-2) 0; padding: var(--space-3); border-radius: var(--radius-sm); color: var(--vp-c-text-1); background: var(--vp-c-bg); font: inherit; font-size: var(--text-xs); line-height: 1.7; }
.original-link { display: inline-block; margin-left: var(--space-2); color: var(--record-blue); font-size: var(--text-xs); font-weight: 700; text-decoration: none; }
.essay-answer { margin-top: var(--space-3); }
.essay-answer strong { color: var(--record-ink); font-size: var(--text-xs); }
.essay-answer pre { overflow-wrap: anywhere; white-space: pre-wrap; margin: var(--space-2) 0 0; padding: var(--space-3); border-radius: var(--radius-sm); color: var(--vp-c-text-1); background: var(--record-soft); font: inherit; font-size: var(--text-xs); line-height: 1.75; }
.empty-records { margin-top: var(--space-6); padding: var(--space-6); border: 1px dashed var(--record-line); border-radius: var(--radius-md); color: var(--vp-c-text-2); text-align: center; }
.empty-records strong { color: var(--record-ink); font-size: var(--text-sm); }
.empty-records p { margin: var(--space-2) 0 0; font-size: var(--text-xs); line-height: 1.6; }
.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0, 0, 0, 0); white-space: nowrap; clip-path: inset(50%); }
.study-records button:focus-visible, .study-records a:focus-visible, .study-records input:focus-visible, .attempt-details summary:focus-visible { outline: 3px solid color-mix(in srgb, var(--record-blue) 55%, transparent); outline-offset: 2px; }
@media (max-width: 700px) {
  .records-heading { align-items: flex-start; }
  .record-count { min-width: 70px; }
  .sync-panel { grid-template-columns: 1fr; }
  .login-form input { flex: 1 1 170px; width: auto; }
  .records-tools { align-items: stretch; flex-direction: column; }
  .search-records { width: 100%; }
  .attempt-row { grid-template-columns: 51px 14px minmax(0, 1fr); gap: 0 var(--space-2); }
  .attempt-time { padding-top: var(--space-4); font-size: var(--text-xs); }
  .attempt-content { padding: var(--space-3) var(--space-3) var(--space-2); }
}
@media (prefers-reduced-motion: reduce) {
  .study-records *, .study-records *::before, .study-records *::after { scroll-behavior: auto !important; transition-duration: .01ms !important; }
}

.practice-summary { display: grid; grid-template-columns: repeat(3,minmax(0,1fr)); gap: var(--space-3); margin-top: var(--space-4); }
.practice-summary > div { display: grid; gap: var(--space-1); padding: var(--space-4); background: var(--vp-c-bg-soft); border-radius: var(--radius-md); font-size: var(--text-sm); }
.practice-summary strong { font-size: var(--text-lg); color: var(--vp-c-brand-1); }
.practice-summary small, .practice-summary p, .daily-results { font-size: var(--text-xs); color: var(--vp-c-text-2); }
.practice-summary p { grid-column: 1/-1; margin: 0; }
.daily-results { display: flex; flex-wrap: wrap; gap: var(--space-1) var(--space-4); }
@media (max-width: 620px) {
  .practice-summary { grid-template-columns: 1fr; gap: var(--space-2); }
  .practice-summary > div { grid-template-columns: 1fr auto; align-items: center; padding: var(--space-2) var(--space-3); }
  .practice-summary small { grid-column: 1/-1; }
}
.insights { padding: 0 16px; margin: 16px 0; border-radius: 12px; border: 1px solid var(--vp-c-divider); font-size: var(--text-sm); }
.insights[open] { padding-bottom: 16px; }
.insights summary { cursor: pointer; min-height: 44px; padding: 12px 0; color: var(--vp-c-brand-1); font-weight: 600; }
.insights h3 { font-size: var(--text-md); margin: 16px 0 8px; }
.insights p,.meter-row small { color: var(--vp-c-text-2); font-size: var(--text-xs); }
.meter-row { display: grid; grid-template-columns: 8em minmax(52px,1fr) 11em 14em; gap: 8px; padding: 8px 0; align-items: center; }
.meter { height: 8px; border-radius: 8px; background: var(--vp-c-bg-soft); overflow: hidden; }
.meter i { display: block; height: 100%; background: var(--vp-c-brand-1); }
.repeat-entry,.reason { display: flex; gap: 12px; align-items: center; min-height: 44px; flex-wrap: wrap; }
.repeat-entry a { color: var(--vp-c-brand-1); padding: 12px 0; }
.reason { margin: 8px 0; font-size: var(--text-sm); }
.reason select { min-height: 44px; border: 1px solid var(--vp-c-divider); border-radius: 8px; padding: 0 12px; appearance: auto; color: inherit; background: var(--vp-c-bg); }
@media(max-width: 780px) { .meter-row { grid-template-columns: auto 1fr; gap: 4px 8px; } .meter-row small { grid-column: 1/-1; } .meter-row span { grid-column: 1/-1; } }
</style>
