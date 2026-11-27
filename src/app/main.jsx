import React from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.jsx'
import appCss from './styles.css'
import excalidrawCss from '@excalidraw/excalidraw/index.css'
import workshopCss from './workshop/workshop.css'
import widgetCss from './workshop/widget.css'

const CSS = [appCss, excalidrawCss, workshopCss, widgetCss].filter(Boolean).join('\n')
const STYLE_ID = 'canvasmind-app-styles'

function ensureStyles() {
  let style = document.getElementById(STYLE_ID)
  if (style) return style
  style = document.createElement('style')
  style.id = STYLE_ID
  style.textContent = CSS
  document.head.appendChild(style)
  return style
}

/**
 * 把整个前端挂到宿主给的容器里。
 * 用普通 DOM 而不是 shadow root：Excalidraw 的弹层会 portal 到 body，
 * 而它的样式基本都限定在 `.excalidraw` 下面，不会污染 Harness 界面。
 */
export function mount(container) {
  ensureStyles()
  container.innerHTML = ''
  const host = document.createElement('div')
  host.className = 'ca-app'
  container.appendChild(host)
  const root = createRoot(host)
  root.render(React.createElement(App))
  // 记一笔挂载：Host 会把时间和版本写进 state.json，方便确认页面真的起来了。
  try {
    fetch('/canvasmind/boot', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ stage: 'mount', version: typeof __CANVAS_VERSION__ === 'string' ? __CANVAS_VERSION__ : 'dev', ua: navigator.userAgent }),
    }).catch(() => {})
  } catch {
    /* 自检记录失败不影响使用。 */
  }
  return {
    unmount() {
      try {
        root.unmount()
      } catch {
        /* 已经卸载过。 */
      }
      host.remove()
    },
  }
}
