#!/usr/bin/env node
/**
 * 构建浏览器半片：
 *   src/app/main.jsx  →  assets/app/index.js（+ 按需拆分的 chunk）
 *   src/client.js     →  dist/client.js（加构建版本号，供模块加载器使用）
 * 顺便把 Excalidraw 的字体和语言包复制到 assets/excalidraw/，运行时不访问 CDN。
 *
 * 依赖直接复用 canvas_agent 前端工程里已装好的 node_modules（不需要再 npm install）。
 * 可用 CANVAS_AGENT_DEPS 指向别的 package.json 来换一套依赖。
 */
import { cp, mkdir, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = dirname(fileURLToPath(import.meta.url))
// 默认用插件目录自己的依赖；想复用别的工程已装好的包时，把 CANVAS_AGENT_DEPS 指向它的 package.json。
const DEPS = process.env.CANVAS_AGENT_DEPS || join(ROOT, 'package.json')
const require = createRequire(DEPS)
let esbuild
try {
  esbuild = require('esbuild')
} catch {
  console.error('[build] 找不到 esbuild。先在插件目录执行 npm install（devDependencies 已声明），')
  console.error('        或用 CANVAS_AGENT_DEPS=<某工程>/package.json 指向一套装好依赖的目录。')
  process.exit(1)
}

function resolveExcalidraw() {
  const entry = require.resolve('@excalidraw/excalidraw')
  // dist/prod/index.js → 包根目录
  return dirname(dirname(dirname(entry)))
}

async function main() {
  const pkg = JSON.parse(await readFile(join(ROOT, 'package.json'), 'utf8'))
  // 每次构建一个可读的编号，页脚会显示它，方便确认刷新后拿到的是不是新包。
  const buildId = Date.now().toString(36).slice(-6)
  const assetsApp = join(ROOT, 'assets', 'app')
  await rm(assetsApp, { recursive: true, force: true })
  await mkdir(assetsApp, { recursive: true })

  const result = await esbuild.build({
    entryPoints: [join(ROOT, 'src', 'app', 'main.jsx')],
    outdir: assetsApp,
    entryNames: 'index',
    chunkNames: 'chunk-[hash]',
    assetNames: 'asset-[hash]',
    bundle: true,
    splitting: true,
    format: 'esm',
    platform: 'browser',
    target: 'es2020',
    jsx: 'automatic',
    minify: true,
    sourcemap: false,
    metafile: true,
    logLevel: 'info',
    conditions: ['production'],
    nodePaths: [join(dirname(DEPS), 'node_modules')],
    loader: {
      '.css': 'text',
      '.svg': 'text',
      '.png': 'dataurl',
      '.jpg': 'dataurl',
      '.gif': 'dataurl',
    },
    define: {
      'process.env.NODE_ENV': '"production"',
      global: 'globalThis',
      __CANVAS_VERSION__: JSON.stringify(pkg.version ?? 'dev'),
      __CANVAS_BUILD__: JSON.stringify(buildId),
    },
  })

  // Excalidraw 的运行时资源：字体、语言包、素材。
  const excalidrawRoot = resolveExcalidraw()
  const exDist = join(excalidrawRoot, 'dist', 'prod')
  const target = join(ROOT, 'assets', 'excalidraw')
  await rm(target, { recursive: true, force: true })
  for (const name of ['fonts', 'locales', 'data']) {
    try {
      await stat(join(exDist, name))
      await cp(join(exDist, name), join(target, name), { recursive: true })
    } catch {
      console.warn(`[build] 跳过不存在的 Excalidraw 资源：${name}`)
    }
  }

  // 白板固定用中文界面，只需要中英文语言包，其余别打进包里（省 1MB+）。
  try {
    const localesDir = join(target, 'locales')
    for (const file of await readdir(localesDir)) {
      if (!/^(zh-CN|en)(-|\.js)/.test(file)) await rm(join(localesDir, file), { force: true })
    }
  } catch {
    /* 没有 locales 目录就跳过。 */
  }

  const template = await readFile(join(ROOT, 'src', 'client.js'), 'utf8')
  await mkdir(join(ROOT, 'dist'), { recursive: true })
  await writeFile(join(ROOT, 'dist', 'client.js'), template.replaceAll('__APP_VERSION__', buildId), 'utf8')

  const outputs = Object.keys(result.metafile.outputs).length
  console.log(`[build] 完成：${outputs} 个文件，构建号 ${buildId}`)
}

main().catch(error => {
  console.error('[build] 失败：', error.message)
  process.exit(1)
})
