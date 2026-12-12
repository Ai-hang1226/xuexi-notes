import fs from 'node:fs'
import path from 'node:path'

// 保留既有知识分类；把新增的正式页面自动补进同一棵目录。
export const legacyNavigationRoutes = {"/xingce/言语体系章节导航": "/xingce/大宝小宝言语体系-正文", "/xingce/数量关系章节导航": "/xingce/shuliang-guanxi", "/xingce/判断推理章节导航": "/xingce/panduan-tuili", "/xingce/资料分析章节导航": "/xingce/ziliao-fenxi", "/xingce/政治理论章节导航": "/xingce/zhengzhi-lilun", "/xingce/常识判断章节导航": "/xingce/changshi-panduan", "/shenlun/五大题型导航": "/shenlun/kiwi-framework"}
const root = process.cwd()
const canonical = (url) => decodeURI((url || '').split('#')[0].split('?')[0])
  .replace(/\.html$/, '').replace(/\/index$/, '/').replace(/\/$/, '') || '/'
const leafTitle = (file) => {
  const body = fs.readFileSync(file, 'utf8')
  const front = body.match(/^---\s*\n([\s\S]*?)\n---/)
  const title = front?.[1].match(/^title:\s*["']?(.+?)["']?\s*$/m)?.[1]
  const heading = body.match(/^#\s+(.+)$/m)?.[1]
  return (title || heading || path.basename(file, '.md')).replace(/[*`]/g, '').trim()
}
const filesBelow = (dir) => !fs.existsSync(dir) ? [] : fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
  const file = path.join(dir, entry.name)
  return entry.isDirectory() ? filesBelow(file) : file.endsWith('.md') ? [file] : []
})
const walk = (items, fn) => items.forEach((item) => { fn(item); if (item.items) walk(item.items, fn) })
const findGroup = (items, prefix) => { let found; walk(items, (item) => { if (!found && item.items && item.text.includes(prefix)) found = item }); return found }
const findExactGroup = (items, text) => { let found; walk(items, (item) => { if (!found && item.items && item.text === text) found = item }); return found }

export function completeSidebar(existing) {
  const groups = structuredClone(existing)
  const pruneLegacy = items => items.filter(item => !item.link || !legacyNavigationRoutes[canonical(item.link)])
    .map(item => item.items ? { ...item, items: pruneLegacy(item.items) } : item)
  const cleaned = pruneLegacy(groups)
  groups.splice(0, groups.length, ...cleaned)
  const xingce = findGroup(groups, '行测')
  const essay = findGroup(groups, '申论')
  const quizzes = findGroup(groups, '每日测验')
  const reviews = findGroup(groups, '错题本')
  const tools = findGroup(groups, '工具与指南')
  xingce.items.unshift({ text: '行测知识入口', link: '/xingce/' })
  // 入口文案与页面自身标题保持一致，避免「题库筛选 / 全部题目」这类近义名互相混淆。
  reviews.items.unshift({ text: '我的复盘题库', link: '/retest/library/' }, { text: '申论复测', link: '/retest/essay' })
  // 地图本身不再另设导航入口；计算器保留在此目录下作为工具。
  tools.items = tools.items.filter(item => item.link !== '/xingce/图解速查')
  const known = new Set(['/'])
  walk(groups, item => { if (item.link) known.add(canonical(item.link)) })
  for (const section of ['xingce', 'shenlun', 'cuotiben', 'daily-quizzes', 'retest', 'guide', 'tools', 'share']) {
    for (const file of filesBelow(path.join(root, section))) {
      const rel = path.relative(root, file).split(path.sep).join('/')
      const link = '/' + rel.replace(/(?:^|\/)index\.md$/, '/').replace(/\.md$/, '')
      const key = canonical(link)
      if (known.has(key)) continue
      const body = fs.readFileSync(file, 'utf8')
      // 兼容跳转页由目标内容承接；不再重复作为另一条目录。
      if (/search:\s*false/.test(body.slice(0, 500)) && /(location\.replace|http-equiv:\s*refresh)/.test(body.slice(0, 1200))) continue
      if (key === '/guide' || legacyNavigationRoutes[key] || /(?:answer-evidence|题库维护说明)$/.test(key)) continue
      const title = leafTitle(file)
      let target
      if (section === 'xingce') {
        const topic = /图|立体|空间折叠/.test(title) ? '图形推理' : /类比/.test(title) ? '类比推理' : /逻辑|定义/.test(title) ? '逻辑判断' : /言语|语句|语病|填空/.test(title) ? '言语理解' : /数量|浓度|椭圆/.test(title) ? '数量关系' : /资料|比重|平均数/.test(title) ? '资料分析' : '行测'
        target = findGroup(xingce.items, topic) || xingce
      } else if (section === 'cuotiben') {
        const topic = /整卷|混合|阶段/.test(title) ? '整卷与阶段' : /资料分析/.test(title) ? '资料分析' : /数量关系/.test(title) ? '数量关系' : /言语|词义/.test(title) ? '言语理解' : /类比/.test(title) ? '类比推理' : /图形/.test(title) ? '图形推理' : /逻辑/.test(title) ? '逻辑判断' : '历史归档'
        target = findGroup(reviews.items, topic) || reviews
      } else if (section === 'daily-quizzes') {
        const date = path.basename(file).match(/^(\d{4})-(\d{2})-(\d{2})/)
        // 先归入已有的日期组（如 11-19 的复盘页应挂在 11-19 下），
        // 找不到日期组再退回月份组；此前只匹配月份组，会把当天页面排到月末。
        const day = date && findExactGroup(quizzes.items, `${date[2]}-${date[3]}`)
        const month = date && findGroup(quizzes.items, `${date[1]} 年 ${Number(date[2])} 月`)
        if (day) target = day
        else if (month) target = month
        else if (date) {
          target = { text: `${date[1]} 年 ${Number(date[2])} 月`, collapsed: true, items: [] }
          quizzes.items.push(target)
        } else target = quizzes
      } else if (section === 'shenlun') target = essay
      else if (section === 'retest') target = reviews
      else target = tools
      target.items.push({ text: title, link })
      known.add(key)
    }
  }
  return [{ text: '首页', link: '/' }, ...groups]
}

// 为其他页面也生成一至三级标题；新页面随每次构建自动纳入。
export async function buildHeadingIndex(createMarkdownRenderer) {
  const renderer = await createMarkdownRenderer(root, { math: true }, '/xuexi-notes/')
  const index = {}
  for (const section of ['xingce', 'shenlun', 'cuotiben', 'daily-quizzes', 'retest', 'guide', 'tools', 'share']) {
    for (const file of filesBelow(path.join(root, section))) {
      const rel = path.relative(root, file).split(path.sep).join('/')
      const link = '/' + rel.replace(/(?:^|\/)index\.md$/, '/').replace(/\.md$/, '')
      if (legacyNavigationRoutes[canonical(link)]) continue
      let source = fs.readFileSync(file, 'utf8').replace(/^\uFEFF?---\s*\r?\n[\s\S]*?\r?\n---\s*(?:\r?\n|$)/, '')
      const tokens = renderer.parse(source, {})
      const headings = []
      for (let i = 0; i < tokens.length; i++) {
        const token = tokens[i]
        if (token.type !== 'heading_open' || !/^h[123]$/.test(token.tag)) continue
        const id = token.attrGet('id')
        const inline = tokens[i + 1]
        const text = inline?.children?.filter(t => ['text', 'code_inline'].includes(t.type)).map(t => t.content).join('') || inline?.content || ''
        if (id && text.trim()) headings.push({ id, text: text.trim(), level: Number(token.tag[1]) })
      }
      if (headings.length) index[canonical(link)] = headings
    }
  }
  return index
}
