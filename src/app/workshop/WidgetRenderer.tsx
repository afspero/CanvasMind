import type { CSSProperties } from 'react';
import './widget.css';
import { applyButton, calculateMetric, initialValues, type ComponentBlueprint, type ComponentElement, type FieldValue, type WidgetValues } from './model';
import { elementLayoutStyle, gridSurfaceStyle } from './grid';

export function WidgetElement({ element, value, values, onChange, onAction, editing = false }: {
  element: ComponentElement; value: FieldValue; values: WidgetValues; onChange: (value: FieldValue) => void;
  onAction: () => void; editing?: boolean;
}) {
  const style: CSSProperties = { color: element.color, background: element.background, fontSize: element.fontSize, borderRadius: element.radius };
  const label = <span className="widget-field-label">{element.label}</span>;
  const inputProps = { disabled: editing, 'aria-label': element.label || element.id };
  if (element.kind === 'heading') return <div className="widget-heading" style={style}>{element.label}</div>;
  if (element.kind === 'text') return <div className="widget-text" style={style}>{String(value || element.label)}</div>;
  if (element.kind === 'divider') return <div className="widget-divider" style={{ borderColor: element.color }} />;
  if (element.kind === 'image') return /^https?:\/\//i.test(element.url) ? <img className="widget-image" src={element.url} alt={element.label} style={{ borderRadius: element.radius }} /> : <div className="widget-image-empty" style={style}>{element.label || '图片'}</div>;
  if (element.kind === 'button') return <button {...inputProps} className="widget-button" style={style} onClick={onAction}>{element.label}</button>;
  if (element.kind === 'checkbox') return <label className="widget-checkbox" style={style}><input {...inputProps} type="checkbox" checked={Boolean(value)} onChange={(event) => onChange(event.target.checked)} /><span>{element.label}</span></label>;
  if (element.kind === 'metric') return <div className="widget-metric" style={style}>{label}<strong>{calculateMetric(element.formula, values)}</strong></div>;
  if (element.kind === 'progress') { const progress = Math.max(0, Math.min(100, Number(value) || 0)); return <div className="widget-progress" style={style}>{label}<div><progress max={100} value={progress} /><span>{progress}%</span></div><input {...inputProps} type="range" min={0} max={100} value={progress} onChange={(event) => onChange(Number(event.target.value))} /></div>; }
  if (element.kind === 'table') {
    const rows = String(value).split('\n').map((row) => row.split('|'));
    const headers = rows[0] ?? ['列1'];
    const saveCell = (row: number, col: number, next: string) => { const copy = rows.map((cells) => [...cells]); copy[row][col] = next.replace(/[|\n]/g, ' '); onChange(copy.map((cells) => cells.join('|')).join('\n')); };
    return <div className="widget-table" style={style}>{label}<table><thead><tr>{headers.map((header, i) => <th key={i}>{header}</th>)}</tr></thead><tbody>{rows.slice(1).map((row, i) => <tr key={i}>{headers.map((_, col) => <td key={col}><input {...inputProps} aria-label={`${element.label} 第${i + 1}行第${col + 1}列`} value={row[col] ?? ''} onChange={(event) => saveCell(i + 1, col, event.target.value)} /></td>)}</tr>)}</tbody></table><button disabled={editing} onClick={() => onChange(`${value}\n${headers.map(() => '').join('|')}`)}>＋ 添加行</button></div>;
  }
  return <label className="widget-input-field" style={style}>{label}{element.kind === 'select'
    ? <select {...inputProps} value={String(value)} onChange={(event) => onChange(event.target.value)}><option value="">请选择</option>{element.options.map((option, index) => <option key={index} value={option}>{option}</option>)}</select>
    : <input {...inputProps} type={element.kind === 'number' ? 'number' : element.kind === 'date' ? 'date' : 'text'} value={String(value)} onChange={(event) => { const next = element.kind === 'number' && event.target.value !== '' ? Number(event.target.value) : event.target.value; if (typeof next !== 'number' || Number.isFinite(next)) onChange(next); }} />}</label>;
}

export function WidgetRenderer({ blueprint, values, onChange }: { blueprint: ComponentBlueprint; values: WidgetValues; onChange: (values: WidgetValues) => void }) {
  const defaults = initialValues(blueprint);
  const current = { ...defaults, ...values };
  return <div className={`widget-surface nodrag nowheel ${blueprint.grid ? 'is-grid' : ''}`} style={{ width: blueprint.width, height: blueprint.height, background: blueprint.background, ...gridSurfaceStyle(blueprint) }}>
    {blueprint.elements.map((element) => <div key={element.id} className={blueprint.grid ? 'widget-grid-item' : 'widget-positioned'} style={elementLayoutStyle(element, blueprint.grid)}>
      <WidgetElement element={element} value={current[element.id]} values={current} onChange={(value) => onChange({ ...current, [element.id]: value })} onAction={() => onChange(applyButton(blueprint, current, element.action))} />
    </div>)}
  </div>;
}
