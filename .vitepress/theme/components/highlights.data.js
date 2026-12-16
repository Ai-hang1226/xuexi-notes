import fs from 'node:fs'

// 只维护展示顺序和短标题。时间、复盘类型、原文锚点由错题本提供。
const picks = [
  ['2026-11-23-fenbi-a-q3', '平均数增长率的计算'],
  ['2026-12-03-42b1ipr-q86', '四面体的公共棱与端点'],
  ['言语理解专项复盘-2026-10-30-1', '标题填入与文段主旨'],
  ['3vhrt7i-q4', '两个车间的分工问题'],
  ['2026-12-03-42b1ipr-q99', '加强论证的理由选择'],
  ['2026-11-23-fenbi-math-q4', '相同产量下的成本比较'],
  ['2026-12-03-42b1ipr-q34', '语句排序中的指代与转折'],
  ['2026-11-23-fenbi-b-q15', '两期比重的时间范围'],
  ['2026-12-03-42b1ipr-q81', '图形的对称性与笔画'],
  ['2026-12-03-42b1ipr-q94', '真假推理中的信息比对'],
  ['3vhrt7i-q2', '工程问题中的工作与休息'],
  ['言语理解专项复盘-2026-10-17-6', '近义成语辨析'],
  ['资料分析专项复盘-2026-11-02-2', '累计数据与当季数据'],
  ['2026-12-03-42b1ipr-q96', '共用材料中的新增条件'],
  ['2026-12-03-42b1ipr-q88', '平面拼合与图形观察'],
  ['数量关系专项复盘-2026-10-27-13', '夫妻选座与条件概率'],
  ['2026-12-03-42b1ipr-q131', '增长量占比与系数方向'],
  ['3vhmr8k-q2', '外框连接点的位置变化'],
  ['2026-12-03-42b1ipr-q33', '就业话题与选项范围'],
  ['3vhrt7i-q3', '圆锥注水与相似比例'],
]

export default {
  watch: ['../../../cuotiben/review-catalog.json', '../../../retest/questions.json'],
  load() {
    const read = file => JSON.parse(fs.readFileSync(new URL('../../../' + file, import.meta.url), 'utf8'))
    const reviews = new Map(read('cuotiben/review-catalog.json').map(item => [item.id, item]))
    const eligible = new Set(read('retest/questions.json').questions.map(q => q.reviewUrl))
    return picks.flatMap(([id, title]) => {
      const item = reviews.get(id)
      if (!item || !eligible.has(item.url) || item.types.includes('未作答')) return []
      const { module, types, date, seconds, url } = item
      return [{ title, module, types, date, seconds, url }]
    })
  },
}
