// 画布操作：节点/连线的规范化与增量修改。Host 路由、工具和 AI 都走同一套。
import { randomUUID } from 'node:crypto'

export const NODE_TYPES = [
  'module', 'text', 'task', 'group', 'idea', 'sticky',
  'kanban', 'calendar', 'gantt', 'checklist', 'pomodoro', 'progress', 'timetable',
  'table', 'markdown', 'meeting', 'link', 'image', 'file', 'custom',
  'calculator', 'chart', 'ledger', 'widget',
]
export const TASK_STATUS = ['待办', '进行中', '已完成']
export const TASK_PRIORITY = ['低', '中', '高']

const SIZE = {
  module: { width: 200, height: 96 },
  text: { width: 240, height: 80 },
  task: { width: 240, height: 164 },
  group: { width: 420, height: 280 },
  idea: { width: 250, height: 150 },
  sticky: { width: 220, height: 160 },
  kanban: { width: 420, height: 230 },
  calendar: { width: 320, height: 210 },
  gantt: { width: 390, height: 190 },
  checklist: { width: 260, height: 185 },
  pomodoro: { width: 220, height: 175 },
  progress: { width: 250, height: 135 },
  timetable: { width: 640, height: 420 },
  table: { width: 360, height: 210 },
  markdown: { width: 310, height: 210 },
  meeting: { width: 310, height: 195 },
  link: { width: 270, height: 145 },
  image: { width: 280, height: 210 },
  file: { width: 270, height: 145 },
  custom: { width: 280, height: 190 },
  calculator: { width: 240, height: 150 },
  chart: { width: 290, height: 205 },
  ledger: { width: 460, height: 320 },
  widget: { width: 460, height: 420 },
}

const TYPE_ALIAS = { note: 'sticky', card: 'module', paragraph: 'text', todo: 'task' }

const TYPE_LABEL = {
  module: '模块框', text: '文字', task: '任务卡片', group: '分组容器', idea: '想法记录', sticky: '便签墙',
  kanban: '看板', calendar: '日历', gantt: '甘特图', checklist: '待办清单', pomodoro: '番茄钟', progress: '进度条', timetable: '课程表',
  table: '表格', markdown: 'Markdown 笔记', meeting: '会议纪要', link: '链接卡片', image: '图片卡片', file: '文件卡片', custom: '自定义组件',
  calculator: '计算器', chart: '数据图表', ledger: '记账', widget: '我的组件',
}

export function newId(prefix) {
  return `${prefix}-${randomUUID().slice(0, 8)}`
}

function text(value) {
  return typeof value === 'string' ? value : ''
}

const DEFAULTS = {
  task: { status: '待办', priority: '中', acceptance: '' },
  pomodoro: { duration: 25 },
  progress: { value: 45, content: '本周目标' },
  chart: { content: '42,68,55,84,73', chartType: 'bar' },
  calculator: { formula: '1200 + 800 * 2' },
  table: { table: '事项|负责人|状态\n需求整理|我|进行中' },
  markdown: { markdown: '## 记录主题\n- 在这里写下关键结论' },
  kanban: { content: '待办|需求整理\n进行中|原型设计\n已完成|项目启动' },
  calendar: { content: '周一|需求梳理\n周三|设计评审' },
  gantt: { content: '需求|30\n设计|55\n开发|80' },
  checklist: { content: '确认需求\n完成原型\n安排评审' },
  custom: { content: '负责人|未分配\n状态|草稿' },
  timetable: { courses: [] },
  ledger: { entries: [], currency: 'CNY' },
}

/** 把任意输入收敛成画布认得的节点；保留 type/position/style 之外的自定义字段。 */
export function normalizeNode(input, index = 0) {
  const raw = input && typeof input === 'object' ? input : {}
  const requested = text(raw.type || raw.kind).toLowerCase()
  const type = TYPE_ALIAS[requested] || (NODE_TYPES.includes(requested) ? requested : 'text')
  const data = { ...(DEFAULTS[type] ?? {}), ...(raw.data && typeof raw.data === 'object' && !Array.isArray(raw.data) ? raw.data : {}) }
  if (raw.title !== undefined) data.label = text(raw.title)
  if (raw.text !== undefined && !data.label) data.label = text(raw.text)
  if (typeof data.label !== 'string' || !data.label) data.label = text(raw.label) || TYPE_LABEL[type] || `节点 ${index + 1}`
  for (const key of ['description', 'content', 'url', 'formula', 'table', 'markdown', 'acceptance']) {
    if (raw[key] !== undefined) data[key] = text(raw[key])
  }
  if (raw.value !== undefined && Number.isFinite(Number(raw.value))) data.value = Number(raw.value)
  if (raw.duration !== undefined && Number.isFinite(Number(raw.duration))) data.duration = Number(raw.duration)
  if (typeof raw.chartType === 'string') data.chartType = raw.chartType
  const position = {
    x: Number.isFinite(raw.position?.x) ? raw.position.x : Number.isFinite(raw.x) ? raw.x : 80 + index * 240,
    y: Number.isFinite(raw.position?.y) ? raw.position.y : Number.isFinite(raw.y) ? raw.y : 120,
  }
  const size = SIZE[type] ?? SIZE.module
  const width = Number.isFinite(raw.style?.width) ? raw.style.width : size.width
  const height = Number.isFinite(raw.style?.height) ? raw.style.height : size.height
  return {
    id: text(raw.id) || newId('node'),
    type,
    position,
    style: { width, height },
    data,
  }
}

export function normalizeEdge(input, nodeIds, index = 0) {
  const raw = input && typeof input === 'object' ? input : {}
  const source = text(raw.source)
  const target = text(raw.target)
  if (!nodeIds.has(source) || !nodeIds.has(target) || source === target) return null
  const edge = { id: text(raw.id) || `edge-${index + 1}`, source, target, type: 'smoothstep' }
  const label = text(raw.label) || text(raw.data?.label)
  if (label) edge.label = label
  return edge
}

/** 直接给出一份可保存的画布内容，供「新建」和「整页保存」用。 */
export function normalizeCanvas(input, { id, name } = {}) {
  const raw = input && typeof input === 'object' ? input : {}
  const nodes = (Array.isArray(raw.nodes) ? raw.nodes : []).slice(0, 500).map(normalizeNode)
  const ids = new Set(nodes.map(node => node.id))
  const edges = (Array.isArray(raw.edges) ? raw.edges : [])
    .slice(0, 800)
    .map((edge, index) => normalizeEdge(edge, ids, index))
    .filter(Boolean)
  return {
    id: text(raw.id) || id || newId('canvas'),
    name: text(name).trim() || text(raw.name).trim() || '未命名画布',
    nodes,
    edges,
  }
}

/** 新节点的默认位置：接在最右一列右边；没有节点就放在原点附近。 */
export function autoPosition(canvas) {
  const nodes = canvas?.nodes ?? []
  if (!nodes.length) return { x: 120, y: 140 }
  let right = -Infinity
  let top = Infinity
  for (const node of nodes) {
    right = Math.max(right, (node.position?.x ?? 0) + (node.style?.width ?? 200))
    top = Math.min(top, node.position?.y ?? 0)
  }
  return { x: Math.round(right + 80), y: Math.round(Number.isFinite(top) ? top : 140) }
}

function pickText(value, max = 4000) {
  return typeof value === 'string' ? value.slice(0, max) : undefined
}

function addNode(canvas, op, placeAt) {
  const type = (op.type ?? op.kind ?? 'module')
  const node = normalizeNode({ ...op, id: text(op.id) || newId('node') }, canvas.nodes.length)
  if (!TYPE_ALIAS[String(type).toLowerCase()] && !NODE_TYPES.includes(String(type).toLowerCase())) node.type = 'module'
  if (!Number.isFinite(op.x) && !Number.isFinite(op.y) && !op.position) {
    if (placeAt && Number.isFinite(placeAt.x) && Number.isFinite(placeAt.y)) {
      // 对话里加节点时，客户端会带上视口中心，落在用户正在看的地方。
      const width = node.style?.width ?? 200
      const height = node.style?.height ?? 96
      let x = Math.round(placeAt.x - width / 2)
      let y = Math.round(placeAt.y - height / 2)
      for (let attempt = 0; attempt < 30; attempt += 1) {
        const clash = canvas.nodes.some(row => Math.abs((row.position?.x ?? 0) - x) < 28 && Math.abs((row.position?.y ?? 0) - y) < 28)
        if (!clash) break
        x += 30
        y += 30
      }
      node.position = { x, y }
    } else {
      node.position = autoPosition(canvas)
    }
  }
  canvas.nodes.push(node)
  return { text: `添加${labelOf(node)}「${node.data.label}」`, target: node.id }
}

function labelOf(node) {
  return TYPE_LABEL[node.type] ?? '组件'
}

function updateNode(canvas, op) {
  const node = canvas.nodes.find(row => row.id === op.id)
  if (!node) return { error: `没有 id 为 ${op.id} 的节点` }
  if (op.type !== undefined) {
    const next = text(op.type).toLowerCase()
    node.type = TYPE_ALIAS[next] || (NODE_TYPES.includes(next) ? next : node.type)
  }
  for (const [key, max] of [
    ['label', 400],
    ['description', 2000],
    ['acceptance', 600],
    ['content', 4000],
    ['table', 4000],
    ['markdown', 4000],
    ['url', 2000],
    ['formula', 400],
  ]) {
    const value = pickText(op[key], max)
    if (value !== undefined) node.data[key] = value
  }
  if (Number.isFinite(op.value)) node.data.value = Math.min(100, Math.max(0, Number(op.value)))
  if (Number.isFinite(op.duration)) node.data.duration = Math.max(1, Math.min(120, Number(op.duration)))
  if (op.status !== undefined && TASK_STATUS.includes(op.status)) node.data.status = op.status
  if (op.priority !== undefined && TASK_PRIORITY.includes(op.priority)) node.data.priority = op.priority
  if (Number.isFinite(op.x) || Number.isFinite(op.y)) {
    node.position = {
      x: Number.isFinite(op.x) ? op.x : node.position.x,
      y: Number.isFinite(op.y) ? op.y : node.position.y,
    }
  }
  return { text: `更新${labelOf(node)}「${node.data.label}」`, target: node.id }
}

function deleteNode(canvas, op) {
  const index = canvas.nodes.findIndex(row => row.id === op.id)
  if (index < 0) return { error: `没有 id 为 ${op.id} 的节点` }
  const [node] = canvas.nodes.splice(index, 1)
  canvas.edges = canvas.edges.filter(edge => edge.source !== node.id && edge.target !== node.id)
  return { text: `删除节点「${node.data?.label ?? node.id}」`, target: node.id }
}

function addEdge(canvas, op) {
  const source = text(op.source) || text(op.from)
  const target = text(op.target) || text(op.to)
  const ids = new Set(canvas.nodes.map(node => node.id))
  if (!ids.has(source)) return { error: `没有 id 为 ${source} 的起点节点` }
  if (!ids.has(target)) return { error: `没有 id 为 ${target} 的终点节点` }
  if (source === target) return { error: '不能把节点连到自己' }
  const exists = canvas.edges.some(edge => edge.source === source && edge.target === target)
  if (exists) return { error: '这两个节点已经连过了' }
  const edge = { id: newId('edge'), source, target, type: 'smoothstep' }
  const label = text(op.label)
  if (label) edge.label = label
  canvas.edges.push(edge)
  return { text: '连接两个节点', target: edge.id }
}

function deleteEdge(canvas, op) {
  const index = canvas.edges.findIndex(row => row.id === op.id)
  if (index < 0) return { error: `没有 id 为 ${op.id} 的连线` }
  canvas.edges.splice(index, 1)
  return { text: '删除连线', target: op.id }
}

const OP_NAMES = ['add_node', 'update_node', 'delete_node', 'add_edge', 'delete_edge', 'connect', 'rename_canvas']

/**
 * 模型有时把 op 写成 action / name / type，甚至干脆漏掉。
 * 这里把能认出来的都收敛成 op 名，认不出才报错。
 */
function opName(op) {
  if (!op || typeof op !== 'object') return ''
  for (const key of ['op', 'action', 'name', 'type_of_op', 'operation']) {
    const value = op[key]
    if (typeof value === 'string' && OP_NAMES.includes(value.trim())) return value.trim()
  }
  for (const key of ['type', 'kind']) {
    const value = op[key]
    if (typeof value === 'string' && OP_NAMES.includes(value.trim())) return value.trim()
  }
  // 有 label/title 又给了节点类型，基本就是「加一个节点」。
  const looksLikeNode = typeof op.label === 'string' || typeof op.title === 'string'
  const nodeType = TYPE_ALIAS[String(op.kind ?? op.type ?? '').toLowerCase()] || String(op.kind ?? op.type ?? '').toLowerCase()
  if (looksLikeNode && NODE_TYPES.includes(nodeType)) return 'add_node'
  return ''
}

/** 就地执行一组操作，返回回执和错误；调用方负责持久化。 */
export function applyOps(canvas, ops, { placeAt } = {}) {
  const receipts = []
  const errors = []
  for (const op of Array.isArray(ops) ? ops.slice(0, 60) : []) {
    const name = opName(op)
    let result
    switch (name) {
      case 'add_node':
        result = addNode(canvas, op, placeAt)
        break
      case 'update_node':
        result = updateNode(canvas, op)
        break
      case 'delete_node':
        result = deleteNode(canvas, op)
        break
      case 'add_edge':
      case 'connect':
        result = addEdge(canvas, op)
        break
      case 'delete_edge':
        result = deleteEdge(canvas, op)
        break
      default:
        result = { error: `不认识的画布操作：${JSON.stringify(op).slice(0, 120)}` }
    }
    if (result?.error) errors.push(result.error)
    else if (result) receipts.push({ text: result.text, target: result.target })
  }
  return { receipts, errors }
}

/** 给模型看的紧凑画布：只保留判断需要的字段，顺带控制 token。 */
export function compactCanvas(canvas, { selection = [] } = {}) {
  const selected = new Set(selection)
  return {
    id: canvas.id,
    name: canvas.name,
    nodes: canvas.nodes.slice(0, 60).map(node => ({
      id: node.id,
      type: node.type,
      label: node.data?.label ?? '',
      description: node.data?.description ?? undefined,
      status: node.data?.status ?? undefined,
      priority: node.data?.priority ?? undefined,
      acceptance: node.data?.acceptance ?? undefined,
      x: Math.round(node.position?.x ?? 0),
      y: Math.round(node.position?.y ?? 0),
      selected: selected.has(node.id) || undefined,
    })),
    edges: canvas.edges.slice(0, 120).map(edge => ({ id: edge.id, source: edge.source, target: edge.target, label: edge.label ?? undefined })),
  }
}
