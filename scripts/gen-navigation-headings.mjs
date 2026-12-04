import fs from 'node:fs'
import { createMarkdownRenderer } from 'vitepress'
import { buildHeadingIndex } from '../.vitepress/navigation.mjs'
const index = await buildHeadingIndex(createMarkdownRenderer)
fs.writeFileSync('data/navigation-headings.json', JSON.stringify(index) + '\n')
console.log(`已更新 ${Object.keys(index).length} 个页面的一至三级标题`)
