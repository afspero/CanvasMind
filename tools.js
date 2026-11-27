// 暴露给 Harness Agent 的画布工具。直接读写插件自己的本地存储，不再经过任何后端服务。
import { mkdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { applyOps, normalizeCanvas, normalizeEdge, normalizeNode } from './ops.js'

const text = value => [{ type: 'text', text: typeof value === 'string' ? value : JSON.stringify(value, null, 2) }]

function summarize(canvas) {
  return {
    id: canvas.id,
    name: canvas.name,
    version: canvas.version,
    nodes: (canvas.nodes || []).length,
    edges: (canvas.edges || []).length,
    saved_at: canvas.savedAt || '',
  }
}

/** 工具把导出文件写到当前会话的工作目录。 */
async function resolveWorkspace(ctx, exec) {
  const workingDirectory = ctx.get('workingDirectory')
  if (workingDirectory !== undefined) {
    if (exec.agent && typeof workingDirectory.ensure === 'function') {
      try {
        return await workingDirectory.ensure(exec.agent, exec.signal)
      } catch {
        /* 退回默认目录。 */
      }
    }
    if (typeof workingDirectory.defaultDirectory === 'string') return workingDirectory.defaultDirectory
  }
  return tmpdir()
}

/** 工具入参比整份画布宽松：允许 x/y、title/text，节点 id 自动补齐。 */
function nodesFrom(input) {
  return (Array.isArray(input) ? input : []).slice(0, 200).map(normalizeNode)
}

function edgesFrom(input, nodeIds) {
  return (Array.isArray(input) ? input : [])
    .slice(0, 400)
    .map((edge, index) => normalizeEdge(edge, nodeIds, index))
    .filter(Boolean)
}

export function registerCanvasTools(ctx, store) {
  const tools = ctx.get('tools')
  if (tools === undefined) return
  const register = definition => ctx.effect(() => tools.register(definition))

  register({
    name: 'canvas_list',
    description:
      'List saved CanvasMind canvases. Returns id, name, version, node/edge counts and saved_at for each canvas. Use the id with canvas_get, canvas_update or canvas_export.',
    parameters: { type: 'object', properties: {}, additionalProperties: false },
    output: {
      schema: {
        type: 'object',
        properties: {
          canvases: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                id: { type: 'string' },
                name: { type: 'string' },
                version: { type: 'integer' },
                nodes: { type: 'integer' },
                edges: { type: 'integer' },
                saved_at: { type: 'string' },
              },
            },
          },
        },
      },
      render: (_args, value) => text(value),
    },
    execute: async () => {
      const state = await store.read()
      return { canvases: state.canvases.map(summarize) }
    },
  })

  register({
    name: 'canvas_get',
    description: 'Read one CanvasMind canvas by id, including its nodes and edges. Use canvas_list first to find the id.',
    parameters: {
      type: 'object',
      properties: { id: { type: 'string', description: 'Canvas id from canvas_list' } },
      required: ['id'],
      additionalProperties: false,
    },
    output: {
      schema: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          name: { type: 'string' },
          version: { type: 'integer' },
          saved_at: { type: 'string' },
          nodes: { type: 'array', items: {} },
          edges: { type: 'array', items: {} },
        },
      },
      render: (_args, value) => text(value),
    },
    execute: async args => {
      const state = await store.read()
      const canvas = state.canvases.find(row => row.id === args.id)
      if (!canvas) throw new Error(`没有 id 为 ${args.id} 的画布`)
      return { ...summarize(canvas), nodes: canvas.nodes, edges: canvas.edges }
    },
  })

  register({
    name: 'canvas_create',
    description:
      'Create a new CanvasMind canvas from a title and simple nodes/edges. Node ids are auto-generated when omitted; edges whose endpoints do not exist are dropped.',
    parameters: {
      type: 'object',
      properties: {
        name: { type: 'string', description: 'Canvas name' },
        nodes: {
          type: 'array',
          description: 'Optional nodes; each has type (module|text|task), title/text, optional id, x/y, and task fields status/priority/acceptance',
          items: {
            type: 'object',
            properties: {
              id: { type: 'string' },
              type: { type: 'string', description: 'Node kind: module, text, task, group, idea, sticky, kanban, calendar, gantt, checklist, pomodoro, progress, timetable, table, markdown, meeting, link, image, file, custom, calculator, chart, ledger' },
              title: { type: 'string' },
              text: { type: 'string' },
              description: { type: 'string' },
              status: { type: 'string' },
              priority: { type: 'string' },
              acceptance: { type: 'string' },
              x: { type: 'number' },
              y: { type: 'number' },
              data: { type: 'object', additionalProperties: true },
            },
            additionalProperties: true,
          },
        },
        edges: {
          type: 'array',
          description: 'Optional edges referencing node ids',
          items: {
            type: 'object',
            properties: { source: { type: 'string' }, target: { type: 'string' }, label: { type: 'string' } },
            required: ['source', 'target'],
            additionalProperties: true,
          },
        },
      },
      required: ['name'],
      additionalProperties: false,
    },
    output: {
      schema: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          name: { type: 'string' },
          version: { type: 'integer' },
          nodes: { type: 'integer' },
          edges: { type: 'integer' },
        },
      },
      render: (_args, value) => text(value),
    },
    execute: async args => {
      const nodes = nodesFrom(args.nodes)
      const edges = edgesFrom(args.edges, new Set(nodes.map(node => node.id)))
      const created = normalizeCanvas({ name: args.name, nodes, edges })
      const canvas = await store.mutate(state => {
        const at = new Date().toISOString()
        const row = { ...created, version: 1, createdAt: at, savedAt: at }
        state.canvases.unshift(row)
        state.activeId = row.id
        return row
      })
      return { id: canvas.id, name: canvas.name, version: canvas.version, nodes: canvas.nodes.length, edges: canvas.edges.length }
    },
  })

  register({
    name: 'canvas_update',
    description:
      'Edit one CanvasMind canvas with a list of ops: add_node/update_node/delete_node/add_edge/delete_edge. Returns receipts, errors and the new counts.',
    parameters: {
      type: 'object',
      properties: {
        id: { type: 'string', description: 'Canvas id from canvas_list' },
        ops: { type: 'array', description: 'Ops to apply, in order', items: { type: 'object', additionalProperties: true } },
      },
      required: ['id', 'ops'],
      additionalProperties: false,
    },
    output: {
      schema: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          receipts: { type: 'array', items: { type: 'object', additionalProperties: true } },
          errors: { type: 'array', items: { type: 'string' } },
          nodes: { type: 'integer' },
          edges: { type: 'integer' },
        },
      },
      render: (_args, value) => text(value),
    },
    execute: async args => {
      const result = await store.mutate(state => {
        const canvas = state.canvases.find(row => row.id === args.id)
        if (!canvas) throw new Error(`没有 id 为 ${args.id} 的画布`)
        const outcome = applyOps(canvas, args.ops)
        if (outcome.receipts.length) {
          canvas.version += 1
          canvas.savedAt = new Date().toISOString()
        }
        return { canvas, ...outcome }
      })
      return {
        id: result.canvas.id,
        receipts: result.receipts,
        errors: result.errors,
        nodes: result.canvas.nodes.length,
        edges: result.canvas.edges.length,
      }
    },
  })

  register({
    name: 'canvas_export',
    description: 'Export one CanvasMind canvas as JSON into the session workspace. Returns the absolute file path.',
    parameters: {
      type: 'object',
      properties: { id: { type: 'string', description: 'Canvas id from canvas_list' } },
      required: ['id'],
      additionalProperties: false,
    },
    output: {
      schema: {
        type: 'object',
        properties: {
          path: { type: 'string' },
          id: { type: 'string' },
          name: { type: 'string' },
          nodes: { type: 'integer' },
          edges: { type: 'integer' },
        },
      },
      render: (_args, value) => text(value),
    },
    execute: async (args, exec) => {
      const state = await store.read()
      const canvas = state.canvases.find(row => row.id === args.id)
      if (!canvas) throw new Error(`没有 id 为 ${args.id} 的画布`)
      const directory = await resolveWorkspace(ctx, exec)
      mkdirSync(directory, { recursive: true })
      const safeId = /^[A-Za-z0-9_-]{1,64}$/.test(canvas.id) ? canvas.id : `canvas-${Date.now()}`
      const target = path.join(directory, `canvas-${safeId}.json`)
      writeFileSync(target, `${JSON.stringify(canvas, null, 2)}\n`, 'utf8')
      return { path: target, ...summarize(canvas) }
    },
  })
}
