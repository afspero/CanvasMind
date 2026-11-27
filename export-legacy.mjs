#!/usr/bin/env node
/**
 * 从旧版 Python 后端导出画布（后端还开着时跑一次）。
 * 默认连 8000 端口的 FastAPI；也可以用 --base 指到 Harness 的旧代理。
 *
 *   node export-legacy.mjs
 *   node export-legacy.mjs --api http://127.0.0.1:8000 --out legacy-canvases.json
 */
import { writeFile } from 'node:fs/promises'

const args = process.argv.slice(2)
const pick = flag => {
  const index = args.indexOf(flag)
  return index === -1 ? undefined : args[index + 1]
}
const API = (pick('--api') || process.env.CANVAS_AGENT_API || 'http://127.0.0.1:8000').replace(/\/+$/, '')
const OUT = pick('--out') || new URL('./legacy-canvases.json', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')

const health = await fetch(`${API}/health`).then(response => response.json()).catch(() => null)
if (health?.mode !== 'rules') {
  console.error(`连不上旧的 CanvasMind API（${API}/health）`)
  process.exit(1)
}

const rows = await (await fetch(`${API}/api/canvases`)).json()
const out = []
for (const row of rows) {
  const canvas = await (await fetch(`${API}/api/canvases/${encodeURIComponent(row.id)}`)).json()
  out.push(canvas)
}
await writeFile(OUT, `${JSON.stringify(out, null, 2)}\n`, 'utf8')
console.log(`导出 ${out.length} 张画布 → ${OUT}`)
