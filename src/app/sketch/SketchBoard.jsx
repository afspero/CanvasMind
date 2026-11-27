import React, { useCallback, useEffect, useRef, useState } from 'react'
import { Excalidraw } from '@excalidraw/excalidraw'

const pickAppState = state => ({
  viewBackgroundColor: state?.viewBackgroundColor,
  theme: state?.theme,
  scrollX: state?.scrollX,
  scrollY: state?.scrollY,
})

/**
 * 自由白板：真的 Excalidraw，场景存到 ~/.dsh/canvasmind/state.json（不是 localStorage）。
 */
export default function SketchBoard() {
  const [initialData, setInitialData] = useState(null)
  const [status, setStatus] = useState('正在读取白板…')
  const latest = useRef(null)
  const timer = useRef(undefined)
  const saving = useRef(false)

  useEffect(() => {
    let alive = true
    fetch('/canvasmind/board', { cache: 'no-store' })
      .then(response => response.json())
      .then(data => {
        if (!alive) return
        const board = data?.board ?? {}
        let scene = {
          elements: Array.isArray(board.elements) ? board.elements : [],
          appState: pickAppState(board.appState) ?? { viewBackgroundColor: '#ffffff' },
          files: board.files && typeof board.files === 'object' ? board.files : {},
        }
        let imported = false
        // 旧版的自由白板把场景放在 localStorage（同源 iframe），这里顺手接过来。
        if (!scene.elements.length) {
          try {
            const legacy = JSON.parse(localStorage.getItem('canvas-agent:excalidraw-scene:v1') || 'null')
            if (legacy && Array.isArray(legacy.elements) && legacy.elements.length) {
              scene = {
                elements: legacy.elements,
                appState: pickAppState(legacy.appState) ?? { viewBackgroundColor: '#ffffff' },
                files: legacy.files && typeof legacy.files === 'object' ? legacy.files : {},
              }
              imported = true
            }
          } catch {
            /* 旧数据坏了就当没有。 */
          }
        }
        latest.current = scene
        setInitialData(scene)
        setStatus(imported ? '已导入旧版白板内容' : board.savedAt ? '已保存到本机' : '新白板')
        if (imported) window.setTimeout(save, 400)
      })
      .catch(error => alive && setStatus(`读取失败：${error.message}`))
    return () => {
      alive = false
      window.clearTimeout(timer.current)
    }
  }, [])

  const save = useCallback(() => {
    const scene = latest.current
    if (!scene || saving.current) return
    saving.current = true
    setStatus('保存中…')
    fetch('/canvasmind/board', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        board: { elements: scene.elements, files: scene.files, appState: scene.appState },
      }),
    })
      .then(response => response.json().then(body => ({ ok: response.ok, body })))
      .then(result => setStatus(result.ok ? '已保存到本机' : `保存失败：${result.body?.error || '未知原因'}`))
      .catch(error => setStatus(`保存失败：${error.message}`))
      .finally(() => {
        saving.current = false
      })
  }, [])

  const onChange = useCallback(
    (elements, appState, files) => {
      const scene = { elements, appState: pickAppState(appState), files }
      latest.current = scene
      setStatus('保存中…')
      window.clearTimeout(timer.current)
      timer.current = window.setTimeout(save, 900)
    },
    [save],
  )

  if (!initialData) {
    return <div className="ca-loading">{status}</div>
  }

  return (
    <div className="ca-sketch">
      <div className="ca-sketch-bar">
        <strong>自由白板</strong>
        <span className="ca-muted">随手画、随手记，图形和手写都在本机保存</span>
        <span className="ca-grow" />
        <span className="ca-save-hint">{status}</span>
      </div>
      <div className="ca-sketch-body">
        <Excalidraw key="excalidraw-board" langCode="zh-CN" initialData={initialData} onChange={onChange} />
      </div>
    </div>
  )
}
