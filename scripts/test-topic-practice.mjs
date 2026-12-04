import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { buildKnownQuestions, topicQuestionIsKnown } from '../retest/topic-practice.mjs'
import { collectLocalStudyRecords, studyRecordKeys } from '../retest/sync/study-records.js'

const pool = JSON.parse(await readFile(new URL('../retest/topic-practice.json', import.meta.url), 'utf8'))
assert.equal(pool.entries.length, 3)
const byTopic = Object.fromEntries(pool.entries.map((entry) => [entry.topic, entry.question]))
assert.deepEqual(Object.keys(byTopic).sort(), ['average-change', 'one-stroke', 'share-change'])
for (const { question, reviewUrl } of pool.entries) {
  assert.match(question.source, /江苏.*A类.*网友回忆版/)
  assert.match(question.sourceUrl, /ERRRC\/xingcezhenti\/blob\/278984401124db40da5163a31275b8deb9c282f4/)
  assert.ok(question.sourceQid && question.stemHtml && reviewUrl)
  assert.deepEqual(question.options.map((option) => option.label), ['A', 'B', 'C', 'D'])
  assert.ok(question.options.every((option) => option.html))
  assert.match(question.gradingNote, /未逐题与粉笔核对/)
  assert.ok(question.reviewExplanation)
}
assert.equal(byTopic['average-change'].correct, 'D')
assert.deepEqual([40.1 - 47.6, 36.8 - 49.6, 24.6 - 39, 97.9 - 89.5].map((n) => n > 0), [false, false, false, true])
assert.equal(byTopic['share-change'].correct, 'A')
assert.deepEqual([6.4, 9.2, 7.4, 11.6].map((n) => n < 6.6), [true, false, false, false])
for (const topic of ['average-change', 'share-change']) assert.ok(byTopic[topic].materialHtml)
assert.equal(byTopic['one-stroke'].correct, 'C')
assert.equal(byTopic['one-stroke'].materialHtml, '')
const image = await readFile(new URL('../public/retest/topic-practice/qid-11367773.png', import.meta.url))
const imageSha = createHash('sha1').update(`blob ${image.length}\0`).update(image).digest('hex')
assert.equal(imageSha, '525b69f39201ff9815cd27f9bec7f5779dca0e29')

const question = byTopic['average-change']
assert.equal(topicQuestionIsKnown(question, buildKnownQuestions([], [])), false)
assert.equal(topicQuestionIsKnown(question, buildKnownQuestions([{ id: 'other', sourceQid: question.sourceQid }], [])), true)
assert.equal(topicQuestionIsKnown(question, buildKnownQuestions([{ ...question, id: 'other', sourceQid: '' }], [])), true)
const genericGraph = (src) => ({ id: src, stemHtml: `<p>请从四个选项中选出最恰当的一项。</p><img src="${src}">`, options: ['A', 'B', 'C', 'D'].map((label) => ({ label, html: label })) })
assert.equal(topicQuestionIsKnown(genericGraph('a.png'), buildKnownQuestions([genericGraph('b.png')], [])), false)

// 模拟仅保存在本机的真实数据结构，确认登录后的补传能识别两种单题记录。
const memory = new Map()
globalThis.localStorage = { getItem: (key) => memory.get(key) ?? null, setItem: (key, value) => memory.set(key, value) }
const date = '2026-12-01T01:02:03.000Z'
memory.set(studyRecordKeys.quiz, JSON.stringify({ questionHistory: {
  old: [{ kind: '单题复测', sessionId: 'old-id', finishedAt: date }],
  fresh: [{ kind: '同考点真题', sessionId: 'new-id', finishedAt: date }],
} }))
const singles = collectLocalStudyRecords().filter((record) => record.kind === 'xingce_single')
assert.equal(singles.length, 2)
assert.equal(singles.find((record) => record.payload.questionId === 'old').payload.practiceScope, 'retest')
assert.equal(singles.find((record) => record.payload.questionId === 'fresh').payload.practiceScope, 'topic-new')
console.log('同考点真题：题源、材料、去重、图像和单题记录补传检查通过。')
