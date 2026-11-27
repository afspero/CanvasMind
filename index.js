// CanvasMind Host 半片：/canvasmind/* 的 JSON 接口、静态资源 + Agent 工具。
// 数据存在本机 JSON 里，模型用 Harness 当前的默认模型，不需要数据库也不需要配置文件。
import { createReadStream } from 'node:fs'
import { stat } from 'node:fs/promises'
import { dirname, extname, join, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'
import { applyOps, compactCanvas, normalizeCanvas, newId } from './ops.js'
import { callModel, chatPrompts, extractJson, modelInfo, modelStatus, normalizeBlueprint, workshopPrompts } from './ai.js'
import { Store } from './store.js'
import { registerCanvasTools } from './tools.js'

const MAX_JSON = 12_000_000
const PREFIX = '/canvasmind'
const ASSETS_DIR = join(dirname(fileURLToPath(import.meta.url)), 'assets')
const MIME = {
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.wasm': 'application/wasm',
}

function json(res, status, body) {
  res.statusCode = status
  res.setHeader('content-type', 'application/json; charset=utf-8')
  res.setHeader('cache-control', 'no-store')
  res.end(JSON.stringify(body))
}

async function readJson(req) {
  const chunks = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    if (size > MAX_JSON) throw Object.assign(new Error('内容太大'), { status: 413 })
    chunks.push(chunk)
  }
  if (!size) return {}
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'))
  } catch {
    throw Object.assign(new Error('请求不是有效的 JSON'), { status: 400 })
  }
}

/** 静态资源：打包好的前端 app 和 Excalidraw 的字体/语言包。 */
async function sendAsset(req, res, name) {
  if (name.includes('..') || name.startsWith('/') || !/^[\w./-]+$/.test(name)) return json(res, 400, { error: '路径无效' })
  const file = normalize(join(ASSETS_DIR, name))
  if (!file.startsWith(ASSETS_DIR)) return json(res, 400, { error: '路径无效' })
  let info
  try {
    info = await stat(file)
  } catch {
    return json(res, 404, { error: '资源不存在' })
  }
  if (!info.isFile()) return json(res, 404, { error: '资源不存在' })
  const type = MIME[extname(file).toLowerCase()]
  if (!type) return json(res, 415, { error: '不支持的资源类型' })
  res.statusCode = 200
  res.setHeader('content-type', type)
  res.setHeader('content-length', info.size)
  res.setHeader('cache-control', 'no-store')
  if (req.method === 'HEAD') return res.end()
  return createReadStream(file).pipe(res)
}

function meta(canvas) {
  return {
    id: canvas.id,
    name: canvas.name,
    version: canvas.version,
    nodes: canvas.nodes.length,
    edges: canvas.edges.length,
    savedAt: canvas.savedAt,
  }
}

function findCanvas(state, id) {
  return (id ? state.canvases.find(row => row.id === id) : null) ?? state.canvases.find(row => row.id === state.activeId) ?? state.canvases[0] ?? null
}

function stamp(canvas) {
  canvas.version += 1
  canvas.savedAt = new Date().toISOString()
  return canvas
}

/** 把一句话交给默认模型，解析成画布操作并落盘。模型不可用时如实说明，不伪造改动。 */
async function chatTurn(ctx, store, body) {
  const message = String(body.message || '').trim()
  if (!message) throw Object.assign(new Error('说点什么再发送'), { status: 400 })
  const selection = Array.isArray(body.selection) ? body.selection.filter(id => typeof id === 'string').slice(0, 40) : []
  const placeAt =
    body.viewport && Number.isFinite(body.viewport.x) && Number.isFinite(body.viewport.y)
      ? { x: Number(body.viewport.x), y: Number(body.viewport.y) }
      : undefined
  const state = await store.read()
  const canvas = findCanvas(state, body.canvasId)
  if (!canvas) throw Object.assign(new Error('还没有画布，先新建一张'), { status: 404 })
  const history = state.chat.filter(row => row.canvasId === canvas.id).slice(-8)
  const { system, user } = chatPrompts(compactCanvas(canvas, { selection }), message, { history, selection })
  let plan
  let engine = 'local'
  let notice = null
  try {
    const { text, model } = await callModel(ctx, { system, user, maxTokens: 2400, signal: AbortSignal.timeout(90_000) })
    engine = model
    try {
      plan = extractJson(text)
      if (typeof plan.reply !== 'string' || !plan.reply.trim()) plan.reply = '处理好了。'
      if (!Array.isArray(plan.ops)) plan.ops = []
    } catch {
      // 模型只回了一段话时，就当普通回答，不算失败。
      plan = { reply: text.trim().slice(0, 1200) || '我没有理解，换个说法试试？', ops: [] }
    }
  } catch (err) {
    notice = `模型暂时用不了：${err.message}`
    plan = { reply: '这次没能连上模型，画布没有改动。可以在 Harness 里检查默认模型和账号后再试。', ops: [] }
  }

  const result = await store.mutate(draft => {
    const target = draft.canvases.find(row => row.id === canvas.id)
    if (!target) throw Object.assign(new Error('画布已经不存在了'), { status: 404 })
    const { receipts, errors } = applyOps(target, plan.ops, { placeAt })
    if (receipts.length) stamp(target)
    const at = new Date().toISOString()
    draft.chat.push({ id: newId('c'), at, role: 'user', text: message, canvasId: target.id })
    draft.chat.push({
      id: newId('c'),
      at,
      role: 'assistant',
      text: plan.reply,
      canvasId: target.id,
      engine,
      receipts,
      errors,
      notice,
    })
    draft.chat = draft.chat.slice(-400)
    return { canvas: target, receipts, errors }
  })
  return {
    reply: plan.reply,
    receipts: result.receipts,
    errors: result.errors,
    engine,
    notice,
    canvas: result.canvas,
    model: modelInfo(ctx)?.label ?? null,
    modelOk: modelStatus.ok,
    modelError: modelStatus.error,
  }
}

async function route(ctx, store, req, res) {
  const url = new URL(req.url || '/', 'http://local')
  const path = url.pathname.replace(/^\/canvasmind\/?/, '')
  const method = req.method || 'GET'

  if (method === 'GET' || method === 'HEAD') {
    if (path.startsWith('assets/')) return sendAsset(req, res, path.slice('assets/'.length))
    if (path === 'state') {
      const state = await store.read()
      return json(res, 200, {
        canvases: state.canvases.map(meta),
        activeId: state.activeId,
        model: modelInfo(ctx)?.label ?? null,
        modelOk: modelStatus.ok,
        modelError: modelStatus.error,
        dataDir: store.root,
        lastBoot: state.lastBoot ?? null,
      })
    }
    if (path === 'canvas') {
      const state = await store.read()
      const canvas = findCanvas(state, url.searchParams.get('id') || undefined)
      if (!canvas) return json(res, 404, { error: '还没有画布' })
      return json(res, 200, { canvas, chat: state.chat.filter(row => row.canvasId === canvas.id).slice(-60) })
    }
    if (path === 'board') {
      const state = await store.read()
      return json(res, 200, { board: state.board })
    }
    if (path === 'components') {
      const state = await store.read()
      return json(res, 200, { components: state.components })
    }
    if (path === 'boot') {
      const state = await store.read()
      return json(res, 200, { boot: state.lastBoot ?? null, model: modelInfo(ctx)?.label ?? null })
    }
    return json(res, 404, { error: '接口不存在' })
  }
  if (method !== 'POST') return json(res, 405, { error: '不支持的方法' })

  // 所有写操作都拒绝跨站请求。
  const site = req.headers['sec-fetch-site']
  if (site && site !== 'same-origin' && site !== 'none') return json(res, 403, { error: '拒绝跨站请求' })

  const body = await readJson(req)
  switch (path) {
    case 'canvas': {
      const canvas = await store.mutate(state => {
        const existing = body.id ? state.canvases.find(row => row.id === body.id) : null
        if (existing) {
          const next = normalizeCanvas(body, { id: existing.id, name: existing.name })
          existing.name = next.name
          existing.nodes = next.nodes
          existing.edges = next.edges
          return stamp(existing)
        }
        const created = normalizeCanvas(body)
        const at = new Date().toISOString()
        const row = { ...created, version: 1, createdAt: at, savedAt: at }
        state.canvases.unshift(row)
        state.activeId = row.id
        return row
      })
      return json(res, 200, { canvas, canvases: (await store.read()).canvases.map(meta) })
    }
    case 'canvas/create': {
      const canvas = await store.mutate(state => {
        const created = normalizeCanvas({ name: body.name, nodes: body.nodes, edges: body.edges })
        const at = new Date().toISOString()
        const row = { ...created, version: 1, createdAt: at, savedAt: at }
        state.canvases.unshift(row)
        state.activeId = row.id
        return row
      })
      return json(res, 200, { canvas })
    }
    case 'canvas/rename': {
      const name = String(body.name || '').trim().slice(0, 60)
      if (!name) return json(res, 400, { error: '画布名称不能为空' })
      const canvas = await store.mutate(state => {
        const target = state.canvases.find(row => row.id === body.id)
        if (!target) throw Object.assign(new Error('画布不存在'), { status: 404 })
        target.name = name
        return stamp(target)
      })
      return json(res, 200, { canvas })
    }
    case 'canvas/delete': {
      const state = await store.mutate(draft => {
        const index = draft.canvases.findIndex(row => row.id === body.id)
        if (index < 0) throw Object.assign(new Error('画布不存在'), { status: 404 })
        draft.canvases.splice(index, 1)
        if (draft.activeId === body.id) draft.activeId = draft.canvases[0]?.id ?? null
        draft.chat = draft.chat.filter(row => row.canvasId !== body.id)
        return draft
      })
      return json(res, 200, { canvases: state.canvases.map(meta), activeId: state.activeId })
    }
    case 'canvas/active': {
      await store.mutate(state => {
        if (state.canvases.some(row => row.id === body.id)) state.activeId = body.id
        return state
      })
      return json(res, 200, { ok: true })
    }
    case 'canvas/ops': {
      const result = await store.mutate(state => {
        const target = state.canvases.find(row => row.id === body.id) ?? findCanvas(state)
        if (!target) throw Object.assign(new Error('还没有画布'), { status: 404 })
        const outcome = applyOps(target, body.ops)
        if (outcome.receipts.length) stamp(target)
        return { canvas: target, ...outcome }
      })
      return json(res, 200, result)
    }
    case 'chat':
      return json(res, 200, await chatTurn(ctx, store, body))
    case 'chat/clear': {
      const state = await store.mutate(draft => {
        draft.chat = draft.chat.filter(row => row.canvasId !== body.canvasId)
        return draft
      })
      return json(res, 200, { ok: true, chat: state.chat.filter(row => row.canvasId === body.canvasId) })
    }
    case 'board': {
      const board = await store.mutate(draft => {
        draft.board = {
          elements: Array.isArray(body.board?.elements) ? body.board.elements.slice(0, 5000) : [],
          files: body.board?.files && typeof body.board.files === 'object' ? body.board.files : {},
          appState: body.board?.appState && typeof body.board.appState === 'object' ? body.board.appState : { viewBackgroundColor: '#ffffff' },
          savedAt: new Date().toISOString(),
        }
        return draft.board
      })
      return json(res, 200, { ok: true, savedAt: board.savedAt })
    }
    case 'components': {
      const blueprint = normalizeBlueprint(body.blueprint)
      const component = await store.mutate(state => {
        const at = new Date().toISOString()
        const existing = body.id ? state.components.find(row => row.id === body.id) : null
        if (existing) {
          existing.name = blueprint.name
          existing.description = blueprint.description
          existing.width = blueprint.width
          existing.height = blueprint.height
          existing.background = blueprint.background
          existing.elements = blueprint.elements
          if (blueprint.grid) existing.grid = blueprint.grid
          else delete existing.grid
          existing.version = (existing.version || 1) + 1
          existing.updated_at = at
          return existing
        }
        const row = { ...blueprint, id: newId('cmp'), version: 1, updated_at: at }
        state.components.unshift(row)
        state.components = state.components.slice(0, 200)
        return row
      })
      return json(res, 200, { component })
    }
    case 'components/delete': {
      await store.mutate(state => {
        state.components = state.components.filter(row => row.id !== body.id)
        return state
      })
      return json(res, 200, { ok: true })
    }
    case 'boot': {
      const boot = await store.mutate(draft => {
        draft.lastBoot = {
          at: new Date().toISOString(),
          stage: String(body.stage || 'mount').slice(0, 20),
          version: String(body.version || '').slice(0, 60),
          message: String(body.message || '').slice(0, 600),
          ua: String(body.ua || '').slice(0, 200),
        }
        return draft.lastBoot
      })
      return json(res, 200, { ok: true, boot })
    }
    case 'workshop/generate': {
      const prompt = String(body.prompt || '').trim()
      if (!prompt) return json(res, 400, { error: '先写一句你想做的工具' })
      const current = body.current && typeof body.current === 'object' ? body.current : null
      const { system, user } = workshopPrompts(prompt, current)
      try {
        const { text, model } = await callModel(ctx, { system, user, maxTokens: 6000, signal: AbortSignal.timeout(180_000) })
        const blueprint = normalizeBlueprint(extractJson(text))
        return json(res, 200, { blueprint, model, modelOk: modelStatus.ok, modelError: modelStatus.error })
      } catch (err) {
        const status = err.status || 502
        return json(res, status, { error: err.message, modelOk: modelStatus.ok, modelError: modelStatus.error })
      }
    }
    default:
      return json(res, 404, { error: '接口不存在' })
  }
}

export const name = 'dsh-canvasmind'

export const inject = ['webServer']

export function apply(ctx) {
  const store = new Store()
  ctx.effect(() =>
    ctx.webServer.register({
      kind: 'prefix',
      path: PREFIX,
      handler: async (req, res) => {
        try {
          // 浏览器请求走宿主同一套 Host/Origin 和登录凭证检查；
          // 本机脚本/工具（没有 Origin，可以用 curl 调试）只受 Host 限制。
          const browser = Boolean(req.headers.origin) || Boolean(req.headers['sec-fetch-site'])
          const connection = ctx.get('connection')
          if (browser && typeof connection?.requestRejection === 'function') {
            const rejection = connection.requestRejection({ headers: req.headers })
            if (rejection) return json(res, rejection, { error: '未授权' })
          }
          await route(ctx, store, req, res)
        } catch (err) {
          if (res.headersSent) {
            res.end()
            return
          }
          json(res, err.status || 500, { error: err.message })
        }
      },
    }),
  )
  registerCanvasTools(ctx, store)
  store.read().catch(err => console.warn(`[canvasmind] 读取画布数据失败：${err.message}`))
  console.info(`[canvasmind] 本地画布数据：${store.file}`)
}
