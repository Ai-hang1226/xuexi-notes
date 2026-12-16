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
        const id = item.quizId || item.question?.id || item.questionId || item.id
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
