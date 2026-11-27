import React from 'react'

/**
 * 兜底错误边界：插件里任何一个渲染异常都上报给 Host（写进 state.json 的 lastBoot），
 * 不把整页变成空白，也让用户能看到一句话原因。
 */
export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props)
    this.state = { error: null }
  }

  static getDerivedStateFromError(error) {
    return { error }
  }

  componentDidCatch(error, info) {
    const message = `${error?.message || error}\n${String(info?.componentStack || '').slice(0, 400)}`
    try {
      fetch('/canvasmind/boot', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ stage: 'error', version: typeof __CANVAS_VERSION__ === 'string' ? __CANVAS_VERSION__ : 'dev', message }),
      }).catch(() => {})
    } catch {
      /* 上报失败不影响兜底界面。 */
    }
  }

  render() {
    if (!this.state.error) return this.props.children
    return (
      <div style={{ padding: 24, display: 'grid', gap: 10, fontSize: 12, lineHeight: 1.7 }}>
        <strong style={{ fontSize: 14 }}>CanvasMind 页面出错了</strong>
        <div>画布数据没有受影响（都在 state.json 里）。可以刷新页面重试；如果一直这样，把下面这段发给助手：</div>
        <pre
          style={{
            margin: 0,
            padding: 10,
            borderRadius: 8,
            border: '1px solid var(--dsw-alias-border-l1)',
            background: 'var(--dsw-alias-bg-layer-1)',
            whiteSpace: 'pre-wrap',
            wordBreak: 'break-word',
            maxHeight: 240,
            overflow: 'auto',
          }}
        >
          {String(this.state.error?.stack || this.state.error?.message || this.state.error)}
        </pre>
        <div>
          <button
            type="button"
            onClick={() => window.location.reload()}
            style={{
              border: '1px solid var(--dsw-alias-border-l1)',
              background: 'var(--dsw-alias-bg-base)',
              color: 'var(--dsw-alias-label-primary)',
              borderRadius: 7,
              padding: '5px 10px',
              font: 'inherit',
              fontSize: 12,
              cursor: 'pointer',
            }}
          >
            刷新页面
          </button>
        </div>
      </div>
    )
  }
}
