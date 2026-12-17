<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { withBase } from 'vitepress'
// 同考点真题的入口已移除，但这份数据仍用于恢复云端历史快照里已作答的题目，
// 直接删掉会让以前做过的题丢失题面。
import topicPractice from './topic-practice.json'
import OriginalFigure from '../.vitepress/theme/components/OriginalFigure.vue'
import RecordBackup from './components/RecordBackup.vue'
import { getAnswerEvidence, originalRepository } from './question-evidence.js'
import { practiceView, slowQuestion, roundScore, draftKey, getDraft } from './practice-rules.mjs'
import { createQuestionClock } from './question-clock.js'
import { countCleanCorrectStreak } from './review-priority-logic.mjs'
import { saveStudyAttempt, syncCurrentDeviceInBackground } from './sync/study-records.js'

const questionCount = 20
const size = ref(questionCount)
const subject = ref('')
const repeatOnly = ref(false)
const draft = ref(null)
const session = ref('')
let lastSave = 0
const subjects = computed(() => [...new Set(availableRealQuestions.value.map(q => categories.get(q.reviewUrl) || q.module))].filter(Boolean).sort())
const storageKey = 'xuexi-notes:retest-prototype:v1'
const historicalReviewById = new Map()
const questions = ref([])
const localQuestionCount = ref(0)
const questionDataLoaded = ref(false)
const questionDataError = ref(false)
const localRecordsRead = ref(false)
const localRecordsError = ref(false)
const initialSyncPending = ref(true)
const recordDataReady = computed(() => localRecordsRead.value && !localRecordsError.value && questionDataLoaded.value && !initialSyncPending.value)
const unscoredReviewCount = ref(0)
const pendingOriginalQuestions = computed(() => questions.value.filter((question) =>
  isEligibleRealQuestion(question) && (transferPendingUrls.has(question.reviewUrl)
    || historicalReviewById.get(question.id)?.reviewUrls?.some((url) => transferPendingUrls.has(url)))))
const transferPendingUrls = new Set()
const mode = ref('intro')
const questionArchive = ref({})
const selectedQuestions = ref([])
const answers = ref({})
const uncertainAnswers = ref({})
const currentIndex = ref(0)
const startedAt = ref(0)
const submittedAt = ref(0)
const now = ref(Date.now())
const currentRunScope = ref('mixed')
const attempts = ref([])
const rawMistakes = ref({})
const rawHistory = ref({})
const view = computed(() => practiceView(rawHistory.value, rawMistakes.value, attempts.value))
const mistakeCounts = computed(() => view.value.mistakes)
const questionHistory = computed(() => view.value.history)
const categories = new Map()
const mistakeFilter = ref('')
const flaggedFilter = ref('')
const mistakeResult = ref(null)
const confirmSubmit = ref(false)
const storageWarning = ref(false)
const loadingQuiz = ref(false)
const poolNotice = ref('')
let timer = null
let recordSyncTimer = null
let initialSyncTimer = null
let localQuestionPromise = null

async function loadLocalQuestionData() {
  if (!localQuestionPromise) {
    questionDataError.value = false
    localQuestionPromise = Promise.all([
      import('./questions.json'),
      import('../cuotiben/review-catalog.json'),
      import('./review-priority.json'),
    ]).then(([bankModule, catalogModule, priorityModule]) => {
      const bank = bankModule.default
      for (const item of catalogModule.default) categories.set(item.url, item.module)
      questions.value = bank.questions
      localQuestionCount.value = bank.imported
      for (const item of priorityModule.default.questions) historicalReviewById.set(item.id, item)
      unscoredReviewCount.value = priorityModule.default.unavailableReviews.length
      for (const item of catalogModule.default) {
        if (/独立运用待验证/.test(item.note || '') && item.url) transferPendingUrls.add(item.url)
      }
      questionDataLoaded.value = true
      return questions.value
    }).catch((error) => {
      localQuestionPromise = null
      questionDataError.value = true
      throw error
    })
  }
  return localQuestionPromise
}

function browserIsActive() {
  return typeof document !== 'undefined'
    && document.visibilityState === 'visible'
    && document.hasFocus()
}

const questionClock = createQuestionClock(browserIsActive)

function plainQuestionText(value = '') {
  // 用惰性模板提取文字，避免浏览器额外请求原始相对路径的图片。
  const element = document.createElement('template')
  element.innerHTML = String(value)
  return (element.content.textContent || '').replace(/\s+/g, ' ').trim()
}

function reviewableArchivedQuestion(question) {
  const escapeHtml = (value = '') => String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;')
  return {
    ...question,
    stemHtml: question.stemHtml || `<p>${escapeHtml(question.stem || question.title || '')}</p>`,
    materialHtml: question.materialHtml || (question.material ? `<p>${escapeHtml(question.material)}</p>` : ''),
    options: (question.options || []).map((option) => ({
      ...option,
      html: option.html || `<p>${escapeHtml(option.text || '')}</p>`,
    })),
  }
}

function snapshotQuestion(item) {
  return {
    id: item.id,
    number: item.number,
    module: item.module,
    type: item.type,
    title: item.title || '',
    source: item.source || '',
    sourceSystem: item.sourceSystem || '',
    sourceUrl: item.sourceUrl || '',
    origin: item.origin || '',
    sourcePaper: item.sourcePaper || '',
    sourceQid: item.sourceQid || '',
    reviewUrl: item.reviewUrl || '',
    relatedReviewUrls: item.relatedReviewUrls || [],
    year: item.year || '',
    stem: plainQuestionText(item.stemHtml || item.stem || item.title || ''),
    materialTitle: item.materialTitle || '',
    material: plainQuestionText(item.materialHtml || ''),
    options: (item.options || []).map((option) => ({ label: option.label, text: plainQuestionText(option.html || option.text || '') })),
    correct: item.correct,
    gradingNote: item.gradingNote || '',
  }
}

const currentQuestion = computed(() => selectedQuestions.value[currentIndex.value])
const activeQuestionCount = computed(() => mode.value === 'mistake-answer'
  ? 1
  : (selectedQuestions.value.length || questionCount))
const answeredCount = computed(() => Object.keys(answers.value).filter((id) => answers.value[id]).length)
const unansweredCount = computed(() => Math.max(0, activeQuestionCount.value - answeredCount.value))
const elapsedSeconds = computed(() => Math.floor(selectedQuestions.value.reduce(
  (total, q) => total + questionClock.elapsedMs(q.id, now.value), 0) / 1000))
const progress = computed(() => Math.round((answeredCount.value / activeQuestionCount.value) * 100))
const availableQuestions = computed(() => {
  // 云端历史快照只保存纯文字；已作答的固定题源优先恢复完整题图与材料。
  const restoredTopicQuestions = topicPractice.entries
    .map((entry) => ({ ...entry.question, relatedReviewUrls: [entry.reviewUrl] }))
    .filter((question) => questionHistory.value[question.id]?.length && !questions.value.some((item) => item.id === question.id))
  const fullQuestions = [...questions.value, ...restoredTopicQuestions]
  const ids = new Set(fullQuestions.map((question) => question.id))
  return [...fullQuestions, ...Object.values(questionArchive.value).filter((question) => !ids.has(question.id))]
})
// History can restore retired questions for display, never for practice.
const availableRealQuestions = computed(() => questions.value.filter(isEligibleRealQuestion))
const practiceById = computed(() => new Map(availableRealQuestions.value.map((q) => [q.id, q])))
const reviewPriorityCount = computed(() => availableRealQuestions.value.filter(isReviewPriority).length)
const mistakeRecords = computed(() => availableQuestions.value
  .filter((question) => mistakeCounts.value[question.id] || questionHistory.value[question.id]?.some((item) => !item.isCorrect))
  .map((question) => {
    const history = questionHistory.value[question.id] || []
    const wrongCount = Math.max(mistakeCounts.value[question.id] || 0, history.filter((item) => !item.isCorrect).length)
    return { question, history, wrongCount, lastAttempt: history.at(-1) || null }
  })
  .sort((a, b) => Number(b.lastAttempt?.isCorrect === false) - Number(a.lastAttempt?.isCorrect === false)
    || b.wrongCount - a.wrongCount
    || (b.lastAttempt?.finishedAt || '').localeCompare(a.lastAttempt?.finishedAt || '')))
const mistakeDateGroups = computed(() => {
  const query = mistakeFilter.value.trim().toLocaleLowerCase()
  const questionById = new Map(availableQuestions.value.map((question) => [question.id, question]))
  const grouped = new Map()
  const getGroup = (date) => {
    if (!grouped.has(date)) grouped.set(date, { date, byQuestion: new Map(), attemptCount: 0 })
    return grouped.get(date)
  }
  const matchesSearch = (question) => {
    if (!query) return true
    return [question.module, question.type, question.title, question.source, question.number, question.id,
      question.stem, question.stemHtml ? plainQuestionText(question.stemHtml) : '']
      .filter(Boolean).join(' ').toLocaleLowerCase().includes(query)
  }

  const ids = new Set([...Object.keys(questionHistory.value), ...Object.keys(mistakeCounts.value)])
  for (const id of ids) {
    const history = questionHistory.value[id] || []
    const archived = history.find((item) => item.question)?.question
    const question = questionById.get(id) || (archived ? reviewableArchivedQuestion(archived) : { id })
    if (!matchesSearch(question)) continue
    const wrongAttempts = history.filter((item) => item.isCorrect === false)
    for (const attempt of wrongAttempts) {
      const date = attempt.finishedAt ? shanghaiDayKey(attempt.finishedAt) : 'unknown'
      const group = getGroup(date)
      const entry = group.byQuestion.get(id) || { question, attempts: [], legacyCount: 0 }
      entry.attempts.push(attempt)
      group.byQuestion.set(id, entry)
      group.attemptCount++
    }

    const untrackedWrongCount = Math.max(0, (Number(mistakeCounts.value[id]) || 0) - wrongAttempts.length)
    if (untrackedWrongCount) {
      const group = getGroup('unknown')
      const entry = group.byQuestion.get(id) || { question, attempts: [], legacyCount: 0 }
      entry.legacyCount += untrackedWrongCount
      group.byQuestion.set(id, entry)
      group.attemptCount += untrackedWrongCount
    }
  }

  return [...grouped.values()].map((group) => ({
    date: group.date,
    attemptCount: group.attemptCount,
    questions: [...group.byQuestion.values()]
      .map((entry) => ({
        ...entry,
        attempts: entry.attempts.sort((a, b) => (b.finishedAt || '').localeCompare(a.finishedAt || '')),
      }))
      .sort((a, b) => (b.attempts[0]?.finishedAt || '').localeCompare(a.attempts[0]?.finishedAt || '')),
  })).sort((a, b) => a.date === 'unknown' ? 1 : b.date === 'unknown' ? -1 : b.date.localeCompare(a.date))
})
const flaggedReviewRecords = computed(() => availableQuestions.value
  .map((question) => {
    const history = questionHistory.value[question.id] || []
    const markedAttempts = history.filter((item) => item.isUncertain || item.isSlow)
    return markedAttempts.length ? { question, history, markedAttempts, lastAttempt: history.at(-1) || null } : null
  })
  .filter(Boolean)
  .sort((a, b) => (b.lastAttempt?.finishedAt || '').localeCompare(a.lastAttempt?.finishedAt || '')))
const visibleFlaggedRecords = computed(() => {
  const query = flaggedFilter.value.trim().toLocaleLowerCase()
  if (!query) return flaggedReviewRecords.value
  return flaggedReviewRecords.value.filter(({ question }) => [question.module, question.type, question.source, question.title, question.number]
    .filter(Boolean).join(' ').toLocaleLowerCase().includes(query))
})
const pendingMistakeCount = computed(() => mistakeRecords.value.filter((record) => record.lastAttempt?.isCorrect === false).length)
const results = computed(() => selectedQuestions.value.map((question) => {
  const durationMs = questionClock.elapsedMs(question.id, now.value)
  return {
    ...question,
    answer: answers.value[question.id] || '',
    isCorrect: answers.value[question.id] ? answers.value[question.id] === question.correct : null,
    isGuess: uncertainAnswers.value[question.id] === 'guess',
    isUncertain: Boolean(uncertainAnswers.value[question.id]),
    durationSeconds: Math.floor(durationMs / 1000),
    isSlow: isSlowQuestion(question, durationMs),
    answerEvidence: getAnswerEvidence(question),
  }
}))
const correctCount = computed(() => results.value.filter((item) => item.isCorrect).length)
const evidenceNeedsAttentionCount = computed(() => results.value.filter((item) => item.answerEvidence.key !== 'fenbi').length)
const reviewFlagCount = computed(() => results.value.filter(item => item.answer && (!item.isCorrect || item.isUncertain || item.isSlow)).length)
const moduleStats = computed(() => {
  const grouped = new Map()
  for (const item of results.value) {
    const row = grouped.get(item.module) || { name: item.module, total: 0, correct: 0 }
    row.total += 1
    if (item.isCorrect) row.correct += 1
    grouped.set(item.module, row)
  }
  return [...grouped.values()].sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'))
})

function shuffle(items) {
  const copy = [...items]
  for (let index = copy.length - 1; index > 0; index--) {
    const swap = Math.floor(Math.random() * (index + 1))
    ;[copy[index], copy[swap]] = [copy[swap], copy[index]]
  }
  return copy
}

function isEligibleRealQuestion(question) {
  const options = Array.isArray(question?.options) ? question.options : []
  const labels = new Set(options.map((option) => String(option?.label || '').trim().toUpperCase()))
  const source = [question?.source, question?.title, question?.sourcePaper].filter(Boolean).join(' ')
  const hasDatedExamSource = /(?:19|20)\d{2}\s*年[\s\S]{0,120}(?:公务员|省考|国考|事业单位|联考|考试)/.test(source)
  const hasCompleteQuestion = Boolean(String(question?.stemHtml || question?.stem || '').trim())
    && ['A', 'B', 'C', 'D'].every((label) => labels.has(label))
    && /^[A-D]$/i.test(String(question?.correct || '').trim())
    && (!question?.materialTitle || Boolean(String(question?.materialHtml || question?.material || '').trim()))

  return hasCompleteQuestion && (isSkillQuestion(question) || hasDatedExamSource)
}

function isSkillQuestion(question) {
  return question.sourceSystem === originalRepository
    || question.sourceUrl?.includes(`/${originalRepository}/`)
}

function isSlowQuestion(question, durationMs) {
  return slowQuestion(question, durationMs, categories.get(question.reviewUrl))
}

function cleanCorrectStreak(question) {
  const history = questionHistory.value[question.id] || []
  const reenteredDate = historicalReviewById.get(question.id)?.reenteredReviewDate || ''
  return countCleanCorrectStreak(history, reenteredDate)
}

function isReviewPriority(question) {
  if (cleanCorrectStreak(question) >= 2) return false
  const historicalReview = historicalReviewById.get(question.id)
  return Boolean(historicalReview)
    || Boolean(mistakeCounts.value[question.id])
    || questionHistory.value[question.id]?.some((item) => !item.isCorrect || item.isUncertain || item.isSlow)
}

function reviewPriorityRank(question) {
  const history = questionHistory.value[question.id] || []
  const latest = history.at(-1)
  if (latest && !latest.isCorrect) return 0
  if (latest?.isUncertain) return 1
  if (latest?.isSlow) return 2

  const types = historicalReviewById.get(question.id)?.types || []
  const rank = types.includes('错题') || mistakeCounts.value[question.id]
    ? 0
    : types.includes('不确定')
      ? 1
      : types.includes('猜题')
        ? 2
        : 3
  return rank + (cleanCorrectStreak(question) > 0 ? 4 : 0)
}

function questionSeconds(questionId) {
  return Math.floor(questionClock.elapsedMs(questionId, now.value) / 1000)
}

// 早期记录按每题 5 分记分；题数现在可变，统一按比例折算成百分制。
function attemptScore(attempt) {
  return roundScore(attempt)
}

async function drawQuestions(scope = 'mixed') {
  const pool = (scope === 'pending-originals' ? pendingOriginalQuestions.value : availableRealQuestions.value)
    .filter(q => !subject.value || (categories.get(q.reviewUrl) || q.module) === subject.value)
    .filter(q => !repeatOnly.value || mistakeCounts.value[q.id] >= 2)
  if (!pool.length) throw new Error('没有符合筛选条件的已复盘原题，请调整范围。')
  // 先按复习优先级分层。同一层先取上组没有的题，层内顺序随机。
  const previous = new Set(draft.value?.ids || selectedQuestions.value.map(q => q.id))
  const rank = q => isReviewPriority(q) ? reviewPriorityRank(q) : 10
  const group = shuffle(pool).sort((a, b) => rank(a) - rank(b)
    || Number(previous.has(a.id)) - Number(previous.has(b.id))).slice(0, size.value)
  poolNotice.value = (group.length < size.value ? '符合条件的原题只有 ' + group.length + ' 道，已全部选入。' : '')
    + (scope === 'pending-originals' ? '复做原题不会改变独立运用待验证状态。' : '')
  return shuffle(group)
}

function saveDraft(replaceSession) {
  if (mode.value !== 'answer') return
  lastSave = Date.now()
  draft.value = {
    session: session.value, ids: selectedQuestions.value.map(q => q.id),
    index: currentIndex.value, answers: { ...answers.value }, flags: { ...uncertainAnswers.value },
    clock: questionClock.times(), start: startedAt.value, scope: currentRunScope.value,
    size: size.value, subject: subject.value, repeat: repeatOnly.value,
  }
  try {
    const current = getDraft()
    if (current && current.session !== session.value && current.session !== replaceSession) { storageWarning.value = true; return }
    localStorage.setItem(draftKey, JSON.stringify(draft.value))
  } catch { storageWarning.value = true }
}

function pauseQuiz() {
  questionClock.pause()
  saveDraft()
  mode.value = 'intro'
  scrollToTop()
}

async function resumeQuiz() {
  if (!draft.value || loadingQuiz.value) return
  loadingQuiz.value = true
  try {
    await loadLocalQuestionData()
    const saved = draft.value
    const group = saved.ids.map(id => practiceById.value.get(id))
    if (group.some(q => !q)) throw new Error()
    selectedQuestions.value = group
    session.value = saved.session
    currentIndex.value = saved.index
    answers.value = { ...saved.answers }
    uncertainAnswers.value = { ...saved.flags }
    currentRunScope.value = saved.scope
    size.value = saved.size
    subject.value = saved.subject
    repeatOnly.value = saved.repeat
    startedAt.value = saved.start
    submittedAt.value = 0
    now.value = Date.now()
    confirmSubmit.value = false
    poolNotice.value = ''
    questionClock.restore(saved.clock)
    mode.value = 'answer'
    questionClock.select(group[saved.index].id)
    scrollToTop()
  } catch { poolNotice.value = '暂时无法完整恢复原题，草稿仍保留。请稍后重试。' }
  finally { loadingQuiz.value = false }
}

async function startQuiz(scope = 'mixed') {
  if (loadingQuiz.value || localRecordsError.value) return
  loadingQuiz.value = true
  poolNotice.value = ''
  try {
    await loadLocalQuestionData()
    const group = await drawQuestions(scope)
    if (draft.value && !window.confirm('换一组会替换这份未交卷的本机草稿，确认换题？')) return
    const saved = getDraft()
    if (saved && saved.session !== draft.value?.session) throw new Error('另一页面有未交卷的草稿，请刷新后继续。')
    session.value = String(Date.now())
    selectedQuestions.value = group
    currentRunScope.value = scope
    answers.value = {}
    uncertainAnswers.value = {}
    currentIndex.value = 0
    startedAt.value = Date.now()
    submittedAt.value = 0
    confirmSubmit.value = false
    questionClock.reset()
    mode.value = 'answer'
    questionClock.select(selectedQuestions.value[0]?.id)
    saveDraft(saved?.session)
    scrollToTop()
  } catch (error) {
    poolNotice.value = `${error.message} 本轮未开始。`
  } finally {
    loadingQuiz.value = false
  }
}

function startMistakeReview(record, scope = 'mixed') {
  const question = practiceById.value.get(record.id)
  if (!question) return
  selectedQuestions.value = [question]
  answers.value = {}
  uncertainAnswers.value = {}
  currentIndex.value = 0
  startedAt.value = Date.now()
  submittedAt.value = 0
  mistakeResult.value = null
  confirmSubmit.value = false
  currentRunScope.value = scope
  questionClock.reset()
  mode.value = 'mistake-answer'
  questionClock.select(question.id)
  scrollToTop()
}

function selectAnswer(label) {
  if (!currentQuestion.value) return
  answers.value[currentQuestion.value.id] = label
  saveDraft()
}

function toggleUncertain(flag) {
  const id = currentQuestion.value?.id
  if (!id) return
  uncertainAnswers.value = { ...uncertainAnswers.value, [id]: uncertainAnswers.value[id] === flag ? '' : flag }
  saveDraft()
}

function goTo(index) {
  if (index < 0 || index >= selectedQuestions.value.length) return
  if (index === currentIndex.value) return
  now.value = Date.now()
  questionClock.pause()
  currentIndex.value = index
  questionClock.select(selectedQuestions.value[index]?.id)
  saveDraft()
  confirmSubmit.value = false
  scrollToTop()
}

function requestSubmit() {
  confirmSubmit.value = true
}

function submitQuiz() {
  if (localRecordsError.value) return
  if (!answeredCount.value || mode.value !== 'answer') return
  questionClock.pause()
  now.value = Date.now()
  submittedAt.value = Date.now()
  const nextMistakes = { ...rawMistakes.value }
  const attempt = {
    id: `${submittedAt.value}-${Math.random().toString(36).slice(2, 8)}`,
    startedAt: new Date(startedAt.value).toISOString(),
    finishedAt: new Date(submittedAt.value).toISOString(),
    durationSeconds: elapsedSeconds.value,
    correct: correctCount.value,
    total: results.value.length,
    answers: results.value.map((item) => ({
      id: item.id,
      answer: item.answer,
      correct: item.correct,
      isCorrect: item.isCorrect,
      isGuess: item.isGuess,
      isUncertain: item.isUncertain,
      durationSeconds: item.durationSeconds,
      isSlow: item.isSlow,
      question: snapshotQuestion(item),
    })),
  }

  for (const item of results.value) {
    if (!item.answer) continue
    if (!item.isCorrect) nextMistakes[item.id] = (nextMistakes[item.id] || 0) + 1
    recordQuestionAttempt(item, attempt.id, '错题复测', item.durationSeconds)
  }
  const nextArchive = { ...questionArchive.value }
  for (const item of results.value) {
    if (isSkillQuestion(item)) nextArchive[item.id] = item
  }
  attempts.value = [attempt, ...attempts.value]
  rawMistakes.value = nextMistakes
  questionArchive.value = nextArchive
  persistLocalRecords()
  saveStudyAttempt({
    id: `xingce-round:${attempt.id}`,
    kind: 'xingce_round',
    startedAt: attempt.startedAt,
    finishedAt: attempt.finishedAt,
    durationSeconds: attempt.durationSeconds,
    score: roundScore(attempt),
    total: attempt.total,
    payload: { attempt },
  })
  confirmSubmit.value = false
  mode.value = 'result'
  if (!storageWarning.value) {
    try {
      if (getDraft()?.session === session.value) localStorage.removeItem(draftKey)
      draft.value = null
    } catch { storageWarning.value = true }
  }
  scrollToTop()
}

function submitMistakeReview() {
  const question = currentQuestion.value
  if (localRecordsError.value || !question || !answers.value[question.id]) return
  questionClock.pause()
  now.value = Date.now()
  submittedAt.value = Date.now()
  const answer = answers.value[question.id]
  const durationMs = questionClock.elapsedMs(question.id, now.value)
  const durationSeconds = Math.floor(durationMs / 1000)
  const result = {
    ...question,
    answer,
    isCorrect: answer === question.correct,
    isGuess: uncertainAnswers.value[question.id] === 'guess',
    isUncertain: Boolean(uncertainAnswers.value[question.id]),
    durationSeconds,
    isSlow: isSlowQuestion(question, durationMs),
    answerEvidence: getAnswerEvidence(question),
    startedAt: questionClock.startedAt(question.id) ? new Date(questionClock.startedAt(question.id)).toISOString() : '',
    finishedAt: new Date(submittedAt.value).toISOString(),
  }
  const id = `${submittedAt.value}-${Math.random().toString(36).slice(2, 8)}`
  recordQuestionAttempt(result, id, '单题复测', result.durationSeconds)
  if (!result.isCorrect) rawMistakes.value = { ...rawMistakes.value, [question.id]: (rawMistakes.value[question.id] || 0) + 1 }
  if (isSkillQuestion(question)) questionArchive.value = { ...questionArchive.value, [question.id]: question }
  mistakeResult.value = result
  persistLocalRecords()
  saveStudyAttempt({
    id: `xingce-single:${id}`,
    kind: 'xingce_single',
    startedAt: result.startedAt,
    finishedAt: result.finishedAt,
    durationSeconds: result.durationSeconds,
    total: 1,
    payload: {
      questionId: result.id,
      question: snapshotQuestion(result),
      answer: questionHistory.value[result.id]?.at(-1),
      practiceScope: 'retest',
    },
  })
  mode.value = 'mistake-result'
  scrollToTop()
}

function recordQuestionAttempt(item, sessionId, kind, durationSeconds) {
  const record = {
    sessionId,
    startedAt: item.startedAt || (questionClock.startedAt(item.id) ? new Date(questionClock.startedAt(item.id)).toISOString() : ''),
    finishedAt: new Date(submittedAt.value).toISOString(),
    kind,
    answer: item.answer || '',
    correct: item.correct,
    isCorrect: Boolean(item.isCorrect),
    durationSeconds,
    durationScope: 'question',
    isGuess: Boolean(item.isGuess),
    isUncertain: Boolean(item.isUncertain),
    isSlow: Boolean(item.isSlow),
    question: snapshotQuestion(item),
  }
  rawHistory.value = {
    ...rawHistory.value,
    [item.id]: [...(rawHistory.value[item.id] || []), record],
  }
}

function persistLocalRecords() {
  try {
    localStorage.setItem(storageKey, JSON.stringify({
      schemaVersion: 3,
      attempts: attempts.value,
      mistakeCounts: rawMistakes.value,
      questionHistory: rawHistory.value,
      questionArchive: questionArchive.value,
    }))
  } catch {
    storageWarning.value = true
  }
}

function readLocalRecords() {
  try {
    localRecordsError.value = false
    const saved = JSON.parse(localStorage.getItem(storageKey) || '{}')
    if (Array.isArray(saved.attempts)) attempts.value = saved.attempts
    if (saved.mistakeCounts && typeof saved.mistakeCounts === 'object') rawMistakes.value = saved.mistakeCounts
    if (saved.questionHistory && typeof saved.questionHistory === 'object') {
      rawHistory.value = saved.questionHistory
    } else {
      // Upgrade the earlier prototype's retained session rows without discarding them.
      const migrated = {}
      for (const attempt of [...attempts.value].reverse()) {
        for (const answer of attempt.answers || []) {
          if (!answer.id) continue
          migrated[answer.id] ||= []
          migrated[answer.id].push({
            sessionId: attempt.id || attempt.finishedAt,
            finishedAt: attempt.finishedAt,
            kind: '20题复测',
            answer: answer.answer || '',
            correct: answer.correct || '',
            isCorrect: Boolean(answer.isCorrect),
            durationSeconds: answer.durationSeconds ?? null,
            durationScope: Number.isFinite(answer.durationSeconds) ? 'question' : 'round',
            isUncertain: Boolean(answer.isUncertain),
            isSlow: Boolean(answer.isSlow),
          })
        }
      }
      rawHistory.value = migrated

    }
    if (saved.questionArchive && typeof saved.questionArchive === 'object') questionArchive.value = saved.questionArchive
  } catch {
    storageWarning.value = true
    localRecordsError.value = true
  }
}

function scrollToTop() {
  if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'smooth' })
}

function baseInHtmlUrl(url) {
  if (/^(?:[a-z]+:|\/\/|#)/i.test(url)) return url
  if (!url.startsWith('/')) return url
  const sitePath = url.replace(/^\/xuexi-notes(?=\/)/, '')
  return withBase(sitePath)
}

function pageHref(url) {
  if (!url || /^(?:[a-z]+:|\/\/|#)/i.test(url)) return url || '#'
  const hashIndex = url.indexOf('#')
  const pathname = hashIndex < 0 ? url : url.slice(0, hashIndex)
  const hash = hashIndex < 0 ? '' : url.slice(hashIndex)
  const sitePath = pathname.replace(/^\/xuexi-notes(?=\/)/, '')
  const htmlPath = sitePath.endsWith('/') || /\.[a-z0-9]+$/i.test(sitePath) ? sitePath : sitePath + '.html'
  return withBase(htmlPath) + hash
}

function formatHtml(html = '') {
  return html.replace(/\b(src|href|srcset)=(['"])(.*?)\2/gi, (_, attribute, quote, url) => {
    const cleanUrl = url.split(',')[0].trim().split(/\s+/)[0]
    return `${attribute}=${quote}${baseInHtmlUrl(cleanUrl)}${quote}`
  })
}

function isTopicFigure(question) {
  return question?.sourceQid === '11367773' || question?.id === 'xingce-11367773'
}

function questionStemForDisplay(question) {
  const html = question?.stemHtml || ''
  return isTopicFigure(question)
    ? html.replace(/<p>\s*<img\b[^>]*qid-11367773\.png[^>]*>\s*<\/p>/i, '')
    : html
}

function formatDuration(seconds) {
  if (!Number.isFinite(seconds)) return '未记录'
  const minutes = Math.floor(seconds / 60)
  const remainder = seconds % 60
  return `${String(minutes).padStart(2, '0')}:${String(remainder).padStart(2, '0')}`
}

function formatDate(value) {
  if (!value) return '时间未记录'
  return new Date(value).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
}

function formatClock(value) {
  if (!value) return '时间未记录'
  return new Date(value).toLocaleTimeString('zh-CN', { timeZone: 'Asia/Shanghai', hour: '2-digit', minute: '2-digit', hour12: false })
}

function shanghaiDayKey(value) {
  const parts = new Intl.DateTimeFormat('en', {
    timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(new Date(value))
  const fields = Object.fromEntries(parts.map(({ type, value: part }) => [type, part]))
  return `${fields.year}-${fields.month}-${fields.day}`
}

function mistakeDateLabel(value) {
  if (value === 'unknown') return '日期未记录'
  return new Intl.DateTimeFormat('zh-CN', {
    timeZone: 'Asia/Shanghai', year: 'numeric', month: 'long', day: 'numeric', weekday: 'long',
  }).format(new Date(`${value}T12:00:00+08:00`))
}

function formatAttemptDuration(seconds) {
  if (seconds === null || seconds === undefined || !Number.isFinite(Number(seconds))) return '用时未记录'
  return formatDuration(Number(seconds))
}

function answerText(item) {
  return item.answer ? item.answer : '未作答'
}

function questionLabel(number) {
  return typeof number === 'number' ? '第 ' + number + ' 题' : number
}

function syncQuestionClock() {
  if (!['answer', 'mistake-answer'].includes(mode.value)) return
  if (browserIsActive()) questionClock.resume()
  else questionClock.pause()
  if (!browserIsActive() || Date.now() - lastSave >= 5000) saveDraft()
}

function syncAccountOnFocus() {
  if (document.visibilityState !== 'visible') return
  window.clearTimeout(recordSyncTimer)
  recordSyncTimer = window.setTimeout(() => {
    void syncCurrentDeviceInBackground().then(readLocalRecords)
  }, 180)
}

onMounted(() => {
  readLocalRecords()
  localRecordsRead.value = true
  if (localRecordsError.value) {
    poolNotice.value = '不能安全读取本机历史记录，请先恢复备份，暂不覆盖已有数据。'
    initialSyncPending.value = false
    return
  }
  // Do not briefly present an empty history while stored records are still loading.
  initialSyncTimer = window.setTimeout(() => { initialSyncPending.value = false }, 5000)
  void syncCurrentDeviceInBackground().then(readLocalRecords).finally(() => {
    window.clearTimeout(initialSyncTimer)
    initialSyncPending.value = false
  })
  void loadLocalQuestionData().catch(() => {
    poolNotice.value = '本地题库暂时未能载入；点击开始时会重试，题库恢复后才能显示完整题目。'
  })
  timer = window.setInterval(() => {
    now.value = Date.now()
    syncQuestionClock()
  }, 1000)
  window.addEventListener('focus', syncQuestionClock)
  window.addEventListener('focus', syncAccountOnFocus)
  window.addEventListener('blur', syncQuestionClock)
  document.addEventListener('visibilitychange', syncQuestionClock)
  document.addEventListener('visibilitychange', syncAccountOnFocus)
  const params = new URLSearchParams(window.location.search)
  const scope = params.get('scope') === 'pending-originals' ? 'pending-originals' : 'mixed'
  try { draft.value = getDraft() } catch { storageWarning.value = true }
  window.addEventListener('pagehide', saveDraft)
  const id = params.get('question')
  if (id) {
    void loadLocalQuestionData().then(() => {
      if (practiceById.value.has(id)) startMistakeReview({ id })
      else poolNotice.value = '这道题暂时无法自动判分。'
    }).catch(() => {})
  } else if (params.get('start') === '1' || params.has('resume')) {
    window.history.replaceState(window.history.state, '', `${window.location.pathname}${window.location.hash}`)
    if (draft.value) void resumeQuiz()
    else if (params.has('start')) {
      if ([5, 10, 20].includes(Number(params.get('size')))) size.value = Number(params.get('size'))
      void startQuiz(scope)
    }
  }
})

onBeforeUnmount(() => {
  saveDraft()
  window.removeEventListener('pagehide', saveDraft)
  if (timer) window.clearInterval(timer)
  window.clearTimeout(recordSyncTimer)
  window.clearTimeout(initialSyncTimer)
  questionClock.pause()
  window.removeEventListener('focus', syncQuestionClock)
  window.removeEventListener('focus', syncAccountOnFocus)
  window.removeEventListener('blur', syncQuestionClock)
  document.removeEventListener('visibilitychange', syncQuestionClock)
  document.removeEventListener('visibilitychange', syncAccountOnFocus)
})
</script>

<template>
  <div class="retest-shell">
    <template v-if="mode === 'intro'">
      <header class="intro-card">
        <div class="intro-copy">
          <p v-if="view.duplicates">统计已合并 {{ view.duplicates }} 条同轮重复记录，原始历史已保留。</p>
          <span class="eyebrow">行测复测 · 我的复盘题库</span>
          <h1>行测原题复测</h1>
          <p>只抽你复盘过的原题，优先练错题、猜题、没把握和耗时较长的题。</p>
          <div v-if="draft" class="round-choice">
            <button type="button" class="button button--primary" :disabled="loadingQuiz" @click="resumeQuiz">继续第 {{ draft.index + 1 }} 题 / 共 {{ draft.ids.length }} 题</button>
            <small>本机草稿 · 未交卷</small>
          </div>
          <div class="round-choice">
            <select v-model.number="size" aria-label="每轮题数"><option v-for="n in [5,10,20]" :key="n" :value="n">{{ n }} 题</option></select>
            <select v-model="subject" aria-label="题型"><option value="">全部题型</option><option v-for="name in subjects" :key="name">{{ name }}</option></select>
            <label><input type="checkbox" v-model="repeatOnly"> 至少错过两次</label>
          </div>
          <button class="button button--primary" type="button" :disabled="loadingQuiz" @click="startQuiz('mixed')">{{ loadingQuiz ? '正在组题…' : draft ? '换一组' : '开始错题复测' }} <span v-if="!loadingQuiz" aria-hidden="true">→</span></button>
          <button class="button button--outline pending-scope-button" type="button" :disabled="loadingQuiz || (questionDataLoaded && !pendingOriginalQuestions.length)" @click="startQuiz('pending-originals')">{{ questionDataLoaded ? `复做待验证原题（${pendingOriginalQuestions.length} 道）` : '读取题库后复做待验证原题' }}</button>
          <small class="pending-scope-note">复做原题用于回忆和检查，不会自动清除“独立运用待验证”状态。</small>
          <small class="preflight-caveat">交卷后可以查看每道题的答案依据。</small>
          <a class="button button--quiet library-entry" :href="withBase('/retest/library/')">查看我的复盘题库 →</a>
          <a class="button button--quiet library-entry" :href="withBase('/retest/essay')">申论复测 →</a>
          <details class="intro-rules">
            <summary>查看出题、记录与数量说明</summary>
            <p>连续两次答对、未标记不确定且没有超时的题会退出优先复习名单，仍可在复盘题库中找到。</p>
            <p>旧题再次复盘后，连续答对次数从新复盘之后重新计算；仅记录到日期的，同日作答保留但不推定先后。</p>
            <p>每轮最多 20 题，有多少符合条件的题就抽多少。记录先保存在本机，登录同一邮箱后可跨设备同步。</p>
            <p>同一道题有多次复盘时，题库只收录一次。下方的历史记录保留以前的作答，仅做过但未复盘的题不会再次抽到。</p>
            <p v-if="unscoredReviewCount">另有 {{ unscoredReviewCount }} 条历史记录因自编或题源、答案未达到自动判分要求，仍可从错题本查看，但不会误当成可判分真题。</p>
          </details>
        </div>
        <div class="intro-metrics" aria-label="复测题库信息">
          <div><strong>{{ questionDataLoaded ? reviewPriorityCount.toLocaleString('zh-CN') : '…' }}</strong><span>道优先复习</span></div>
          <div><strong>20</strong><span>题 / 每轮上限</span></div>
        </div>
      </header>
      <p class="count-scope-note">已收录 {{ questionDataLoaded ? localQuestionCount : '…' }} 道可自动判分的复盘原题。</p>
      <p v-if="poolNotice" class="pool-notice" role="status">{{ poolNotice }}</p>

      <section class="how-it-works" aria-label="测验流程">
        <div><span>01</span><b>抽题</b><small>只从已复盘的原题中选题，优先练错题、猜题、不确定和耗时较长的题。</small></div>
        <div><span>02</span><b>作答</b><small>可跳题、改答案，也可返回检查；可以标记“猜测 / 不确定”。</small></div>
        <div><span>03</span><b>复习</b><small>旧题连续两次答对、信心稳定且没有超时，才退出优先池；其他作答仍留在历次记录中。</small></div>
      </section>

      <RecordBackup />

      <section class="record-section" v-if="attempts.length">
        <div class="section-title"><div><span class="eyebrow">逐次保留</span><h2>最近复测记录</h2></div><span>{{ attempts.length }} 次</span></div>
        <div class="history-list">
          <div v-for="attempt in attempts.slice(0, 5)" :key="attempt.id || attempt.finishedAt" class="history-row">
            <span>{{ formatDate(attempt.finishedAt) }}</span>
            <strong>{{ attempt.correct }}/{{ attempt.total }} 题</strong>
            <span>{{ attemptScore(attempt) }} 分</span>
            <span>{{ formatDuration(attempt.durationSeconds) }}</span>
          </div>
        </div>
        <details v-if="attempts.length > 5" class="all-history">
          <summary>查看更早的 {{ attempts.length - 5 }} 次整卷记录</summary>
          <div class="history-list">
            <div v-for="attempt in attempts.slice(5)" :key="attempt.id || attempt.finishedAt" class="history-row">
              <span>{{ formatDate(attempt.finishedAt) }}</span>
              <strong>{{ attempt.correct }}/{{ attempt.total }} 题</strong>
              <span>{{ attemptScore(attempt) }} 分</span>
              <span>{{ formatDuration(attempt.durationSeconds) }}</span>
            </div>
          </div>
        </details>
      </section>

      <section class="record-section mistake-bank">
        <div class="section-title">
          <div><span class="eyebrow">逐题历史</span><h2>我的行测错题复测库</h2></div>
          <span v-if="recordDataReady">{{ mistakeRecords.length }} 道曾错 · {{ pendingMistakeCount }} 道最近仍错</span>
          <span v-else>正在读取记录</span>
        </div>
        <p class="mistake-intro">按错题发生日期归档。点开日期即可查看当天答错的题、你的答案和参考答案；同一道题反复答错会逐次保留。登录同一邮箱后，其他浏览器和设备的错题也会合并进来。</p>
        <div v-if="recordDataReady && mistakeRecords.length" class="mistake-tools">
          <label><span class="sr-only">筛选错题</span><input v-model="mistakeFilter" type="search" placeholder="按模块、题目或来源搜索"></label>
          <span>按北京时间从新到旧 · 点日期展开</span>
        </div>
        <div v-if="!recordDataReady" class="empty-state" role="status">
          <template v-if="localRecordsError">本机记录暂时无法读取，请检查浏览器存储权限；不要清除浏览器数据。</template>
          <template v-else-if="questionDataError">题库暂未读取成功，已有记录未被清除。<button type="button" @click="loadLocalQuestionData().catch(() => {})">重试</button></template>
          <template v-else>正在读取本机记录和题库…</template>
        </div>
        <div v-else-if="mistakeDateGroups.length" class="mistake-date-list">
          <details v-for="group in mistakeDateGroups" :key="group.date" class="mistake-date-group">
            <summary>
              <span class="mistake-date-summary__copy">
                <strong>{{ mistakeDateLabel(group.date) }}</strong>
                <small>{{ group.questions.length }} 道错题 · {{ group.attemptCount }} 次错答</small>
              </span>
              <span class="mistake-date-chevron" aria-hidden="true">⌄</span>
            </summary>
            <div class="mistake-date-questions">
              <article v-for="record in group.questions" :key="record.question.id" class="mistake-date-question">
                <div class="mistake-date-question__head">
                  <div class="mistake-row__tags">
                    <span>{{ record.question.module || '行测' }}</span>
                    <span v-if="record.question.number">{{ questionLabel(record.question.number) }}</span>
                    <span v-if="record.attempts.length > 1">当天错答 {{ record.attempts.length }} 次</span>
                    <span v-if="record.legacyCount">另有 {{ record.legacyCount }} 次旧记录</span>
                  </div>
                  <button v-if="practiceById.has(record.question.id)" class="button button--outline mistake-review-button" type="button" @click="startMistakeReview(record.question)">单独再做</button>
                </div>
                <strong class="mistake-date-question__title">{{ record.question.title || record.question.source || '行测错题' }}</strong>
                <p v-if="record.question.stem || record.question.stemHtml" class="mistake-date-question__stem">{{ record.question.stem || plainQuestionText(record.question.stemHtml) }}</p>
                <p v-if="record.question.options?.length" class="mistake-date-question__options">
                  选项：<span v-for="option in record.question.options" :key="option.label">{{ option.label }} {{ option.text || plainQuestionText(option.html) }}； </span>
                </p>
                <div v-if="record.attempts.length" class="mistake-date-attempts">
                  <p v-for="(attempt, index) in record.attempts" :key="attempt.sessionId || index">
                    <time>{{ formatClock(attempt.finishedAt) }}</time>
                    <span>你的答案：{{ answerText(attempt) }}</span>
                    <span>参考答案：{{ attempt.correct || '未记录' }}</span>
                    <span>{{ formatAttemptDuration(attempt.durationSeconds) }}</span>
                  </p>
                </div>
                <p v-if="record.legacyCount" class="mistake-date-question__legacy">这部分旧记录没有保存具体日期、作答选择或用时。</p>
                <a v-if="record.question.reviewUrl || record.question.sourceUrl" class="review-link" :href="pageHref(record.question.reviewUrl || record.question.sourceUrl)">查看原题与解析</a>
              </article>
            </div>
          </details>
        </div>
        <div v-else-if="mistakeRecords.length" class="empty-state">没有找到匹配题目，换个模块名或关键词试试。</div>
        <div v-else class="empty-state">本机暂无行测错题记录。完成复测后会显示在这里；其他设备的记录请登录同一邮箱并查看同步状态。</div>
      </section>

      <section v-if="flaggedReviewRecords.length" class="record-section mistake-bank">
        <div class="section-title">
          <div><span class="eyebrow">答对也值得回看</span><h2>不确定与耗时题</h2></div>
          <span>{{ flaggedReviewRecords.length }} 道带复盘标记</span>
        </div>
        <div class="mistake-tools">
          <label><span class="sr-only">筛选不确定或耗时题</span><input v-model="flaggedFilter" type="search" placeholder="按模块、题目或来源搜索"></label>
          <span>保留猜测标记与题型阈值耗时记录</span>
        </div>
        <div v-if="visibleFlaggedRecords.length" class="mistake-list">
          <article v-for="record in visibleFlaggedRecords" :key="record.question.id" class="mistake-row">
            <div class="mistake-row__copy">
              <div class="mistake-row__tags">
                <span>{{ record.question.module }}</span><span>{{ questionLabel(record.question.number) }}</span>
                <span v-if="record.markedAttempts.some((item) => item.isUncertain)" class="review-flag review-flag--uncertain">不确定 / 猜题</span>
                <span v-if="record.markedAttempts.some((item) => item.isSlow)" class="review-flag review-flag--slow">耗时较长</span>
              </div>
              <strong>{{ record.question.title || record.question.source }}</strong>
              <small>最近一次 {{ record.lastAttempt?.isCorrect ? '答对' : '答错' }} · 本题用时 {{ formatDuration(record.lastAttempt?.durationSeconds) }}</small>
            </div>
            <button v-if="practiceById.has(record.question.id)" class="button button--outline mistake-review-button" type="button" @click="startMistakeReview(record.question)">单独再做</button>
          </article>
        </div>
        <div v-else class="empty-state">没有找到匹配题目，换个模块名或关键词试试。</div>
      </section>

      <aside class="source-note">
        <b>题库从哪里来</b>
        <p>每道题都能对应到你的复盘。只做过的试卷、尚未作答的题和未复盘的讲义例题不会加入。</p>
        <p>只有题面和选项完整、参考答案明确的题才会自动判分。历次作答单独保存。</p>
        <p><a :href="pageHref('/retest/answer-evidence')">查看答案核对记录（含答案）</a></p>
      </aside>
      <p v-if="storageWarning" class="storage-warning">当前浏览器没有保存本地记录；关闭页面后，本次记录可能无法保留。</p>
    </template>

    <template v-else-if="(mode === 'answer' || mode === 'mistake-answer') && currentQuestion">
      <header class="quiz-topbar">
        <div><span class="eyebrow">{{ mode === 'mistake-answer' ? '行测单题复测' : '行测错题复测' }} · 共 {{ activeQuestionCount }} 题</span><h1>{{ currentQuestion.module }} · 第 {{ currentIndex + 1 }} 题</h1></div>
        <button v-if="mode === 'answer'" type="button" class="button button--quiet" @click="pauseQuiz">暂停并保存</button>
      </header>
      <p v-if="storageWarning" role="alert">未能保存到本机，请检查存储空间或其他页面中的草稿。</p>
      <p v-if="poolNotice" class="pool-notice" role="status">{{ poolNotice }}</p>
      <div class="progress-track" role="progressbar" :aria-valuenow="answeredCount" :aria-valuemin="0" :aria-valuemax="activeQuestionCount">
        <span :style="{ width: `${progress}%` }"></span>
      </div>
      <div class="progress-caption"><span>已答 {{ answeredCount }} 题</span><span>未答 {{ unansweredCount }} 题</span></div>

      <div class="exam-layout">
        <div class="timer-pills">
          <div class="timer-pill"><span class="timer-dot"></span><span>整卷</span><strong>{{ formatDuration(elapsedSeconds) }}</strong></div>
          <div class="timer-pill timer-pill--question"><span>本题</span><strong>{{ formatDuration(questionSeconds(currentQuestion.id)) }}</strong></div>
        </div>
        <section class="question-card" aria-live="polite">
          <div class="question-meta"><span>{{ currentQuestion.module }}</span><span v-if="currentQuestion.type && currentQuestion.type !== currentQuestion.module">{{ currentQuestion.type }}</span><span>{{ questionLabel(currentQuestion.number) }}</span></div>
          <details v-if="currentQuestion.materialHtml" class="shared-material" open>
            <summary>{{ currentQuestion.materialTitle }} <small>本题需要结合材料作答</small></summary>
            <div class="material-content" v-html="formatHtml(currentQuestion.materialHtml)"></div>
          </details>
          <div class="question-content" v-html="formatHtml(questionStemForDisplay(currentQuestion))"></div>
          <OriginalFigure v-if="isTopicFigure(currentQuestion)" src="/retest/topic-practice/qid-11367773.png" alt="原题图及 A 至 D 选项" caption="原题图与选项；可以放大并左右滑动查看。" />
          <fieldset class="answer-options">
            <legend>选择一个答案</legend>
            <label v-for="option in currentQuestion.options" :key="option.label" class="answer-option" :class="{ 'is-selected': answers[currentQuestion.id] === option.label }">
              <input type="radio" :name="`answer-${currentQuestion.id}`" :value="option.label" :checked="answers[currentQuestion.id] === option.label" @change="selectAnswer(option.label)">
              <span class="answer-letter">{{ option.label }}</span>
              <span v-if="isTopicFigure(currentQuestion)" class="answer-option__content">参见上方原题图</span>
              <span v-else-if="option.html" class="answer-option__content" v-html="formatHtml(option.html)"></span>
              <span v-else class="answer-option__content">按题干原图选择 {{ option.label }}</span>
            </label>
          </fieldset>
          <div class="question-source-line" role="group" aria-label="题目来源">
            <strong>真题来源</strong>
            <span>{{ currentQuestion.source || '来源信息未记录' }}</span>
            <a
              v-if="currentQuestion.sourceUrl || currentQuestion.reviewUrl"
              :href="pageHref(currentQuestion.sourceUrl || currentQuestion.reviewUrl)"
              target="_blank"
              rel="noopener"
            >{{ currentQuestion.sourceUrl ? '查看原题来源' : '查看本库记录' }}</a>
          </div>
          <div class="question-review-tools">
            <button v-for="flag in ['guess','unsure']" :key="flag" class="uncertainty-button" :class="{ active: uncertainAnswers[currentQuestion.id] === flag }" type="button" :aria-pressed="uncertainAnswers[currentQuestion.id] === flag" @click="toggleUncertain(flag)">
              {{ flag === 'guess' ? '猜题' : '不确定' }}
            </button>
            <small>本题用时按当前题目页面可见时间累计。</small>
          </div>

          <div v-if="mode === 'answer'" class="question-actions">
            <button class="button button--quiet" type="button" :disabled="currentIndex === 0" @click="goTo(currentIndex - 1)">← 上一题</button>
            <button v-if="currentIndex < activeQuestionCount - 1" class="button button--primary" type="button" @click="goTo(currentIndex + 1)">下一题 →</button>
            <button v-else class="button button--primary" type="button" @click="requestSubmit">交卷并看结果</button>
          </div>
          <div v-if="mode === 'mistake-answer'" class="submit-confirm">
            <div><strong>选好答案后提交本题</strong><p>本次结果会追加到这道题的历史记录中。</p></div>
            <button class="button button--primary" type="button" :disabled="!answers[currentQuestion.id]" @click="submitMistakeReview">提交本题</button>
          </div>
          <div v-if="mode === 'answer' && confirmSubmit" class="submit-confirm" role="alertdialog" aria-label="确认交卷">
            <div><strong>{{ unansweredCount ? `还有 ${unansweredCount} 题未作答` : `${activeQuestionCount}题已全部作答` }}</strong><p>按整卷计分，未答题单列，不计入错题次数。</p></div>
            <div><button class="button button--quiet" type="button" @click="confirmSubmit = false">返回检查</button><button class="button button--primary" type="button" :disabled="!answeredCount" @click="submitQuiz">确认交卷</button></div>
          </div>
        </section>

        <aside class="question-nav">
          <div class="question-nav__heading"><strong>{{ mode === 'mistake-answer' ? '单题复测' : '答题卡' }}</strong><span>{{ answeredCount }}/{{ activeQuestionCount }}</span></div>
          <div class="number-grid">
            <button v-for="(question, index) in selectedQuestions" :key="question.id" type="button" :class="{ 'is-current': index === currentIndex, 'is-answered': answers[question.id], 'is-uncertain': uncertainAnswers[question.id] }" :aria-label="`第${index + 1}题${answers[question.id] ? '已作答' : '未作答'}${uncertainAnswers[question.id] ? '，已标记不确定' : ''}`" @click="goTo(index)">{{ index + 1 }}</button>
          </div>
          <div class="nav-legend"><span><i class="legend-dot legend-dot--current"></i>当前题</span><span><i class="legend-dot legend-dot--answered"></i>已作答</span><span><i class="legend-dot legend-dot--uncertain"></i>不确定</span></div>
          <button v-if="mode === 'answer'" class="button button--outline" type="button" @click="requestSubmit">交卷并看结果</button>
          <button v-else class="button button--outline" type="button" :disabled="!answers[currentQuestion.id]" @click="submitMistakeReview">提交本题</button>
          <p>{{ mode === 'mistake-answer' ? '答后立即判分，并保存到本题的历次复测记录。' : '交卷前可以修改任何答案；只有确认交卷后才显示判分。' }}</p>
        </aside>
      </div>
    </template>

    <template v-else-if="mode === 'mistake-result' && mistakeResult">
      <header class="result-hero">
        <span class="eyebrow">单题复测已记录 · {{ formatDate(mistakeResult.finishedAt) }}</span>
        <div class="score-line"><strong>{{ mistakeResult.isCorrect ? '答对' : '再看' }}</strong><b>你的答案 {{ answerText(mistakeResult) }} · 参考答案 {{ mistakeResult.correct }}</b></div>
        <p>本题用时 {{ formatDuration(mistakeResult.durationSeconds) }}<template v-if="mistakeResult.isUncertain"> · {{ mistakeResult.isGuess ? '猜题' : '不确定' }}</template><template v-if="mistakeResult.isSlow"> · 超过该题型复盘阈值</template>。这次结果已追加保存；过去记录仍保留。</p>
        <div class="result-actions">
          <button class="button button--primary" type="button" @click="startMistakeReview(mistakeResult)">再复测一次 →</button>
          <button class="button button--quiet" type="button" @click="mode = 'intro'">回到错题复测库</button>
        </div>
      </header>
      <section class="review-section">
        <div class="section-title"><div><span class="eyebrow">原题与答案</span><h2>{{ mistakeResult.module }} · {{ questionLabel(mistakeResult.number) }}</h2></div></div>
        <article class="result-item result-item--open">
          <div class="result-detail">
            <div v-if="mistakeResult.materialHtml" class="result-material"><b>{{ mistakeResult.materialTitle }}</b><div class="material-content" v-html="formatHtml(mistakeResult.materialHtml)"></div></div>
            <div class="question-content" v-html="formatHtml(questionStemForDisplay(mistakeResult))"></div>
            <OriginalFigure v-if="isTopicFigure(mistakeResult)" src="/retest/topic-practice/qid-11367773.png" alt="原题图及 A 至 D 选项" caption="原题图与选项；可以放大并左右滑动查看。" />
            <div class="review-options">
              <div v-for="option in mistakeResult.options" :key="option.label" class="review-option" :class="{ 'review-option--correct': option.label === mistakeResult.correct, 'review-option--wrong': option.label === mistakeResult.answer && !mistakeResult.isCorrect }">
                <span class="answer-letter">{{ option.label }}</span><span v-if="option.html" v-html="formatHtml(option.html)"></span><span v-else>按题干原图选择 {{ option.label }}</span>
              </div>
            </div>
            <p class="source-line">{{ mistakeResult.source }}</p>
            <div class="answer-evidence" :class="`answer-evidence--${mistakeResult.answerEvidence.key}`"><strong>答案依据：{{ mistakeResult.answerEvidence.label }}</strong><span>{{ mistakeResult.answerEvidence.explanation }}</span></div>
            <p v-if="mistakeResult.reviewExplanation" class="grading-note"><strong>简要思路：</strong>{{ mistakeResult.reviewExplanation }}</p>
            <p v-if="mistakeResult.gradingNote" class="grading-note">{{ mistakeResult.gradingNote }}</p>
            <a v-if="mistakeResult.reviewUrl" class="review-link" :href="pageHref(mistakeResult.reviewUrl)" target="_blank" rel="noopener">打开原题解析</a>
            <a v-for="url in (mistakeResult.relatedReviewUrls || [])" :key="url" class="review-link" :href="pageHref(url)" target="_blank" rel="noopener">查看关联复盘</a>
            <a v-if="mistakeResult.fenbiQuestionUrl" class="review-link review-link--source" :href="mistakeResult.fenbiQuestionUrl" target="_blank" rel="noopener">粉笔题目与答案</a>
            <a v-if="mistakeResult.sourceUrl" class="review-link review-link--source" :href="mistakeResult.sourceUrl" target="_blank" rel="noopener">查看题库来源</a>
          </div>
        </article>
        <section class="record-section">
          <div class="section-title"><div><span class="eyebrow">本题档案</span><h2>历次作答</h2></div><span>{{ (questionHistory[mistakeResult.id] || []).length }} 次</span></div>
          <div class="history-list">
            <div v-for="(item, index) in [...(questionHistory[mistakeResult.id] || [])].reverse()" :key="item.sessionId + '-' + index" class="history-row question-history-row">
              <span>{{ formatDate(item.finishedAt) }} · {{ item.kind }}</span><strong>你的答案 {{ item.answer || '未作答' }}</strong><span>参考 {{ item.correct }}</span><span>本题 {{ formatDuration(item.durationSeconds) }}</span><span :class="item.isCorrect ? 'status-good' : 'status-bad'">{{ item.isCorrect ? '答对' : '答错' }}<template v-if="item.isGuess"> · 猜题</template><template v-else-if="item.isUncertain"> · 不确定</template><template v-if="item.isSlow"> · 慢题</template></span>
            </div>
          </div>
        </section>
      </section>
      <p v-if="storageWarning" class="storage-warning">当前浏览器没有保存本地记录；关闭页面后，本次记录可能无法保留。</p>
    </template>

    <template v-else>
      <header class="result-hero">
        <span class="eyebrow">本轮复测完成</span>
        <div class="score-line"><strong>{{ activeQuestionCount ? Math.round((correctCount / activeQuestionCount) * 100) : 0 }}</strong><span>/ 100 分</span><i></i><b>答对 {{ correctCount }} / {{ activeQuestionCount }} 题</b></div>
        <p>完成 {{ answeredCount }}/{{ activeQuestionCount }} 题 · 答错 {{ answeredCount - correctCount }} 题 · 未答 {{ unansweredCount }} 题 · 已答正确率 {{ answeredCount ? Math.round(correctCount * 100 / answeredCount) + '%' : '暂无' }}</p>
        <p v-if="currentRunScope === 'pending-originals'">本轮用时 {{ formatDuration(elapsedSeconds) }}。这是对已收录原题的复做；即使答对，也不会自动清除“独立运用待验证”状态。</p>
        <p v-else>本轮用时 {{ formatDuration(elapsedSeconds) }}。错题、不确定题和超过既定题型阈值的题会进入本机优先复习；正确答案仍需看题目依据，得分不自动等于掌握。</p>
        <p v-if="evidenceNeedsAttentionCount" class="score-evidence-note">本轮 {{ evidenceNeedsAttentionCount }} 道题的答案依据不是“粉笔题库核对”状态；请逐题查看答案标识和来源说明。</p>
        <div class="result-actions"><button class="button button--primary" type="button" @click="startQuiz(currentRunScope)">再抽一轮 →</button><button class="button button--quiet" type="button" @click="mode = 'intro'">回到复测首页</button></div>
      </header>

      <section class="module-results">
        <div class="section-title"><div><span class="eyebrow">按行测模块</span><h2>本轮表现</h2></div><span>仅反映本轮 {{ activeQuestionCount }} 题</span></div>
        <div class="module-grid">
          <div v-for="item in moduleStats" :key="item.name" class="module-row">
            <div><strong>{{ item.name }}</strong><span>{{ item.correct }}/{{ item.total }}</span></div>
            <div class="module-track"><span :style="{ width: `${item.total ? (item.correct / item.total) * 100 : 0}%` }"></span></div>
          </div>
        </div>
      </section>

      <section class="review-section">
        <div class="section-title"><div><span class="eyebrow">逐题核对</span><h2>答案与原题</h2></div><span>{{ reviewFlagCount }} 道带复盘标记</span></div>
        <details v-for="(item, index) in results" :key="item.id" class="result-item" :open="!item.isCorrect || item.isUncertain || item.isSlow">
          <summary>
            <span class="result-index" :class="!item.answer ? '' : item.isCorrect ? 'result-index--correct' : 'result-index--wrong'">{{ index + 1 }}</span>
            <span class="result-summary-copy"><strong>{{ item.module }} · {{ questionLabel(item.number) }}</strong><small>你的答案：{{ answerText(item) }}　参考答案：{{ item.correct }}　·　本题 {{ formatDuration(item.durationSeconds) }}</small></span>
            <span class="result-status" :class="!item.answer ? '' : item.isCorrect ? 'result-status--correct' : 'result-status--wrong'">{{ !item.answer ? '未作答' : item.isCorrect ? '答对' : '答错' }}<template v-if="item.isGuess"> · 猜题</template><template v-else-if="item.isUncertain"> · 不确定</template><template v-if="item.isSlow"> · 耗时长</template></span>
          </summary>
          <div class="result-detail">
            <div v-if="item.materialHtml" class="result-material"><b>{{ item.materialTitle }}</b><div class="material-content" v-html="formatHtml(item.materialHtml)"></div></div>
            <div class="question-content" v-html="formatHtml(questionStemForDisplay(item))"></div>
            <OriginalFigure v-if="isTopicFigure(item)" src="/retest/topic-practice/qid-11367773.png" alt="原题图及 A 至 D 选项" caption="原题图与选项；可以放大并左右滑动查看。" />
            <div class="review-options">
              <div v-for="option in item.options" :key="option.label" class="review-option" :class="{ 'review-option--correct': option.label === item.correct, 'review-option--wrong': option.label === item.answer && !item.isCorrect }">
                <span class="answer-letter">{{ option.label }}</span><span v-if="option.html" v-html="formatHtml(option.html)"></span><span v-else>按题干原图选择 {{ option.label }}</span>
              </div>
            </div>
            <p class="source-line">{{ item.source }}</p>
            <div class="answer-evidence" :class="`answer-evidence--${item.answerEvidence.key}`"><strong>答案依据：{{ item.answerEvidence.label }}</strong><span>{{ item.answerEvidence.explanation }}</span></div>
            <p v-if="item.reviewExplanation" class="grading-note"><strong>简要思路：</strong>{{ item.reviewExplanation }}</p>
            <p v-if="item.gradingNote" class="grading-note">{{ item.gradingNote }}</p>
            <a v-if="item.reviewUrl" class="review-link" :href="pageHref(item.reviewUrl)" target="_blank" rel="noopener">打开原复盘与解析</a>
            <a v-for="url in (item.relatedReviewUrls || [])" :key="url" class="review-link" :href="pageHref(url)" target="_blank" rel="noopener">查看关联复盘</a>
            <a v-if="item.fenbiQuestionUrl" class="review-link review-link--source" :href="item.fenbiQuestionUrl" target="_blank" rel="noopener">粉笔题目与答案</a>
            <a v-if="item.sourceUrl" class="review-link review-link--source" :href="item.sourceUrl" target="_blank" rel="noopener">查看题库来源</a>
          </div>
        </details>
      </section>
      <p v-if="storageWarning" class="storage-warning">当前浏览器没有保存本地记录；关闭页面后，本次记录可能无法保留。</p>
    </template>
  </div>
</template>

<style scoped>
.retest-shell { --quiz-accent: var(--vp-c-brand-1); --quiz-accent-soft: var(--vp-c-brand-soft); --quiz-action: var(--action-fill); width: min(1180px, 100%); margin: 0 auto; padding: var(--space-6) var(--space-4) 52px; color: var(--vp-c-text-1); font-family: var(--vp-font-family-base); }
.retest-shell h1, .retest-shell h2, .retest-shell p { margin-top: 0; }
.eyebrow { color: var(--quiz-accent); font-size: var(--text-xs); font-weight: 750; letter-spacing: .08em; }
.intro-card { display: grid; grid-template-columns: minmax(0, 1.5fr) minmax(220px, .8fr); align-items: center; gap: var(--space-8); padding: var(--space-4); border: 1px solid color-mix(in srgb, var(--quiz-accent) 20%, var(--vp-c-divider)); border-radius: var(--radius-md); background: radial-gradient(circle at 90% 10%, color-mix(in srgb, var(--quiz-accent) 12%, transparent), transparent 34%), linear-gradient(140deg, var(--vp-c-bg), var(--vp-c-bg-soft)); }
.intro-copy h1 { margin: var(--space-2) 0 var(--space-3); border: 0; padding: 0; font-size: var(--text-xl); line-height: 1.2; letter-spacing: -.03em; }
.intro-copy p { max-width: 700px; margin-bottom: var(--space-6); color: var(--vp-c-text-2); font-size: var(--text-md); line-height: 1.75; }
.button { display: inline-flex; align-items: center; justify-content: center; gap: var(--space-3); min-height: var(--target-size); padding: 0 var(--space-4); border: 1px solid var(--ui-clear); border-radius: var(--radius-md); font: inherit; font-size: var(--text-sm); font-weight: 720; cursor: pointer; transition: transform .16s, background .16s, border-color .16s; }
.button:hover:not(:disabled) { transform: translateY(-1px); }
.button:focus-visible { outline: 3px solid color-mix(in srgb, var(--quiz-accent) 40%, transparent); outline-offset: 2px; }
.button:disabled { cursor: not-allowed; opacity: .45; }
.button--primary { color: #fff; background: var(--quiz-action); box-shadow: 0 7px 18px color-mix(in srgb, var(--quiz-action) 20%, transparent); }
.button--primary:hover { background: #274eae; }
.button--quiet { border-color: var(--vp-c-divider); color: var(--vp-c-text-1); background: var(--vp-c-bg); }
.button--quiet:hover, .button--outline:hover { border-color: var(--quiz-accent); color: var(--quiz-accent); }
.library-entry { margin-left: var(--space-2); text-decoration: none; }
.button--outline { width: 100%; border-color: color-mix(in srgb, var(--quiz-accent) 32%, var(--vp-c-divider)); color: var(--quiz-accent); background: var(--vp-c-bg); }
.pending-scope-button { margin-top: var(--space-3); }
.pending-scope-note { display: block; margin-top: var(--space-2); color: var(--vp-c-text-2); font-size: var(--text-xs); line-height: 1.55; }
.intro-rules { margin-top: var(--space-4); color: var(--vp-c-text-2); font-size: var(--text-sm); line-height: 1.65; }
.intro-rules summary { color: var(--vp-c-brand-1); cursor: pointer; font-weight: 700; }
.intro-copy .intro-rules p { margin: var(--space-2) 0; font-size: var(--text-sm); }
.topic-practice { margin-top: var(--space-4); padding: var(--space-3); border: 1px solid var(--vp-c-divider); border-radius: var(--radius-md); background: var(--vp-c-bg); }
.topic-practice summary { cursor: pointer; color: var(--vp-c-brand-1); font-weight: 700; }
.intro-copy .topic-practice p { margin: var(--space-2) 0; font-size: var(--text-sm); line-height: 1.65; }
.topic-practice label { display: block; margin: var(--space-2) 0 var(--space-1); font-size: var(--text-sm); font-weight: 700; }
.topic-practice select { width: 100%; min-height: 44px; padding: var(--space-2) var(--space-3); border: 1px solid var(--vp-c-divider); border-radius: var(--radius-sm); color: var(--vp-c-text-1); background: var(--vp-c-bg); font: inherit; }
.topic-practice button { margin-top: var(--space-2); }
.count-scope-note { margin: var(--space-3) 0 0; color: var(--vp-c-text-2); font-size: var(--text-xs); line-height: 1.6; }
.preflight-caveat { display: block; margin-top: var(--space-3); padding: var(--space-3) var(--space-3); border: 1px solid color-mix(in srgb, var(--quiz-accent) 24%, var(--vp-c-divider)); border-left: 1px solid var(--quiz-accent); border-radius: var(--radius-sm); color: var(--vp-c-text-2); background: color-mix(in srgb, var(--quiz-accent) 6%, var(--vp-c-bg)); font-size: var(--text-xs); line-height: 1.65; }
.privacy-note { display: block; margin-top: var(--space-3); color: var(--vp-c-text-2); font-size: var(--text-xs); line-height: 1.55; }
.priority-note { display: block; margin-top: var(--space-3); color: var(--vp-c-text-2); font-size: var(--text-xs); line-height: 1.6; }
.pool-notice { margin: var(--space-3) 0 0; padding: var(--space-3) var(--space-4); border: 1px solid var(--vp-c-divider); border-left: 1px solid var(--quiz-accent); border-radius: var(--radius-md); color: var(--vp-c-text-2); background: var(--vp-c-bg-soft); font-size: var(--text-xs); line-height: 1.6; }
.intro-metrics { display: grid; grid-template-columns: repeat(2, 1fr); gap: var(--space-2); }
.intro-metrics > div { display: grid; gap: var(--space-1); align-content: center; min-height: 92px; padding: var(--space-4) var(--space-2); border: 1px solid var(--vp-c-divider); border-radius: var(--radius-md); background: color-mix(in srgb, var(--vp-c-bg) 88%, transparent); text-align: center; }
.intro-metrics strong { color: var(--quiz-accent); font-size: var(--text-xl); line-height: 1.1; font-variant-numeric: tabular-nums; }
.intro-metrics span { color: var(--vp-c-text-2); font-size: var(--text-xs); line-height: 1.4; }
.how-it-works { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: var(--space-3); margin: var(--space-4) 0; }
.how-it-works > div { display: grid; grid-template-columns: 32px 1fr; gap: var(--space-1) var(--space-3); padding: var(--space-4); border: 1px solid var(--vp-c-divider); border-radius: var(--radius-md); background: var(--vp-c-bg); }
.how-it-works > div > span { grid-row: span 2; display: grid; place-items: center; width: 30px; height: 30px; border-radius: var(--radius-sm); color: var(--quiz-accent); background: var(--quiz-accent-soft); font-size: var(--text-xs); font-weight: 800; }
.how-it-works b { font-size: var(--text-sm); }
.how-it-works small { color: var(--vp-c-text-2); font-size: var(--text-xs); line-height: 1.55; }
.record-section, .module-results, .review-section { margin-top: var(--space-6); }
.section-title { display: flex; align-items: center; justify-content: space-between; gap: var(--space-4); margin-bottom: var(--space-3); }
.section-title h2 { margin: var(--space-1) 0 0; font-size: var(--text-lg); }
.section-title > span { color: var(--vp-c-text-2); font-size: var(--text-xs); }
.history-list { overflow: hidden; border: 1px solid var(--vp-c-divider); border-radius: var(--radius-md); background: var(--vp-c-bg); }
.history-row { display: grid; grid-template-columns: 1.3fr 1fr .7fr .7fr; gap: var(--space-3); align-items: center; padding: var(--space-3) var(--space-4); font-size: var(--text-xs); }
.history-row + .history-row { border-top: 1px solid var(--vp-c-divider); }
.history-row > span { color: var(--vp-c-text-2); }
.history-row strong { font-variant-numeric: tabular-nums; }
.all-history { margin-top: var(--space-3); border-top: 1px solid var(--vp-c-divider); }
.all-history > summary { padding: var(--space-3) var(--space-1) 0; color: var(--quiz-accent); font-size: var(--text-xs); font-weight: 700; cursor: pointer; }
.mistake-intro { margin: -7px 0 var(--space-4); color: var(--vp-c-text-2); font-size: var(--text-xs); line-height: 1.7; }
.mistake-tools { display: flex; align-items: center; justify-content: space-between; gap: var(--space-3); margin-bottom: var(--space-3); color: var(--vp-c-text-2); font-size: var(--text-xs); }
.mistake-tools input { width: min(100%, 330px); min-height: 40px; padding: 0 var(--space-3); border: 1px solid var(--vp-c-divider); border-radius: var(--radius-md); color: var(--vp-c-text-1); background: var(--vp-c-bg); font: inherit; font-size: var(--text-xs); }
.mistake-tools input:focus-visible { outline: 3px solid color-mix(in srgb, var(--quiz-accent) 32%, transparent); outline-offset: 1px; }
.mistake-row { display: flex; align-items: center; justify-content: space-between; gap: var(--space-4); padding: var(--space-3) var(--space-4); border: 1px solid var(--vp-c-divider); border-radius: var(--radius-md); background: var(--vp-c-bg); }
.mistake-row__copy { display: grid; gap: var(--space-1); min-width: 0; }
.mistake-row__copy > strong { overflow: hidden; color: var(--vp-c-text-1); font-size: var(--text-xs); font-weight: 700; text-overflow: ellipsis; }
.mistake-row__copy > small { color: var(--vp-c-text-2); font-size: var(--text-xs); line-height: 1.5; }
.mistake-row__tags { display: flex; flex-wrap: wrap; gap: var(--space-2); }
.mistake-row__tags span { padding: var(--space-1) var(--space-2); border-radius: var(--radius-sm); color: var(--quiz-accent); background: var(--quiz-accent-soft); font-size: var(--text-xs); font-weight: 700; }
.mistake-date-list { display: grid; gap: var(--space-2); }
.mistake-date-group { overflow: hidden; border: 1px solid var(--vp-c-divider); border-radius: var(--radius-md); background: var(--vp-c-bg); }
.mistake-date-group > summary { display: flex; align-items: center; justify-content: space-between; gap: var(--space-4); min-height: 64px; padding: var(--space-3) var(--space-4); cursor: pointer; list-style: none; touch-action: manipulation; }
.mistake-date-group > summary::-webkit-details-marker { display: none; }
.mistake-date-group > summary:hover { background: var(--vp-c-bg-soft); }
.mistake-date-group[open] > summary { border-bottom: 1px solid var(--vp-c-divider); background: var(--vp-c-bg-soft); }
.mistake-date-summary__copy { display: grid; gap: var(--space-1); }
.mistake-date-summary__copy strong { color: var(--vp-c-text-1); font-size: var(--text-sm); }
.mistake-date-summary__copy small { color: var(--vp-c-text-2); font-size: var(--text-xs); }
.mistake-date-chevron { color: var(--quiz-accent); font-size: var(--text-lg); line-height: 1; transition: transform .15s ease; }
.mistake-date-group[open] .mistake-date-chevron { transform: rotate(180deg); }
.mistake-date-questions { display: grid; gap: var(--space-2); padding: var(--space-3); }
.mistake-date-question { min-width: 0; padding: var(--space-3) var(--space-4); border: 1px solid var(--vp-c-divider); border-radius: var(--radius-md); background: var(--vp-c-bg); }
.mistake-date-question__head { display: flex; align-items: flex-start; justify-content: space-between; gap: var(--space-3); }
.mistake-date-question__head .mistake-row__tags { flex: 1; }
.mistake-date-question__title { display: block; margin-top: var(--space-2); color: var(--vp-c-text-1); font-size: var(--text-sm); line-height: 1.55; }
.mistake-date-question__stem { overflow-wrap: anywhere; margin: var(--space-2) 0 0; color: var(--vp-c-text-1); font-size: var(--text-xs); line-height: 1.75; white-space: pre-wrap; }
.mistake-date-question__options { overflow-wrap: anywhere; margin: var(--space-2) 0 0; color: var(--vp-c-text-2); font-size: var(--text-xs); line-height: 1.7; }
.mistake-date-attempts { display: grid; gap: var(--space-1); margin-top: var(--space-2); padding: var(--space-2) var(--space-3); border-radius: var(--radius-sm); background: var(--vp-c-bg-soft); }
.mistake-date-attempts p { display: flex; flex-wrap: wrap; gap: var(--space-1) var(--space-3); margin: 0; color: var(--vp-c-text-2); font-size: var(--text-xs); line-height: 1.55; }
.mistake-date-attempts time { color: var(--vp-c-text-1); font-weight: 700; font-variant-numeric: tabular-nums; }
.mistake-date-question__legacy { margin: var(--space-2) 0 0; color: var(--vp-c-text-2); font-size: var(--text-xs); line-height: 1.6; }
.mistake-review-button { flex: 0 0 auto; width: auto; }
.empty-state { padding: var(--space-6) var(--space-4); border: 1px dashed var(--vp-c-divider); border-radius: var(--radius-md); color: var(--vp-c-text-2); text-align: center; font-size: var(--text-xs); }
.sr-only { position: absolute; overflow: hidden; width: 1px; height: 1px; padding: 0; clip: rect(0, 0, 0, 0); white-space: nowrap; clip-path: inset(50%); }
.status-good { color: #147a50 !important; font-weight: 750; }
.status-bad { color: #b42318 !important; font-weight: 750; }
.result-item--open { padding-top: var(--space-4); }
.question-history-row { grid-template-columns: 1.5fr 1fr .7fr .5fr; }
.source-note { margin-top: var(--space-6); padding: var(--space-4) var(--space-4); border: 1px solid var(--vp-c-divider); border-left: 1px solid var(--quiz-accent); border-radius: var(--radius-md); background: var(--vp-c-bg-soft); }
.source-note b { font-size: var(--text-xs); }
.source-note p { margin: var(--space-2) 0 0; color: var(--vp-c-text-2); font-size: var(--text-xs); line-height: 1.7; }
.storage-warning { margin: var(--space-4) 0 0; color: var(--ink-warn); font-size: var(--text-xs); }
.quiz-topbar { display: flex; align-items: center; justify-content: space-between; gap: var(--space-4); margin-bottom: var(--space-3); }
.quiz-topbar h1 { margin: var(--space-1) 0 0; border: 0; font-size: var(--text-xl); }
.timer-pills { display: flex; grid-area: 1 / 2; position: sticky; top: calc(var(--vp-nav-height) + 12px); z-index: 1; justify-content: space-between; gap: var(--space-2); }
.timer-pill { display: flex; align-items: center; gap: var(--space-2); padding: var(--space-2) var(--space-3); border: 1px solid var(--vp-c-divider); border-radius: var(--radius-sm); color: var(--vp-c-text-2); background: var(--vp-c-bg); font-size: var(--text-xs); }
.timer-pill strong { color: var(--vp-c-text-1); font-size: var(--text-sm); font-variant-numeric: tabular-nums; }
.timer-pill--question { border-color: color-mix(in srgb, var(--quiz-accent) 25%, var(--vp-c-divider)); }
.timer-pill--question strong { color: var(--quiz-accent); }
.timer-dot { width: 7px; height: 7px; border-radius: 50%; background: #22a06b; }
.progress-track, .module-track { overflow: hidden; height: 8px; border-radius: 99px; background: var(--vp-c-bg-soft); }
.progress-track > span, .module-track > span { display: block; height: 100%; border-radius: inherit; background: var(--quiz-accent); transition: width .2s; }
.progress-caption { display: flex; justify-content: space-between; margin-top: var(--space-2); color: var(--vp-c-text-2); font-size: var(--text-xs); }
.exam-layout { display: grid; grid-template-columns: minmax(0, 1fr) 304px; grid-template-rows: auto 1fr; align-items: start; gap: var(--space-4); margin-top: var(--space-4); }
.question-card, .question-nav, .module-results { border: 1px solid var(--vp-c-divider); border-radius: var(--radius-md); background: var(--vp-c-bg); }
.question-card { grid-area: 1 / 1 / 3 / 2; min-width: 0; padding: var(--space-6); }
.question-meta { display: flex; flex-wrap: wrap; gap: var(--space-2); margin-bottom: var(--space-4); }
.question-meta span { padding: var(--space-1) var(--space-2); border-radius: var(--radius-sm); color: var(--quiz-accent); background: var(--quiz-accent-soft); font-size: var(--text-xs); font-weight: 650; }
.shared-material { margin: 0 0 var(--space-4); padding: var(--space-3) var(--space-4); border: 1px solid var(--vp-c-divider); border-radius: var(--radius-md); background: var(--vp-c-bg-soft); }
.shared-material summary { color: var(--vp-c-text-1); font-size: var(--text-xs); font-weight: 750; cursor: pointer; }
.shared-material summary small { margin-left: var(--space-2); color: var(--vp-c-text-2); font-size: var(--text-xs); font-weight: 450; }
.material-content { padding-top: var(--space-3); color: var(--vp-c-text-2); font-size: var(--text-sm); line-height: 1.75; }
.question-content { margin: 0 0 var(--space-4); font-size: var(--text-md); line-height: 1.9; }
.question-content :deep(p) { margin: 0 0 var(--space-3); }
.question-content :deep(img), .material-content :deep(img), .answer-option__content :deep(img), .review-option :deep(img) { display: block; max-width: 100%; height: auto; margin: var(--space-3) auto; border-radius: var(--radius-sm); }
.question-content :deep(a), .material-content :deep(a) { color: var(--quiz-accent); }
.answer-options { display: grid; gap: var(--space-2); min-width: 0; margin: 0; padding: 0; border: 0; }
.answer-options legend { margin-bottom: var(--space-2); color: var(--vp-c-text-2); font-size: var(--text-xs); }
.answer-option { display: grid; grid-template-columns: 1px 30px minmax(0, 1fr); align-items: start; gap: var(--space-3); min-width: 0; padding: var(--space-3) var(--space-3); border: 1px solid var(--vp-c-divider); border-radius: var(--radius-md); background: var(--vp-c-bg); cursor: pointer; transition: border-color .15s, background .15s; }
.answer-option:hover, .answer-option.is-selected { border-color: var(--quiz-accent); background: var(--quiz-accent-soft); }
.answer-option input { width: 1px; height: var(--target-size); margin: 0; opacity: .01; }
.answer-option input:focus-visible + .answer-letter { outline: 3px solid color-mix(in srgb, var(--quiz-accent) 40%, transparent); outline-offset: 2px; }
.answer-letter { display: inline-grid; place-items: center; width: 29px; height: 29px; border: 1px solid var(--vp-c-divider); border-radius: var(--radius-sm); color: var(--vp-c-text-2); background: var(--vp-c-bg-soft); font-size: var(--text-xs); font-weight: 800; }
.answer-option.is-selected .answer-letter { border-color: var(--quiz-action); color: #fff; background: var(--quiz-action); }
.answer-option__content { min-width: 0; padding-top: var(--space-1); font-size: var(--text-sm); line-height: 1.65; }
.answer-option__content :deep(p) { margin: 0; }
.source-line { display: flex; flex-wrap: wrap; justify-content: space-between; gap: var(--space-1) var(--space-3); margin: var(--space-4) 0 0; padding-top: var(--space-3); border-top: 1px solid var(--vp-c-divider); color: var(--vp-c-text-2); font-size: var(--text-xs); line-height: 1.55; }
.question-source-line { display: grid; grid-template-columns: auto minmax(0, 1fr); align-items: start; gap: var(--space-2) var(--space-3); margin: var(--space-4) 0 0; padding: var(--space-3) var(--space-4); border: 1px solid var(--vp-c-divider); border-radius: var(--radius-md); color: var(--vp-c-text-1); background: var(--vp-c-bg-soft); font-size: var(--text-xs); line-height: 1.6; overflow-wrap: anywhere; }
.question-source-line strong { color: var(--quiz-accent); font-size: var(--text-xs); }
.question-source-line a { grid-column: 2; width: fit-content; color: var(--quiz-accent); font-weight: 700; text-decoration: none; }
.question-source-line a:hover { text-decoration: underline; text-underline-offset: 3px; }
.question-review-tools { display: flex; align-items: center; flex-wrap: wrap; gap: var(--space-2) var(--space-3); margin-top: var(--space-3); }
.question-review-tools > small { color: var(--vp-c-text-2); font-size: var(--text-xs); line-height: 1.5; }
.uncertainty-button { min-height: var(--target-size); padding: 0 var(--space-3); border: 1px solid var(--vp-c-divider); border-radius: var(--radius-sm); color: var(--vp-c-text-2); background: var(--vp-c-bg); font: inherit; font-size: var(--text-xs); font-weight: 700; cursor: pointer; }
.uncertainty-button:hover, .uncertainty-button.active { border-color: var(--vp-c-divider); color: #8a5700; background: #fff7e7; }
.uncertainty-button:focus-visible { outline: 3px solid color-mix(in srgb, #c2841b 35%, transparent); outline-offset: 2px; }
.question-actions, .result-actions { display: flex; justify-content: space-between; gap: var(--space-3); margin-top: var(--space-4); }
.submit-confirm { display: flex; justify-content: space-between; align-items: center; gap: var(--space-4); margin-top: var(--space-4); padding: var(--space-4); border: 1px solid color-mix(in srgb, var(--quiz-accent) 28%, var(--vp-c-divider)); border-radius: var(--radius-md); background: var(--quiz-accent-soft); }
.submit-confirm strong { font-size: var(--text-xs); }
.submit-confirm p { margin: var(--space-1) 0 0; color: var(--vp-c-text-2); font-size: var(--text-xs); line-height: 1.5; }
.submit-confirm > div:last-child { display: flex; flex-shrink: 0; gap: var(--space-2); }
.submit-confirm .button { min-height: var(--target-size); padding: 0 var(--space-3); font-size: var(--text-xs); }
.question-nav { grid-area: 2 / 2; position: sticky; top: calc(var(--vp-nav-height) + 72px); padding: var(--space-4); max-height: calc(100dvh - var(--vp-nav-height) - 88px); overflow: auto; }
.timer-pills .timer-pill { flex: 1; justify-content: center; color: var(--vp-c-text-1); min-height: var(--target-size); }
.question-card .question-content { font-size: var(--text-lg); }
.question-card .answer-option__content { font-size: var(--text-md); }
@media (max-width: 1000px) {
  .question-card .question-content { font-size: var(--text-md); }
}
.question-nav__heading { display: flex; justify-content: space-between; color: var(--vp-c-text-1); font-size: var(--text-xs); }
.question-nav__heading span { color: var(--vp-c-text-2); font-variant-numeric: tabular-nums; }
.number-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(var(--target-size), 1fr)); gap: var(--space-2); margin: var(--space-4) 0; }
.number-grid button { min-width: var(--target-size); min-height: var(--target-size); border: 1px solid var(--vp-c-divider); border-radius: var(--radius-sm); color: var(--vp-c-text-2); background: var(--vp-c-bg); font-size: var(--text-xs); font-weight: 700; cursor: pointer; }
.number-grid button.is-current { border-color: var(--quiz-accent); color: #fff; background: var(--quiz-accent); }
.number-grid button.is-answered:not(.is-current) { border-color: var(--vp-c-divider); color: #137a50; background: #eaf8f0; }
.number-grid button.is-uncertain:not(.is-current) { border-color: var(--vp-c-divider); color: #895400; background: #fff5dc; }
.nav-legend { display: flex; justify-content: space-between; margin: 0 0 var(--space-4); color: var(--vp-c-text-2); font-size: var(--text-xs); }
.nav-legend span { display: flex; align-items: center; gap: var(--space-1); }
.legend-dot { width: 8px; height: 8px; border-radius: 3px; background: var(--vp-c-bg-soft); }
.legend-dot--current { background: var(--quiz-accent); }
.legend-dot--answered { background: #9dd9bf; }
.legend-dot--uncertain { background: #d8a343; }
.question-nav > p { margin: var(--space-3) 0 0; color: var(--vp-c-text-2); font-size: var(--text-xs); line-height: 1.6; }
.result-hero { padding: var(--space-4); border: 1px solid color-mix(in srgb, var(--quiz-accent) 20%, var(--vp-c-divider)); border-radius: var(--radius-md); background: radial-gradient(circle at 90% 0, color-mix(in srgb, var(--quiz-accent) 11%, transparent), transparent 32%), var(--vp-c-bg-soft); }
.score-line { display: flex; align-items: baseline; flex-wrap: wrap; gap: var(--space-2); margin: var(--space-1) 0 var(--space-2); }
.score-line > strong { color: var(--quiz-accent); font-size: var(--text-xl); line-height: 1; font-variant-numeric: tabular-nums; }
.score-line > span { color: var(--vp-c-text-2); font-size: var(--text-md); }
.score-line > i { width: 1px; height: 18px; margin: 0 var(--space-1); background: var(--vp-c-divider); }
.score-line > b { font-size: var(--text-md); }
.result-hero > p { max-width: 790px; margin: var(--space-2) 0 0; color: var(--vp-c-text-2); font-size: var(--text-xs); line-height: 1.7; }
.score-evidence-note { padding: var(--space-2) var(--space-3); border-left: 1px solid var(--vp-c-divider); border-radius: var(--radius-sm); background: color-mix(in srgb, #f6c95f 15%, var(--vp-c-bg)); }
.result-actions { justify-content: flex-start; }
.module-results { padding: var(--space-6); }
.module-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--space-4) var(--space-6); }
.module-row > div:first-child { display: flex; justify-content: space-between; margin-bottom: var(--space-2); font-size: var(--text-xs); }
.module-row > div:first-child span { color: var(--vp-c-text-2); font-variant-numeric: tabular-nums; }
.module-track { height: 7px; }
.review-section { display: grid; gap: var(--space-2); }
.result-item { overflow: hidden; border: 1px solid var(--vp-c-divider); border-radius: var(--radius-md); background: var(--vp-c-bg); }
.result-item > summary { display: flex; align-items: center; gap: var(--space-3); padding: var(--space-3) var(--space-4); cursor: pointer; list-style: none; }
.result-item > summary::-webkit-details-marker { display: none; }
.result-index { display: grid; flex: 0 0 auto; place-items: center; width: 28px; height: 28px; border-radius: var(--radius-sm); font-size: var(--text-xs); font-weight: 800; }
.result-index--correct { color: #147a50; background: #e6f7ee; }
.result-index--wrong { color: #b42318; background: #fff0ee; }
.result-summary-copy { display: grid; flex: 1; gap: var(--space-1); min-width: 0; }
.result-summary-copy strong { font-size: var(--text-xs); }
.result-summary-copy small { color: var(--vp-c-text-2); font-size: var(--text-xs); line-height: 1.5; }
.result-status { font-size: var(--text-xs); font-weight: 750; }
.result-status--correct { color: #147a50; }
.result-status--wrong { color: #b42318; }
.result-detail { padding: 0 var(--space-4) var(--space-4); border-top: 1px solid var(--vp-c-divider); }
.result-material { margin: var(--space-3) 0; padding: var(--space-3) var(--space-3); border-radius: var(--radius-md); background: var(--vp-c-bg-soft); font-size: var(--text-xs); }
.result-material > b { color: var(--vp-c-text-2); }
.result-material .material-content { padding-top: var(--space-2); font-size: var(--text-xs); }
.result-detail > .question-content { margin-top: var(--space-4); font-size: var(--text-md); }
.review-options { display: grid; gap: var(--space-2); }
.review-option { display: grid; grid-template-columns: 27px minmax(0, 1fr); align-items: start; gap: var(--space-2); padding: var(--space-2) var(--space-3); border: 1px solid var(--vp-c-divider); border-radius: var(--radius-sm); font-size: var(--text-xs); line-height: 1.6; }
.review-option--correct { border-color: var(--vp-c-divider); background: #eaf8f0; }
.review-option--wrong { border-color: var(--vp-c-divider); background: #fff4f2; }
.review-option .answer-letter { width: 25px; height: 25px; font-size: var(--text-xs); }
.review-option :deep(p) { margin: 0; }
.grading-note { margin: var(--space-3) 0 0; color: var(--vp-c-text-2); font-size: var(--text-xs); line-height: 1.7; }
.answer-evidence { display: grid; gap: var(--space-1); margin-top: var(--space-3); padding: var(--space-3) var(--space-3); border: 1px solid var(--vp-c-divider); border-left: 1px solid var(--quiz-accent); border-radius: var(--radius-sm); background: var(--vp-c-bg-soft); }
.answer-evidence strong { font-size: var(--text-xs); }
.answer-evidence span { color: var(--vp-c-text-2); font-size: var(--text-xs); line-height: 1.6; }
.answer-evidence--fenbi { border-left-color: var(--vp-c-divider); }
.answer-evidence--fenbi strong { color: #147a50; }
.answer-evidence--disputed, .answer-evidence--upstream, .answer-evidence--unknown, .answer-evidence--personal { border-left-color: var(--vp-c-divider); }
.review-flag { border: 1px solid var(--ui-current); }
.review-flag--uncertain { color: #8a5700 !important; background: #fff4d6 !important; }
.review-flag--slow { color: #175d64 !important; background: #e9f6f6 !important; }
.review-link { display: inline-flex; margin-top: var(--space-3); color: var(--quiz-accent); font-size: var(--text-xs); font-weight: 700; text-decoration: none; }
.review-link--source { margin-left: var(--space-4); }
.review-link:hover { text-decoration: underline; }
.dark .retest-shell { --quiz-accent: var(--vp-c-brand-1); --quiz-accent-soft: var(--vp-c-brand-soft); --quiz-action: var(--action-fill); }
.dark .button--primary:hover { background: #274eae; }
.dark .number-grid button.is-current { border-color: var(--quiz-action); background: var(--quiz-action); }
.dark .number-grid button.is-answered:not(.is-current) { border-color: var(--vp-c-divider); color: #8ee0b5; background: #163d2d; }
.dark .number-grid button.is-uncertain:not(.is-current), .dark .uncertainty-button:hover, .dark .uncertainty-button.active { border-color: var(--vp-c-divider); color: #f4ce83; background: #3b301a; }
.dark .review-flag--uncertain { color: #f4ce83 !important; background: #3b301a !important; }
.dark .review-flag--slow { color: #97d7dc !important; background: #17383c !important; }
.dark .answer-evidence--fenbi strong { color: #8ee0b5; }
.dark .result-index--correct, .dark .review-option--correct { border-color: var(--vp-c-divider); color: #a5e7c2; background: #163d2d; }
.dark .result-index--wrong, .dark .review-option--wrong { border-color: var(--vp-c-divider); color: #ffbab1; background: #3c201e; }
@media (max-width: 850px) {
  .intro-card { grid-template-columns: 1fr; }
  .intro-metrics { max-width: 430px; }
  .exam-layout { grid-template-columns: minmax(0, 1fr); }
  .question-nav, .question-card, .timer-pills { position: static; grid-area: auto; max-height: none; }
  .timer-pills { justify-content: flex-start; }
  .timer-pills .timer-pill { flex: 0 1 auto; }
}
@media (max-width: 600px) {
  .retest-shell { padding: var(--space-4) var(--space-3) var(--space-8); }
  .intro-card { gap: var(--space-6); padding: var(--space-6) var(--space-4); border-radius: var(--radius-md); }
  .intro-copy p { font-size: var(--text-sm); }
  .intro-metrics > div { min-height: 72px; padding: var(--space-3) var(--space-1); }
  .intro-metrics span { font-size: var(--text-xs); }
  .how-it-works { grid-template-columns: 1fr; gap: var(--space-2); }
  .how-it-works > div { padding: var(--space-3); }
  .quiz-topbar { align-items: flex-start; flex-direction: column; gap: var(--space-2); }
  .quiz-topbar h1 { font-size: var(--text-lg); }
  .timer-pills { justify-content: flex-start; }
  .timer-pills { gap: var(--space-2); }
  .timer-pill { gap: var(--space-2); padding: var(--space-2) var(--space-3); }
  .timer-pill span { font-size: var(--text-xs); }
  .timer-pill strong { font-size: var(--text-xs); }
  .question-card { padding: var(--space-4) var(--space-3); }
  .question-content { font-size: var(--text-md); line-height: 1.8; }
  .mistake-row { align-items: flex-start; gap: var(--space-3); padding: var(--space-3); }
  .mistake-row__copy > strong { white-space: normal; }
  .mistake-review-button { min-height: var(--target-size); padding: 0 var(--space-3); font-size: var(--text-xs); }
  .mistake-tools { align-items: stretch; flex-direction: column; }
  .mistake-tools input { width: 100%; }
  .mistake-date-group > summary { min-height: 58px; padding: var(--space-3) var(--space-3); }
  .mistake-date-questions { gap: var(--space-2); padding: var(--space-2); }
  .mistake-date-question { padding: var(--space-3); }
  .mistake-date-question__head { align-items: flex-start; }
  .mistake-date-question__head .mistake-review-button { min-height: var(--target-size); }
  .mistake-date-question__stem { font-size: var(--text-xs); }
  .mistake-date-question__options { font-size: var(--text-xs); }
  .history-row, .question-history-row { grid-template-columns: 1fr auto; gap: var(--space-1) var(--space-3); padding: var(--space-3) var(--space-3); }
  .history-row > :nth-child(3), .history-row > :nth-child(4) { justify-self: end; }
  .answer-option { grid-template-columns: 1px 27px minmax(0, 1fr); gap: var(--space-2); padding: var(--space-3) var(--space-2); }
  .answer-letter { width: 26px; height: 26px; }
  .question-card .answer-option__content { font-size: var(--text-md); }
  .question-actions .button { min-height: var(--target-size); padding: 0 var(--space-3); }
  .submit-confirm { align-items: flex-start; flex-direction: column; }
  .submit-confirm > div:last-child { width: 100%; }
  .submit-confirm .button { flex: 1; }
  .module-grid { grid-template-columns: 1fr; }
  .module-results { padding: var(--space-4) var(--space-3); }
  .result-actions { flex-wrap: wrap; }
  .result-actions .button { flex: 1 1 auto; }
  .result-item > summary { gap: var(--space-2); padding: var(--space-3) var(--space-3); }
  .result-summary-copy strong { font-size: var(--text-xs); }
  .result-summary-copy small { font-size: var(--text-xs); }
  .result-detail { padding: 0 var(--space-3) var(--space-4); }
  .history-row { grid-template-columns: 1.2fr 1fr .6fr; padding: var(--space-3) var(--space-3); font-size: var(--text-xs); }
  .history-row > span:last-child { display: none; }
}
@media (prefers-reduced-motion: reduce) {
  .retest-shell *, .retest-shell *::before, .retest-shell *::after { scroll-behavior: auto !important; transition-duration: .01ms !important; }
}
.round-choice { display: flex; align-items: center; flex-wrap: wrap; gap: 12px; margin: 12px 0; }
.round-choice select, .round-choice label { min-height: 44px; display: inline-flex; gap: 8px; align-items: center; font-size: var(--text-sm); max-width: 100%; }
.round-choice select { appearance: auto; padding: 0 12px; color: var(--vp-c-text-1); background: var(--vp-c-bg); border: 1px solid var(--vp-c-divider); border-radius: 8px; }
.question-review-tools { flex-wrap: wrap; }
</style>
