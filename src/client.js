/**
 * CanvasMind 浏览器半片（很小的一层）。
 * 真正的前端在 assets/app/index.js（构建产物，自带 React/Excalidraw），
 * 这里只用模块表提供的 React 注册侧边栏图标和整页容器，再把它挂进来。
 */
window.__ModuleLoader__.load({
  id: 'dsh-canvasmind',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const APP_URL = '/canvasmind/assets/app/index.js?v=__APP_VERSION__'

    // Excalidraw 的字体和语言包由插件自己托管，不走 CDN。
    try {
      window.EXCALIDRAW_ASSET_PATH = '/canvasmind/assets/excalidraw/'
    } catch {
      /* 非浏览器环境忽略。 */
    }

    let appPromise = null
    const loadApp = () => (appPromise || (appPromise = import(APP_URL)))
    const label = () =>
      typeof navigator !== 'undefined' && /^zh/i.test(navigator.language || '') ? 'CanvasMind 画布' : 'CanvasMind'

    function CanvasIcon(props) {
      const size = props && typeof props.size === 'number' ? props.size : 18
      return h(
        'svg',
        {
          viewBox: '0 0 24 24',
          width: size,
          height: size,
          fill: 'none',
          stroke: 'currentColor',
          strokeWidth: 1.6,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
          'aria-hidden': true,
          style: { display: 'block', flex: 'none' },
        },
        h('rect', { x: 3, y: 4.5, width: 18, height: 15, rx: 2.6 }),
        h('path', { d: 'M3 8.5h18' }),
        h('rect', { x: 6, y: 11, width: 5.4, height: 4.2, rx: 1 }),
        h('rect', { x: 13.6, y: 12.4, width: 4.4, height: 3.4, rx: 1 }),
        h('path', { d: 'M11.4 13.1h2.2' }),
      )
    }

    function CanvasPage() {
      const ref = React.useRef(null)
      React.useEffect(() => {
        const node = ref.current
        if (!node) return undefined
        let alive = true
        let handle = null
        loadApp()
          .then(mod => {
            if (!alive || !node) return
            handle = mod.mount(node)
          })
          .catch(err => {
            if (!node) return
            node.textContent = `画布加载失败：${(err && err.message) || err}`
          })
        return () => {
          alive = false
          try {
            handle && handle.unmount()
          } catch {
            /* 卸载异常不影响页面切换。 */
          }
        }
      }, [])
      return h('div', { ref, style: { width: '100%', height: '100%', minHeight: 0, display: 'flex' } })
    }

    return {
      inject: ['slots'],
      apply(ctx) {
        ctx.slots.inject('sidebar.panellist', () =>
          ctx.slots.register({ name: 'sidebar.panellist', id: 'canvasmind', order: 20, label }, CanvasIcon),
        )
        ctx.slots.inject('main', () => ctx.slots.register({ name: 'main', key: 'canvasmind' }, CanvasPage))
      },
    }
  },
})
