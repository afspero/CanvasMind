// 画布数据持久化：$DSH_HOME/canvasmind/state.json。
// 不接数据库、不需要配置文件；桌面端和 Web 端读的是同一份 JSON。
// 两个 Host 进程可能同时运行，所以每次写入前按 mtime 判断是否需要重读。
import { copyFile, mkdir, readFile, rename, stat, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'

export function dshHome(env = process.env) {
  return env.DSH_HOME || join(homedir(), '.dsh')
}

export const DATA_ROOT = join(dshHome(), 'canvasmind')
/** 改名前的数据目录；首次启动时自动搬过来。 */
export const LEGACY_ROOT = join(dshHome(), 'canvas-agent')

const now = () => new Date().toISOString()

/** 首次使用时给一张空白画布：不预置任何示例模块。 */
export function seedState() {
  const at = now()
  const canvas = {
    id: 'canvas-blank',
    name: '未命名画布',
    version: 1,
    createdAt: at,
    savedAt: at,
    nodes: [],
    edges: [],
  }
  return {
    version: 1,
    activeId: canvas.id,
    canvases: [canvas],
    chat: [],
    // 自由白板：一整块 Excalidraw 场景，和项目画布分开存。
    board: { elements: [], files: {}, appState: { viewBackgroundColor: '#ffffff' }, savedAt: null },
    // 组件工坊里保存的组件模板。
    components: [],
    // 最近一次前端挂载记录，用来确认页面确实加载成功。
    lastBoot: null,
  }
}

export function normalizeState(value) {
  const state = value && typeof value === 'object' ? value : {}
  const canvases = Array.isArray(state.canvases) ? state.canvases.filter(row => row && typeof row.id === 'string') : []
  for (const canvas of canvases) {
    canvas.nodes = Array.isArray(canvas.nodes) ? canvas.nodes : []
    canvas.edges = Array.isArray(canvas.edges) ? canvas.edges : []
    canvas.version = Number.isFinite(canvas.version) ? canvas.version : 1
    canvas.name = typeof canvas.name === 'string' && canvas.name.trim() ? canvas.name : '未命名画布'
    canvas.createdAt = canvas.createdAt || canvas.savedAt || now()
    canvas.savedAt = canvas.savedAt || canvas.createdAt
  }
  const activeId = canvases.some(row => row.id === state.activeId) ? state.activeId : canvases[0]?.id ?? null
  const board = state.board && typeof state.board === 'object' ? state.board : {}
  return {
    version: 1,
    activeId,
    canvases,
    chat: Array.isArray(state.chat) ? state.chat.slice(-400) : [],
    board: {
      elements: Array.isArray(board.elements) ? board.elements : [],
      files: board.files && typeof board.files === 'object' ? board.files : {},
      appState: board.appState && typeof board.appState === 'object' ? board.appState : { viewBackgroundColor: '#ffffff' },
      savedAt: typeof board.savedAt === 'string' ? board.savedAt : null,
    },
    components: Array.isArray(state.components) ? state.components : [],
    lastBoot: state.lastBoot && typeof state.lastBoot === 'object' ? state.lastBoot : null,
  }
}

export class Store {
  constructor(root = DATA_ROOT) {
    this.root = root
    this.file = join(root, 'state.json')
    this.state = null
    this.mtimeMs = 0
    this.queue = Promise.resolve()
  }

  async refresh() {
    await mkdir(this.root, { recursive: true })
    let info = null
    try {
      info = await stat(this.file)
    } catch (err) {
      if (err.code !== 'ENOENT') throw err
    }
    // 从旧目录（canvas-agent）搬一次数据，改名不丢画布。
    if (!info && !this.state && this.root !== LEGACY_ROOT) {
      try {
        const legacyFile = join(LEGACY_ROOT, 'state.json')
        await stat(legacyFile)
        await copyFile(legacyFile, this.file)
        info = await stat(this.file)
        console.info(`[canvasmind] 已从 ${LEGACY_ROOT} 迁移画布数据`)
      } catch {
        /* 没有旧数据，按新装处理。 */
      }
    }
    if (!info) {
      if (!this.state) {
        this.state = seedState()
        await this.persist()
      }
      return
    }
    if (this.state && info.mtimeMs === this.mtimeMs) return
    this.state = normalizeState(JSON.parse(await readFile(this.file, 'utf8')))
    this.mtimeMs = info.mtimeMs
  }

  async persist() {
    const tmp = `${this.file}.${process.pid}.tmp`
    await writeFile(tmp, JSON.stringify(this.state))
    await rename(tmp, this.file)
    this.mtimeMs = (await stat(this.file)).mtimeMs
  }

  /** 串行执行，避免同进程内并发写互相覆盖。 */
  run(task) {
    const next = this.queue.then(task, task)
    this.queue = next.catch(() => {})
    return next
  }

  read() {
    return this.run(async () => {
      await this.refresh()
      return this.state
    })
  }

  mutate(fn) {
    return this.run(async () => {
      await this.refresh()
      const result = await fn(this.state)
      await this.persist()
      return result
    })
  }
}
