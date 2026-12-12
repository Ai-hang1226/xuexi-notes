// 核对导航索引链接与页面文件：找出失效链接与未进导航索引的页面。
// 运行：node scripts/check-links.mjs
//
// 直接复用 config.mjs 导出的最终导航索引树（已含 completeSidebar 的自动归类），
// 不再从源码文本里正则提取链接——那样会漏掉自动归类的页面，把它们误报成「未进导航索引」。
import fs from 'node:fs'
import path from 'node:path'
import { studyLinks, subjects } from '../.vitepress/study-nav.mjs'
import { sidebarTree } from '../.vitepress/config.mjs'
import { legacyNavigationRoutes } from '../.vitepress/navigation.mjs'

const root = process.cwd()

const links = []
const walkTree = (items) => items.forEach((item) => {
  if (item.link) links.push(item.link)
  if (item.items) walkTree(item.items)
})
walkTree(sidebarTree)
walkTree(studyLinks)
for (const tabs of Object.values(subjects)) for (const [, link] of tabs) links.push(link)
// 只校验站内链接，外链交给构建与人工
const internal = links.filter((u) => /^\//.test(u))

// 统一用「相对 root 的正斜杠路径」作为页面 URL。
// md 页面与 public 资源分开收集：失效链接要同时校验两者，
// 而「未进导航索引」只该报告 md 页面，PDF / 图片 / JSON 不该出现在那份清单里。
const pages = new Set()
const mdPages = new Set()
const walk = (rel, skip = []) => {
  const abs = path.join(root, rel)
  if (!fs.existsSync(abs)) return
  for (const name of fs.readdirSync(abs)) {
    const relChild = rel === '.' ? name : `${rel}/${name}`
    const absChild = path.join(root, relChild)
    if (fs.statSync(absChild).isDirectory()) {
      if (!skip.includes(name)) walk(relChild, skip)
    } else {
      const url = '/' + relChild.replace(/\\/g, '/')
      if (name.endsWith('.md')) {
        const bare = url.replace(/\.md$/, '')
        const page = bare.endsWith('/index') ? bare.slice(0, -6) || '/' : bare
        pages.add(page)
        mdPages.add(page)
      } else if (rel.startsWith('public')) {
        pages.add(url.replace(/^\/public/, ''))
      }
    }
  }
}
walk('public')
walk('.', ['node_modules', '.git', '.vitepress', 'public', 'data', 'scripts', 'memory'])

const normalized = (u) => u.split('#')[0].split('?')[0].replace(/\/$/, '') || '/'
const exists = (u) => pages.has(u) || pages.has(u + '/index') || pages.has(u + '.html')

const bad = [...new Set(internal)].filter((u) => !exists(normalized(u)))
console.log(`导航索引链接 ${internal.length} 条，去重 ${new Set(internal).size} 条`)
console.log(`失效链接 ${bad.length} 条：`)
bad.forEach((u) => console.log('  ' + u))
if (bad.length) process.exitCode = 1

const missing = [...mdPages]
  .filter((p) => !internal.some((l) => normalized(l) === p))
  .filter((p) => !/^\/(AGENTS|CLAUDE|MEMORY|扩展演示-)/.test(p) && p !== '/')
  .sort()

// 未进导航索引不等于有问题：navigation.mjs 的 completeSidebar 会有意跳过三类页面。
// 这里按同样的规则分类，免得每次都要人工逐条判断。
// （规则与 navigation.mjs 第 50—51 行保持一致，改那边时记得同步这里。）
const classify = (page) => {
  const file = path.join(root, page.replace(/^\//, '') + '.md')
  const body = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : ''
  if (/search:\s*false/.test(body.slice(0, 500)) && /(location\.replace|http-equiv:\s*refresh)/.test(body.slice(0, 1200))) return '重定向存根'
  if (legacyNavigationRoutes[page]) return 'legacy 路由替换页'
  if (page === '/guide' || /(?:answer-evidence|题库维护说明)$/.test(page)) return '刻意排除'
  return '需人工确认'
}
const grouped = new Map()
for (const page of missing) {
  const kind = classify(page)
  if (!grouped.has(kind)) grouped.set(kind, [])
  grouped.get(kind).push(page)
}

console.log(`\n未进导航索引的 md 页面（${missing.length} 条）：`)
for (const kind of ['需人工确认', '重定向存根', 'legacy 路由替换页', '刻意排除']) {
  const list = grouped.get(kind) || []
  if (!list.length) continue
  console.log(`  ${kind}（${list.length}）：`)
  list.forEach((p) => console.log('    ' + p))
}
const needsReview = (grouped.get('需人工确认') || []).length
console.log(needsReview ? `\n有 ${needsReview} 条需要人工确认是否该进导航索引。` : '\n以上均为有意排除，无需处理。')
