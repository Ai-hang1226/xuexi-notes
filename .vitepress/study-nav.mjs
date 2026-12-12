// 页面归档可持续增长。常用入口只随学习流程调整。
export const studyLinks = [
  { text: '每日测验', link: '/daily-quizzes/' },
  { text: '原题复测', link: '/retest/' },
  { text: '错题本', link: '/cuotiben/' },
  { text: '做题记录', link: '/retest/records' },
  { text: '行测', link: '/xingce/' },
  { text: '申论', link: '/shenlun/' },
  { text: '图解速查', link: '/xingce/图解速查' },
  { text: '工具与资料', link: '/guide/' },
]

export const subjects = {
  行测: [
    ['政治理论', '/guide/zhengzhi'], ['言语理解', '/guide/yanyu'],
    ['数量关系', '/guide/shuliang'], ['判断推理', '/guide/panduan'],
    ['资料分析', '/guide/ziliao'], ['常识判断', '/guide/changshi'],
  ],
  申论: [
    ['归纳概括', '/shenlun/guina-gaikuo'], ['综合分析', '/shenlun/zonghe-fenxi'],
    ['问题对策', '/shenlun/wenti-duice'], ['公文写作', '/shenlun/gongwen-geshi'],
    ['文章写作', '/shenlun/wenzhang-xiezuo'],
  ],
}

export function studySection(route) {
  if (route === '/') return ''
  if (route === '/xingce/图解速查') return '图解速查'
  if (route === '/retest/records' || route === '/shenlun/scores') return '做题记录'
  if (route.startsWith('/retest/')) return '原题复测'
  if (route.startsWith('/cuotiben/')) return '错题本'
  if (route.startsWith('/daily-quizzes/') || route === '/guide/archive') return '每日测验'
  if (route.startsWith('/shenlun/') || route === '/guide/shenlun') return '申论'
  if (route.startsWith('/xingce/') || subjects.行测.some(([, url]) => url === route)) return '行测'
  return '工具与资料'
}
