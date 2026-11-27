/**
 * 项目画布：原生 React 画布页（24 种组件 / 拖动 / 连线 / 缩放 / 属性面板 / 助手）。
 * 数据走 /canvasmind/*，AI 用 Harness 默认模型。
 */
import React from 'react'
import {
  Box,
  Calculator,
  CalendarDays,
  CalendarRange,
  ChartColumn,
  ChartPie,
  FileText,
  Folder,
  GanttChart,
  Gauge,
  Group,
  Image as ImageIcon,
  KanbanSquare,
  LayoutGrid,
  Lightbulb,
  Link as LinkIcon,
  ListChecks,
  ListTodo,
  NotebookPen,
  Paperclip,
  Receipt,
  ScrollText,
  SlidersHorizontal,
  StickyNote,
  Table2,
  Timer as TimerIcon,
  Type as TypeIcon,
  Wallet,
} from 'lucide-react'
import NodeBody from './NodeBody.js'
import {
  KIND_COLOR,
  KIND_GROUPS,
  KIND_NAMES,
  KINDS,
  defaultData,
  defaultSize,
  kindMeta,
  emptyCourse,
  emptyEntry,
  WEEK_DAYS,
} from './kinds.js'

const h = React.createElement
const { useState, useEffect, useRef, useCallback } = React

const MIN_ZOOM = 0.3
const MAX_ZOOM = 2.5
const HANDLE_DIRS = ['n', 's', 'e', 'w', 'nw', 'ne', 'sw', 'se']
const HANDLE_CURSOR = { n: 'ns-resize', s: 'ns-resize', e: 'ew-resize', w: 'ew-resize', nw: 'nwse-resize', se: 'nwse-resize', ne: 'nesw-resize', sw: 'nesw-resize' }
const MIN_SIZE = type => (type === 'widget' ? { width: 220, height: 180 } : { width: 60, height: 36 })
const TASK_STATUS = ['待办', '进行中', '已完成']
const TASK_PRIORITY = ['低', '中', '高']

/** 每个组件一个开放图标库（lucide）里的小图标。 */
const KIND_ICON = {
  module: Box,
  text: TypeIcon,
  task: ListTodo,
  group: Folder,
  idea: Lightbulb,
  sticky: StickyNote,
  kanban: KanbanSquare,
  calendar: CalendarDays,
  gantt: GanttChart,
  checklist: ListChecks,
  pomodoro: TimerIcon,
  progress: Gauge,
  timetable: CalendarRange,
  table: Table2,
  markdown: NotebookPen,
  meeting: ScrollText,
  link: LinkIcon,
  image: ImageIcon,
  file: Paperclip,
  custom: SlidersHorizontal,
  calculator: Calculator,
  chart: ChartColumn,
  ledger: Wallet,
  widget: LayoutGrid,
}
const iconOf = type => KIND_ICON[type] ?? KIND_ICON.module

const newId = prefix => `${prefix}-${Math.random().toString(36).slice(2, 9)}`
const sizeOf = node => ({
  width: node?.style?.width ?? defaultSize(node?.type).width,
  height: node?.style?.height ?? defaultSize(node?.type).height,
})

function autoPosition(canvas) {
  const nodes = canvas?.nodes ?? []
  if (!nodes.length) return { x: 160, y: 160 }
  let right = -Infinity
  let top = Infinity
  for (const node of nodes) {
    right = Math.max(right, (node.position?.x ?? 0) + sizeOf(node).width)
    top = Math.min(top, node.position?.y ?? 0)
  }
  return { x: Math.round(right + 80), y: Math.round(Number.isFinite(top) ? top : 160) }
}

async function api(path, { method = 'GET', body } = {}) {
  const response = await fetch(`/canvasmind${path}`, {
    method,
    cache: 'no-store',
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  const data = await response.json().catch(() => null)
  if (!response.ok) throw new Error(data?.error || `请求失败（HTTP ${response.status}）`)
  return data
}

const timeOf = iso => {
  if (!iso) return '—'
  const date = new Date(iso)
  return Number.isNaN(date.getTime())
    ? '—'
    : `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`
}

function svgIcon(paths, size = 16, strokeWidth = 1.8) {
  return h(
    'svg',
    {
      viewBox: '0 0 24 24',
      width: size,
      height: size,
      fill: 'none',
      stroke: 'currentColor',
      strokeWidth,
      strokeLinecap: 'round',
      strokeLinejoin: 'round',
      'aria-hidden': true,
      style: { display: 'block', flex: 'none' },
    },
    paths.map((d, index) => h('path', { key: index, d })),
  )
}

const ICON = {
  plus: ['M12 5v14', 'M5 12h14'],
  minus: ['M5 12h14'],
  fit: ['M4 9V5h4', 'M20 9V5h-4', 'M4 15v4h4', 'M20 15v4h-4'],
  spark: ['M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z'],
  trash: ['M4 7h16', 'M9 7V5h6v2', 'M6.5 7l.8 12h9.4l.8-12', 'M10 11v5', 'M14 11v5'],
  close: ['M6 6l12 12', 'M18 6L6 18'],
  board: ['M4 4h16v12H4z', 'M9 20h6', 'M12 16v4', 'M8 8h4', 'M8 11h3'],
}

/* ------------------------------------------------------------------ */

function NodeCard({ node, selected, onSelect, onDrag, onLink, onEdit, onResize, update }) {
  const size = sizeOf(node)
  const meta = kindMeta(node.type)
  const data = node.data ?? {}
  const accent = KIND_COLOR[meta.group] ?? '#4f6bed'
  const statusText = node.type === 'task' ? data.status : null
  return h(
    'div',
    {
      'data-node': node.id,
      className: `ca-node ca-node--${node.type}${selected ? ' is-selected' : ''}`,
      style: { left: node.position?.x ?? 0, top: node.position?.y ?? 0, width: size.width, height: size.height, '--ca-accent': accent },
      onPointerDown: event => {
        if (event.button !== 0) return
        if (event.target.closest('[data-anchor]')) return
        // 点节点里的输入框/按钮时不要拖拽，但仍然让右侧面板跟到这个组件。
        if (event.target.closest('input, textarea, select, a, button')) {
          onSelect(node.id)
          return
        }
        onSelect(node.id)
        onDrag(event, node)
      },
      onDoubleClick: event => {
        event.stopPropagation()
        onEdit(node.id)
      },
    },
    h(
      'div',
      { className: 'ca-node-head' },
      h('span', { className: 'ca-node-kind' }, h(iconOf(node.type), { size: 12, strokeWidth: 1.7 }), meta.label),
      selected ? h('span', { className: 'ca-size-badge' }, `${Math.round(size.width)}×${Math.round(size.height)}`) : null,
      statusText
        ? h('span', { className: `ca-pill${statusText === '进行中' ? ' ca-pill--doing' : statusText === '已完成' ? ' ca-pill--done' : ''}` }, statusText)
        : null,
    ),
    node.type === 'text'
      ? h('div', { className: 'ca-node-title ca-node-title--text' }, data.label || '（空）')
      : h('div', { className: 'ca-node-title' }, data.label || '（空）'),
    h('div', { className: 'ca-node-body' }, h(NodeBody, { node, data, update })),
    node.type === 'task' && data.priority
      ? h('div', { className: `ca-node-priority${data.priority === '高' ? ' is-high' : ''}` }, `优先级 ${data.priority}`)
      : null,
    node.type === 'task' && data.acceptance ? h('div', { className: 'ca-node-accept' }, `验收：${data.acceptance}`) : null,
    h('span', {
      'data-anchor': 'out',
      title: '拖到另一个节点上连线',
      className: 'ca-anchor',
      onPointerDown: event => {
        event.stopPropagation()
        event.preventDefault()
        onLink(event, node)
      },
    }),
    ...HANDLE_DIRS.map(dir =>
      h('span', {
        key: dir,
        'data-resize': dir,
        title: '拖动调整大小',
        className: `ca-handle ca-handle--${dir}`,
        onPointerDown: event => onResize(event, node, dir),
      }),
    ),
  )
}

function Edge({ edge, from, to, selected, onSelect }) {
  if (!from || !to) return null
  const a = sizeOf(from)
  const b = sizeOf(to)
  const sx = from.position.x + a.width
  const sy = from.position.y + a.height / 2
  const tx = to.position.x
  const ty = to.position.y + b.height / 2
  const dx = Math.max(40, Math.abs(tx - sx) * 0.5)
  const d = `M ${sx} ${sy} C ${sx + dx} ${sy}, ${tx - dx} ${ty}, ${tx} ${ty}`
  const color = selected ? 'var(--dsw-alias-brand-primary)' : 'var(--dsw-alias-border-l2, #cbd5e1)'
  return h(
    'g',
    { key: edge.id },
    h('path', {
      d,
      fill: 'none',
      stroke: color,
      strokeWidth: selected ? 2.4 : 1.6,
      markerEnd: `url(#${selected ? 'ca-arrow-on' : 'ca-arrow'})`,
      style: { pointerEvents: 'none' },
    }),
    h('path', {
      d,
      fill: 'none',
      stroke: 'transparent',
      strokeWidth: 16,
      style: { pointerEvents: 'stroke', cursor: 'pointer' },
      onPointerDown: event => {
        event.stopPropagation()
        onSelect(edge.id)
      },
    }),
    edge.label
      ? h('text', { x: (sx + tx) / 2, y: (sy + ty) / 2 - 6, textAnchor: 'middle', fontSize: 10, fill: 'var(--dsw-alias-label-secondary)', style: { userSelect: 'none' } }, edge.label)
      : null,
  )
}

/* ---------------- 属性面板 ---------------- */

function CourseEditor({ courses, onChange }) {
  const list = Array.isArray(courses) ? courses : []
  const patch = (index, key, value) => onChange(list.map((row, i) => (i === index ? { ...row, [key]: value } : row)))
  return h(
    'div',
    { className: 'ca-rows' },
    list.map((course, index) =>
      h(
        'div',
        { key: index, className: 'ca-row-card' },
        h('input', { className: 'ca-input', value: course.name ?? '', placeholder: '课程名', onChange: event => patch(index, 'name', event.target.value) }),
        h(
          'div',
          { className: 'ca-row ca-row--tight' },
          h('select', { className: 'ca-select', value: course.day ?? '周一', onChange: event => patch(index, 'day', event.target.value) }, WEEK_DAYS.map(day => h('option', { key: day, value: day }, day))),
          h('input', { className: 'ca-input', value: course.time ?? '', placeholder: '时间', onChange: event => patch(index, 'time', event.target.value) }),
        ),
        h('input', { className: 'ca-input', value: course.location ?? '', placeholder: '地点', onChange: event => patch(index, 'location', event.target.value) }),
        h('button', { type: 'button', className: 'ca-btn ca-btn--sm ca-btn--danger', onClick: () => onChange(list.filter((_, i) => i !== index)) }, '删除这门课'),
      ),
    ),
    h('button', { type: 'button', className: 'ca-btn ca-btn--sm', onClick: () => onChange([...list, emptyCourse()]) }, svgIcon(ICON.plus, 12), '添加课程'),
  )
}

function EntryEditor({ entries, onChange }) {
  const list = Array.isArray(entries) ? entries : []
  const patch = (index, key, value) => onChange(list.map((row, i) => (i === index ? { ...row, [key]: value } : row)))
  return h(
    'div',
    { className: 'ca-rows' },
    list.map((entry, index) =>
      h(
        'div',
        { key: index, className: 'ca-row-card' },
        h(
          'div',
          { className: 'ca-row ca-row--tight' },
          h('input', { className: 'ca-input', type: 'date', value: entry.date ?? '', onChange: event => patch(index, 'date', event.target.value) }),
          h('select', { className: 'ca-select', value: entry.direction ?? 'expense', onChange: event => patch(index, 'direction', event.target.value) },
            h('option', { value: 'expense' }, '支出'),
            h('option', { value: 'income' }, '收入'),
          ),
        ),
        h('input', { className: 'ca-input', value: entry.item ?? '', placeholder: '项目', onChange: event => patch(index, 'item', event.target.value) }),
        h('input', { className: 'ca-input', type: 'number', value: entry.amount ?? 0, onChange: event => patch(index, 'amount', Number(event.target.value) || 0) }),
        h('button', { type: 'button', className: 'ca-btn ca-btn--sm ca-btn--danger', onClick: () => onChange(list.filter((_, i) => i !== index)) }, '删除这条'),
      ),
    ),
    h('button', { type: 'button', className: 'ca-btn ca-btn--sm', onClick: () => onChange([...list, emptyEntry()]) }, svgIcon(ICON.plus, 12), '添加收支'),
  )
}

function FieldEditor({ field, data, update }) {
  const value = data[field.key]
  if (field.type === 'textarea') {
    return h(
      'label',
      { className: 'ca-field' },
      field.label,
      h('textarea', {
        className: 'ca-textarea',
        rows: field.rows ?? 3,
        value: value ?? '',
        onChange: event => update({ [field.key]: event.target.value }),
      }),
      field.hint ? h('span', { className: 'ca-hint' }, field.hint) : null,
    )
  }
  if (field.type === 'select') {
    const options = (field.options ?? []).map(option => (Array.isArray(option) ? option : [option, option]))
    return h(
      'label',
      { className: 'ca-field' },
      field.label,
      h(
        'select',
        { className: 'ca-select', value: value ?? options[0]?.[0], onChange: event => update({ [field.key]: event.target.value }) },
        options.map(([key, label]) => h('option', { key, value: key }, label)),
      ),
    )
  }
  if (field.type === 'number') {
    return h(
      'label',
      { className: 'ca-field' },
      field.label,
      h('input', {
        className: 'ca-input',
        type: 'number',
        min: field.min,
        max: field.max,
        value: Number(value ?? 0),
        onChange: event => update({ [field.key]: Number(event.target.value) || 0 }),
      }),
    )
  }
  if (field.type === 'range') {
    const number = Math.min(100, Math.max(0, Number(value ?? 0)))
    return h(
      'label',
      { className: 'ca-field' },
      `${field.label} · ${number}%`,
      h('input', { className: 'ca-range', type: 'range', min: field.min ?? 0, max: field.max ?? 100, value: number, onChange: event => update({ [field.key]: Number(event.target.value) }) }),
    )
  }
  if (field.type === 'courses') return h(CourseEditor, { courses: value, onChange: next => update({ [field.key]: next }) })
  if (field.type === 'entries') return h(EntryEditor, { entries: value, onChange: next => update({ [field.key]: next }) })
  return h(
    'label',
    { className: 'ca-field' },
    field.label,
    h('input', {
      className: 'ca-input',
      type: field.type === 'url' ? 'url' : 'text',
      value: value ?? '',
      placeholder: field.hint && field.type === 'url' ? 'https://…' : '',
      onChange: event => update({ [field.key]: event.target.value }),
    }),
    field.hint ? h('span', { className: 'ca-hint' }, field.hint) : null,
  )
}

/* ---------------- 助手 ---------------- */

function Assistant({ chat, model, modelOk, modelError, busy, onSend, onClear, canvasName }) {
  const [draft, setDraft] = useState('')
  const listRef = useRef(null)
  useEffect(() => {
    const node = listRef.current
    if (node) node.scrollTop = node.scrollHeight
  }, [chat, busy])
  const send = () => {
    const text = draft.trim()
    if (!text || busy) return
    setDraft('')
    void onSend(text)
  }
  const suggestions = ['把需求拆成任务并连线', '给选中的组件补一句说明', '用看板和甘特图排一下计划']
  return h(
    'div',
    { className: 'ca-assistant' },
    h(
      'div',
      { ref: listRef, className: 'ca-msgs' },
      !chat.length
        ? h(
            'div',
            { className: 'ca-welcome' },
            h('div', null, `「${canvasName || '这张画布'}」的助手。说一句话，我来加组件、连线、补内容。`),
            h('div', { className: 'ca-chips' }, suggestions.map(text => h('button', { key: text, type: 'button', className: 'ca-chip-btn', onClick: () => void onSend(text), disabled: busy }, text))),
          )
        : null,
      chat.map(row =>
        h(
          'div',
          { key: row.id, className: `ca-msg${row.role === 'user' ? ' is-user' : ''}` },
          h('div', { className: 'ca-bubble' }, row.text),
          row.receipts && row.receipts.length
            ? h('div', { className: 'ca-receipts' }, row.receipts.map((receipt, index) => h('div', { key: index, className: 'ca-receipt' }, h('span', null, '✓'), h('span', null, receipt.text))))
            : null,
          row.errors && row.errors.length
            ? h('div', { className: 'ca-receipts' }, row.errors.map((error, index) => h('div', { key: index, className: 'ca-receipt is-error' }, h('span', null, '·'), h('span', null, error))))
            : null,
          row.notice ? h('div', { className: 'ca-notice' }, row.notice) : null,
        ),
      ),
      busy ? h('div', { className: 'ca-msg-meta' }, '正在处理…') : null,
    ),
    h(
      'div',
      { className: 'ca-compose' },
      h('textarea', {
        className: 'ca-textarea',
        value: draft,
        rows: 3,
        placeholder: '说说要做什么，Enter 发送，Shift+Enter 换行',
        onChange: event => setDraft(event.target.value),
        onKeyDown: event => {
          if (event.key === 'Enter' && !event.shiftKey) {
            event.preventDefault()
            send()
          }
        },
        style: { minHeight: 58, maxHeight: 160 },
      }),
      h(
        'div',
        { className: 'ca-compose-foot' },
        h('span', { className: 'ca-compose-hint' }, modelOk === false ? `模型不可用：${modelError || '检查默认模型'}` : model ? `模型 ${model}` : '跟随默认模型'),
        h('button', { type: 'button', className: 'ca-btn ca-btn--sm ca-btn--ghost', onClick: onClear, disabled: busy }, '清空'),
        h('button', { type: 'button', className: 'ca-btn ca-btn--sm ca-btn--primary', onClick: send, disabled: busy || !draft.trim() }, busy ? '处理中' : '发送'),
      ),
    ),
  )
}

/* ---------------- 主页面 ---------------- */

export default function CanvasPage({ components = [], onOpenWorkshop } = {}) {
  const templates = Array.isArray(components) ? components : []
  const [state, setState] = useState(null)
  const [canvas, setCanvas] = useState(null)
  const [chat, setChat] = useState([])
  const [selected, setSelected] = useState(null)
  const [tab, setTab] = useState('props')
  const [view, setView] = useState({ x: 60, y: 40, zoom: 1 })
  const [dirty, setDirty] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [linking, setLinking] = useState(null)
  const [busyChat, setBusyChat] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [confirmClear, setConfirmClear] = useState(false)
  const [showClearChat, setShowClearChat] = useState(false)
  const [query, setQuery] = useState('')
  const [flash, setFlash] = useState('')
  const [editingId, setEditingId] = useState(null)
  const flashTimer = useRef(null)
  const editorRef = useRef(null)

  const viewportRef = useRef(null)
  const canvasRef = useRef(null)
  const viewRef = useRef(view)
  const dirtyRef = useRef(false)
  const dragRef = useRef(null)
  const linkRef = useRef(null)
  const panRef = useRef(null)
  const resizeRef = useRef(null)
  const savingRef = useRef(false)
  const saveRef = useRef(null)
  viewRef.current = view
  canvasRef.current = canvas
  dirtyRef.current = dirty

  const patch = useCallback(updater => {
    setCanvas(prev => (prev ? updater(prev) : prev))
    setDirty(true)
  }, [])

  useEffect(() => {
    let alive = true
    ;(async () => {
      try {
        const meta = await api('/state')
        if (!alive) return
        setState(meta)
        if (!meta.canvases.length) {
          // 一张画布都没有时自动建一张，避免左栏按钮全是灰的、无从下手。
          const created = await api('/canvas/create', { method: 'POST', body: { name: '未命名画布' } })
          if (!alive) return
          setCanvas(created.canvas)
          setChat([])
          setState(current => (current ? { ...current, canvases: [{ id: created.canvas.id, name: created.canvas.name, version: created.canvas.version, nodes: 0, edges: 0, savedAt: created.canvas.savedAt }], activeId: created.canvas.id } : current))
          return
        }
        const data = await api(`/canvas?id=${encodeURIComponent(meta.activeId ?? meta.canvases[0].id)}`)
        if (!alive) return
        setCanvas(data.canvas)
        setChat(data.chat ?? [])
      } catch (err) {
        if (alive) setError(err.message)
      } finally {
        if (alive) setLoading(false)
      }
    })()
    return () => {
      alive = false
    }
  }, [])

  useEffect(() => {
    if (!dirty || !canvas) return undefined
    const timer = window.setTimeout(() => void saveRef.current?.(), 700)
    return () => window.clearTimeout(timer)
  }, [dirty, canvas])

  saveRef.current = async () => {
    const current = canvasRef.current
    if (!current || savingRef.current) return
    savingRef.current = true
    setSaving(true)
    try {
      const result = await api('/canvas', {
        method: 'POST',
        body: { id: current.id, name: current.name, nodes: current.nodes, edges: current.edges },
      })
      if (!dirtyRef.current) {
        setCanvas(prev => (prev && prev.id === result.canvas.id ? result.canvas : prev))
        setDirty(false)
      }
      setState(prev => (prev ? { ...prev, canvases: result.canvases, activeId: result.canvas.id } : prev))
      setError('')
    } catch (err) {
      setError(`保存失败：${err.message}`)
    } finally {
      savingRef.current = false
      setSaving(false)
    }
  }

  const flush = async () => {
    if (dirtyRef.current) await saveRef.current?.()
  }

  const loadCanvas = async id => {
    await flush()
    setLoading(true)
    try {
      const data = await api(`/canvas?id=${encodeURIComponent(id)}`)
      setCanvas(data.canvas)
      setChat(data.chat ?? [])
      setSelected(null)
      setDirty(false)
      setError('')
      setState(prev => (prev ? { ...prev, activeId: data.canvas.id } : prev))
      void api('/canvas/active', { method: 'POST', body: { id: data.canvas.id } }).catch(() => {})
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (!editingId) return
    const node = editorRef.current?.querySelector('input, textarea')
    if (node) {
      node.focus()
      if (typeof node.select === 'function' && node.tagName === 'INPUT') node.select()
    }
  }, [editingId])

  useEffect(() => {
    const move = event => {
      const resize = resizeRef.current
      if (resize) {
        const zoom = viewRef.current.zoom
        const dx = (event.clientX - resize.sx) / zoom
        const dy = (event.clientY - resize.sy) / zoom
        let width = resize.w0
        let height = resize.h0
        if (resize.dir.includes('e')) width = resize.w0 + dx
        if (resize.dir.includes('w')) width = resize.w0 - dx
        if (resize.dir.includes('s')) height = resize.h0 + dy
        if (resize.dir.includes('n')) height = resize.h0 - dy
        width = Math.max(resize.minW, Math.round(width))
        height = Math.max(resize.minH, Math.round(height))
        const x = resize.dir.includes('w') ? Math.round(resize.x0 + (resize.w0 - width)) : resize.x0
        const y = resize.dir.includes('n') ? Math.round(resize.y0 + (resize.h0 - height)) : resize.y0
        patch(prev => ({
          ...prev,
          nodes: prev.nodes.map(node => (node.id === resize.id ? { ...node, position: { x, y }, style: { ...node.style, width, height } } : node)),
        }))
        return
      }
      const drag = dragRef.current
      if (drag) {
        const zoom = viewRef.current.zoom
        const x = Math.round(drag.x0 + (event.clientX - drag.sx) / zoom)
        const y = Math.round(drag.y0 + (event.clientY - drag.sy) / zoom)
        patch(prev => ({ ...prev, nodes: prev.nodes.map(node => (node.id === drag.id ? { ...node, position: { x, y } } : node)) }))
        return
      }
      const pan = panRef.current
      if (pan) {
        setView({ ...pan.view, x: pan.view.x + (event.clientX - pan.sx), y: pan.view.y + (event.clientY - pan.sy) })
        return
      }
      const link = linkRef.current
      if (link && viewportRef.current) {
        const rect = viewportRef.current.getBoundingClientRect()
        const zoom = viewRef.current.zoom
        const next = {
          ...link,
          cx: (event.clientX - rect.left - viewRef.current.x) / zoom,
          cy: (event.clientY - rect.top - viewRef.current.y) / zoom,
        }
        linkRef.current = next
        setLinking(next)
      }
    }
    const up = event => {
      if (dragRef.current) dragRef.current = null
      if (resizeRef.current) resizeRef.current = null
      if (panRef.current) panRef.current = null
      const link = linkRef.current
      if (link) {
        const root = viewportRef.current?.getRootNode?.()
        const hit = root && typeof root.elementFromPoint === 'function' ? root.elementFromPoint(event.clientX, event.clientY) : document.elementFromPoint(event.clientX, event.clientY)
        const target = hit?.closest?.('[data-node]')
        const targetId = target?.getAttribute('data-node')
        if (targetId && targetId !== link.from) addEdge(link.from, targetId)
        linkRef.current = null
        setLinking(null)
      }
      document.body.style.cursor = ''
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up)
    return () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', up)
    }
  }, [patch])

  useEffect(() => {
    const node = viewportRef.current
    if (!node) return undefined
    const onWheel = event => {
      event.preventDefault()
      const rect = node.getBoundingClientRect()
      const current = viewRef.current
      const factor = Math.exp(-event.deltaY * 0.0015)
      const zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, current.zoom * factor))
      const px = event.clientX - rect.left
      const py = event.clientY - rect.top
      const wx = (px - current.x) / current.zoom
      const wy = (py - current.y) / current.zoom
      setView({ x: px - wx * zoom, y: py - wy * zoom, zoom })
    }
    node.addEventListener('wheel', onWheel, { passive: false })
    return () => node.removeEventListener('wheel', onWheel)
  }, [])

  useEffect(() => {
    const onKey = event => {
      if (event.key !== 'Delete' && event.key !== 'Backspace') return
      const tag = (event.target?.tagName || '').toLowerCase()
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || event.target?.isContentEditable) return
      if (!selected || !canvasRef.current) return
      event.preventDefault()
      removeSelected()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [selected])

  useEffect(() => {
    if (!canvas) return
    if (selected?.kind === 'node' && !canvas.nodes.some(node => node.id === selected.id)) setSelected(null)
    if (selected?.kind === 'edge' && !canvas.edges.some(edge => edge.id === selected.id)) setSelected(null)
  }, [canvas, selected])

  const nodeById = id => canvas?.nodes.find(node => node.id === id)

  /** 新组件放在当前视口中央，叠了就往右下错开，保证点完立刻看得见。 */
  const spotInView = size => {
    const rect = viewportRef.current?.getBoundingClientRect()
    const current = viewRef.current
    const nodes = canvasRef.current?.nodes ?? []
    if (!rect) return autoPosition(canvasRef.current)
    let x = (rect.width / 2 - current.x) / current.zoom - size.width / 2
    let y = (rect.height / 2 - current.y) / current.zoom - size.height / 2
    for (let attempt = 0; attempt < 30; attempt += 1) {
      const clash = nodes.some(node => Math.abs((node.position?.x ?? 0) - x) < 28 && Math.abs((node.position?.y ?? 0) - y) < 28)
      if (!clash) break
      x += 30
      y += 30
    }
    return { x: Math.round(x), y: Math.round(y) }
  }

  const addNode = (type, at, dataPatch) => {
    if (!canvas) return
    const id = newId('n')
    const size = defaultSize(type)
    const position = at ?? spotInView(size)
    patch(current => ({
      ...current,
      nodes: [
        ...current.nodes,
        { id, type, position: { x: Math.round(position.x), y: Math.round(position.y) }, style: { ...size }, data: { ...defaultData(type), ...(dataPatch ?? {}) } },
      ],
    }))
    setSelected({ kind: 'node', id })
    setTab('props')
    setError('')
    // 给一次看得见的确认：即便新组件落在视口边缘，也知道点中了。
    setFlash(`已添加「${dataPatch?.label || kindMeta(type).label}」`)
    window.clearTimeout(flashTimer.current)
    flashTimer.current = window.setTimeout(() => setFlash(''), 1800)
  }

  /** 把工坊里保存的组件放进画布：每个实例带一份模板副本和自己的数据。 */
  const addWidget = template => {
    if (!template) return
    const size = {
      width: Math.max(300, Math.round((template.width ?? 420) + 28)),
      height: Math.max(220, Math.round((template.height ?? 440) + 64)),
    }
    const values = {}
    for (const element of template.elements ?? []) values[element.id] = element.value
    addNode('widget', undefined, {
      label: template.name,
      widgetTemplate: template,
      widgetValues: values,
    })
  }

  const addEdge = (source, target) => {
    if (!canvas) return
    if (canvas.edges.some(edge => edge.source === source && edge.target === target)) return
    patch(current => ({ ...current, edges: [...current.edges, { id: newId('e'), source, target, type: 'smoothstep' }] }))
  }

  const removeSelected = () => {
    if (!selected) return
    patch(current => {
      if (selected.kind === 'node') {
        return {
          ...current,
          nodes: current.nodes.filter(node => node.id !== selected.id),
          edges: current.edges.filter(edge => edge.source !== selected.id && edge.target !== selected.id),
        }
      }
      return { ...current, edges: current.edges.filter(edge => edge.id !== selected.id) }
    })
    setSelected(null)
  }

  const updateNodeData = (id, patchData) => {
    patch(current => ({
      ...current,
      nodes: current.nodes.map(node => (node.id === id ? { ...node, data: { ...node.data, ...patchData } } : node)),
    }))
  }

  const updateNodeMeta = (id, patchNode) => {
    patch(current => ({ ...current, nodes: current.nodes.map(node => (node.id === id ? { ...node, ...patchNode } : node)) }))
  }

  const fitView = () => {
    const current = canvasRef.current
    const node = viewportRef.current
    if (!current || !node || !current.nodes.length) {
      setView({ x: 60, y: 40, zoom: 1 })
      return
    }
    let minX = Infinity
    let minY = Infinity
    let maxX = -Infinity
    let maxY = -Infinity
    for (const item of current.nodes) {
      const size = sizeOf(item)
      minX = Math.min(minX, item.position.x)
      minY = Math.min(minY, item.position.y)
      maxX = Math.max(maxX, item.position.x + size.width)
      maxY = Math.max(maxY, item.position.y + size.height)
    }
    const rect = node.getBoundingClientRect()
    const zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.min((rect.width - 140) / Math.max(1, maxX - minX), (rect.height - 140) / Math.max(1, maxY - minY))))
    setView({ x: rect.width / 2 - ((minX + maxX) / 2) * zoom, y: rect.height / 2 - ((minY + maxY) / 2) * zoom, zoom })
  }

  const screenToWorld = (clientX, clientY) => {
    const rect = viewportRef.current?.getBoundingClientRect()
    const current = viewRef.current
    if (!rect) return { x: 0, y: 0 }
    return { x: (clientX - rect.left - current.x) / current.zoom, y: (clientY - rect.top - current.y) / current.zoom }
  }

  const startNodeDrag = (event, node) => {
    dragRef.current = { id: node.id, sx: event.clientX, sy: event.clientY, x0: node.position.x, y0: node.position.y }
    document.body.style.cursor = 'grabbing'
  }

  const startLink = (event, node) => {
    const size = sizeOf(node)
    const point = screenToWorld(event.clientX, event.clientY)
    const next = { from: node.id, x: node.position.x + size.width, y: node.position.y + size.height / 2, cx: point.x, cy: point.y }
    linkRef.current = next
    setLinking(next)
  }

  const startResize = (event, node, dir = 'se') => {
    event.stopPropagation()
    event.preventDefault()
    const size = sizeOf(node)
    const min = MIN_SIZE(node.type)
    resizeRef.current = {
      id: node.id,
      dir,
      sx: event.clientX,
      sy: event.clientY,
      x0: node.position?.x ?? 0,
      y0: node.position?.y ?? 0,
      w0: size.width,
      h0: size.height,
      minW: min.width,
      minH: min.height,
    }
    setSelected({ kind: 'node', id: node.id })
    document.body.style.cursor = HANDLE_CURSOR[dir] ?? 'nwse-resize'
  }

  const newCanvas = async () => {
    await flush()
    setLoading(true)
    try {
      const result = await api('/canvas/create', { method: 'POST', body: { name: `画布 ${(state?.canvases.length ?? 0) + 1}` } })
      setCanvas(result.canvas)
      setChat([])
      setSelected(null)
      setDirty(false)
      setView({ x: 60, y: 40, zoom: 1 })
      setState(prev =>
        prev
          ? {
              ...prev,
              canvases: [{ id: result.canvas.id, name: result.canvas.name, version: result.canvas.version, nodes: 0, edges: 0, savedAt: result.canvas.savedAt }, ...prev.canvases],
              activeId: result.canvas.id,
            }
          : prev,
      )
      void api('/canvas/active', { method: 'POST', body: { id: result.canvas.id } }).catch(() => {})
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  const deleteCanvas = async () => {
    if (!canvas) return
    setLoading(true)
    try {
      const result = await api('/canvas/delete', { method: 'POST', body: { id: canvas.id } })
      setConfirmDelete(false)
      setCanvas(null)
      setChat([])
      setSelected(null)
      setState(prev => (prev ? { ...prev, canvases: result.canvases, activeId: result.activeId } : prev))
      const nextId = result.activeId ?? result.canvases[0]?.id
      if (nextId) await loadCanvas(nextId)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  const clearCanvas = () => {
    setConfirmClear(false)
    patch(current => ({ ...current, nodes: [], edges: [] }))
    setSelected(null)
  }

  const sendChat = async text => {
    if (!canvas || busyChat) return
    setBusyChat(true)
    setError('')
    await flush()
    try {
      const rect = viewportRef.current?.getBoundingClientRect()
      const current = viewRef.current
      const viewport = rect
        ? { x: (rect.width / 2 - current.x) / current.zoom, y: (rect.height / 2 - current.y) / current.zoom }
        : undefined
      const result = await api('/chat', {
        method: 'POST',
        body: {
          message: text,
          canvasId: canvasRef.current?.id ?? canvas.id,
          selection: selected?.kind === 'node' ? [selected.id] : [],
          viewport,
        },
      })
      if (result.canvas) {
        setCanvas(result.canvas)
        setDirty(false)
      }
      const data = await api(`/canvas?id=${encodeURIComponent(canvasRef.current?.id ?? canvas.id)}`)
      setChat(data.chat ?? [])
      setState(prev => (prev ? { ...prev, model: result.model ?? prev.model, modelOk: result.modelOk ?? prev.modelOk, modelError: result.modelError ?? null } : prev))
    } catch (err) {
      setError(err.message)
    } finally {
      setBusyChat(false)
    }
  }

  const clearChat = async () => {
    if (!canvas) return
    setShowClearChat(false)
    try {
      await api('/chat/clear', { method: 'POST', body: { canvasId: canvas.id } })
      setChat([])
    } catch (err) {
      setError(err.message)
    }
  }

  const renameCanvas = name => {
    if (!canvas) return
    setCanvas(prev => (prev ? { ...prev, name: name.slice(0, 60) } : prev))
    setDirty(true)
  }

  const nodes = canvas?.nodes ?? []
  const edges = canvas?.edges ?? []
  const selectedNode = selected?.kind === 'node' ? nodeById(selected.id) : null
  const editingNode = editingId ? nodes.find(node => node.id === editingId) : null
  const selectedEdge = selected?.kind === 'edge' ? canvas?.edges.find(edge => edge.id === selected.id) : null

  const head = h(
    'header',
    { className: 'ca-board-head' },
    h('span', { className: 'ca-board-glyph' }, svgIcon(ICON.board, 16)),
    h('input', {
      className: 'ca-title-input',
      value: canvas?.name ?? '',
      placeholder: '未命名画布',
      onChange: event => renameCanvas(event.target.value),
      title: '画布名称',
      disabled: !canvas,
    }),
    canvas ? h('span', { className: 'ca-chip' }, `v${canvas.version}`) : null,
    state && state.canvases.length
      ? h(
          'select',
          { className: 'ca-select ca-canvas-select', value: canvas?.id ?? '', onChange: event => void loadCanvas(event.target.value), title: '切换画布' },
          state.canvases.map(item => h('option', { key: item.id, value: item.id }, `${item.name}（${item.nodes}）`)),
        )
      : null,
    h('span', { className: 'ca-grow' }),
    h(
      'span',
      { className: 'ca-save' },
      h('i', { className: `ca-dot${error ? ' is-warn' : saving ? ' is-busy' : dirty ? ' is-warn' : ' is-ok'}` }),
      error ? '保存出错' : saving ? '保存中…' : dirty ? '未保存' : canvas ? `已保存 ${timeOf(canvas.savedAt)}` : '',
    ),
    h('button', { type: 'button', className: 'ca-btn ca-btn--sm', onClick: () => void newCanvas(), title: '新建画布' }, svgIcon(ICON.plus, 13), '新建'),
    canvas
      ? confirmDelete
        ? h(React.Fragment, null,
            h('button', { type: 'button', className: 'ca-btn ca-btn--sm ca-btn--danger', onClick: () => void deleteCanvas() }, '确认删除'),
            h('button', { type: 'button', className: 'ca-btn ca-btn--sm ca-btn--ghost', onClick: () => setConfirmDelete(false) }, '取消'),
          )
        : h('button', { type: 'button', className: 'ca-btn ca-btn--sm ca-btn--danger ca-btn--icon', onClick: () => setConfirmDelete(true), title: '删除这张画布' }, svgIcon(ICON.trash, 13))
      : null,
    h('span', { className: 'ca-divider' }),
    h(
      'button',
      { type: 'button', className: `ca-btn ca-btn--sm ca-btn--ghost${tab === 'assistant' ? ' is-on' : ''}`, onClick: () => setTab(tab === 'assistant' ? 'props' : 'assistant') },
      svgIcon(ICON.spark, 13),
      '助手',
    ),
  )

  const rail = h(
    'aside',
    { className: 'ca-rail' },
    h(
      'div',
      { className: 'ca-rail-search' },
      h('input', {
        className: 'ca-input ca-input--sm',
        value: query,
        placeholder: '搜索组件…',
        onChange: event => setQuery(event.target.value),
        'aria-label': '搜索组件',
      }),
    ),
    h(
      'div',
      { className: 'ca-rail-group ca-rail-mine' },
      h('div', { className: 'ca-rail-label' }, '我的组件'),
      templates.length
        ? templates.map(template =>
            h(
              'button',
              {
                key: template.id,
                type: 'button',
                className: 'ca-add',
                disabled: !canvas,
                onClick: () => addWidget(template),
                title: `${template.name} · v${template.version ?? 1} · ${(template.elements ?? []).length} 个元素`,
              },
              h('span', { className: 'ca-add-icon', style: { color: KIND_COLOR['工具'] } }, h(LayoutGrid, { size: 13, strokeWidth: 1.7 })),
              h('span', { className: 'ca-add-label' }, template.name),
              h('span', { className: 'ca-add-plus' }, svgIcon(ICON.plus, 11, 2.2)),
            ),
          )
        : h(
            'button',
            { type: 'button', className: 'ca-mine-empty', onClick: () => onOpenWorkshop?.() },
            '去组件工坊搭一个 →',
          ),
    ),
    KIND_GROUPS.map(group => {
      const items = Object.entries(KINDS).filter(([type, meta]) => {
        if (type === 'widget') return false
        if (meta.group !== group) return false
        if (!query.trim()) return true
        const word = query.trim().toLowerCase()
        return meta.label.toLowerCase().includes(word) || meta.hint.toLowerCase().includes(word) || type.includes(word)
      })
      if (!items.length) return null
      return h(
        'div',
        { key: group, className: 'ca-rail-group' },
        h('div', { className: 'ca-rail-label' }, group),
        items.map(([type, meta]) =>
          h(
            'button',
            {
              key: type,
              type: 'button',
              className: 'ca-add',
              disabled: !canvas,
              onClick: () => addNode(type),
              title: meta.hint,
            },
            h('span', { className: 'ca-add-icon', style: { color: KIND_COLOR[group] } }, h(iconOf(type), { size: 13, strokeWidth: 1.7 })),
            h('span', { className: 'ca-add-label' }, meta.label),
            h('span', { className: 'ca-add-plus' }, svgIcon(ICON.plus, 11, 2.2)),
          ),
        ),
      )
    }),
    h('div', { className: 'ca-rail-count' }, `节点 ${nodes.length} · 连线 ${edges.length}`),
    h(
      'div',
      { className: 'ca-rail-tips' },
      h('div', null, h('span', { className: 'ca-kbd' }, '拖动'), ' 空白处平移'),
      h('div', null, h('span', { className: 'ca-kbd' }, '滚轮'), ' 缩放'),
      h('div', null, h('span', { className: 'ca-kbd' }, '双击组件'), ' 直接改内容'),
      h('div', null, h('span', { className: 'ca-kbd' }, '双击空白'), ' 加文字'),
      h('div', null, h('span', { className: 'ca-kbd' }, '右侧圆点'), ' 连线'),
    ),
  )

  const world = h(
    'div',
    { className: 'ca-world', style: { transform: `translate(${view.x}px, ${view.y}px) scale(${view.zoom})` } },
    h(
      'svg',
      { className: 'ca-svg' },
      h(
        'defs',
        null,
        ['ca-arrow', 'ca-arrow-on'].map(id =>
          h(
            'marker',
            { key: id, id, viewBox: '0 0 10 10', refX: 9, refY: 5, markerWidth: 7, markerHeight: 7, orient: 'auto-start-reverse' },
            h('path', { d: 'M0,0 L10,5 L0,10 z', fill: id === 'ca-arrow-on' ? 'var(--dsw-alias-brand-primary)' : 'var(--dsw-alias-border-l2, #cbd5e1)' }),
          ),
        ),
      ),
      edges.map(edge =>
        h(Edge, {
          key: edge.id,
          edge,
          from: nodeById(edge.source),
          to: nodeById(edge.target),
          selected: selected?.kind === 'edge' && selected.id === edge.id,
          onSelect: id => setSelected({ kind: 'edge', id }),
        }),
      ),
      linking
        ? h('path', {
            d: `M ${linking.x} ${linking.y} C ${linking.x + 60} ${linking.y}, ${linking.cx - 60} ${linking.cy}, ${linking.cx} ${linking.cy}`,
            fill: 'none',
            stroke: 'var(--dsw-alias-brand-primary)',
            strokeWidth: 2,
            strokeDasharray: '5 4',
            style: { pointerEvents: 'none' },
          })
        : null,
    ),
    nodes.map(node =>
      h(NodeCard, {
        key: node.id,
        node,
        selected: selected?.kind === 'node' && selected.id === node.id,
        onSelect: id => setSelected({ kind: 'node', id }),
        onDrag: startNodeDrag,
        onLink: startLink,
        onResize: startResize,
        onEdit: id => {
          setSelected({ kind: 'node', id })
          setEditingId(id)
        },
        update: patchData => updateNodeData(node.id, patchData),
      }),
    ),
    editingNode
      ? h(
          'div',
          {
            ref: editorRef,
            className: 'ca-node-editor',
            style: {
              left: editingNode.position?.x ?? 0,
              top: (editingNode.position?.y ?? 0) + sizeOf(editingNode).height + 8,
              width: Math.max(260, sizeOf(editingNode).width),
            },
            onPointerDown: event => event.stopPropagation(),
            onDoubleClick: event => event.stopPropagation(),
            onKeyDown: event => {
              if (event.key === 'Escape') {
                event.stopPropagation()
                setEditingId(null)
              }
            },
          },
          h(
            'div',
            { className: 'ca-node-editor-head' },
            h('span', null, `${kindMeta(editingNode.type).label} · 直接编辑`),
            h('span', { className: 'ca-grow' }),
            h(
              'button',
              { type: 'button', className: 'ca-btn ca-btn--sm ca-btn--primary', onClick: () => setEditingId(null) },
              '完成',
            ),
          ),
          (kindMeta(editingNode.type).fields ?? []).map(field =>
            h(FieldEditor, {
              key: field.key,
              field,
              data: editingNode.data ?? {},
              update: patchData => updateNodeData(editingNode.id, patchData),
            }),
          ),
        )
      : null,
  )

  const viewport = h(
    'div',
    {
      ref: viewportRef,
      className: 'ca-viewport',
      style: { backgroundSize: `${24 * view.zoom}px ${24 * view.zoom}px`, backgroundPosition: `${view.x}px ${view.y}px` },
      onPointerDown: event => {
        if (event.button !== 0) return
        if (event.target.closest('[data-node]')) return
        if (event.target.closest('.ca-node-editor')) return
        setEditingId(null)
        setSelected(null)
        panRef.current = { sx: event.clientX, sy: event.clientY, view: viewRef.current }
        document.body.style.cursor = 'grabbing'
      },
      onDoubleClick: event => {
        if (!canvas || event.target.closest('[data-node]')) return
        const point = screenToWorld(event.clientX, event.clientY)
        addNode('text', { x: point.x, y: point.y })
      },
    },
    world,
    canvas && !nodes.length
      ? h(
          'div',
          { className: 'ca-empty' },
          h(
            'div',
            { className: 'ca-empty-card' },
            h('div', { className: 'ca-empty-art' }, svgIcon(ICON.board, 22)),
            h('div', { className: 'ca-empty-title' }, '这张画布还是空的'),
            h('div', { className: 'ca-empty-desc' }, '左侧有 23 种组件：模块、任务、看板、甘特图、表格、课程表、记账…… 也可以让助手按一句话搭出来。'),
            h(
              'div',
              { className: 'ca-empty-actions' },
              h('button', { type: 'button', className: 'ca-btn ca-btn--sm ca-btn--primary', onClick: () => addNode('module') }, '添加模块'),
              h('button', { type: 'button', className: 'ca-btn ca-btn--sm', onClick: () => setTab('assistant') }, '让助手拆解'),
            ),
          ),
        )
      : null,
    h(
      'div',
      { className: 'ca-zoom' },
      h('button', { type: 'button', className: 'ca-btn ca-btn--sm ca-btn--ghost ca-btn--icon', onClick: () => setView(current => ({ ...current, zoom: Math.max(MIN_ZOOM, current.zoom / 1.2) })), title: '缩小' }, svgIcon(ICON.minus, 12)),
      h('button', { type: 'button', className: 'ca-zoom-value', onClick: () => setView(current => ({ ...current, zoom: 1 })), title: '重置为 100%' }, `${Math.round(view.zoom * 100)}%`),
      h('button', { type: 'button', className: 'ca-btn ca-btn--sm ca-btn--ghost ca-btn--icon', onClick: () => setView(current => ({ ...current, zoom: Math.min(MAX_ZOOM, current.zoom * 1.2) })), title: '放大' }, svgIcon(ICON.plus, 12)),
      h('span', { className: 'ca-divider' }),
      h('button', { type: 'button', className: 'ca-btn ca-btn--sm ca-btn--ghost ca-btn--icon', onClick: fitView, title: '适应画布' }, svgIcon(ICON.fit, 12)),
    ),
    flash ? h('div', { className: 'ca-flash' }, flash) : null,
    error
      ? h(
          'div',
          { className: 'ca-toast' },
          h('span', null, error),
          h('button', { type: 'button', className: 'ca-btn ca-btn--sm ca-btn--ghost ca-btn--icon', onClick: () => setError('') }, svgIcon(ICON.close, 12)),
        )
      : null,
  )

  const inspector = !canvas
    ? h('div', { className: 'ca-inspector' }, h('div', { className: 'ca-hint' }, '还没有画布。点上面「新建」创建一张，或者直接在空白处双击写文字。'))
    : selectedNode
      ? h(
          'div',
          { className: 'ca-inspector' },
          h(
            'div',
            { className: 'ca-section' },
            h('div', { className: 'ca-section-head' }, KIND_NAMES[selectedNode.type] ?? '组件', h('span', { className: 'ca-grow' }), h('span', { style: { textTransform: 'none', letterSpacing: 0 } }, selectedNode.id)),
            h('button', { type: 'button', className: 'ca-btn ca-btn--sm ca-btn--danger', onClick: removeSelected }, svgIcon(ICON.trash, 12), '删除'),
          ),
          h(
            'div',
            { className: 'ca-section' },
            (kindMeta(selectedNode.type).fields ?? []).map(field =>
              h(FieldEditor, {
                key: field.key,
                field,
                data: selectedNode.data ?? {},
                update: patchData => updateNodeData(selectedNode.id, patchData),
              }),
            ),
          ),
          selectedNode.type === 'widget'
            ? h(
                'div',
                { className: 'ca-section' },
                h('div', { className: 'ca-section-head' }, '模板'),
                h('div', { className: 'ca-hint' }, `来自组件工坊：${selectedNode.data?.widgetTemplate?.name ?? '未绑定'} · v${selectedNode.data?.widgetTemplate?.version ?? 1}`),
                onOpenWorkshop
                  ? h('button', { type: 'button', className: 'ca-btn ca-btn--sm', onClick: () => onOpenWorkshop() }, '在工坊中编辑模板')
                  : null,
              )
            : null,
          h(
            'div',
            { className: 'ca-section' },
            h('div', { className: 'ca-row' },
              h('label', { className: 'ca-field' }, 'X', h('input', { className: 'ca-input', type: 'number', value: Math.round(selectedNode.position?.x ?? 0), onChange: event => updateNodeMeta(selectedNode.id, { position: { ...selectedNode.position, x: Number(event.target.value) || 0 } }) })),
              h('label', { className: 'ca-field' }, 'Y', h('input', { className: 'ca-input', type: 'number', value: Math.round(selectedNode.position?.y ?? 0), onChange: event => updateNodeMeta(selectedNode.id, { position: { ...selectedNode.position, y: Number(event.target.value) || 0 } }) })),
            ),
            h('div', { className: 'ca-row' },
              h('label', { className: 'ca-field' }, '宽', h('input', { className: 'ca-input', type: 'number', value: Math.round(selectedNode.style?.width ?? 200), onChange: event => updateNodeMeta(selectedNode.id, { style: { ...selectedNode.style, width: Math.max(60, Number(event.target.value) || 60) } }) })),
              h('label', { className: 'ca-field' }, '高', h('input', { className: 'ca-input', type: 'number', value: Math.round(selectedNode.style?.height ?? 96), onChange: event => updateNodeMeta(selectedNode.id, { style: { ...selectedNode.style, height: Math.max(40, Number(event.target.value) || 40) } }) })),
            ),
          ),
        )
      : selectedEdge
        ? h(
            'div',
            { className: 'ca-inspector' },
            h(
              'div',
              { className: 'ca-section' },
              h('div', { className: 'ca-section-head' }, '连线', h('span', { className: 'ca-grow' }), h('button', { type: 'button', className: 'ca-btn ca-btn--sm ca-btn--danger', onClick: removeSelected }, svgIcon(ICON.trash, 12))),
              h('div', { className: 'ca-value' }, `${nodeById(selectedEdge.source)?.data?.label ?? selectedEdge.source} → ${nodeById(selectedEdge.target)?.data?.label ?? selectedEdge.target}`),
              h('label', { className: 'ca-field' }, '标签', h('input', {
                className: 'ca-input',
                value: selectedEdge.label ?? '',
                placeholder: '可留空',
                onChange: event =>
                  patch(current => ({ ...current, edges: current.edges.map(edge => (edge.id === selectedEdge.id ? { ...edge, label: event.target.value } : edge)) })),
              })),
            ),
          )
        : h(
            'div',
            { className: 'ca-inspector' },
            h(
              'div',
              { className: 'ca-section' },
              h('div', { className: 'ca-section-head' }, '这张画布'),
              h('div', { className: 'ca-kv' }, h('span', null, '节点'), h('b', null, String(nodes.length)), h('span', null, '连线'), h('b', null, String(edges.length))),
              h('div', { className: 'ca-hint' }, '点选组件或连线，在这里改内容；拖动节点摆位置，拖右侧圆点连线。'),
            ),
            h(
              'div',
              { className: 'ca-section' },
              h('button', { type: 'button', className: 'ca-btn ca-btn--sm', onClick: fitView }, svgIcon(ICON.fit, 12), '适应画布'),
              confirmClear
                ? h(React.Fragment, null,
                    h('button', { type: 'button', className: 'ca-btn ca-btn--sm ca-btn--danger', onClick: clearCanvas }, '确认清空所有节点'),
                    h('button', { type: 'button', className: 'ca-btn ca-btn--sm ca-btn--ghost', onClick: () => setConfirmClear(false) }, '取消'),
                  )
                : h('button', { type: 'button', className: 'ca-btn ca-btn--sm ca-btn--danger', onClick: () => setConfirmClear(true), disabled: !nodes.length && !edges.length }, '清空画布'),
            ),
          )

  const panel = h(
    'aside',
    { className: 'ca-panel' },
    h(
      'div',
      { className: 'ca-panel-tabs' },
      [['props', '属性'], ['assistant', '助手']].map(([key, label]) =>
        h('button', { key, type: 'button', className: `ca-panel-tab${tab === key ? ' is-on' : ''}`, onClick: () => setTab(key) }, label),
      ),
    ),
    tab === 'assistant'
      ? h(Assistant, {
          chat,
          canvasName: canvas?.name,
          model: state?.model ?? null,
          modelOk: state?.modelOk ?? null,
          modelError: state?.modelError ?? null,
          busy: busyChat,
          onSend: sendChat,
          onClear: () => setShowClearChat(true),
        })
      : inspector,
  )

  const clearChatDialog = showClearChat
    ? h(
        'div',
        {
          style: { position: 'absolute', inset: 0, zIndex: 40, background: 'rgba(0,0,0,.28)', display: 'grid', placeItems: 'center' },
          onPointerDown: event => {
            if (event.target === event.currentTarget) setShowClearChat(false)
          },
        },
        h(
          'div',
          { className: 'ca-empty-card', style: { maxWidth: 320, textAlign: 'left', justifyItems: 'stretch' } },
          h('div', { className: 'ca-empty-title' }, '清空这张画布的对话？'),
          h('div', { className: 'ca-empty-desc' }, '只删对话记录，不动画布上的组件和连线。'),
          h(
            'div',
            { className: 'ca-empty-actions', style: { justifyContent: 'flex-end' } },
            h('button', { type: 'button', className: 'ca-btn ca-btn--sm', onClick: () => setShowClearChat(false) }, '取消'),
            h('button', { type: 'button', className: 'ca-btn ca-btn--sm ca-btn--danger', onClick: () => void clearChat() }, '清空'),
          ),
        ),
      )
    : null

  if (loading && !canvas) {
    return h('div', { className: 'ca-loading' }, '正在打开画布…')
  }

  return h(
    'div',
    { className: 'ca-board' },
    head,
    h('div', { className: 'ca-board-main' }, rail, viewport, panel),
    h(
      'footer',
      { className: 'ca-foot' },
      h('i', { className: `ca-dot${state?.modelOk === false ? ' is-warn' : state?.modelOk === true ? ' is-ok' : ''}` }),
      h('span', null, state?.modelOk === false ? '模型不可用' : state?.model ? `模型 ${state.model}` : '跟随默认模型'),
      h('span', { className: 'ca-foot-sep' }, '·'),
      h('span', { className: 'ca-foot-grow' }, '数据保存在本机 · 不需要数据库和配置文件'),
      h('span', null, canvas ? `v${canvas.version}` : ''),
      h('span', { className: 'ca-foot-sep' }, '·'),
      h('span', { title: '构建号：刷新后如果这个值没变，说明页面还在用旧包' }, `界面 ${typeof __CANVAS_BUILD__ === 'string' ? __CANVAS_BUILD__ : 'dev'}`),
    ),
    clearChatDialog,
  )
}
