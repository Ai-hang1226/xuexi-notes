import { normalizeQuestionText } from '../scripts/xingcezhenti-runtime.mjs'

function textOf(question) {
  return question?.stemHtml || question?.stem || question?.excerpt || ''
}

function imageNames(html) {
  return [...String(html || '').matchAll(/\bsrc\s*=\s*["']([^"']+)["']/gi)]
    .map((match) => match[1].split(/[?#]/)[0].split('/').at(-1))
    .join('|')
}

export function topicFingerprint(question) {
  const stem = textOf(question)
  const options = (question?.options || []).map((option) => option.html || option.text || '').join('')
  const combined = stem + options
  const text = normalizeQuestionText(combined)
  return text ? text + '|' + imageNames(combined) : ''
}

export function buildKnownQuestions(questions, ids = []) {
  const knownIds = new Set(ids.filter(Boolean).map(String))
  const qids = new Set()
  const fingerprints = new Set()
  const stems = new Set()
  for (const question of questions) {
    if (!question) continue
    if (question.id) knownIds.add(String(question.id))
    if (question.quizId) knownIds.add(String(question.quizId))
    if (question.sourceQid) qids.add(String(question.sourceQid))
    const source = [question.source, question.title].filter(Boolean).join(' ')
    const qid = source.match(/\bqid\s*[:：]?\s*(\d+)/i)?.[1]
    if (qid) qids.add(qid)
    const fingerprint = topicFingerprint(question)
    if (fingerprint && (question.options || []).length === 4) fingerprints.add(fingerprint)
    const stem = textOf(question)
    const normalized = normalizeQuestionText(stem)
    // 图推常共用同一句提示，只有题图不同；不能仅凭提示文字判成同一题。
    if (normalized.length >= 24 && !/<img\b/i.test(stem) && !/^(?:从所给|请从|下列图形|从给定)/.test(normalized)) stems.add(normalized)
  }
  return { ids: knownIds, qids, fingerprints, stems }
}

export function topicQuestionIsKnown(question, known) {
  if (known.ids.has(String(question.id || ''))) return true
  if (question.sourceQid && (known.qids.has(String(question.sourceQid)) || known.ids.has(String(question.sourceQid)))) return true
  const fingerprint = topicFingerprint(question)
  if (fingerprint && known.fingerprints.has(fingerprint)) return true
  const stem = textOf(question)
  const normalized = normalizeQuestionText(stem)
  return !!normalized && !/<img\b/i.test(stem) && known.stems.has(normalized)
}
