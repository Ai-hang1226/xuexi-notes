// 旧版同一轮在不同设备上有两种名称和两种编号，统计时按题目和轮次合并。
export function sameRound(row, roundId, questionId) {
  return !!roundId && (row.sessionId === roundId || row.sessionId === roundId + ':' + questionId)
    && ['20题复测', '错题复测'].includes(row.kind)
}

export function slowQuestion(question, milliseconds, category) {
  const kind = /图形推理|图形判断|类比推理|逻辑判断/.test(category) ? category : [question.module, question.type].join(' ')
  if (/图形推理|图形判断/.test(kind)) return milliseconds > 90_000
  if (/类比推理|逻辑判断/.test(kind)) return milliseconds > 60_000
  return false
}

export function practiceView(raw = {}, counts = {}, attempts = []) {
  const rounds = new Map(attempts.map(a => [a.id, new Map((a.answers || []).map(x => [x.id, x]))]))
  const history = {}
  const mistakes = { ...counts }
  let duplicates = 0
  for (const [id, list] of Object.entries(raw)) {
    if (!Array.isArray(list)) continue
    const seen = new Set()
    let excluded = 0
    const valid = []
    for (const row of list) {
      if (!row) continue
      const round = ['错题复测', '20题复测'].includes(row.kind)
      const key = round && row.sessionId?.endsWith?.(':' + id)
        ? row.sessionId.slice(0, -id.length - 1) : row.sessionId
      const original = round && rounds.get(key)?.get(id)
      if (!row.answer && row.answer !== undefined) {
        if (row.isCorrect === false) excluded++
        continue
      }
      if (round && key && seen.has(key)) {
        duplicates++
        if (row.isCorrect === false) excluded++
        continue
      }
      if (round && key) seen.add(key)
      const timed = original && Number.isFinite(original.durationSeconds)
      valid.push(original ? {
        ...row,
        durationSeconds: timed ? original.durationSeconds : null,
        durationScope: timed ? 'question' : 'round',
      } : row)
    }
    history[id] = valid.sort((a, b) => (a.finishedAt || '').localeCompare(b.finishedAt || ''))
    mistakes[id] = Math.max(0, (counts[id] || 0) - excluded, valid.filter(x => x.isCorrect === false).length)
  }
  return { history, mistakes, duplicates }
}

export function roundScore(attempt) {
  return Math.round(100 * Number(attempt.correct || 0) / (Number(attempt.total) || 20))
}

export function essayLength(text) {
  return Array.from(String(text || '').replace(/\s/g, '')).length
}

export const draftKey = 'xuexi-notes:retest-draft:v1'
export function getDraft() {
  const draft = JSON.parse(localStorage.getItem(draftKey) || 'null')
  return Array.isArray(draft?.ids) && draft.ids.length && draft.ids[draft.index] && draft.clock ? draft : null
}

export function essayLimit(html) {
  const match = String(html || '').replace(/<[^>]+>/g, '').match(/不超过\s*(\d+)\s*字/)
  return match ? Number(match[1]) : null
}
