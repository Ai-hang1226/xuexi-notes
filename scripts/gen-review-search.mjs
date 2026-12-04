import fs from 'node:fs'
import { createMarkdownRenderer } from 'vitepress'

// Index each recorded question's own section, including its question and discussion.
const catalog = JSON.parse(fs.readFileSync('cuotiben/review-catalog.json', 'utf8'))
const renderer = await createMarkdownRenderer(process.cwd(), { math: true }, '/xuexi-notes/')
const pages = new Map()
const index = {}
for (const question of catalog) {
  const url = new URL(question.url, 'https://example.invalid')
  const path = decodeURIComponent(url.pathname).replace(/^\//, '').replace(/(?:\.md)?$/, '.md')
  if (!pages.has(path)) {
    const lines = fs.readFileSync(path, 'utf8').split(/\r?\n/)
    const headings = renderer.parse(lines.join('\n'), {}).filter(token => token.type === 'heading_open')
      .map(token => ({ id: token.attrGet('id'), line: token.map?.[0], level: Number(token.tag[1]) }))
    pages.set(path, { lines, headings })
  }
  const { lines, headings } = pages.get(path)
  const anchor = decodeURIComponent(url.hash.slice(1))
  const position = headings.findIndex(heading => heading.id === anchor)
  if (position < 0) throw new Error(`Missing review anchor ${question.id}: ${question.url}`)
  const heading = headings[position]
  const next = headings.slice(position + 1).find(item => item.level <= heading.level)
  index[question.id] = lines.slice(heading.line, next?.line ?? lines.length).join('\n')
}
fs.writeFileSync('data/review-search.json', JSON.stringify(index) + '\n')
console.log(`已索引 ${Object.keys(index).length} 条复盘的题干与讨论`)
