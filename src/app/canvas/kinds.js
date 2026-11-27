/**
 * 画布节点类型表：24 种组件，分四组。
 * 每种给出默认尺寸、默认数据、可编辑字段，渲染和属性面板都从这里取。
 */

export const KIND_GROUPS = ['基础', '规划', '资料', '工具']

const COMMON_LABEL = { key: 'label', label: '标题', type: 'text' }

export const KINDS = {
  module: {
    label: '模块框',
    hint: '规划功能与结构',
    group: '基础',
    size: { width: 200, height: 96 },
    defaults: () => ({ label: '新模块', description: '说明这个模块负责什么' }),
    fields: [COMMON_LABEL, { key: 'description', label: '说明', type: 'textarea', rows: 3 }],
  },
  text: {
    label: '文字',
    hint: '记录想法和备注',
    group: '基础',
    size: { width: 240, height: 80 },
    defaults: () => ({ label: '写点什么' }),
    fields: [{ key: 'label', label: '文字', type: 'textarea', rows: 3 }],
  },
  task: {
    label: '任务卡片',
    hint: '跟踪执行进度',
    group: '基础',
    size: { width: 240, height: 164 },
    defaults: () => ({ label: '新任务', description: '点击右侧填写任务内容', status: '待办', priority: '中', acceptance: '' }),
    fields: [
      COMMON_LABEL,
      { key: 'description', label: '说明', type: 'textarea', rows: 3 },
      { key: 'status', label: '状态', type: 'select', options: ['待办', '进行中', '已完成'] },
      { key: 'priority', label: '优先级', type: 'select', options: ['低', '中', '高'] },
      { key: 'acceptance', label: '验收标准', type: 'textarea', rows: 2 },
    ],
  },
  group: {
    label: '分组容器',
    hint: '整理相关内容',
    group: '基础',
    size: { width: 420, height: 280 },
    defaults: () => ({ label: '新分组' }),
    fields: [COMMON_LABEL],
  },
  idea: {
    label: '想法记录',
    hint: '先捕捉，后整理',
    group: '基础',
    size: { width: 250, height: 150 },
    defaults: () => ({ label: '新想法', description: '记录一个还在发芽的想法，稍后再把它发展成任务或方案。' }),
    fields: [COMMON_LABEL, { key: 'description', label: '想法', type: 'textarea', rows: 4 }],
  },
  sticky: {
    label: '便签墙',
    hint: '快速头脑风暴',
    group: '基础',
    size: { width: 220, height: 160 },
    defaults: () => ({ label: '便签', content: '先写下来，再决定要不要变成任务。' }),
    fields: [COMMON_LABEL, { key: 'content', label: '内容', type: 'textarea', rows: 5 }],
  },
  kanban: {
    label: '看板',
    hint: '拖动任务推进状态',
    group: '规划',
    size: { width: 420, height: 230 },
    defaults: () => ({ label: '任务看板', content: '待办|需求整理\n进行中|原型设计\n已完成|项目启动' }),
    fields: [COMMON_LABEL, { key: 'content', label: '卡片', type: 'textarea', rows: 5, hint: '每行「状态|卡片」，状态写 待办 / 进行中 / 已完成' }],
  },
  calendar: {
    label: '日历 / 时间线',
    hint: '安排里程碑与日期',
    group: '规划',
    size: { width: 320, height: 210 },
    defaults: () => ({ label: '本周计划', content: '周一|需求梳理\n周三|设计评审\n周五|发布检查' }),
    fields: [COMMON_LABEL, { key: 'content', label: '事项', type: 'textarea', rows: 5, hint: '每行「日期|事项」' }],
  },
  gantt: {
    label: '甘特图',
    hint: '查看工期与依赖',
    group: '规划',
    size: { width: 390, height: 190 },
    defaults: () => ({ label: '项目排期', content: '需求|30\n设计|55\n开发|80' }),
    fields: [COMMON_LABEL, { key: 'content', label: '工期', type: 'textarea', rows: 5, hint: '每行「任务|完成百分比」' }],
  },
  checklist: {
    label: '待办清单',
    hint: '拆分下一步行动',
    group: '规划',
    size: { width: 260, height: 185 },
    defaults: () => ({ label: '行动清单', content: '确认需求\n完成原型\n安排评审' }),
    fields: [COMMON_LABEL, { key: 'content', label: '条目', type: 'textarea', rows: 5, hint: '勾选状态用 ✓ 前缀，点击节点里的圆点也能勾' }],
  },
  pomodoro: {
    label: '番茄钟',
    hint: '安排专注时段',
    group: '规划',
    size: { width: 220, height: 175 },
    defaults: () => ({ label: '专注时段', duration: 25 }),
    fields: [COMMON_LABEL, { key: 'duration', label: '时长（分钟）', type: 'number', min: 1, max: 120 }],
  },
  progress: {
    label: '进度条',
    hint: '记录完成比例',
    group: '规划',
    size: { width: 250, height: 135 },
    defaults: () => ({ label: '项目进度', content: '本周目标', value: 45 }),
    fields: [COMMON_LABEL, { key: 'content', label: '说明', type: 'text' }, { key: 'value', label: '完成比例', type: 'range', min: 0, max: 100 }],
  },
  timetable: {
    label: '课程表',
    hint: '每周课程与上课地点',
    group: '规划',
    size: { width: 640, height: 420 },
    defaults: () => ({ label: '我的课程表', courses: [] }),
    fields: [COMMON_LABEL, { key: 'courses', label: '课程', type: 'courses' }],
  },
  table: {
    label: '表格绘制',
    hint: '汇总结构化信息',
    group: '资料',
    size: { width: 360, height: 210 },
    defaults: () => ({ label: '项目清单', table: '事项|负责人|状态\n需求整理|我|进行中\n设计评审|团队|待办' }),
    fields: [{ key: 'label', label: '标题', type: 'text' }, { key: 'table', label: '表格', type: 'textarea', rows: 6, hint: '一行一行，列用竖线分隔，第一行是表头' }],
  },
  markdown: {
    label: 'Markdown 笔记',
    hint: '写下过程与结论',
    group: '资料',
    size: { width: 310, height: 210 },
    defaults: () => ({ label: '会议笔记', markdown: '## 记录主题\n- 在这里写下关键结论\n- 支持 **重点标记**' }),
    fields: [{ key: 'label', label: '标题', type: 'text' }, { key: 'markdown', label: 'Markdown', type: 'textarea', rows: 7 }],
  },
  meeting: {
    label: '会议纪要',
    hint: '收集结论与决定',
    group: '资料',
    size: { width: 310, height: 195 },
    defaults: () => ({ label: '会议纪要', content: '结论：确定方案方向\n待办：完成原型\n决策：周五评审' }),
    fields: [COMMON_LABEL, { key: 'content', label: '内容', type: 'textarea', rows: 6 }],
  },
  link: {
    label: '链接卡片',
    hint: '收集外部资料',
    group: '资料',
    size: { width: 270, height: 145 },
    defaults: () => ({ label: '参考资料', url: 'https://example.com', content: '在右侧填写资料链接与摘要。' }),
    fields: [COMMON_LABEL, { key: 'url', label: '链接', type: 'url' }, { key: 'content', label: '摘要', type: 'textarea', rows: 3 }],
  },
  image: {
    label: '图片卡片',
    hint: '放置视觉参考',
    group: '资料',
    size: { width: 280, height: 210 },
    defaults: () => ({ label: '参考图片', url: '', content: '填写图片地址，或将它作为视觉参考。' }),
    fields: [COMMON_LABEL, { key: 'url', label: '图片地址', type: 'url' }, { key: 'content', label: '说明', type: 'textarea', rows: 2 }],
  },
  file: {
    label: '文件卡片',
    hint: '关联附件和资料',
    group: '资料',
    size: { width: 270, height: 145 },
    defaults: () => ({ label: '项目附件', url: '', content: '填写文件链接、文件名或附件说明。' }),
    fields: [COMMON_LABEL, { key: 'url', label: '文件链接', type: 'url' }, { key: 'content', label: '说明', type: 'textarea', rows: 3 }],
  },
  custom: {
    label: '自定义组件',
    hint: '自由定义字段和内容',
    group: '资料',
    size: { width: 280, height: 190 },
    defaults: () => ({ label: '自定义组件', content: '负责人|未分配\n状态|草稿' }),
    fields: [COMMON_LABEL, { key: 'content', label: '字段', type: 'textarea', rows: 5, hint: '每行「字段名|内容」' }],
  },
  calculator: {
    label: '公式 / 计算器',
    hint: '估算预算与工时',
    group: '工具',
    size: { width: 240, height: 150 },
    defaults: () => ({ label: '预算计算', formula: '1200 + 800 * 2' }),
    fields: [COMMON_LABEL, { key: 'formula', label: '公式', type: 'text', hint: '只支持数字和 + - * / 括号' }],
  },
  chart: {
    label: '数据图表',
    hint: '展示关键指标',
    group: '工具',
    size: { width: 290, height: 205 },
    defaults: () => ({ label: '数据概览', content: '42,68,55,84,73', chartType: 'bar' }),
    fields: [
      COMMON_LABEL,
      { key: 'content', label: '数据', type: 'text', hint: '用逗号分隔的数字' },
      { key: 'chartType', label: '图表类型', type: 'select', options: [['bar', '柱状图'], ['line', '折线图'], ['pie', '饼图']] },
    ],
  },
  ledger: {
    label: '记账',
    hint: '收支明细与自动汇总',
    group: '工具',
    size: { width: 460, height: 320 },
    defaults: () => ({ label: '收支记账', currency: 'CNY', entries: [] }),
    fields: [COMMON_LABEL, { key: 'entries', label: '收支', type: 'entries' }],
  },
  widget: {
    label: '我的组件',
    hint: '组件工坊里保存的组件',
    group: '工具',
    size: { width: 460, height: 440 },
    defaults: () => ({ label: '我的组件', widgetTemplate: null, widgetValues: {} }),
    fields: [COMMON_LABEL],
  },
}

export const KIND_NAMES = Object.fromEntries(Object.entries(KINDS).map(([key, meta]) => [key, meta.label]))
export const KIND_COLOR = {
  基础: '#4f6bed',
  规划: '#d98324',
  资料: '#2f9e8f',
  工具: '#8669b8',
}
export const KIND_TYPES = Object.keys(KINDS)

const KIND_ALIAS = { note: 'sticky', card: 'module', paragraph: 'text', todo: 'task', group: 'group' }

export function kindMeta(type) {
  return KINDS[type] ?? KINDS[KIND_ALIAS[type]] ?? KINDS.module
}

export function defaultData(type) {
  return kindMeta(type).defaults()
}

export function defaultSize(type) {
  return kindMeta(type).size
}

const DAYS = ['周一', '周二', '周三', '周四', '周五', '周六', '周日']

/** 课程表 / 记账的行编辑用这个做键，避免 React key 用下标。 */
export function courseKey(course, index) {
  return `${course?.name ?? ''}-${index}`
}

export function emptyCourse() {
  return { name: '新课程', day: '周一', time: '08:00-09:40', location: '', teacher: '', weeks: '' }
}

export function emptyEntry() {
  return { date: new Date().toISOString().slice(0, 10), item: '新收支', category: '其他', direction: 'expense', amount: 0 }
}

export const WEEK_DAYS = DAYS
