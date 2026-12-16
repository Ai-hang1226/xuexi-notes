// 只处理排版标记。标题 ID、链接、公式、题库数据和 Markdown 原文均保持原样。
const labels = {
  '✅': '对', '❌': '错', '⭐': '重点', '🆕': '新增',
  '⚠': '注意', '⛔': '限制', '🚫': '注意', '🚨': '提醒',
}
const markers = /[✅❌🔴⭐🆕⚠⛔🚫🚨📋🧠🔗🗣🔢🧩📊🌍🏷📅💡📌🌳🧭🎯✍🧮🔁⚖🔤⏱🗓🔺📁📝🕘🔍✨📖🗄🖼🖨🏠📘📈📚🚩🔑📐⚡🎖📎]/gu

export function readingText(value) {
  return value
    .replace(/([0-9])\uFE0F?\u20E3/gu, (_, n) => '⓪①②③④⑤⑥⑦⑧⑨'[n])
    .replace(/✅\s*(?=真题答案已核验|答案核验说明)/gu, '')
    .replace(/🚫\s*(?=别踩坑)/gu, '')
    .replace(markers, symbol => labels[symbol] || '')
    .replace(/\uFE0F/gu, '')
}

export function readingIcons(md) {
  // 在 Markdown 已分配锚点后处理文字，避免旧收藏失效。
  md.core.ruler.push('reading-icons', state => {
    for (const block of state.tokens) {
      if (block.type === 'fence' && /^(?:text|markdown)?$/.test(block.info.trim())) {
        block.content = readingText(block.content)
      }
      for (const item of block.children || []) {
        if (item.type === 'text' || item.type === 'code_inline') item.content = readingText(item.content)
      }
    }
  })
}
