// 仅使用内存样本及公开题型，运行 node scripts/test-practice-rules.mjs。
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { slowQuestion, practiceView, roundScore, essayLength, essayLimit, sameRound } from '../retest/practice-rules.mjs'
import { practiceSummary, practiceBreakdown, reasonKey } from '../retest/sync/practice-summary.mjs'
import { createQuestionClock } from '../retest/question-clock.js'

const read = file => JSON.parse(fs.readFileSync(new URL('../' + file, import.meta.url), 'utf8'))
const categories = new Map(read('cuotiben/review-catalog.json').map(i => [i.url, i.module]))
let count = 0
for (const question of read('retest/questions.json').questions) {
  const module = categories.get(question.reviewUrl)
  const limit = { 图形推理: 90000, 类比推理: 60000, 逻辑判断: 60000 }[module]
  if (!limit) continue
  assert.equal(slowQuestion(question, limit, module), false)
  assert.equal(slowQuestion(question, limit + 1, module), true)
  count++
}
assert.ok(count > 0)
const first = { sessionId: 'r', kind: '错题复测', answer: 'A', isCorrect: false, durationSeconds: 600 }
const copy = { ...first, sessionId: 'r:q', kind: '20题复测' }
const second = { ...first, sessionId: 's', durationSeconds: 12 }
const blank = { ...first, sessionId: 't', answer: '' }
assert.ok(sameRound(copy, 'r', 'q') && sameRound(first, 'r', 'q') && !sameRound(second, 'r', 'q'))
const rows = [first, copy, second, blank]
const view = practiceView({ q: rows }, { q: 4 }, [{ id: 'r', answers: [{ id: 'q' }] }])
assert.equal(rows.length, 4)
assert.equal(view.history.q.length, 2)
assert.equal(view.history.q[0].durationSeconds, null)
assert.equal(view.mistakes.q, 2)
assert.equal(roundScore({ correct: 1, total: 20 }), 5)

const item = { id: 'q', module: '图形推理', answer: 'A', isCorrect: false }
const records = [
  { id: 'r', kind: 'xingce_round', durationSeconds: 50, answers: [item, blank] },
  { id: 's', kind: 'xingce_single', durationSeconds: 10, answers: [item] },
]
const answers = r => r.answers
const summary = practiceSummary(records, answers)
assert.equal(summary.count, 2)
assert.equal(summary.timed, 1)
assert.equal(summary.mean, 10)
const breakdown = practiceBreakdown(records, answers, { [reasonKey(records[0], item)]: '审题遗漏' })
assert.equal(breakdown.repeated.length, 1)
assert.equal(breakdown.blank, 1)
assert.deepEqual(breakdown.reasons, [['审题遗漏', 1]])

const now = Date.now
let time = 100
try {
  Date.now = () => time
  const clock = createQuestionClock()
  clock.select('a')
  time += 1200
  const saved = clock.times()
  time += 300
  assert.equal(clock.elapsedMs('a'), 1500)
  clock.pause()
  time += 5000
  clock.restore(saved)
  clock.select('a')
  time += 600
  assert.equal(clock.elapsedMs('a'), 1800)
} finally { Date.now = now }
assert.equal(essayLength(' 甲 \n乙。'), 3)
assert.equal(essayLimit('要求：不超过\n200 字。'), 200)
assert.equal(essayLimit('未说明'), null)
console.log('复测规则检查通过，含 ' + count + ' 道计时边界、跨轮去重、空答、错因、续练及字数。')
