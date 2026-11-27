# CanvasMind

[![npm](https://img.shields.io/npm/v/dsh-canvasmind?color=blue)](https://www.npmjs.com/package/dsh-canvasmind)
[![license](https://img.shields.io/badge/license-MIT-green)](LICENSE)
[![dsh-plugin](https://img.shields.io/badge/topic-dsh--plugin-blueviolet)](https://github.com/topics/dsh-plugin)

DeepSeek Harness 的整页画布插件：**项目画布 + 自由白板 + 组件工坊**。

- **不连数据库**：没有 MySQL / Redis / Python 后端，数据就是本机一个 JSON 文件；
- **不要配置文件**：没有 `settings.json`，没有 API 地址、Python 路径这类设置项；
- **复用 DSH 密钥**：画布助手和工坊的 AI 直接用 Harness 当前默认模型，不填任何 API Key；
- 侧边栏 **CanvasMind 画布** 图标进入整页，三个标签页共用一份本地数据。

以 MIT 许可证开源，见 `LICENSE`；第三方依赖与字体说明见 `THIRD_PARTY_NOTICES.md`。

## 截图

**项目画布** —— 23 种组件、拖拽连线、八向缩放，右侧属性面板与画布助手

![项目画布](https://raw.githubusercontent.com/afspero/CanvasMind/main/docs/screenshots/canvas.png)

**自由白板** —— 真的 Excalidraw，场景存在本机

![自由白板](https://raw.githubusercontent.com/afspero/CanvasMind/main/docs/screenshots/whiteboard.png)

**组件工坊** —— 网格排版、AI 生成、保存成组件后可直接放进画布

![组件工坊](https://raw.githubusercontent.com/afspero/CanvasMind/main/docs/screenshots/workshop.png)

## 安装

前置：DeepSeek Harness（Web 端）。

### 从 npm 安装（推荐）

```powershell
dsh plugin --profile web add dsh-canvasmind
```

装完重启 `dsh web`（或刷新已打开的页面），侧边栏出现 **CanvasMind 画布**。
桌面版把 `--profile web` 换成你的 profile 名，例如 `--profile desktop`。

### 从源码安装

```powershell
git clone https://github.com/afspero/CanvasMind.git
cd CanvasMind
npm install          # 只装构建用的 devDependencies
node build.mjs       # 生成 assets/app、assets/excalidraw、dist/client.js
```

然后把整个目录装进 Harness 的 profile：

- 有 `plugin_manager` 工具：`install_bundle`，目标填这个目录的绝对路径；
- 或者在 Harness 的 **Plugins → Add plugin** 里选本地目录。

安装后侧边栏出现 **CanvasMind 画布**，刷新一次 Web 页面即可。

> 仓库里不提交前端构建产物（`assets/`、`dist/`），源码安装时务必先 `node build.mjs`；
> npm 包已包含构建产物，无需自己构建。


## 数据

| 内容 | 位置 |
| --- | --- |
| 画布、对话、白板、组件库 | `$DSH_HOME/canvasmind/state.json`（默认 `C:\Users\<你>\.dsh\canvas-agent\state.json`） |
| 前端产物 | `assets/app/`（构建生成）、`assets/excalidraw/`（Excalidraw 字体与语言包） |

写入用「临时文件 + rename」原子替换；两个 Harness 进程同时开着时按 mtime 自动重读，不会互相覆盖。

## 三个标签页

### 项目画布

原生 React 画布，不嵌 iframe。首次安装只有一张**空白画布**，不预置任何示例模块：

- **基础**：模块框、文字、任务卡片（状态 / 优先级 / 验收标准）、分组容器、想法记录、便签墙
- **规划**：看板、日历 / 时间线、甘特图、待办清单、番茄钟、进度条、课程表
- **资料**：表格绘制、Markdown 笔记、会议纪要、链接卡片、图片卡片、文件卡片、自定义组件
- **工具**：公式 / 计算器、数据图表、记账

每种组件都有自己的属性字段（课程表按天加课、记账按行加收支），节点里还能直接勾清单、拖进度、跑番茄钟、切图表类型。

交互：拖动摆位、从节点右侧圆点拖出连线、八向拖拽缩放（角 + 边）、双击组件就地编辑、
双击空白加文字、空白处拖动平移、滚轮缩放、Delete 删除；改动停下 700ms 自动保存。

右侧「助手」：一句话让它加组件、连线、改内容，改动会显示回执。

### 自由白板

真的 **Excalidraw**（0.18，打包进插件），手写、图形、图片、缩放、导出都在。
场景保存到同一个 `state.json`（不是浏览器 localStorage）。
字体和语言包由插件自己托管在 `/canvasmind/assets/excalidraw/`，运行时不访问 CDN。

### 组件工坊

元素面板、网格 / 自由布局、拖动缩放、交互按钮、计算结果、表格、预览模式。

- **组件库**：保存的模板存在本地 JSON；
- **AI 生成**：一句话需求 → Harness 默认模型 → 可编辑蓝图；
- 保存的组件会出现在画布左栏 **「我的组件」**，点一下插入实例，内容随节点等比缩放。

## Agent 工具

| 工具 | 作用 |
| --- | --- |
| `canvas_list` | 列出画布 id、名称、版本、节点/连线数、保存时间 |
| `canvas_get` | 读取一张画布的节点和连线 |
| `canvas_create` | 用名称 + 节点/连线新建画布 |
| `canvas_update` | 用 ops（add_node/update_node/delete_node/add_edge/delete_edge）改画布 |
| `canvas_export` | 导出画布 JSON 到当前会话工作区 |

## 构建

```powershell
npm install
node build.mjs
```

- 依赖默认从插件目录自己的 `node_modules` 解析（`devDependencies` 已声明 esbuild、React、Excalidraw、lucide）；
- 想复用别的工程已装好的依赖：`$env:CANVAS_AGENT_DEPS='D:\some\project\package.json'; node build.mjs`；
- 产物：`assets/app/index.js` + 拆分 chunk、`assets/excalidraw/`（字体与语言包）、`dist/client.js`（带构建号）；
- 页脚会显示构建号，改完前端重新构建 + 硬刷新即可确认拿到的是新包。

## 接口

| 路径 | 说明 |
| --- | --- |
| `GET /canvasmind/state` | 画布列表、当前画布、模型名与可用状态 |
| `GET /canvasmind/canvas?id=` | 一张画布 + 这张画布的对话 |
| `POST /canvasmind/canvas` | 整页保存 / 新建 |
| `POST /canvasmind/canvas/create` `rename` `delete` `active` `ops` | 画布管理 |
| `POST /canvasmind/chat` | 画布助手（模型 → ops → 落盘） |
| `GET/POST /canvasmind/board` | 白板场景读写 |
| `GET /canvasmind/components` `POST /canvasmind/components` `delete` | 组件库 |
| `POST /canvasmind/workshop/generate` | 工坊 AI 生成蓝图 |
| `GET /canvasmind/assets/*` | 打包好的前端、Excalidraw 字体与语言包 |

### 安全说明

- 服务只监听 `127.0.0.1`，插件路由挂在 Harness 的 Web 端口下；
- **带 `Origin` / `sec-fetch-site` 的浏览器请求**会走宿主同一套 Host/Origin 与登录凭证校验；
- **没有这两个头部的本机脚本请求**（例如 `node smoke.mjs`）不做凭证校验，只受 Host 限制。
  如果你在多人共用的机器上使用，请把这一行为当作本机信任模型对待，或自行删掉这个分支。

## 自检

```powershell
node smoke.mjs --base http://127.0.0.1:<Web 端口>
node smoke.mjs --base http://127.0.0.1:<Web 端口> --chat   # 顺带验证 AI 复用默认模型
```

## 从旧版迁移画布

旧版（MySQL + FastAPI）的画布可以在后端还开着时导出再导入：

```powershell
node export-legacy.mjs --api http://127.0.0.1:8000   # 导出到 ./legacy-canvases.json
node migrate.mjs --base http://127.0.0.1:<Web 端口>   # 导入到本地 state.json
```

## 与旧版（canvas_agent）的差别

- 不再有 Python 后端、静态 iframe、`settings.json`、端口回退与「重启后端」；
- 项目画布是同源 React 页面，主题跟随 Harness（`--dsw-alias-*` token）；
- 白板数据从 localStorage 改成 `state.json`；
- 组件工坊的 AI 改走 Harness 默认模型；
- 旧版 Web 端那套「知识库 / 多智能体对话」没有移植，属于 `canvas_agent` 应用自己的能力。

## 目录

```text
canvas-agent-v2/
├─ index.js / store.js / ops.js / ai.js / tools.js   # Host：路由、存储、模型、工具
├─ src/client.js                                    # 浏览器半片入口（模块加载器）
├─ src/app/                                         # 前端：壳层、画布、白板、工坊
├─ build.mjs                                        # esbuild 构建
├─ smoke.mjs / migrate.mjs / export-legacy.mjs       # 自检与迁移脚本
├─ cordis.patch.yml / package.json / locale / icon.svg
```
