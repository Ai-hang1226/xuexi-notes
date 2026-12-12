import fs from 'node:fs'
import path from 'node:path'

// Every newly archived review must either be usable for practice or have an
// explicit, evidence-based reason for deferral. This check runs after both banks
// are built and never fabricates missing questions or answers.
const root = process.cwd()
const read = (name) => JSON.parse(fs.readFileSync(path.join(root, name), 'utf8'))
const records = read('retest/reviewed-questions.json')
const reviews = read('cuotiben/review-catalog.json')
const bank = read('retest/questions.json').questions
const catalogue = read('retest/full-catalog.json').entries
const priority = read('retest/review-priority.json')
const problems = []
// Verify the boundary in both directions after merging question aliases.
const eligibleUrls = new Set(reviews.filter((row) => row.url && row.reviewState
  && !/未作答|待复盘|未(?:单独)?复盘/.test([row.reviewState, ...row.types].join(' '))).map((row) => row.url))
const essays = new Set(read('retest/essay-review.json').essays
  .filter((item) => item.answerUrl && item.analysisUrl && item.sourceKind !== '历史自编题').map((item) => item.id))
const listed = new Set()
for (const entry of catalogue) {
  const reviewed = entry.subject === '申论' ? essays.delete(entry.id)
    : entry.sources.some((source) => eligibleUrls.has(source.url))
  if (!reviewed || ['历史自编', '原卷待答'].includes(entry.status)) problems.push(entry.id + ' 缺少有效复盘')
  if (entry.status !== '可自动判分') continue
  if (!entry.quizId || listed.has(entry.quizId)) problems.push(entry.id + ' 判分题号缺失或重复')
  listed.add(entry.quizId)
}
if (essays.size || bank.length !== listed.size || bank.some((q) => !listed.has(q.id))
    || new Set(bank.map((q) => q.id)).size !== bank.length || priority.questions.some((q) => !listed.has(q.id))) {
  problems.push('复盘目录、判分题目、申论或优先复测范围不一致')
}
if (fs.existsSync(path.join(root, 'public/retest/xingcezhenti-index.json'))) problems.push('旧整库索引不应发布')
const expected = [...records.questions.map((q) => ({ ...q, questionId: q.id })), ...records.existingLinks]
const deferred = new Map((records.deferred || []).map((item) => [item.reviewUrl, item.reason]))
const priorityTypes = new Set(['错题', '猜题', '不确定', '耗时较长'])
const recent = reviews.filter((row) => /^\d{4}-\d{2}-\d{2}$/.test(row.date || '')
  && row.date >= '2026-11-23' && !row.types?.includes('未作答') && !row.types?.includes('待复盘'))
for (const item of recent) {
  const matches = catalogue.filter((entry) => entry.sources?.some((source) => source.url === item.url))
  const usable = matches.filter((entry) => entry.status === '可自动判分' && bank.some((q) => q.id === entry.quizId))
  if (usable.length !== 1 && !String(deferred.get(item.url) || '').trim()) {
    problems.push(`${item.id}: 需接入一个可判分题目，或明确记录待核原因`)
  }
  if (usable.length === 1 && item.types?.some((type) => priorityTypes.has(type))) {
    const mapped = priority.questions.find((q) => q.id === usable[0].quizId && q.reviewUrls.includes(item.url))
    if (!mapped) problems.push(`${item.id}: 未进入对应的优先复测关联`)
    else if (!mapped.reenteredReviewDate || mapped.reenteredReviewDate < item.date) {
      problems.push(`${item.id}: 没有从本次复盘重新计算优先练习`)
    }
  }
}
// Practice titles contain only the module, optional set number and question number.
for (const item of records.questions) {
  const q = bank.find((row) => row.id === item.id)
  const neutralTitle = item.module + ' · ' + (item.practiceGroup || '') + '第' + item.number + '题'
  if (q?.title !== neutralTitle) problems.push(item.id + ': 练习标题含多余提示')
}
for (const item of expected) {
  const q = bank.find((row) => row.id === item.questionId)
  const matches = catalogue.filter((entry) => entry.quizId === item.questionId
    && entry.sources?.some((source) => source.url === item.reviewUrl))
  if (!q || q.correct !== item.correct || q.options?.map((o) => o.label).join('') !== 'ABCD'
      || q.options.some((o) => !String(o.html || '').trim()) || !String(q.stemHtml || '').trim()) {
    problems.push(`${item.questionId}: 题干、选项或答案不完整`)
  }
  if (item.materialKey && (!q?.materialTitle || !String(q?.materialHtml || '').trim())) {
    problems.push(`${item.questionId}: 原题材料缺失`)
  }
  if (matches.length !== 1) problems.push(`${item.questionId}: 复盘关联不唯一`)
}
for (const link of records.existingLinks) {
  const review = reviews.find((row) => row.url === link.reviewUrl)
  const mapped = priority.questions.find((row) => row.id === link.questionId)
  if (review?.types?.some((type) => priorityTypes.has(type)) && /^\d{4}-\d{2}-\d{2}$/.test(review.date || '')
      && (!mapped?.reenteredReviewDate || mapped.reenteredReviewDate < review.date)) {
    problems.push(link.questionId + ': 再次复盘没有更新优先练习起点')
  }
}
for (const [url, reason] of deferred) {
  if (!reviews.some((row) => row.url === url) || !String(reason || '').trim()) problems.push(`${url}: 待核记录缺少有效来源或原因`)
}
if (problems.length) throw new Error('复盘题库检查未通过：\n' + problems.join('\n'))
console.log(`复盘题库检查通过：${recent.length} 条近期复盘已接入或有明确待核原因；${expected.length} 条新题及旧题关联完整。`)
