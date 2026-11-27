export const elementKinds = ['heading', 'text', 'input', 'number', 'date', 'select', 'checkbox', 'button', 'progress', 'metric', 'image', 'divider', 'table'] as const;
export type ElementKind = typeof elementKinds[number];
export type FieldValue = string | number | boolean;
export type WidgetValues = Record<string, FieldValue>;
export type GridLayout = { columns: number; rowHeight: number; gap: number; padding: number; autoColumns?: boolean; cellWidth?: number };
export type GridPlacement = { column: number; row: number; columnSpan: number; rowSpan: number };
export type ComponentElement = {
  id: string; kind: ElementKind; label: string; x: number; y: number; width: number; height: number;
  value: FieldValue; options: string[]; formula: string; url: string; color: string; background: string;
  fontSize: number; radius: number; action: { type: 'none' | 'increment' | 'toggle' | 'reset'; target: string; amount: number };
  grid?: GridPlacement | null;
};
export type ComponentBlueprint = { name: string; description: string; width: number; height: number; background: string; elements: ComponentElement[]; grid?: GridLayout | null };
export type SavedComponent = ComponentBlueprint & { id: string; version: number; updated_at: string };
export const kindNames: Record<ElementKind, string> = { heading: '标题', text: '文字', input: '文本输入', number: '数字', date: '日期', select: '下拉选项', checkbox: '勾选', button: '交互按钮', progress: '进度', metric: '计算结果', image: '图片', divider: '分割线', table: '表格' };

export function newElement(kind: ElementKind, x = 20, y = 20, width = 320): ComponentElement {
  return {
    id: `field_${crypto.randomUUID().replace(/-/g, '').slice(0, 10)}`, kind, label: kindNames[kind], x, y,
    width: Math.min(width, kind === 'divider' ? 360 : 320), height: kind === 'divider' ? 12 : kind === 'table' ? 180 : kind === 'image' ? 160 : kind === 'heading' ? 42 : 64,
    value: kind === 'checkbox' ? false : kind === 'number' ? 0 : kind === 'progress' ? 30 : kind === 'text' ? '在这里写下说明文字。' : kind === 'table' ? '项目|数量\n示例事项|1' : '',
    options: kind === 'select' ? ['选项一', '选项二', '选项三'] : [], formula: '', url: '', color: kind === 'button' ? '#ffffff' : '#354052', background: kind === 'button' ? '#76538f' : '#fffdf8',
    fontSize: kind === 'heading' ? 24 : 14, radius: 6, action: { type: 'none', target: '', amount: 1 },
  };
}

export function initialBlueprint(): ComponentBlueprint {
  const heading = { ...newElement('heading'), label: '每天进步一点点', width: 380 };
  const text = { ...newElement('text', 20, 66), value: '记录今日目标，让每一次坚持都看得见。', width: 380, height: 28, fontSize: 12 };
  const goal = { ...newElement('input', 20, 112), label: '今日目标', value: '阅读 30 分钟', width: 380 };
  const count = { ...newElement('number', 20, 192), label: '累计打卡', width: 180 };
  const done = { ...newElement('checkbox', 216, 192), label: '今日已完成', width: 184 };
  const button = { ...newElement('button', 20, 280), label: '＋ 记录一次打卡', width: 380, height: 44, action: { type: 'increment' as const, target: count.id, amount: 1 } };
  const progress = { ...newElement('progress', 20, 344), label: '本周完成进度', width: 380 };
  return { name: '习惯打卡工具', description: '记录目标、完成状态与累计打卡次数', width: 420, height: 440, background: '#fffdf8', elements: [heading, text, goal, count, done, button, progress] };
}

export function blueprintOnly(source: ComponentBlueprint): ComponentBlueprint {
  return structuredClone({ name: source.name, description: source.description, width: source.width, height: source.height, background: source.background, elements: source.elements, ...(source.grid ? { grid: source.grid } : {}) });
}

export function isBlueprint(value: unknown): value is ComponentBlueprint {
  if (!value || typeof value !== 'object') return false;
  const item = value as ComponentBlueprint;
  const valid = typeof item.name === 'string' && Number.isFinite(item.width) && item.width >= 240 && item.width <= 1200
    && Number.isFinite(item.height) && item.height >= 160 && item.height <= 1600 && typeof item.background === 'string'
    && Array.isArray(item.elements) && item.elements.length <= 60 && item.elements.every((element) => element && elementKinds.includes(element.kind)
      && typeof element.id === 'string' && typeof element.label === 'string' && typeof element.formula === 'string' && typeof element.url === 'string'
      && Array.isArray(element.options) && element.action && ['none', 'increment', 'toggle', 'reset'].includes(element.action.type)
      && [element.x, element.y, element.width, element.height].every(Number.isFinite));
  if (!valid) return false;
  if (!item.grid) return true;
  const grid = item.grid;
  return (grid.autoColumns === undefined || typeof grid.autoColumns === 'boolean')
    && (grid.cellWidth === undefined || Number.isInteger(grid.cellWidth) && grid.cellWidth >= 32 && grid.cellWidth <= 160)
    && [grid.columns, grid.rowHeight, grid.gap, grid.padding].every(Number.isInteger) && grid.columns >= 2 && grid.columns <= 24
    && grid.rowHeight >= 12 && grid.rowHeight <= 96 && grid.gap >= 0 && grid.gap <= 32 && grid.padding >= 0 && grid.padding <= 48
    && item.elements.every((element) => element.grid && [element.grid.column, element.grid.row, element.grid.columnSpan, element.grid.rowSpan].every((value) => Number.isInteger(value) && value >= 1)
      && element.grid.column + element.grid.columnSpan - 1 <= grid.columns);
}

export function initialValues(blueprint: ComponentBlueprint): WidgetValues {
  return Object.fromEntries(blueprint.elements.map((element) => [element.id, element.value]));
}

export function applyButton(blueprint: ComponentBlueprint, values: WidgetValues, action: ComponentElement['action']): WidgetValues {
  if (action.type === 'reset') return initialValues(blueprint);
  const target = blueprint.elements.find((element) => element.id === action.target);
  if (!target) return values;
  if (action.type === 'toggle' && target.kind === 'checkbox') return { ...values, [target.id]: !Boolean(values[target.id] ?? target.value) };
  if (action.type === 'increment' && ['number', 'progress'].includes(target.kind)) {
    const value = Number(values[target.id] ?? target.value) + action.amount;
    if (!Number.isFinite(value)) return values;
    return { ...values, [target.id]: target.kind === 'progress' ? Math.max(0, Math.min(100, value)) : Math.round(value * 1000000) / 1000000 };
  }
  return values;
}

// Arithmetic parser: field identifiers and + - * / only; no code evaluation.
export function calculateMetric(formula: string, values: WidgetValues): string {
  if (!formula.trim()) return '待配置';
  const tokens = formula.match(/[A-Za-z_][A-Za-z0-9_]*|(?:\d+(?:\.\d*)?|\.\d+)|[()+\-*/]/g) ?? [];
  if (tokens.join('') !== formula.replace(/\s/g, '')) return '表达式有误';
  let index = 0;
  const atom = (): number => {
    const token = tokens[index++];
    if (token === '+') return atom();
    if (token === '-') return -atom();
    if (token === '(') { const result = expression(); if (tokens[index++] !== ')') throw new Error(); return result; }
    if (!token) throw new Error();
    if (/^[A-Za-z_]/.test(token)) { if (!Object.hasOwn(values, token)) throw new Error(); const value = Number(values[token]); if (!Number.isFinite(value)) throw new Error(); return value; }
    if (!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(token)) throw new Error();
    return Number(token);
  };
  const product = (): number => { let result = atom(); while (tokens[index] === '*' || tokens[index] === '/') { const op = tokens[index++]; const value = atom(); result = op === '*' ? result * value : result / value; } return result; };
  const expression = (): number => { let result = product(); while (tokens[index] === '+' || tokens[index] === '-') { const op = tokens[index++]; const value = product(); result = op === '+' ? result + value : result - value; } return result; };
  try { const result = expression(); return index === tokens.length && Number.isFinite(result) ? String(Math.round(result * 1000000) / 1000000) : '无法计算'; } catch { return '表达式有误'; }
}
