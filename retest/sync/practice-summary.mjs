// 只读当前筛选结果。跳过空答、未判分、主观题，不把整卷用时推算成单题用时。
export function practiceSummary(records, questionAnswers) {
  let count = 0, correct = 0, timed = 0, seconds = 0
  const mistakes = new Map()
  for (const record of records) {
    for (const item of questionAnswers(record)) {
      if (!item.answer || typeof item.isCorrect !== 'boolean' || item.isEssay || item.isScored === false) continue
      count++
      if (item.isCorrect) correct++
      else {
        const id = questionId(item)
        if (id) mistakes.set(id, (mistakes.get(id) || 0) + 1)
      }
      const time = record.kind === 'xingce_round' ? item.durationSeconds : (item.durationSeconds ?? record.durationSeconds)
      if (item.durationScope !== 'round' && Number.isFinite(time) && time >= 0) {
        seconds += time
        timed++
      }
    }
  }
  return {
    count, correct, timed,
    rate: count ? Math.round(correct * 100 / count) : null,
    mean: timed ? Math.round(seconds / timed) : null,
    repeated: [...mistakes.values()].filter(n => n >= 2).length,
  }
}

// 同一道题跨入口使用题库编号，错因仍按每次作答单独标注。
function questionId(item) {
  return item.quizId || item.question?.id || item.questionId || item.id
}
export function reasonKey(record, item) {
  return JSON.stringify([record.id, questionId(item)])
}

export function practiceBreakdown(records, answers, reasons) {
  const modules = new Map()
  const errors = new Map()
  const labels = new Map()
  let blank = 0
  for (const record of records) {
    for (const item of answers(record)) {
      if (item.isEssay || item.isScored === false) continue
      if (!item.answer) {
        if (record.kind === 'xingce_round') blank++
        continue
      }
      if (typeof item.isCorrect !== 'boolean') continue
      const module = item.question?.module || item.module || '未记模块'
      if (!modules.has(module)) modules.set(module, [])
      modules.get(module).push({ kind: record.kind, durationSeconds: record.durationSeconds, item })
      if (item.isCorrect) continue
      const id = questionId(item)
      if (!id) continue
      if (!errors.has(id)) errors.set(id, { id, item, count: 0 })
      errors.get(id).count++
      const label = reasons[reasonKey(record, item)]
      if (label) labels.set(label, (labels.get(label) || 0) + 1)
    }
  }
  return {
    blank,
    subjects: [...modules].map(([name, list]) => ({ name, ...practiceSummary(list, row => [row.item]) }))
      .sort((a,b) => b.count - a.count),
    repeated: [...errors.values()].filter(e => e.count >= 2).sort((a,b) => b.count - a.count),
    reasons: [...labels].sort((a,b) => b[1] - a[1]),
  }
}
