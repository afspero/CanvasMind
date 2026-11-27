# Changelog

## 2.4.1

- 修复首次发布被 npm 转为「待审核 staged 版本」导致 2.4.0 无法覆盖的问题，改用 2.4.1 发布；
- 内容与 2.4.0 完全一致（含 npm 包内的 `assets/`、`dist/` 构建产物）；
- 仓库补齐 `package-lock.json`，`npm install` 结果可复现。

## 2.4.0

- 改名为 **CanvasMind**：包名 `dsh-canvasmind`、HTTP 前缀 `/canvasmind`、数据目录 `$DSH_HOME/canvasmind`；
- 首次启动自动把 `$DSH_HOME/canvas-agent/state.json` 迁移到新目录，旧画布不丢；
- 侧边栏、页签、错误页、助手提示词、工具描述统一改为 CanvasMind。

## 2.3.0

- 开源准备：补 `LICENSE`（MIT）、`.gitignore`、`THIRD_PARTY_NOTICES.md`、本 changelog；
- 包名从 `@local/canvas-agent-plugin` 改为 `dsh-canvasmind`，与 DSH 插件命名保持一致；
- 构建依赖不再写死本机路径：默认从插件目录自己的 `node_modules` 解析，可用
  `CANVAS_AGENT_DEPS` 指向别的 `package.json`；缺依赖时报明确错误；
- 侧边栏 23 种组件各自配上图标（lucide），节点标题栏同步；
- 所有组件支持八向拖拽缩放（四角 + 四边），选中时显示实时 `宽×高`；
- 工坊保存的组件出现在画布左栏「我的组件」，点一下插入实例，内容随节点等比缩放；
- 页脚显示构建号，便于确认刷新后加载的是不是新包。

## 2.2.1

- 画布操作兼容模型写成 `action` / `type` / 漏字段的情况，认不出时给出原始 JSON；
- 对话里新建的节点落在当前视口中心，不再跑到画布最右边；
- `kind` 也可以指定组件类型，不再被当成「文字」。

## 2.2.0

- 项目画布补齐 23 种组件（基础 / 规划 / 资料 / 工具四组），每种有自己的属性字段；
- 课程表按天加课、记账按行加收支；
- 初始画布改为空白，不再预置示例模块。

## 2.1.0

- 画布页 UI 重做（Linear 式壳层 + Notion 式卡片）；
- 新增双击组件就地编辑、清空画布、空状态引导；
- 工坊 AI 生成改走 DSH 默认模型，去掉厂商 / API Key 设置。

## 2.0.0

- 重写为原生 DSH 插件：去掉 Python 后端、MySQL、`settings.json` 与 iframe；
- 数据存 `$DSH_HOME/canvasmind/state.json`，AI 复用 DSH 默认模型；
- 保留 `canvas_list` / `canvas_get` / `canvas_create` / `canvas_export`，新增
  `canvas_update`；
- 迁移旧版 MySQL 里的画布（`export-legacy.mjs` + `migrate.mjs`）。
