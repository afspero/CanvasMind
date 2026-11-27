import { useEffect, useReducer, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import './workshop.css';
import { ArrowLeft, Copy, Grip, LayoutGrid, Plus, Redo2, Save, Sparkles, Trash2, Undo2 } from 'lucide-react';
import { DismissibleNotice } from './DismissibleNotice';
import { generateComponent, removeComponent, saveComponent } from './api';
import { WidgetElement, WidgetRenderer } from './WidgetRenderer';
import { blueprintOnly, elementKinds, initialBlueprint, initialValues, isBlueprint, kindNames, newElement, type ComponentBlueprint, type ComponentElement, type ElementKind, type SavedComponent, type WidgetValues } from './model';
import { DEFAULT_GRID, elementLayoutStyle, gridMetrics, gridSurfaceStyle, insertGridElement, resizeDesign, toFreeBlueprint, toGridBlueprint, updateGridElement } from './grid';
import type { GridLayout, GridPlacement } from './model';

const DRAFT_KEY = 'canvas-agent:workshop-draft:v1';
type EditorState = { blueprint: ComponentBlueprint; past: ComponentBlueprint[]; future: ComponentBlueprint[] };
type EditorAction = { type: 'edit'; blueprint: ComponentBlueprint; record?: boolean } | { type: 'reset'; blueprint: ComponentBlueprint } | { type: 'checkpoint' | 'undo' | 'redo' };
function editorReducer(state: EditorState, action: EditorAction): EditorState {
  if (action.type === 'reset') return { blueprint: action.blueprint, past: [], future: [] };
  if (action.type === 'checkpoint') return { ...state, past: [...state.past.slice(-39), state.blueprint], future: [] };
  if (action.type === 'edit') return { blueprint: action.blueprint, past: action.record === false ? state.past : [...state.past.slice(-39), state.blueprint], future: [] };
  if (action.type === 'undo' && state.past.length) return { blueprint: state.past.at(-1)!, past: state.past.slice(0, -1), future: [state.blueprint, ...state.future] };
  if (action.type === 'redo' && state.future.length) return { blueprint: state.future[0], past: [...state.past, state.blueprint], future: state.future.slice(1) };
  return state;
}
function loadDraft(): { blueprint: ComponentBlueprint; saved?: Pick<SavedComponent, 'id' | 'version'>; savedJson?: string } {
  try { const draft = JSON.parse(localStorage.getItem(DRAFT_KEY) || 'null'); if (draft && isBlueprint(draft.blueprint)) return draft; } catch { /* Open a starter design when the draft is damaged. */ }
  return { blueprint: toGridBlueprint(initialBlueprint()) };
}
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

export default function WorkshopWorkspace({ templates, onSaved, onDeleted, onBack, model }: {
  templates: SavedComponent[]; onSaved: (t: SavedComponent) => void; onDeleted: (id: string) => void; onBack: () => void; model?: string | null;
}) {
  const [draft] = useState(loadDraft);
  const [editor, dispatch] = useReducer(editorReducer, { blueprint: draft.blueprint, past: [], future: [] });
  const blueprint = editor.blueprint;
  const [saved, setSaved] = useState(draft.saved);
  const [savedJson, setSavedJson] = useState(draft.savedJson || '');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [mode, setMode] = useState<'design' | 'preview'>('design');
  const [zoom, setZoom] = useState(1);
  const [snap, setSnap] = useState(true);
  const [previewValues, setPreviewValues] = useState<WidgetValues>({});
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [aiPrompt, setAiPrompt] = useState('');
  const drag = useRef<{ id: string; mode: 'move' | 'resize'; x: number; y: number; element: ComponentElement; blueprint: ComponentBlueprint } | null>(null);
  const boardDrag = useRef<{ axis: 'width' | 'height' | 'both'; x: number; y: number; blueprint: ComponentBlueprint } | null>(null);
  const aiAbort = useRef<AbortController | null>(null);
  const selected = blueprint.elements.find((element) => element.id === selectedId);
  const dirty = JSON.stringify(blueprint) !== savedJson;
  const busy = saving || generating;

  useEffect(() => {
    try { localStorage.setItem(DRAFT_KEY, JSON.stringify({ blueprint, saved, savedJson })); }
    catch { setError('草稿保存失败，请检查浏览器存储空间。'); }
  }, [blueprint, saved, savedJson]);
  useEffect(() => () => aiAbort.current?.abort(), []);
  const edit = (next: ComponentBlueprint, record = true) => dispatch({ type: 'edit', blueprint: next, record });
  const patchElement = (patch: Partial<ComponentElement>) => {
    if (!selected) return;
    const next = { ...selected, ...patch };
    if (!blueprint.grid) {
      next.width = clamp(next.width, 20, blueprint.width); next.height = clamp(next.height, 8, blueprint.height);
      next.x = clamp(next.x, 0, blueprint.width - next.width); next.y = clamp(next.y, 0, blueprint.height - next.height);
    }
    edit({ ...blueprint, elements: blueprint.elements.map((element) => element.id === selected.id ? next : element) });
  };
  const resizeBlueprint = (width: number, height: number) => {
    try { edit(resizeDesign(blueprint, width, height)); }
    catch (reason) { setError(reason instanceof Error ? reason.message : '网格尺寸无效。'); }
  };
  const beginBoardResize = (event: ReactPointerEvent<HTMLButtonElement>, axis: 'width' | 'height' | 'both') => {
    if (busy || mode !== 'design') return;
    event.preventDefault(); event.stopPropagation(); event.currentTarget.setPointerCapture(event.pointerId);
    dispatch({ type: 'checkpoint' });
    boardDrag.current = { axis, x: event.clientX, y: event.clientY, blueprint: blueprintOnly(blueprint) };
  };
  const moveBoardResize = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const current = boardDrag.current; if (!current) return;
    const original = current.blueprint;
    const dx = current.axis === 'height' ? 0 : Math.round((event.clientX - current.x) / zoom);
    const dy = current.axis === 'width' ? 0 : Math.round((event.clientY - current.y) / zoom);
    try { edit(resizeDesign(original, original.width + dx, original.height + dy), false); }
    catch (reason) { setError(reason instanceof Error ? reason.message : '无法调整设计区域大小。'); }
  };
  const changeGrid = (patch: Partial<GridLayout>) => {
    try { edit(toGridBlueprint(blueprint, { ...(blueprint.grid ?? DEFAULT_GRID), ...patch })); }
    catch (reason) { setError(reason instanceof Error ? reason.message : '无法调整网格。'); }
  };
  const changePlacement = (patch: Partial<GridPlacement>) => {
    if (!selected) return;
    try { edit(updateGridElement(blueprint, selected.id, patch)); }
    catch (reason) { setError(reason instanceof Error ? reason.message : '网格空间不足。'); }
  };
  const addElement = (kind: ElementKind, position?: { x: number; y: number }) => {
    if (busy || blueprint.elements.length >= 60) return;
    if (blueprint.grid) {
      const element = newElement(kind);
      try { edit(insertGridElement(blueprint, element, position)); setSelectedId(element.id); setMode('design'); }
      catch (reason) { setError(reason instanceof Error ? reason.message : '没有足够的网格空间。'); }
      return;
    }
    const y = position?.y ?? Math.max(20, ...blueprint.elements.map((element) => element.y + element.height + 12));
    const element = newElement(kind, position?.x ?? 20, y, blueprint.width - 40);
    const height = Math.min(1600, Math.max(blueprint.height, y + element.height + 20));
    element.x = clamp(element.x, 0, blueprint.width - element.width); element.y = clamp(element.y, 0, height - element.height);
    edit({ ...blueprint, height, elements: [...blueprint.elements, element] }); setSelectedId(element.id); setMode('design');
  };
  const beginDrag = (event: ReactPointerEvent<HTMLDivElement | HTMLButtonElement>, element: ComponentElement, action: 'move' | 'resize') => {
    if (busy || mode !== 'design') return;
    event.preventDefault(); event.stopPropagation(); event.currentTarget.setPointerCapture(event.pointerId);
    setSelectedId(element.id); dispatch({ type: 'checkpoint' }); drag.current = { id: element.id, mode: action, x: event.clientX, y: event.clientY, element: { ...element }, blueprint: blueprintOnly(blueprint) };
  };
  const moveDrag = (event: ReactPointerEvent) => {
    const current = drag.current; if (!current) return;
    const unit = (value: number) => snap ? Math.round(value / 8) * 8 : Math.round(value);
    const dx = (event.clientX - current.x) / zoom; const dy = (event.clientY - current.y) / zoom;
    const original = current.element;
    if (current.blueprint.grid && original.grid) {
      const { columnStep, rowStep } = gridMetrics(current.blueprint.width, current.blueprint.grid);
      const placement = current.mode === 'move'
        ? { column: original.grid.column + Math.round(dx / columnStep), row: original.grid.row + Math.round(dy / rowStep) }
        : { columnSpan: original.grid.columnSpan + Math.round(dx / columnStep), rowSpan: original.grid.rowSpan + Math.round(dy / rowStep) };
      try { edit(updateGridElement(current.blueprint, current.id, placement), false); }
      catch (reason) { setError(reason instanceof Error ? reason.message : '网格空间不足。'); }
      return;
    }
    const patch = current.mode === 'move'
      ? { x: clamp(unit(original.x + dx), 0, blueprint.width - original.width), y: clamp(unit(original.y + dy), 0, blueprint.height - original.height) }
      : { width: clamp(unit(original.width + dx), 20, blueprint.width - original.x), height: clamp(unit(original.height + dy), 8, blueprint.height - original.y) };
    edit({ ...blueprint, elements: blueprint.elements.map((element) => element.id === current.id ? { ...element, ...patch } : element) }, false);
  };
  const deleteElement = () => {
    if (!selected) return;
    edit({ ...blueprint, elements: blueprint.elements.filter((element) => element.id !== selected.id).map((element) => element.action.target === selected.id ? { ...element, action: { type: 'none', target: '', amount: 1 } } : element) }); setSelectedId(null);
  };
  const openTemplate = (template?: SavedComponent) => {
    if (dirty && !window.confirm('当前设计尚未保存到组件库，是否打开其他设计？当前草稿将被替换。')) return;
    const next = template ? blueprintOnly(template) : { name: '未命名组件', description: '', width: 420, height: 440, background: '#fffdf8', elements: [], grid: { ...DEFAULT_GRID } };
    dispatch({ type: 'reset', blueprint: next }); setSaved(template ? { id: template.id, version: template.version } : undefined); setSavedJson(template ? JSON.stringify(next) : '');
    setSelectedId(null); setPreviewValues({}); setNotice(''); setError(''); setMode('design');
  };
  const save = async (asCopy = false) => {
    if (!blueprint.name.trim()) { setError('请先填写组件名称。'); return; }
    setSaving(true); setError('');
    try {
      const template = await saveComponent(blueprint, asCopy ? undefined : saved);
      setSaved({ id: template.id, version: template.version }); setSavedJson(JSON.stringify(blueprintOnly(template)));
      edit(blueprintOnly(template), false); onSaved(template); setNotice(`已保存「${template.name}」v${template.version}，可返回画布从“我的组件”创建。`);
    } catch (reason) { setError(reason instanceof Error ? reason.message : '保存失败。'); }
    finally { setSaving(false); }
  };
  const deleteTemplate = async (template: SavedComponent) => {
    if (!window.confirm(`删除模板「${template.name}」？已经创建的画布实例会继续保留。`)) return;
    try { await removeComponent(template.id); onDeleted(template.id); if (saved?.id === template.id) { setSaved(undefined); setSavedJson(''); } setNotice('模板已删除，当前设计仍可另存为新组件。'); }
    catch (reason) { setError(reason instanceof Error ? reason.message : '删除失败。'); }
  };
  const generate = async () => {
    if (!aiPrompt.trim()) return;
    setGenerating(true); setError(''); const abort = new AbortController(); aiAbort.current = abort;
    try { let next = await generateComponent(aiPrompt, blueprint, aiAbort.current?.signal); if (!isBlueprint(next)) throw new Error('生成的组件数据不完整。'); if (next.grid || blueprint.grid) next = toGridBlueprint(next, next.grid ?? blueprint.grid!); edit(next); setSelectedId(null); setPreviewValues({}); setMode('design'); setNotice('AI 初稿已生成，可以继续拖动、调整属性或预览交互；撤销可恢复原设计。'); }
    catch (reason) { if (!abort.signal.aborted) setError(reason instanceof Error ? reason.message : '生成失败，请重试。'); }
    finally { setGenerating(false); aiAbort.current = null; }
  };

  return <div className="workshop">
    <header className="workshop-toolbar"><div><span className="workshop-eyebrow">COMPONENT STUDIO</span><h1>组件工坊</h1></div><span className="workshop-draft-state">{dirty ? '草稿自动保存在本机' : `已保存 · v${saved?.version ?? 1}`}</span><div className="workshop-toolbar-actions">
      <button disabled={busy || !editor.past.length} aria-label="撤销设计" onClick={() => dispatch({ type: 'undo' })}><Undo2 size={15} /></button><button disabled={busy || !editor.future.length} aria-label="重做设计" onClick={() => dispatch({ type: 'redo' })}><Redo2 size={15} /></button>
      <button disabled={busy} onClick={() => openTemplate()}><Plus size={15} />新建</button><button disabled={busy} onClick={onBack}><ArrowLeft size={15} />返回画布</button>
      {saved && <button disabled={busy} onClick={() => { void save(true); }}><Copy size={15} />另存为</button>}
      <button className="workshop-primary" disabled={busy} onClick={() => { void save(); }}><Save size={15} />{saving ? '保存中…' : '保存到组件库'}</button>
    </div></header>
    <div className="workshop-body">
      <aside className="workshop-library"><h2>基础元素 <small>{blueprint.elements.length} / 60</small></h2><p>点击添加，或拖到设计区域</p><div className="workshop-palette">{elementKinds.map((kind) => <button disabled={busy} key={kind} draggable={!busy} onDragStart={(event) => { event.dataTransfer.setData('application/x-workshop-element', kind); event.dataTransfer.effectAllowed = 'copy'; }} onClick={() => addElement(kind)}><Grip size={12} /><span>{kindNames[kind]}</span><Plus size={12} /></button>)}</div>
        <h2 className="workshop-library-heading">已保存组件 <small>{templates.length}</small></h2>
        {!templates.length && <p className="workshop-library-empty">保存第一个设计，让它出现在画布的“我的组件”中。</p>}
        {templates.map((template) => <div className={`workshop-saved ${saved?.id === template.id ? 'is-active' : ''}`} key={template.id}><button disabled={busy} onClick={() => openTemplate(template)}><LayoutGrid size={15} /><span><strong>{template.name}</strong><small>v{template.version} · {template.elements.length} 个元素</small></span></button><button disabled={busy} aria-label={`删除模板 ${template.name}`} onClick={() => { void deleteTemplate(template); }}><Trash2 size={13} /></button></div>)}
      </aside>
      <main className="workshop-main">
        <div className="workshop-ai"><div><Sparkles size={17} /><strong>用一句话，搭建一个工具</strong><span>{model || 'Harness 默认模型'}</span></div><textarea aria-label="AI 组件需求" maxLength={4000} value={aiPrompt} onChange={(event) => setAiPrompt(event.target.value)} placeholder="例如：制作一个预算计算工具，输入单价和数量，自动计算总价…" rows={2} /><div className="workshop-ai-bottom"><small>使用 Harness 默认模型（{model || '跟随默认'}）</small><button disabled={busy || !aiPrompt.trim()} onClick={() => { void generate(); }}><Sparkles size={14} />{generating ? '正在生成设计…' : 'AI 生成 / 修改'}</button></div></div>
        {error && <DismissibleNotice message={error} tone="error" onDismiss={() => setError('')} />}{notice && <DismissibleNotice message={notice} onDismiss={() => setNotice('')} />}
        <div className="workshop-stage-toolbar"><div className="workshop-mode"><button className={mode === 'design' ? 'active' : ''} onClick={() => setMode('design')}>搭建</button><button className={mode === 'preview' ? 'active' : ''} onClick={() => { setPreviewValues(initialValues(blueprint)); setMode('preview'); }}>交互预览</button></div><select aria-label="排版方式" disabled={busy} value={blueprint.grid ? 'grid' : 'free'} onChange={(event) => { if (event.target.value === 'grid') changeGrid({}); else edit(toFreeBlueprint(blueprint)); }}><option value="grid">网格布局</option><option value="free">自由布局</option></select>{blueprint.grid && <button className="workshop-coarse-grid" disabled={busy} onClick={() => changeGrid({ columns: 6, rowHeight: 48, autoColumns: true, cellWidth: 56 })}>大网格</button>}<span>{blueprint.grid ? `${blueprint.grid.columns} 列 · ` : ''}{blueprint.width} × {blueprint.height}</span><label><input type="checkbox" checked={snap} onChange={(event) => setSnap(event.target.checked)} />{blueprint.grid ? '显示网格' : '对齐辅助'}</label><select aria-label="设计缩放" value={zoom} onChange={(event) => setZoom(Number(event.target.value))}>{[0.5,0.75,1,1.25,1.5].map((value) => <option key={value} value={value}>{value * 100}%</option>)}</select></div>
        <div className="workshop-stage-scroll"><div className="workshop-stage-size" style={{ width: blueprint.width * zoom, height: blueprint.height * zoom }}><div className={`workshop-artboard ${mode === 'preview' ? 'is-preview' : ''} ${mode === 'design' && blueprint.grid ? 'is-grid' : ''}`} style={{ width: blueprint.width, height: blueprint.height, background: blueprint.background, transform: `scale(${zoom})`, ...(mode === 'design' ? gridSurfaceStyle(blueprint) : {}) }} onPointerDown={() => setSelectedId(null)} onDragOver={(event) => event.preventDefault()} onDrop={(event) => { event.preventDefault(); const kind = event.dataTransfer.getData('application/x-workshop-element') as ElementKind; if (!elementKinds.includes(kind)) return; const bounds = event.currentTarget.getBoundingClientRect(); addElement(kind, { x: Math.round((event.clientX - bounds.left) / zoom), y: Math.round((event.clientY - bounds.top) / zoom) }); }}>
          {mode === 'design' && blueprint.grid && snap && <div className="workshop-grid-guide" aria-hidden="true" style={{ left: blueprint.grid.padding, top: blueprint.grid.padding, right: blueprint.grid.padding, display: 'grid', gridTemplateColumns: `repeat(${blueprint.grid.columns}, minmax(0, 1fr))`, gridAutoRows: blueprint.grid.rowHeight, gap: blueprint.grid.gap }}>
            {Array.from({ length: Math.max(1, Math.floor((blueprint.height - 2 * blueprint.grid.padding + blueprint.grid.gap) / (blueprint.grid.rowHeight + blueprint.grid.gap))) * blueprint.grid.columns }, (_, index) => <span key={index}>{index < blueprint.grid!.columns ? index + 1 : ''}</span>)}
          </div>}
          {mode === 'preview' ? <WidgetRenderer blueprint={blueprint} values={previewValues} onChange={setPreviewValues} /> : blueprint.elements.map((element) => <div key={element.id} className={`workshop-design-element ${blueprint.grid ? 'is-grid-element' : ''} ${selectedId === element.id ? 'is-selected' : ''}`} data-element-id={element.id} style={elementLayoutStyle(element, blueprint.grid)} onPointerDown={(event) => beginDrag(event, element, 'move')} onPointerMove={moveDrag} onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }}><div className="workshop-element-content"><WidgetElement element={element} value={element.value} values={initialValues(blueprint)} editing onChange={() => {}} onAction={() => {}} /></div>{selectedId === element.id && <><span className="workshop-selection-label">{kindNames[element.kind]}{element.grid && ` · ${element.grid.columnSpan}列 × ${element.grid.rowSpan}行`}</span><button className="workshop-resize-handle" aria-label="调整元素尺寸" onPointerDown={(event) => beginDrag(event, element, 'resize')} onPointerMove={moveDrag} onPointerUp={() => { drag.current = null; }} /></>}</div>)}
          {!blueprint.elements.length && mode === 'design' && <div className="workshop-empty-stage"><LayoutGrid size={30} /><strong>从一个元素开始</strong><span>从左侧拖入元素，或用 AI 生成初稿。</span></div>}
        </div>{mode === 'design' && (['width', 'height', 'both'] as const).map((axis) => <button key={axis} className={`workshop-board-resize workshop-board-resize-${axis}`} aria-label={axis === 'width' ? '拖动调整设计区宽度' : axis === 'height' ? '拖动调整设计区高度' : '拖动调整设计区大小'} title={axis === 'width' ? '拖动调整宽度' : axis === 'height' ? '拖动调整高度' : '拖动调整宽高'} disabled={busy} onPointerDown={(event) => beginBoardResize(event, axis)} onPointerMove={moveBoardResize} onPointerUp={() => { boardDrag.current = null; }} onPointerCancel={() => { boardDrag.current = null; }} onKeyDown={(event) => { if (!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(event.key)) return; event.preventDefault(); const step = event.shiftKey ? 32 : 8; resizeBlueprint(blueprint.width + (axis !== 'height' ? event.key === 'ArrowRight' ? step : event.key === 'ArrowLeft' ? -step : 0 : 0), blueprint.height + (axis !== 'width' ? event.key === 'ArrowDown' ? step : event.key === 'ArrowUp' ? -step : 0 : 0)); }} />)}</div></div>
        <footer className="workshop-stage-footer">{mode === 'design' ? blueprint.grid ? '拖动调整行列 · 右下角调整占用格数 · 冲突元素自动向下让位 · 拖动设计区边缘或右下角调整整体大小' : '拖动移动 · 右下角调整尺寸 · 在右侧配置外观与交互' : '预览中的填写与点击不会修改模板初始数据'}</footer>
      </main>
      <aside className="workshop-inspector"><fieldset disabled={busy}><h2>{selected ? '元素属性' : '组件设置'}</h2>
        {blueprint.grid && <details className="workshop-grid-settings" open={!selected}><summary>网格设置</summary><label className="workshop-checkbox"><input aria-label="自动调整列数" type="checkbox" checked={!!blueprint.grid.autoColumns} onChange={(event) => changeGrid({ autoColumns: event.target.checked })} />列数随设计区宽度自动调整</label>{blueprint.grid.autoColumns && <label>格子目标宽度<input aria-label="格子目标宽度" type="number" min={32} max={160} value={blueprint.grid.cellWidth ?? 56} onChange={(event) => changeGrid({ cellWidth: clamp(Number(event.target.value) || 56, 32, 160) })} /></label>}<div className="workshop-property-grid">{(['columns','rowHeight','gap','padding'] as const).map((field) => <label key={field}>{({columns:'列数',rowHeight:'行高',gap:'间距',padding:'内边距'})[field]}<input aria-label={`网格${field}`} type="number" value={blueprint.grid![field]} min={field === 'columns' ? 2 : field === 'rowHeight' ? 12 : 0} max={field === 'columns' ? 24 : field === 'rowHeight' ? 96 : field === 'gap' ? 32 : 48} onChange={(event) => { const value = Number(event.target.value); if (Number.isFinite(value)) changeGrid({ [field]: value, ...(field === 'columns' ? { autoColumns: false } : {}) }); }} /></label>)}</div><p>拖宽设计区自动增加列，缩窄时减少列。手动填写列数则切换为固定列数。</p></details>}
        {selected ? <>
          <div className="workshop-selected-kind">{kindNames[selected.kind]}<code>{selected.id}</code></div>
          {blueprint.grid && selected.grid && <div className="workshop-property-grid workshop-placement-controls">{(['column','row','columnSpan','rowSpan'] as const).map((field) => <label key={field}>{({column:'起始列',row:'起始行',columnSpan:'占用列数',rowSpan:'占用行数'})[field]}<input aria-label={`元素网格${field}`} type="number" min={1} value={selected.grid![field]} onChange={(event) => { const value = Number(event.target.value); if (Number.isFinite(value)) changePlacement({ [field]: value }); }} /></label>)}</div>}
          <label>名称 / 标签<input aria-label="元素名称" value={selected.label} onChange={(event) => patchElement({ label: event.target.value })} /></label>
          <div className={`workshop-property-grid ${blueprint.grid ? 'workshop-pixel-reference' : ''}`}>{(['x','y','width','height'] as const).map((field) => <label key={field}>{({x:'横向位置',y:'纵向位置',width:'宽度',height:'高度'})[field]}<input type="number" aria-label={`元素${field}`} readOnly={!!blueprint.grid} value={selected[field]} onChange={(event) => { const value = Number(event.target.value); if (Number.isFinite(value)) patchElement({ [field]: Math.round(value) }); }} /></label>)}</div>
          <div className="workshop-property-grid"><label>文字颜色<input type="color" aria-label="元素文字颜色" value={selected.color} onChange={(event) => patchElement({ color: event.target.value })} /></label><label>背景颜色<input type="color" aria-label="元素背景颜色" value={selected.background} onChange={(event) => patchElement({ background: event.target.value })} /></label><label>字号<input type="number" min={10} max={48} value={selected.fontSize} onChange={(event) => patchElement({ fontSize: clamp(Number(event.target.value) || 14, 10, 48) })} /></label><label>圆角<input type="number" min={0} max={40} value={selected.radius} onChange={(event) => patchElement({ radius: clamp(Number(event.target.value), 0, 40) })} /></label></div>
          {['text','input','number','date','progress','table','select'].includes(selected.kind) && <label>{selected.kind === 'table' ? '表格初始内容（用 | 分列）' : '初始内容 / 数值'}<textarea aria-label="元素初始内容" rows={selected.kind === 'table' ? 5 : 3} value={String(selected.value)} onChange={(event) => patchElement({ value: ['number','progress'].includes(selected.kind) ? Number(event.target.value) || 0 : event.target.value })} /></label>}
          {selected.kind === 'checkbox' && <label className="workshop-checkbox"><input type="checkbox" checked={Boolean(selected.value)} onChange={(event) => patchElement({ value: event.target.checked })} />初始为已勾选</label>}
          {selected.kind === 'select' && <label>选项（每行一个）<textarea rows={5} value={selected.options.join('\n')} onChange={(event) => patchElement({ options: event.target.value.split('\n').slice(0,30) })} /></label>}
          {selected.kind === 'image' && <label>图片地址<input type="url" placeholder="https://…" value={selected.url} onChange={(event) => patchElement({ url: event.target.value })} /></label>}
          {selected.kind === 'metric' && <label>计算表达式<input placeholder="字段ID * 2" value={selected.formula} onChange={(event) => patchElement({ formula: event.target.value })} /><small>支持四则运算和括号。可引用以下数字元素：</small>{blueprint.elements.filter((element) => ['number','progress'].includes(element.kind)).map((element) => <button className="workshop-variable" key={element.id} onClick={() => patchElement({ formula: selected.formula + element.id })}>{element.label} · {element.id}</button>)}</label>}
          {selected.kind === 'button' && <div className="workshop-interaction"><h3>点击交互</h3><label>操作<select aria-label="按钮操作" value={selected.action.type} onChange={(event) => { const type = event.target.value as ComponentElement['action']['type']; const target = blueprint.elements.find((element) => type === 'toggle' ? element.kind === 'checkbox' : ['number','progress'].includes(element.kind)); patchElement({ action: { ...selected.action, type, target: target?.id || '' } }); }}><option value="none">仅展示按钮</option><option value="increment">调整数字 / 进度</option><option value="toggle">切换勾选状态</option><option value="reset">重置全部数据</option></select></label>{['increment','toggle'].includes(selected.action.type) && <label>关联元素<select value={selected.action.target} onChange={(event) => patchElement({ action: { ...selected.action, target: event.target.value } })}><option value="">请选择目标</option>{blueprint.elements.filter((element) => selected.action.type === 'toggle' ? element.kind === 'checkbox' : ['number','progress'].includes(element.kind)).map((element) => <option key={element.id} value={element.id}>{element.label}</option>)}</select></label>}{selected.action.type === 'increment' && <label>变化量<input type="number" value={selected.action.amount} onChange={(event) => patchElement({ action: { ...selected.action, amount: Number(event.target.value) || 0 } })} /></label>}</div>}
          <button className="workshop-danger" onClick={deleteElement}><Trash2 size={14} />删除元素</button>
        </> : <>
          <label>组件名称<input aria-label="组件名称" maxLength={100} value={blueprint.name} onChange={(event) => edit({ ...blueprint, name: event.target.value })} /></label><label>描述<textarea rows={3} maxLength={500} value={blueprint.description} onChange={(event) => edit({ ...blueprint, description: event.target.value })} /></label>
          <div className="workshop-property-grid"><label>宽度<input type="number" min={240} max={1200} value={blueprint.width} onChange={(event) => resizeBlueprint(clamp(Math.round(Number(event.target.value)) || 420,240,1200),blueprint.height)} /></label><label>高度<input type="number" min={160} max={1600} value={blueprint.height} onChange={(event) => resizeBlueprint(blueprint.width,clamp(Math.round(Number(event.target.value)) || 440,160,1600))} /></label></div>
          <label>组件背景<input type="color" value={blueprint.background} onChange={(event) => edit({ ...blueprint, background: event.target.value })} /></label><p className="workshop-inspector-hint">点击设计区域中的元素，编辑它的位置、外观和交互。保存后的模板会出现在项目画布中，每个实例独立保存数据。</p><p className="workshop-inspector-hint">修改模板只影响以后创建的实例；已有实例保留创建时的版本。</p>
        </>}
      </fieldset></aside>
    </div>
  </div>;
}
