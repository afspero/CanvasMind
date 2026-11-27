#!/usr/bin/env node
/**
 * CanvasMind 端到端自检（对着正在运行的 Harness Web 端口跑）。
 *
 *   node smoke.mjs
 *   node smoke.mjs --base http://127.0.0.1:51753
 *   node smoke.mjs --chat          # 顺带验证 AI 能复用 Harness 默认模型
 */
const args = process.argv.slice(2)
const baseIndex = args.indexOf('--base')
const BASE = (baseIndex !== -1 ? args[baseIndex + 1] : process.env.CANVAS_AGENT_BASE) || 'http://127.0.0.1:51753'
const WITH_CHAT = args.includes('--chat')

const results = []
const record = (name, ok, detail = '') => {
  results.push({ name, ok })
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  ${detail}` : ''}`)
}

async function call(method, path, body) {
  const response = await fetch(`${BASE}${path}`, {
    method,
    cache: 'no-store',
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  const text = await response.text()
  let data = null
  try {
    data = JSON.parse(text)
  } catch {
    data = text
  }
  return { status: response.status, data, headers: response.headers }
}

const state = await call('GET', '/canvasmind/state')
record('状态接口', state.status === 200 && Array.isArray(state.data?.canvases), `画布 ${state.data?.canvases?.length ?? '-'} 张`)
record('模型信息可读', state.status === 200 && 'model' in (state.data ?? {}), state.data?.model || '未连接')

const app = await call('GET', '/canvasmind/assets/app/index.js')
const appText = typeof app.data === 'string' ? app.data : ''
record(
  '前端入口可访问',
  app.status === 200 && appText.length > 20000 && /\bexport\b|\bimport\b/.test(appText.slice(0, 4000)),
  `${app.status} ${appText.length} bytes`,
)

const font = await fetch(`${BASE}/canvasmind/assets/excalidraw/fonts/Assistant/Assistant-Regular.woff2`)
const fontBytes = (await font.arrayBuffer()).byteLength
record('Excalidraw 字体可访问', font.status === 200 && fontBytes > 1000, `${fontBytes} bytes`)

const components = await call('GET', '/canvasmind/components')
record('组件库接口', components.status === 200 && Array.isArray(components.data?.components), `${components.data?.components?.length ?? '-'} 个`)

const board = await call('GET', '/canvasmind/board')
record('白板接口', board.status === 200 && board.data?.board && Array.isArray(board.data.board.elements), `元素 ${board.data?.board?.elements?.length ?? '-'} 个`)

// 走一遍「新建 → 保存 → 局部操作 → 读取 → 删除」。
const created = await call('POST', '/canvasmind/canvas', {
  name: '自检画布',
  nodes: [
    { id: 'smoke-a', type: 'module', title: '起点', x: 40, y: 40 },
    { id: 'smoke-b', type: 'task', title: '任务', x: 320, y: 40, status: '待办', priority: '中' },
  ],
  edges: [{ source: 'smoke-a', target: 'smoke-b' }],
})
const canvasId = created.data?.canvas?.id
record('新建画布', created.status === 200 && Boolean(canvasId), `${created.status} ${canvasId ?? ''}`)

const read = await call('GET', `/canvasmind/canvas?id=${encodeURIComponent(canvasId ?? '')}`)
record('读取画布', read.status === 200 && read.data?.canvas?.nodes?.length === 2 && read.data?.canvas?.edges?.length === 1)

const ops = await call('POST', '/canvasmind/canvas/ops', {
  id: canvasId,
  ops: [
    { op: 'add_node', type: 'text', label: '自检节点' },
    { op: 'update_node', id: 'smoke-b', status: '进行中' },
    { op: 'add_edge', source: 'smoke-a', target: 'smoke-b' },
  ],
})
record('局部操作', ops.status === 200 && ops.data?.receipts?.length === 2 && ops.data?.errors?.length === 1, `${ops.data?.receipts?.length ?? 0} 回执 / ${ops.data?.errors?.length ?? 0} 错误`)

const saved = await call('POST', '/canvasmind/canvas', {
  id: canvasId,
  name: '自检画布',
  nodes: read.data.canvas.nodes,
  edges: read.data.canvas.edges,
})
record('整页保存', saved.status === 200 && saved.data?.canvas?.version > 1, `v${saved.data?.canvas?.version ?? '-'}`)

const exported = await call('GET', `/canvasmind/canvas?id=${encodeURIComponent(canvasId ?? '')}`)
const exportedBoard = await call('POST', '/canvasmind/components', {
  blueprint: {
    name: '自检组件',
    width: 400,
    height: 200,
    elements: [{ kind: 'heading', id: 'title', label: '自检标题' }],
  },
})
record('保存组件', exportedBoard.status === 200 && Boolean(exportedBoard.data?.component?.id))
const removedComponent = await call('POST', '/canvasmind/components/delete', { id: exportedBoard.data?.component?.id })
record('删除组件', removedComponent.status === 200)

const removed = await call('POST', '/canvasmind/canvas/delete', { id: canvasId })
record('删除自检画布', removed.status === 200 && !(removed.data?.canvases ?? []).some(row => row.id === canvasId))

if (WITH_CHAT) {
  const chat = await call('POST', '/canvasmind/chat', { message: '用一句话说说这张画布可以怎么用', canvasId: state.data?.canvases?.[0]?.id })
  record('AI 对话复用默认模型', chat.status === 200 && typeof chat.data?.reply === 'string' && chat.data.reply.length > 0, chat.data?.model ?? chat.data?.notice ?? '')
  const workshop = await call('POST', '/canvasmind/workshop/generate', { prompt: '做一个预算计算小工具，输入单价和数量算总价' })
  record('工坊 AI 生成', workshop.status === 200 && Boolean(workshop.data?.blueprint?.elements?.length), `${workshop.data?.blueprint?.elements?.length ?? 0} 个元素`)
}

const failed = results.filter(item => !item.ok)
console.log(`\n${results.length - failed.length}/${results.length} 通过`)
if (failed.length) {
  console.error('失败项：')
  for (const item of failed) console.error(`  - ${item.name}`)
  process.exit(1)
}
