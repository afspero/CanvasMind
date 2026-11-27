/**
 * 各类组件在画布节点里的预览。编辑统一放在右侧属性面板，
 * 节点里只保留必要的轻交互（勾选、进度、番茄钟、计算器、图表类型）。
 */
import React from 'react'
import { WidgetRenderer } from '../workshop/WidgetRenderer.tsx'
import { initialValues } from '../workshop/model.ts'

const h = React.createElement
const { useState, useEffect, useRef } = React

const splitRows = value =>
  String(value ?? '')
    .split('\n')
    .filter(line => line.trim())
    .map(line => line.split('|').map(cell => cell.trim()))

function calculate(formula) {
  const text = String(formula ?? '').trim()
  if (!text) return '—'
  if (!/^[0-9+\-*/().\s]+$/.test(text)) return '仅支持四则运算'
  try {
    const value = Function(`"use strict"; return (${text})`)()
    return Number.isFinite(value) ? String(Number(value.toFixed(2))) : '公式有误'
  } catch {
    return '公式有误'
  }
}

function ChartPreview({ values, chartType }) {
  const safe = values.length ? values : [0]
  const max = Math.max(...safe, 1)
  const colors = ['#4f6bed', '#d46a54', '#2f9e8f', '#c49a47', '#8669b8', '#5b9eaa', '#c57795']
  if (chartType === 'line') {
    const points = safe.map((value, index, all) => `${8 + index * (204 / Math.max(1, all.length - 1))},${88 - (value / max) * 72}`).join(' ')
    return h(
      'div',
      { className: 'ca-chart ca-chart--line' },
      h(
        'svg',
        { viewBox: '0 0 220 100', preserveAspectRatio: 'none' },
        h('polyline', { points, fill: 'none', stroke: colors[0], strokeWidth: 2 }),
        safe.map((value, index, all) =>
          h('circle', { key: index, cx: 8 + index * (204 / Math.max(1, all.length - 1)), cy: 88 - (value / max) * 72, r: 3, fill: colors[0] }),
        ),
      ),
    )
  }
  if (chartType === 'pie') {
    const total = safe.reduce((sum, value) => sum + Math.max(0, value), 0) || 1
    let progress = 0
    const gradient = safe
      .map((value, index) => {
        const start = progress
        progress += (Math.max(0, value) / total) * 100
        return `${colors[index % colors.length]} ${start}% ${progress}%`
      })
      .join(', ')
    return h(
      'div',
      { className: 'ca-chart ca-chart--pie' },
      h('i', { style: { background: `conic-gradient(${gradient})` } }),
      h('div', null, safe.map((value, index) => h('span', { key: index }, h('b', { style: { background: colors[index % colors.length] } }), value))),
    )
  }
  return h(
    'div',
    { className: 'ca-chart ca-chart--bars' },
    safe.map((value, index) => h('i', { key: index, style: { height: `${Math.max(10, (value / max) * 100)}%` } }, h('small', null, value))),
  )
}

function Pomodoro({ data, update }) {
  const duration = Math.max(1, Number(data.duration ?? 25))
  const [seconds, setSeconds] = useState(duration * 60)
  const [running, setRunning] = useState(false)
  useEffect(() => {
    setSeconds(duration * 60)
    setRunning(false)
  }, [duration])
  useEffect(() => {
    if (!running) return undefined
    const timer = window.setInterval(() => {
      setSeconds(value => {
        if (value <= 1) {
          setRunning(false)
          return 0
        }
        return value - 1
      })
    }, 1000)
    return () => window.clearInterval(timer)
  }, [running])
  const minutes = String(Math.floor(seconds / 60)).padStart(2, '0')
  const rest = String(seconds % 60).padStart(2, '0')
  return h(
    'div',
    { className: 'ca-pomodoro' },
    h('b', null, `${minutes}:${rest}`),
    h(
      'button',
      {
        type: 'button',
        className: 'ca-btn ca-btn--sm',
        onPointerDown: event => event.stopPropagation(),
        onClick: event => {
          event.stopPropagation()
          setRunning(value => !value)
        },
      },
      running ? '暂停' : '开始',
    ),
    h('span', { className: 'ca-hint' }, `${duration} 分钟`),
  )
}

function CheckList({ content, update }) {
  const lines = String(content ?? '').split('\n').filter(line => line.trim())
  const toggle = index => {
    const next = lines.map((line, i) => {
      if (i !== index) return line
      return line.startsWith('✓ ') ? line.slice(2) : `✓ ${line}`
    })
    update({ content: next.join('\n') })
  }
  return h(
    'div',
    { className: 'ca-checklist' },
    lines.map((line, index) => {
      const checked = line.startsWith('✓ ')
      return h(
        'button',
        {
          key: index,
          type: 'button',
          className: `ca-check${checked ? ' is-done' : ''}`,
          onPointerDown: event => event.stopPropagation(),
          onClick: event => {
            event.stopPropagation()
            toggle(index)
          },
        },
        h('i', null, checked ? '✓' : ''),
        h('span', null, line.replace(/^✓ /, '')),
      )
    }),
  )
}

function Timetable({ data }) {
  const courses = Array.isArray(data.courses) ? data.courses : []
  if (!courses.length) return h('div', { className: 'ca-empty-inline' }, '还没有课程，在右侧按天添加')
  const days = ['周一', '周二', '周三', '周四', '周五', '周六', '周日']
  return h(
    'div',
    { className: 'ca-timetable' },
    days.map(day => {
      const rows = courses.filter(course => course?.day === day)
      return h(
        'div',
        { key: day, className: 'ca-tt-col' },
        h('b', null, day),
        rows.length
          ? rows.map((course, index) =>
              h(
                'div',
                { key: index, className: 'ca-tt-item' },
                h('strong', null, course.name || '课程'),
                course.time ? h('span', null, course.time) : null,
                course.location ? h('small', null, course.location) : null,
              ),
            )
          : h('span', { className: 'ca-hint' }, '—'),
      )
    }),
  )
}

function Ledger({ data }) {
  const entries = Array.isArray(data.entries) ? data.entries : []
  if (!entries.length) return h('div', { className: 'ca-empty-inline' }, '还没有记录，在右侧添加收支')
  let income = 0
  let expense = 0
  for (const entry of entries) {
    const amount = Number(entry?.amount) || 0
    if (entry?.direction === 'income') income += amount
    else if (entry?.direction === 'expense') expense += amount
  }
  return h(
    'div',
    { className: 'ca-ledger' },
    h(
      'div',
      { className: 'ca-ledger-rows' },
      entries.slice(0, 12).map((entry, index) =>
        h(
          'div',
          { key: index, className: 'ca-ledger-row' },
          h('span', null, entry.date || ''),
          h('span', { className: 'ca-ledger-item' }, entry.item || ''),
          h('b', { className: entry.direction === 'income' ? 'is-in' : 'is-out' }, `${entry.direction === 'income' ? '+' : '−'}${Number(entry.amount) || 0}`),
        ),
      ),
    ),
    h('div', { className: 'ca-ledger-total' }, h('span', null, `收入 ${income}`), h('span', null, `支出 ${expense}`), h('b', null, `结余 ${income - expense}`)),
  )
}

/**
 * @param {{node: object, data: object, update: (patch: object) => void}} props
 */
export default function NodeBody({ node, data, update }) {
  // 旧数据里 note 类型等同于便签。
  const type = node.type === 'note' ? 'sticky' : node.type
  const rows = splitRows(data.content)

  switch (type) {
    case 'group':
      return null
    case 'module':
      return data.description ? h('p', { className: 'ca-body-text' }, data.description) : null
    case 'idea':
      return data.description ? h('p', { className: 'ca-body-text' }, data.description) : null
    case 'task':
      return data.description ? h('p', { className: 'ca-body-text' }, data.description) : null
    case 'text':
      return null
    case 'sticky':
      return h('p', { className: 'ca-body-note' }, String(data.content ?? ''))
    case 'meeting':
      return h(
        'div',
        { className: 'ca-body-lines' },
        String(data.content ?? '')
          .split('\n')
          .filter(Boolean)
          .map((line, index) => h('div', { key: index }, line)),
      )
    case 'table': {
      const table = splitRows(data.table)
      const header = table[0] ?? []
      if (!header.length) return null
      return h(
        'div',
        { className: 'ca-mini-table' },
        h('div', { className: 'ca-mini-row ca-mini-head' }, header.map((cell, index) => h('span', { key: index }, cell))),
        table.slice(1).map((row, rowIndex) =>
          h(
            'div',
            { key: rowIndex, className: 'ca-mini-row' },
            header.map((_, cellIndex) => h('span', { key: cellIndex }, row[cellIndex] ?? '')),
          ),
        ),
      )
    }
    case 'markdown':
      return h(
        'div',
        { className: 'ca-markdown' },
        String(data.markdown ?? '')
          .split('\n')
          .filter(Boolean)
          .map((line, index) =>
            line.startsWith('## ')
              ? h('b', { key: index }, line.slice(3))
              : h('p', { key: index }, line.replace(/^- /, '• ').replace(/\*\*/g, '')),
          ),
      )
    case 'kanban': {
      const lanes = ['待办', '进行中', '已完成']
      const cards = String(data.content ?? '')
        .split('\n')
        .filter(Boolean)
        .map(line => {
          const [lane = '待办', card = '新任务'] = line.split('|')
          return { lane: lane.trim(), card: card.trim() }
        })
      return h(
        'div',
        { className: 'ca-kanban' },
        lanes.map(lane =>
          h(
            'div',
            { key: lane, className: 'ca-kanban-lane' },
            h('b', null, lane),
            cards
              .filter(card => card.lane === lane || (lane === '待办' && !lanes.includes(card.lane)))
              .map((card, index) => h('span', { key: index, className: 'ca-kanban-card' }, card.card)),
          ),
        ),
      )
    }
    case 'calendar':
      return h(
        'div',
        { className: 'ca-calendar' },
        rows.map(([day, event], index) => h('div', { key: index }, h('b', null, day), h('span', null, event))),
      )
    case 'gantt':
      return h(
        'div',
        { className: 'ca-gantt' },
        rows.map(([name, width], index) =>
          h('div', { key: index }, h('span', null, name), h('i', { style: { width: `${Math.min(100, Math.max(8, Number(width) || 20))}%` } })),
        ),
      )
    case 'checklist':
      return h(CheckList, { content: data.content, update })
    case 'link':
      return h(
        'div',
        { className: 'ca-link' },
        h('a', { href: data.url || '#', target: '_blank', rel: 'noreferrer', onPointerDown: event => event.stopPropagation() }, data.url || '填写链接'),
        data.content ? h('p', { className: 'ca-body-text' }, data.content) : null,
      )
    case 'image':
      return data.url
        ? h('img', { className: 'ca-image', src: data.url, alt: data.label || '图片', onPointerDown: event => event.stopPropagation() })
        : h('div', { className: 'ca-empty-inline' }, '还没有图片地址，在右侧填写')
    case 'file':
      return h(
        'div',
        { className: 'ca-file' },
        h('b', null, 'FILE'),
        h(
          'div',
          null,
          data.url
            ? h('a', { href: data.url, download: data.label || true, target: '_blank', rel: 'noreferrer', onPointerDown: event => event.stopPropagation() }, '打开文件')
            : h('small', null, '还没填文件链接'),
          data.content ? h('small', null, data.content) : null,
        ),
      )
    case 'calculator':
      return h(
        'div',
        { className: 'ca-calculator' },
        h('input', {
          className: 'ca-input',
          value: data.formula ?? '',
          onPointerDown: event => event.stopPropagation(),
          onChange: event => update({ formula: event.target.value }),
          placeholder: '1200 + 800 * 2',
        }),
        h('b', null, `= ${calculate(data.formula)}`),
      )
    case 'chart': {
      const values = String(data.content ?? '')
        .split(',')
        .map(Number)
        .filter(Number.isFinite)
      const chartType = data.chartType ?? 'bar'
      return h(
        'div',
        { className: 'ca-chart-wrap' },
        h(
          'div',
          { className: 'ca-chart-head' },
          h(
            'select',
            {
              className: 'ca-select ca-select--mini',
              value: chartType,
              onPointerDown: event => event.stopPropagation(),
              onChange: event => update({ chartType: event.target.value }),
            },
            h('option', { value: 'bar' }, '柱状图'),
            h('option', { value: 'line' }, '折线图'),
            h('option', { value: 'pie' }, '饼图'),
          ),
        ),
        h(ChartPreview, { values, chartType }),
      )
    }
    case 'progress': {
      const value = Math.min(100, Math.max(0, Number(data.value ?? 0)))
      return h(
        'div',
        { className: 'ca-progress' },
        h('div', { className: 'ca-progress-head' }, h('span', null, data.content || '进度'), h('b', null, `${value}%`)),
        h('input', {
          className: 'ca-range',
          type: 'range',
          min: 0,
          max: 100,
          value,
          onPointerDown: event => event.stopPropagation(),
          onChange: event => update({ value: Number(event.target.value) }),
        }),
      )
    }
    case 'pomodoro':
      return h(Pomodoro, { data, update })
    case 'custom':
      return h(
        'div',
        { className: 'ca-custom' },
        rows.map(([label, value], index) => h('div', { key: index }, h('span', null, label), h('b', null, value ?? ''))),
      )
    case 'timetable':
      return h(Timetable, { data })
    case 'ledger':
      return h(Ledger, { data })
    case 'widget': {
      const template = data.widgetTemplate
      if (!template || !Array.isArray(template.elements)) {
        return h('div', { className: 'ca-empty-inline' }, '这个组件还没有模板，去组件工坊里搭一个')
      }
      const values = data.widgetValues && typeof data.widgetValues === 'object' ? data.widgetValues : initialValues(template)
      // 模板按自己的像素排版，节点变多大就等比缩放多少（不裁切、不拉伸）。
      const templateWidth = Math.max(120, Number(template.width) || 420)
      const templateHeight = Math.max(80, Number(template.height) || 440)
      const boxWidth = Math.max(80, (node.style?.width ?? templateWidth) - 18)
      const boxHeight = Math.max(60, (node.style?.height ?? templateHeight) - 42)
      const scale = Math.max(0.25, Math.min(boxWidth / templateWidth, boxHeight / templateHeight))
      return h(
        'div',
        { className: 'ca-widget-fit' },
        h(
          'div',
          { className: 'ca-widget-scale', style: { width: templateWidth * scale, height: templateHeight * scale } },
          h(
            'div',
            { style: { width: templateWidth, height: templateHeight, transform: `scale(${scale})`, transformOrigin: 'top left' } },
            h(WidgetRenderer, { blueprint: template, values, onChange: next => update({ widgetValues: next }) }),
          ),
        ),
      )
    }
    default:
      return null
  }
}
