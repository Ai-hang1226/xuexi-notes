<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { withBase } from 'vitepress'
import { subjects } from '../../study-nav.mjs'
import { data as catalog } from './highlights.data.js'
import StudyIcon from './StudyIcon.vue'

import { getDraft, practiceView } from '../../../retest/practice-rules.mjs'
import { countCleanCorrectStreak } from '../../../retest/review-priority-logic.mjs'

const category = ref('全部')
const draft = ref(null)
const index = new Map(catalog.items.map(i => [i.id, i]))
const featured = catalog.picks.map(id => index.get(id))
const recommendations = ref([])
const improved = ref([])
const reviews = computed(() => [...recommendations.value, ...featured.filter(i =>
  ![...recommendations.value, ...improved.value].some(x => x.id === i.id))])

function refresh() {
  try {
    draft.value = getDraft()
    const raw = JSON.parse(localStorage.getItem('xuexi-notes:retest-prototype:v1') || '{}')
    const { history } = practiceView(raw.questionHistory, raw.mistakeCounts, raw.attempts)
    const queue = []
    const better = []
    for (const [id, attempts] of Object.entries(history)) {
      const item = index.get(id)
      const last = attempts.at(-1)
      if (!item || !last?.answer || !last.finishedAt) continue
      const streak = countCleanCorrectStreak(attempts, item.reset)
      const days = (Date.now() - Date.parse(last.finishedAt)) / 86400000
      if (!Number.isFinite(days)) continue
      const types = []
      if (last.isCorrect === false) types.push('错题')
      if (last.isGuess) types.push('猜题')
      else if (last.isUncertain) types.push('不确定')
      if (last.isSlow) types.push('耗时较长')
      const repeated = attempts.filter(a => a.isCorrect === false).length >= 2
      const row = { ...item, types, seconds: last.durationScope === 'round' ? null : last.durationSeconds,
        date: new Date(Date.parse(last.finishedAt) + 8 * 3600000).toISOString().slice(0,10), days }
      if (streak >= 2) better.push({ ...row, reason: '连对 ' + streak + ' 次' })
      else queue.push({ ...row, rank: types.includes('错题') ? (repeated ? 0 : 1) : types.length ? 2 : days >= 2 ? 3 : 4,
        reason: types.includes('错题') && repeated ? '多次答错' : types.length ? '最近作答' : days >= 2 ? '隔天再练' : '已答对一次' })
    }
    recommendations.value = queue.sort((a,b) => a.rank - b.rank || (a.rank >= 3 ? b.days - a.days : a.days - b.days))
    improved.value = better.sort((a,b) => a.days - b.days)
  } catch { /* 本机存储不可用时保留精选入口 */ }
}
const stateKey = 'study-home-position-v1'
function remember() {
  try { sessionStorage.setItem(stateKey, JSON.stringify({ type: category.value, subject: subject.value, start: start.value, y: window.scrollY })) } catch {}
}
function retrySize(n) {
  window.location.assign(withBase('/retest/?start=1&size=' + n))
}
function retry(id) {
  remember()
  window.location.assign(withBase('/retest/?question=' + encodeURIComponent(id)))
}
onMounted(() => {
  refresh()
  window.addEventListener('pagehide', remember)
  window.addEventListener('pageshow', refresh)
  try {
    const saved = JSON.parse(sessionStorage.getItem(stateKey) || 'null')
    if (!saved) return
    if (filters.value.includes(saved.type)) category.value = saved.type
    if (saved.subject === '申论') subject.value = saved.subject
    start.value = saved.start < filtered.value.length ? saved.start : 0
    if (!location.hash) nextTick(() => requestAnimationFrame(() => window.scrollTo({top: saved.y, behavior: 'instant'})))
  } catch {}
})
onBeforeUnmount(() => {
  window.removeEventListener('pagehide', remember)
  window.removeEventListener('pageshow', refresh)
})
const colors = { 错题: 'red', 猜题: 'amber', 不确定: 'purple', 耗时较长: 'blue' }
const filters = computed(() => ['全部', ...Object.keys(colors), ...(improved.value.length ? ['已连对'] : [])])
const badges = {
  资料分析: ['bar', 'blue'], 图形推理: ['cube', 'purple'], 言语理解: ['book', 'teal'],
  数量关系: ['count', 'amber'], 逻辑判断: ['logic', 'indigo'],
}
const start = ref(0)
const size = 5
const filtered = computed(() => category.value === '已连对' ? improved.value : reviews.value.filter(item => category.value === '全部' || item.types.includes(category.value)))
const rows = computed(() => filtered.value.slice(start.value, start.value + size))
function select(type) {
  category.value = type
  start.value = 0
}
function next() {
  start.value = start.value + size >= filtered.value.length ? 0 : start.value + size
}
function duration(seconds) {
  if (!Number.isFinite(seconds)) return '未记录'
  return [Math.floor(seconds / 60), seconds % 60].map(n => String(n).padStart(2, '0')).join(':')
}

const subject = ref('行测')
const icons = {
  政治理论: 'hall', 言语理解: 'book', 数量关系: 'count', 判断推理: 'tile', 资料分析: 'bar', 常识判断: 'bulb',
  归纳概括: 'list', 综合分析: 'logic', 问题对策: 'bulb', 公文写作: 'doc', 文章写作: 'pen', 公文图解: 'grid',
}
const topics = { 行测: subjects.行测, 申论: [...subjects.申论, ['公文图解', '/shenlun/gongwen-geshi-tu']] }
const tools = {
  行测: [['速算工具箱', '/tools/', 'bolt'], ['反复遇到的问题', '/cuotiben/repeated-issues', 'compare']],
  申论: [['特点与成效辨析', '/shenlun/features-vs-effects', 'compare'], ['评分与进步', '/shenlun/scores', 'trend']],
}
</script>

<template>
  <div class="knowledge-home" @click.capture="remember">
    <header class="hero">
      <img class="land" :src="withBase('/jiangnan.svg')" width="880" height="280" alt="" fetchpriority="high">
      <div class="intro">
        <div class="overline"><i></i>江苏省考备考</div>
        <h1>行测与申论真题复习</h1>
        <p><span>行测只练复盘过的原题，交卷后自动判分。</span><span>申论对照原材料重写。</span></p>
        <div class="actions">
          <a class="primary" :href="withBase(draft ? '/retest/?resume=1' : '/retest/?start=1')"><StudyIcon name="play" :size="18" />{{ draft ? '继续第 ' + (draft.index + 1) + ' 题' : '开始行测复测' }}</a>
          <a class="secondary" :href="withBase('/retest/essay')"><StudyIcon name="pen" :size="18" />重写申论</a>
        </div>
        <div v-if="!draft" class="sizes">短练<button v-for="n in [5,10]" :key="n" @click="retrySize(n)">{{ n }} 题</button></div>
        <div v-else class="sizes">共 {{ draft.ids.length }} 题 · 本机草稿</div>
      </div>
    </header>
    <div class="layout">
      <section class="panel reviews">
        <div class="section-head">
          <h2>我的复盘</h2>
          <a class="more" :href="withBase('/cuotiben/')">打开错题本<StudyIcon name="right" :size="16" /></a>
        </div>
        <div class="filters" role="group" aria-label="筛选精选复盘题">
          <button v-for="type in filters" :key="type" :aria-pressed="category === type" @click="select(type)">{{ type }}</button>
        </div>
        <div aria-live="polite">
          <div v-for="item in rows" :key="item.id" class="row">
            <span class="thumb" :class="(badges[item.module] || ['book','teal'])[1]"><StudyIcon :name="(badges[item.module] || ['book','teal'])[0]" :size="22" /></span>
            <span class="label">
              <strong>{{ item.title }}</strong>
              <span class="meta">{{ item.module }}<span>·</span>{{ item.date.replaceAll('-', '.') }}<span v-if="item.reason">{{ item.reason }}</span></span>
            </span>
            <span class="tags">
              <span v-for="tag in item.types" :key="tag" class="tag" :class="colors[tag]">{{ tag }}</span>
            </span>
            <span class="time" :aria-label="'实际用时 ' + duration(item.seconds)"><StudyIcon name="clock" :size="16" />{{ duration(item.seconds) }}</span>
            <span class="review-actions">
              <button type="button" :aria-label="'先重做 ' + item.title" @click="retry(item.id)">先重做</button>
              <a :href="withBase(item.url)" :aria-label="'看复盘 ' + item.title">看复盘</a>
            </span>
          </div>
          <p v-if="!rows.length">这组记录里暂时没有符合条件的题，可打开错题本查看全部记录。</p>
        </div>
        <div class="bottom">
          <span v-if="rows.length">{{ recommendations.length || improved.length ? '当前' : '精选' }} {{ start + 1 }}–{{ start + rows.length }} 题，共 {{ filtered.length }} 题</span>
          <button v-if="filtered.length > size" class="next" @click="next"><StudyIcon name="repeat" :size="16" />换一组</button>
        </div>
      </section>
      <section class="panel ref">
        <div class="section-head">
          <h2 id="library-title">知识速查</h2>
          <a class="more" :href="withBase(subject === '行测' ? '/xingce/图解速查' : '/shenlun/')">
            {{ subject === '行测' ? '查看图解' : '申论目录' }}<StudyIcon name="right" :size="16" />
          </a>
        </div>
        <div class="switch" role="group" aria-label="选择科目">
          <button v-for="name in Object.keys(topics)" :key="name" :aria-pressed="subject === name" @click="subject = name">{{ name }}</button>
        </div>
        <nav class="subjects" :aria-label="subject + '知识目录'">
          <a v-for="[name, url] in topics[subject]" :key="url" class="topic" :href="withBase(url)">
            <StudyIcon :name="icons[name]" :size="22" />{{ name }}
          </a>
        </nav>
        <nav class="tools" :aria-label="subject + '复习工具'">
          <a v-for="[name, url, icon] in tools[subject]" :key="url" class="tool" :href="withBase(url)">
            <StudyIcon :name="icon" />{{ name }}<StudyIcon class="chev" name="right" :size="16" />
          </a>
        </nav>
      </section>
    </div>
    <section class="instructions">
      <h2>怎样用好一次复盘</h2>
      <p>这里整理了公务员考试中做过的真题、第一次作答和复盘笔记。适合正在准备江苏省考、想把做过的题再独立做一遍的同学。时间充裕时，可以开始一组行测复测，每组最多二十题。只有几分钟时，打开复盘题库，选一道以前拿不准的题，先写出自己的判断依据。</p>
      <p>有本机记录时，优先展示多次答错、最近答错、没把握和耗时长的题，其余位置用精选题补充。连续两次答对且没标记疑问或超时的题，移到“已连对”里。此处记录的是同一道原题的表现，能否独立运用还需另行验证。标签会保留同一道题的多种情况。比如两个车间的分工问题，既是猜题，也花了较长时间。回看时先问自己，能不能说清题目中哪些条件必须用到，再试一次能否更快地列出关系。</p>
      <p>遇到资料分析题，先在知识速查里找到对应的公式，核对时间、统计对象和分母。申论可以选一道小题，读完材料后独立重写，写完再对照首答和评分，看看有没有把案例中的具体做法提炼成题目要求的特点。</p>
    </section>
  </div>
</template>

<style scoped>
.knowledge-home {
  --paper: var(--vp-c-bg); --text: var(--vp-c-text-1); --sub: var(--vp-c-text-2); --green: var(--vp-c-brand-1);
  --line: var(--desk-line); --field: var(--vp-c-bg-soft); --tint: var(--vp-c-brand-soft);
  --hair: #e7edeb; --hero: #e1f1eb; --mist: #faf6e7; --cta: var(--action-fill); --shadow: 0 2px 4px #213d3103;
  width:min(1160px,calc(100% - 80px)); margin: auto; padding-top: 28px; text-align: left;
  font-size: var(--text-md); line-height: 1.5; color: var(--text);
}
.dark .knowledge-home { --hair: #304344; --hero: #173d37; --mist: #2d4946; --shadow: none }
.knowledge-home :is(h1,h2,p) { margin: 0; padding: 0; border: 0; line-height: 1.5; }
.knowledge-home a { text-decoration: none; color: inherit; font-weight: 400; }
.knowledge-home button { display: inline-flex; justify-content: center; align-items: center; min-height: var(--target-size); }
.knowledge-home :deep(svg) { flex: none; display: block; }
.filters button { isolation: isolate; }
.filters button::before { content:""; position: absolute; border-radius: var(--radius-sm); inset: 4px 0; z-index:-1; }
.actions,.actions a,.section-head,.more,.filters,.row,.thumb,.meta,.tags,.time,.bottom,.next,.tool,.topic,.overline { display: flex; align-items: center; }
.hero { position: relative; overflow: hidden; isolation: isolate; background:linear-gradient(105deg,var(--hero) 5%,var(--hero) 35%,var(--mist) 100%); border-radius: var(--radius-md); border: 1px solid var(--line); }
.land { object-fit:contain; object-position:right bottom; position: absolute; right: 0; bottom: 0; width: auto; height: 100%; max-width: 82%; z-index:-1; pointer-events: none; }
.dark .land { filter:brightness(.76) saturate(.85); opacity:.72; }
.intro { padding: 32px 40px 36px; }
.overline { font-size: var(--text-sm); letter-spacing: 2px; color: var(--green); gap: 12px; font-weight: 600; }
.overline i { height: 2px; width: 24px; background:currentColor; }
.hero .intro h1 { font-size: var(--text-xl); line-height: 1.45; letter-spacing: 1.5px; color: var(--text); margin: 8px 0; font-weight: 700; }
.knowledge-home .intro p { font-size: var(--text-md); line-height: 1.7; color: var(--text); }
.actions { gap: 16px; margin-top: 24px; }
.actions a { border-radius: var(--radius-sm); font-weight: 600; padding: 0 24px; gap: 8px; min-height: 48px; justify-content: center; }
.actions .primary { background: var(--cta); color: var(--on-action); }
.primary :deep(svg) { fill:currentColor; stroke-width: 1.4; }
.primary:hover { background: var(--action-hover); }
.actions .secondary { border: 1px solid color-mix(in srgb,var(--green) 43%,var(--paper)); background: var(--paper); color: var(--green); }
.secondary:hover { border-color: var(--green); }
.layout { display: grid; grid-template-columns:minmax(0,1.63fr) minmax(0,1fr); gap: 24px; margin-top: 24px; }
.panel { background: var(--paper); border: 1px solid var(--line); box-shadow: var(--shadow); border-radius: var(--radius-md); padding: 16px 24px 12px; min-width: 0; display: flex; flex-direction: column; }
.section-head,.bottom { justify-content: space-between; }
.section-head { margin-bottom: 8px; }
.section-head h2,.instructions h2 { font-size: var(--text-lg); letter-spacing:.6px; color: var(--text); }
.section-head .more,.next { color: var(--green); font-size: var(--text-sm); gap: 4px; min-height: 44px; }
.more:hover,.next:hover { text-decoration: underline; text-underline-offset: 4px; }
.filters { gap: 8px; flex-wrap: wrap; margin-bottom: 4px; }
.filters button { font-size: var(--text-sm); color: var(--sub); position: relative; padding: 0 16px; }
.filters button[aria-pressed=true] { color: var(--green); font-weight: 600; }
.filters button[aria-pressed=true]:before { background: var(--tint); }
.filters button[aria-pressed=false]:hover:before { background: var(--field); }
.row { gap: 16px; min-height: 72px; padding: 12px 0; border-bottom: 1px solid var(--hair); }
.row:hover,.tool:hover { background: var(--field); box-shadow: 8px 0 var(--field),-8px 0 var(--field); }
.row:hover strong,.topic:hover,.tool:hover { color: var(--green); }
.thumb { height: 40px; width: 40px; border-radius: var(--radius-sm); justify-content: center; flex: none; }
.thumb,.tag { color: var(--tone); background: var(--wash); }
.blue { --tone: #285bb6; --wash: #eaf2ff; }
.purple { --tone: #7551c1; --wash: #f1edfc; }
.teal { --tone: #07765e; --wash: #e3f5ef; }
.amber { --tone: #934e07; --wash: #fff2df; }
.indigo { --tone: #5063c8; --wash: #edf0ff; }
.red { --tone: #a63327; --wash: #fff0ec; }
.dark .thumb, .dark .tag { background:color-mix(in srgb,var(--tone) 22%, var(--paper)); color:color-mix(in srgb,var(--tone) 36%, white); }
.label { min-width: 0; }
.label strong { display: block; font-weight: 600; line-height: 1.5; }
.meta { gap: 8px; font-size: var(--text-xs); line-height: 20px; margin-top: 4px; color: var(--sub); font-variant-numeric: tabular-nums; }
.tags { margin-left: auto; gap: 4px; flex-wrap: wrap; justify-content: flex-end; }
.tag { display: inline-block; border-radius: var(--radius-sm); padding: 2px 8px; font-size: var(--text-xs); white-space: nowrap; line-height: 20px; }
.time { color: var(--sub); gap: 4px; white-space: nowrap; flex: none; font-size: var(--text-sm); font-family:system-ui,sans-serif; font-variant-numeric: tabular-nums; min-width: 60px; }
.chev { color: var(--sub); opacity:.8; }
.bottom { margin-top: auto; padding-top: 4px; color: var(--sub); font-size: var(--text-xs); font-variant-numeric: tabular-nums; }
.next { gap: 8px; }
.switch { position: relative; display: grid; grid-template-columns: 1fr 1fr; gap: 4px; padding: 4px; background: var(--field); border-radius: var(--radius-sm); }
.switch button { color: var(--sub); border-radius: var(--radius-sm); font-size: var(--text-md); }
.switch button[aria-pressed=true] { font-weight: 600; background: var(--paper); box-shadow: 0 1px 4px #20362e1a; color: var(--green); }
.subjects { display: grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap: 12px; flex: 1; margin: 20px 0 24px; }
.topic { min-height: 64px; gap: 12px; padding: 12px 16px; border: 1px solid var(--line); border-radius: var(--radius-sm); font-weight: 500; }
.topic :deep(svg),.tool :deep(svg:first-child) { color: var(--green); }
.topic:hover { border-color: var(--green); background: var(--tint); }
.tools { border-top: 1px solid var(--hair); padding: 8px 0 0; }
.tool { min-height: 52px; gap: 12px; font-size: var(--text-md); }
.tool .chev { margin-left: auto; }
.instructions { margin: 32px auto 0; padding: 24px 0; max-width: 840px; border-top: 1px solid var(--line); }
.knowledge-home .instructions p { margin: 12px 0; line-height: 1.9; color: var(--sub); }
@media(max-width: 1140px) {
  .knowledge-home { width:calc(100% - 48px); }
  .layout { gap: 16px; grid-template-columns:minmax(0,1.55fr) minmax(0,1fr); }
  .panel { padding-inline: 20px; }
  .row { gap: 12px; }
  .topic { padding-inline: 12px; gap: 8px; }
  .intro p { max-width: 420px; }
  .land { max-width: 78%; }
}
@media(max-width: 1010px) {
  .knowledge-home { width:calc(100% - 32px); }
  .filters { gap: 4px; }
  .filters button { padding-inline: 12px; }
  .panel { padding-inline: 16px; }
  .row { gap: 8px; }
  .topic { font-size: var(--text-sm); }
  .tags { max-width: 132px; }
  .intro { padding-left: 32px; }
  .intro p { max-width: 390px; }
}
@media(max-width: 880px) {
  .layout { grid-template-columns: 1fr; margin-top: 16px; }
  .land { max-width: 83%; }
  .intro { padding: 24px; min-height: 240px; }
  .knowledge-home .intro p { max-width: 50%; font-size: var(--text-sm); }
  .row { gap: 16px; }
  .tags { max-width: none; }
  .topic { font-size: var(--text-md); padding-left: 20px; gap: 12px; }
  .actions a { padding: 0 16px; }
  .knowledge-home { max-width: 760px; }
  .knowledge-home { padding-top: 16px; }
  .subjects { margin: 16px 0; }
  .panel { padding: 12px 20px 8px; }
  .filters { gap: 8px; }
  .filters button { padding-inline: 16px; }
}
@media(max-width: 660px) {
  .land { height: auto; width: 112%; max-width: none; }
  .intro { padding: 24px 20px 34%; }
  .knowledge-home .intro p { max-width: 33em; }
  .overline { font-size: var(--text-xs); }
  .actions { gap: 12px; margin-top: 16px; }
  .panel { padding: 12px 16px 4px; }
  .section-head { margin-bottom: 4px; }
  .row { display: grid; grid-template-columns: 36px 1fr auto; gap: 4px 12px; padding: 12px 0; }
  .thumb { width: 36px; height: 36px; grid-row: 1/3; }
  .thumb :deep(svg) { width: 20px; }
  .label { grid-column: 2/-1; }
  .tags { margin: 0; justify-content: flex-start; grid-column: 2; grid-row: 2; }
  .time { grid-column: 3; grid-row: 2; font-size: var(--text-xs); }
  .meta { margin-top: 0; }
  .row .chev { display: none; }
  .filters { justify-content: space-between; gap: 0; }
  .filters button { padding: 0 8px; min-width: 44px; font-size: var(--text-sm); }
  .topic { padding-left: 12px; min-height: 56px; gap: 8px; }
  .switch { margin-top: 4px; }
  .tag { line-height: 18px; }
}
@media(max-width: 420px) {
  .hero .intro h1 { letter-spacing: 0; }
  .intro { padding: 20px 16px 34%; }
  .actions a { padding: 0 12px; font-size: var(--text-sm); }
  .filters button { padding-inline: 4px; }
  .topic { gap: 8px; font-size: var(--text-sm); }
  .subjects { gap: 8px; }
  .meta,.tag { font-size: var(--text-xs); }
}
@media(max-width: 364px) {
  .knowledge-home { width:calc(100% - 24px); }
  .panel { padding-inline: 12px; }
  .hero .intro h1 { font-size: var(--text-lg); }
  .actions { gap: 8px; }
  .actions a { gap: 4px; padding: 0 8px; }
  .row { column-gap: 8px; }
  .filters button { padding: 0 4px; font-size: var(--text-xs); }
  .tags { gap: 4px; }
  .tag { padding: 2px 4px; }
  .label strong { font-size: var(--text-sm); }
  .topic { padding: 8px; }
  .topic :deep(svg) { width: 18px; }
  .time { min-width: 0; }
  .thumb { align-self: start; margin-top: 4px; }
}
.intro p { text-wrap: balance; }
@media(min-width: 661px) and (max-width: 1140px) {
  .land { mask-image:linear-gradient(to right,transparent 0%,transparent 22%,black 46%); }
}
@media(min-width: 661px) and (max-width: 800px) {
  .land { max-width: 75%; mask-image:linear-gradient(to right,transparent 0%,transparent 29%,black 47%); }
}
@media(max-width: 465px) {
  .actions { display: grid; grid-template-columns: 1.22fr 1fr; }
  .actions a { padding-inline: 4px; }
  .intro p span { display: block; }
  .intro p { text-wrap: pretty; }
}
@media(hover:none) {
  .filters button[aria-pressed=false]:hover:before { background: none; }
}
.review-actions,.sizes { display: flex; align-items: center; gap: 12px; font-size: var(--text-sm); color: var(--sub); }
.sizes { margin-bottom: -12px; }
.sizes button,.review-actions button { font-size: var(--text-sm); color: var(--green); font-weight: 600; min-width: 44px; }
.review-actions { flex: none; gap: 8px; }
.review-actions a { font-size: var(--text-sm); min-width: 44px; min-height: 44px; display: inline-flex; align-items: center; justify-content: center; }
.review-actions a:hover,.review-actions button:hover,.sizes button:hover { text-decoration: underline; }
.meta { flex-wrap: wrap; gap: 4px; }
@media (max-width: 760px) {
  .review-actions { grid-column: 2/-1; grid-row: 3; }
  .sizes { justify-content: center; }
}
</style>
