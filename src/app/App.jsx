import React, { useCallback, useEffect, useState } from 'react'
import ErrorBoundary from './ErrorBoundary.jsx'
import CanvasBoard from './canvas/CanvasBoard.js'
import SketchBoard from './sketch/SketchBoard.jsx'
import WorkshopWorkspace from './workshop/WorkshopWorkspace.tsx'

const TABS = [
  { id: 'project', label: '项目画布' },
  { id: 'sketch', label: '自由白板' },
  { id: 'workshop', label: '组件工坊' },
]

async function loadComponents() {
  const response = await fetch('/canvasmind/components', { cache: 'no-store' })
  const data = await response.json().catch(() => null)
  if (!response.ok) throw new Error(data?.error || '读取组件库失败')
  return Array.isArray(data?.components) ? data.components : []
}

export default function App() {
  const [tab, setTab] = useState('project')
  const [opened, setOpened] = useState({ project: true, sketch: false, workshop: false })
  const [components, setComponents] = useState([])
  const [model, setModel] = useState(null)

  // 真正渲染完成（effect 跑过）才记一笔：Host 侧看到 stage=app 就说明页面活着。
  useEffect(() => {
    try {
      fetch('/canvasmind/boot', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          stage: 'app',
          version: typeof __CANVAS_VERSION__ === 'string' ? __CANVAS_VERSION__ : 'dev',
          message: `tabs=3 canvas=${document.querySelectorAll('.ca-shell').length}`,
        }),
      }).catch(() => {})
    } catch {
      /* 自检失败不影响使用。 */
    }
  }, [])

  useEffect(() => {
    let alive = true
    loadComponents().then(rows => alive && setComponents(rows)).catch(() => {})
    fetch('/canvasmind/state', { cache: 'no-store' })
      .then(response => response.json())
      .then(data => alive && setModel(data?.model ?? null))
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [])

  const open = useCallback(id => {
    setTab(id)
    setOpened(current => (current[id] ? current : { ...current, [id]: true }))
  }, [])

  return (
    <ErrorBoundary>
      <div className="ca-shell">
      <nav className="ca-tabs" aria-label="画布类型">
        <span className="ca-brand">CanvasMind</span>
        {TABS.map(item => (
          <button
            key={item.id}
            type="button"
            className={tab === item.id ? 'ca-tab is-on' : 'ca-tab'}
            aria-current={tab === item.id}
            onClick={() => open(item.id)}
          >
            {item.label}
          </button>
        ))}
        <span className="ca-grow" />
        <span className="ca-model" title="AI 用 DeepSeek Harness 当前的默认模型，不需要单独填密钥">
          {model ? `模型 ${model}` : '跟随默认模型'}
        </span>
      </nav>
      <div className="ca-body">
        <div className="ca-pane" style={{ display: tab === 'project' ? 'flex' : 'none' }}>
          {opened.project ? <CanvasBoard components={components} onOpenWorkshop={() => open('workshop')} /> : null}
        </div>
        <div className="ca-pane" style={{ display: tab === 'sketch' ? 'flex' : 'none' }}>
          {opened.sketch ? <SketchBoard /> : null}
        </div>
        <div className="ca-pane" style={{ display: tab === 'workshop' ? 'flex' : 'none' }}>
          {opened.workshop ? (
            <WorkshopWorkspace
              templates={components}
              model={model}
              onBack={() => open('project')}
              onSaved={template =>
                setComponents(current => [template, ...current.filter(item => item.id !== template.id)])
              }
              onDeleted={id => setComponents(current => current.filter(item => item.id !== id))}
            />
          ) : null}
        </div>
      </div>
    </div>
    </ErrorBoundary>
  )
}
