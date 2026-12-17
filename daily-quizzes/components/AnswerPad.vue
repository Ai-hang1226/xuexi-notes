<script setup>
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { essayLength } from '../../retest/practice-rules.mjs'

const props = defineProps({ date: { type: String, required: true } })
const key = 'xuexi-notes:paper-draft:v1:' + props.date
const open = ref(false)
const ready = ref(false)
const saved = ref(false)
const message = ref('')
const manual = ref(null)
const trigger = ref(null)
const closer = ref(null)
const timings = ['行测用时', '申论用时', '总用时']
const draft = ref({
  rows: Array.from({ length: 8 }, () => ({ choice: '', flag: '', time: '' })),
  essay: '', times: ['', '', ''],
})
const count = computed(() => draft.value.rows.filter(r => r.choice).length)
onMounted(() => {
  try {
    const data = JSON.parse(localStorage.getItem(key) || 'null')
    if (data?.rows?.length === 8 && data.times?.length === 3) draft.value = data
    saved.value = !!data
  } catch { message.value = '无法读取草稿，请及时复制作答。' }
  ready.value = true
})
watch(draft, () => {
  if (!ready.value) return
  message.value = ''
  try {
    localStorage.setItem(key, JSON.stringify(draft.value))
    saved.value = true
  } catch {
    saved.value = false
    message.value = '本机存储不可用，请先复制再离开。'
  }
}, { deep: true, flush: 'sync' })

const output = computed(() => {
  const { rows, essay, times } = draft.value
  const flags = flag => rows.flatMap((r, i) => r.flag === flag ? [i + 1] : []).join('、')
  return [
    props.date + ' 测验', '行测',
    rows.map((r, i) => (i + 1) + '. ' + (r.choice || '未答') + (r.time ? '（' + r.time + '）' : '')).join('  '),
    '猜选题号：' + flags('猜题'), '不确定题号：' + flags('不确定'),
    '', '申论第 9 题', essay, '',
    ...timings.map((name, i) => name + '：' + times[i]),
  ].join('\n')
})
async function toggle() {
  // 宽屏分栏会改变正文行数，尽量保持正在阅读的段落不动。
  const anchor = [...document.querySelectorAll('.vp-doc :is(p,li,h2,h3,table)')]
    .find(n => n.getBoundingClientRect().bottom > 100)
  const top = anchor?.getBoundingClientRect().top
  open.value = !open.value
  await nextTick()
  if (anchor) window.scrollBy({ top: anchor.getBoundingClientRect().top - top, behavior: 'instant' })
  const target = open.value ? closer.value : trigger.value
  target?.focus({ preventScroll: true })
}
async function copy() {
  try {
    await navigator.clipboard.writeText(output.value)
    message.value = '已复制，可粘贴回聊天。'
  } catch {
    message.value = '请手动复制下方文本。'
    await nextTick()
    manual.value?.select()
  }
}
</script>

<template>
  <Teleport to="body">
    <button v-if="!open" ref="trigger" class="pad-button" type="button" aria-controls="paper-pad" @click="toggle">答题卡 · {{ count }}/8</button>
    <section v-else id="paper-pad" role="region" aria-label="每日测验答题卡" @keydown.esc="toggle">
      <header><strong>{{ date }} 答题卡</strong><button ref="closer" @click="toggle">收起</button></header>
      <div class="pad-scroll">
        <p>{{ saved ? '草稿已存本机' : '仅在本机暂存' }} · 不自动提交。用时可留空。</p>
        <div v-for="(row, i) in draft.rows" :key="i" class="pad-row" role="group" :aria-label="'第' + (i+1) + '题'">
          <b>{{ i+1 }}</b>
          <button v-for="x in 'ABCD'" :key="x" :aria-pressed="row.choice === x" @click="row.choice = row.choice === x ? '' : x">{{ x }}</button>
          <select v-model="row.flag" :aria-label="'第' + (i+1) + '题标记'">
            <option value="">标记</option><option>猜题</option><option>不确定</option>
          </select>
        </div>
        <details>
          <summary>填写单题用时（选填）</summary>
          <label v-for="(row, i) in draft.rows" :key="i">第 {{ i+1 }} 题<input v-model="row.time" placeholder="分:秒"></label>
        </details>
        <label for="paper-essay"><strong>申论第 9 题</strong><span>{{ essayLength(draft.essay) }} 字</span></label>
        <textarea id="paper-essay" v-model="draft.essay" rows="7" placeholder="在这里写原答"></textarea>
        <label v-for="(name,i) in timings" :key="name">{{ name }}<input v-model="draft.times[i]" placeholder="分:秒"></label>
        <textarea v-if="message.includes('手动')" ref="manual" aria-label="待复制的作答" readonly rows="5" :value="output"></textarea>
      </div>
      <footer><span role="status">{{ message || '复制后发回聊天' }}</span><button class="copy" @click="copy">复制作答</button></footer>
    </section>
  </Teleport>
</template>

<style scoped>
.pad-button, #paper-pad { position: fixed; z-index: 24; right: 12px; bottom: calc(80px + env(safe-area-inset-bottom)); font-size: var(--text-sm); box-shadow: var(--vp-shadow-3); }
.pad-button, #paper-pad .copy { padding: 0 16px; border-radius: 12px; background: var(--vp-button-brand-bg); color: var(--vp-button-brand-text); font-weight: 600; min-height: 44px; }
#paper-pad { bottom: calc(8px + env(safe-area-inset-bottom)); width: min(376px, 100% - 24px); max-height: calc(100dvh - 92px); background: var(--vp-c-bg); color: var(--vp-c-text-1); border: 1px solid var(--vp-c-divider); border-radius: 12px; display: flex; flex-direction: column; }
#paper-pad header, #paper-pad footer, #paper-pad label, .pad-row { display: flex; align-items: center; justify-content: space-between; gap: 4px; }
#paper-pad header, #paper-pad footer { padding: 8px 12px; }
#paper-pad header { border-bottom: 1px solid var(--vp-c-divider); }
#paper-pad footer { border-top: 1px solid var(--vp-c-divider); }
#paper-pad button, #paper-pad select, #paper-pad label, #paper-pad summary, #paper-pad input { min-height: 44px; }
#paper-pad button { white-space: nowrap; min-width: 44px; color: var(--vp-c-brand-1); border-radius: 8px; }
#paper-pad button[aria-pressed=true] { background: var(--vp-c-brand-soft); font-weight: 700; outline: 1px solid var(--vp-c-brand-1); }
.pad-scroll { padding: 8px 12px; overflow: auto; overscroll-behavior: contain; }
.pad-scroll p, #paper-pad span { color: var(--vp-c-text-2); font-size: var(--text-xs); }
.pad-row { border-bottom: 1px solid var(--vp-c-divider); }
#paper-pad select { width: 76px; appearance: auto; color: inherit; background: var(--vp-c-bg); font-size: var(--text-xs); }
#paper-pad summary { cursor: pointer; line-height: 44px; }
#paper-pad textarea, #paper-pad input { font: inherit; font-size: var(--text-md); line-height: 1.65; width: 100%; border-radius: 8px; border: 1px solid var(--vp-c-divider); padding: 8px; background: var(--vp-c-bg-soft); color: inherit; }
#paper-pad input { width: 60%; margin: 4px 0; }
@media(max-width: 380px) { .pad-scroll { padding: 8px; } .pad-row { gap: 0; } }
@media(max-width: 1151px) { #paper-pad { max-height: 52dvh; } }
</style>
<style>
@media (min-width: 1152px) {
  body:has(#paper-pad) .VPContent { width: calc(100% - 400px) !important; margin-right: 400px !important; padding-right: 0 !important; }
}
@media (max-width: 1151px) {
  body:has(#paper-pad) .VPContent { padding-bottom: 60dvh; }
}
</style>
