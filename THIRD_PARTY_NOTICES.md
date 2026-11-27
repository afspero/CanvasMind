# 第三方组件与许可

本插件自身以 MIT 发布（见 `LICENSE`）。下面这些第三方代码/资源会被打包进
`assets/app/`（前端产物），或在构建时复制进 `assets/excalidraw/`。
这些目录都在 `.gitignore` 里，仓库本身不包含它们的副本，构建时从依赖中读取。

## 运行时随前端产物分发

| 组件 | 版本 | 许可证 | 说明 |
| --- | --- | --- | --- |
| React | 19.3.0 | MIT | 画布与工坊的 UI 框架 |
| React DOM | 19.3.0 | MIT | 挂载到插件容器 |
| @excalidraw/excalidraw | 0.18.1 | MIT | 自由白板 |
| lucide-react | 1.49.0 | ISC | 侧边栏与节点的图标 |

## 构建期使用

| 组件 | 版本 | 许可证 |
| --- | --- | --- |
| esbuild | 0.28.2 | MIT |

## 字体与语言包

`node build.mjs` 会从 `@excalidraw/excalidraw` 的产物里复制 `fonts/`、`locales/`、`data/`
到 `assets/excalidraw/`，供白板离线使用（不访问 CDN）。

这些字体（Assistant、Cascadia、Comic Shanns、Excalifont、Liberation、Lilita、
Nunito、Virgil、Xiaolai）分别来自各自的上游项目，绝大多数以 SIL Open Font
License 1.1 发布；语言包来自 Excalidraw 仓库。

- 仓库不提交这些文件（`assets/` 已忽略），只在构建时生成；
- 如果你要把构建产物（例如 npm tarball 或压缩包）分发给别人，请随包附上
  上游的字体许可证文本，或直接从 `@excalidraw/excalidraw` 官方包分发；
- 需要完整合规清单时，以上游仓库的 LICENSE 为准：
  <https://github.com/excalidraw/excalidraw>、<https://github.com/lucide-icons/lucide>、
  <https://github.com/facebook/react>、<https://github.com/evanw/esbuild>。

## 代码来源

- Host 侧（`index.js`、`store.js`、`ops.js`、`ai.js`、`tools.js`）为本插件原创；
- 组件工坊的浏览器 UI（`src/app/workshop/`）移植自作者本人的 `canvas_agent` 项目，
  版权归本项目作者，随本插件一起以 MIT 发布；
- 项目画布与白板壳层（`src/app/canvas/`、`src/app/sketch/`）为本插件原创。
