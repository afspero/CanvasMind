#!/usr/bin/env node
/**
 * 把旧版（MySQL + FastAPI）画布导入到插件本地存储。
 * 先跑 export-legacy.mjs 导出，或者直接指定已有的导出文件。
 *
 *   node migrate.mjs --base http://127.0.0.1:51753
 *   node migrate.mjs --file legacy-canvases.json
 */
import { readFile } from 'node:fs/promises'

const args = process.argv.slice(2)
const pick = flag => {
  const index = args.indexOf(flag)
  return index === -1 ? undefined : args[index + 1]
}
const BASE = pick('--base') || process.env.CANVAS_AGENT_BASE || 'http://127.0.0.1:51753'
const FILE = pick('--file') || new URL('../canvas-migration/canvases.json', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')

const raw = JSON.parse(await readFile(FILE, 'utf8'))
const list = Array.isArray(raw) ? raw : []
if (!list.length) {
  console.error('导出文件里没有画布')
  process.exit(1)
}

const before = await (await fetch(`${BASE}/canvasmind/state`)).json()
const known = new Set((before.canvases ?? []).map(row => row.id))

let created = 0
for (const canvas of list) {
  if (known.has(canvas.id)) {
    console.log(`跳过已存在：${canvas.name} (${canvas.id})`)
    continue
  }
  const response = await fetch(`${BASE}/canvasmind/canvas`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id: canvas.id, name: canvas.name, nodes: canvas.nodes ?? [], edges: canvas.edges ?? [] }),
  })
  const data = await response.json().catch(() => null)
  if (!response.ok) {
    console.error(`导入失败：${canvas.name} → ${data?.error || response.status}`)
    continue
  }
  created += 1
  console.log(`导入：${data.canvas.name}（${data.canvas.nodes.length} 节点 / ${data.canvas.edges.length} 连线）`)
}

const after = await (await fetch(`${BASE}/canvasmind/state`)).json()
console.log(`\n新导入 ${created} 张，本地现在共 ${after.canvases?.length ?? 0} 张：`)
for (const row of after.canvases ?? []) console.log(`  ${row.id}  ${row.name}  v${row.version}  ${row.nodes} 节点 / ${row.edges} 连线`)
