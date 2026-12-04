import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { createMarkdownRenderer, resolveConfig } from 'vitepress'
import { legacyNavigationRoutes } from '../.vitepress/navigation.mjs'
const root = process.cwd()
const config = await resolveConfig(root, 'build', 'production')
const theme = config.site.themeConfig
const navigationHeadings = JSON.parse(fs.readFileSync(path.join(root, 'data/navigation-headings.json'), 'utf8'))
assert.deepEqual(theme.nav, [], '顶部不应出现第二套分类目录')
assert.equal(theme.aside, false, '右侧目录应合并到左侧')
const canonical = s => decodeURI(s.split('#')[0].replace(/\.html$/, '').replace(/\/index$/, '/').replace(/\/$/, '')) || '/'
const links = new Set()
const visit = items => items.forEach(item => { if (item.link) links.add(canonical(item.link)); if (item.items) visit(item.items) })
visit(theme.sidebar)
const recurse = dir => fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => entry.isDirectory() ? recurse(path.join(dir, entry.name)) : entry.name.endsWith('.md') ? [path.join(dir, entry.name)] : [])
const dirs = ['xingce', 'shenlun', 'cuotiben', 'daily-quizzes', 'retest', 'guide', 'tools', 'share']
const missing = []
let checked = 0
for (const file of dirs.flatMap(dir => recurse(path.join(root, dir)))) {
  const rel = path.relative(root, file).split(path.sep).join('/')
  const key = canonical('/' + rel.replace(/(?:^|\/)index\.md$/, '/').replace(/\.md$/, ''))
  const body = fs.readFileSync(file, 'utf8')
  if ((/search:\s*false/.test(body.slice(0, 500)) && /(location\.replace|http-equiv:\s*refresh)/.test(body.slice(0, 1200))) || key === '/guide' || legacyNavigationRoutes[key] || /(?:answer-evidence|题库维护说明)$/.test(key)) continue
  checked++
  if (!links.has(key)) missing.push(rel)
}
assert.deepEqual(missing, [], '有正式页面未进入统一目录')
for (const url of ['/xingce/空间折叠-公共边与顶点对应','/xingce/大宝小宝言语体系-正文','/xingce/shuliang-guanxi','/shenlun/kiwi-framework','/cuotiben/135题混合卷综合复盘-2026-12-03']) {
  assert.ok(navigationHeadings[url]?.length, `${url} 缺少标题`)
}
const markdown = await createMarkdownRenderer(root, { math: true }, '/xuexi-notes/')
for (const file of ['xingce/空间折叠-公共边与顶点对应.md','xingce/大宝小宝言语体系-正文.md','xingce/shuliang-guanxi.md','shenlun/kiwi-framework.md','cuotiben/135题混合卷综合复盘-2026-12-03.md']) {
  const key = canonical('/' + file.replace(/\.md$/, ''))
  const html = markdown.render(fs.readFileSync(path.join(root, file), 'utf8'))
  for (const heading of navigationHeadings[key]) assert.ok(html.includes(`id="${heading.id}"`), `${file} 的标题锚点失效：${heading.id}`)
}
let originals = 0, detailed = 0
for (const file of recurse(path.join(root, 'xingce/图推图例'))) {
  const text = fs.readFileSync(file, 'utf8')
  for (const match of text.matchAll(/<OriginalFigure\s+([^>]+)\/>/g)) {
    const src = match[1].match(/\bsrc="([^"]+)"/)?.[1]
    const detail = match[1].match(/\bdetail="([^"]+)"/)?.[1]
    assert.ok(src && fs.existsSync(path.join(root, 'public', src.slice(1))), `${file} 的原图不存在`)
    if (detail) { assert.ok(fs.existsSync(path.join(root, 'public', detail.slice(1))), `${file} 的放大图不存在`); detailed++ }
    originals++
  }
}
assert.equal(originals, 62, '原笔记图例的缩放组件数量不一致')
assert.ok(detailed >= 20, '重点局部放大图数量异常')
console.log(`统一目录检查通过：${checked} 个正式页面，${Object.keys(navigationHeadings).length} 页有标题索引；${originals} 张原图可缩放，其中 ${detailed} 张提供局部放大。`)
