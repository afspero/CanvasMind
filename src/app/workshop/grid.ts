import type { ComponentBlueprint, ComponentElement, ElementKind, GridLayout, GridPlacement } from './model';

export const DEFAULT_GRID: GridLayout = { columns: 6, rowHeight: 48, gap: 8, padding: 16, autoColumns: true, cellWidth: 56 };
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

export function fitGrid(width: number, config: GridLayout): GridLayout {
  const cellWidth = clamp(Math.round(config.cellWidth ?? 56), 32, 160);
  const columns = config.autoColumns
    ? clamp(Math.floor((width - 2 * config.padding + config.gap) / (cellWidth + config.gap)), 2, 24)
    : clamp(Math.round(config.columns), 2, 24);
  const padding = clamp(Math.round(config.padding), 0, Math.min(48, Math.floor((width - columns * 8) / 2)));
  const gap = clamp(Math.round(config.gap), 0, Math.min(32, Math.floor((width - 2 * padding - columns * 8) / (columns - 1))));
  return { ...config, columns, padding, gap, rowHeight: clamp(Math.round(config.rowHeight), 12, 96), ...(config.autoColumns ? { cellWidth } : {}) };
}

export function gridMetrics(width: number, config: GridLayout) {
  const columnWidth = (width - 2 * config.padding - (config.columns - 1) * config.gap) / config.columns;
  return { columnWidth, columnStep: columnWidth + config.gap, rowStep: config.rowHeight + config.gap };
}

export function gridGeometry(width: number, config: GridLayout, place: GridPlacement) {
  const { columnStep } = gridMetrics(width, config);
  const x = Math.round(config.padding + (place.column - 1) * columnStep);
  const right = Math.round(config.padding + (place.column - 1 + place.columnSpan) * columnStep - config.gap);
  return { x, y: config.padding + (place.row - 1) * (config.rowHeight + config.gap), width: right - x, height: place.rowSpan * config.rowHeight + (place.rowSpan - 1) * config.gap };
}

export function pointToGrid(width: number, config: GridLayout, point: { x: number; y: number }) {
  const { columnStep, rowStep } = gridMetrics(width, config);
  return { column: clamp(Math.round((point.x - config.padding) / columnStep) + 1, 1, config.columns), row: Math.max(1, Math.round((point.y - config.padding) / rowStep) + 1) };
}

export function gridOverlaps(a: GridPlacement, b: GridPlacement) {
  return a.column < b.column + b.columnSpan && b.column < a.column + a.columnSpan && a.row < b.row + b.rowSpan && b.row < a.row + a.rowSpan;
}

function maxRows(config: GridLayout) { return Math.floor((1600 - 2 * config.padding + config.gap) / (config.rowHeight + config.gap)); }
function bounded(place: GridPlacement, config: GridLayout): GridPlacement {
  const columnSpan = clamp(Math.round(place.columnSpan), 1, config.columns);
  const rowSpan = clamp(Math.round(place.rowSpan), 1, maxRows(config));
  return { columnSpan, rowSpan, column: clamp(Math.round(place.column), 1, config.columns - columnSpan + 1), row: clamp(Math.round(place.row), 1, maxRows(config) - rowSpan + 1) };
}

function arrange(blueprint: ComponentBlueprint, config: GridLayout, preferredId?: string): ComponentBlueprint {
  const items = [...blueprint.elements].sort((a, b) => {
    if (a.id === preferredId) return -1; if (b.id === preferredId) return 1;
    return (a.grid?.row ?? 1) - (b.grid?.row ?? 1) || (a.grid?.column ?? 1) - (b.grid?.column ?? 1);
  });
  const placed = new Map<string, ComponentElement>();
  for (const element of items) {
    if (!element.grid) throw new Error('网格位置缺失，请重新转换布局。');
    const grid = bounded(element.grid, config);
    while ([...placed.values()].some((other) => gridOverlaps(grid, other.grid!))) {
      grid.row += 1;
      if (grid.row + grid.rowSpan - 1 > maxRows(config)) throw new Error('网格空间不足，请减小行高、间距或元素占用行数。');
    }
    placed.set(element.id, { ...element, grid, ...gridGeometry(blueprint.width, config, grid) });
  }
  const elements = blueprint.elements.map((element) => placed.get(element.id)!);
  const height = Math.max(160, blueprint.height, ...elements.map((element) => element.y + element.height + config.padding));
  if (height > 1600) throw new Error('布局高度超过1600，请减小行高或减少占用行数。');
  return { ...blueprint, grid: config, height, elements };
}

export function toGridBlueprint(blueprint: ComponentBlueprint, requested: GridLayout = blueprint.grid ?? DEFAULT_GRID): ComponentBlueprint {
  const config = fitGrid(blueprint.width, requested);
  const { columnStep, rowStep } = gridMetrics(blueprint.width, config);
  const oldColumns = blueprint.grid?.columns;
  const elements = blueprint.elements.map((element) => {
    const grid = element.grid && oldColumns ? {
      ...element.grid, column: config.autoColumns ? element.grid.column : Math.floor((element.grid.column - 1) * config.columns / oldColumns) + 1,
      columnSpan: config.autoColumns ? element.grid.columnSpan : Math.max(1, Math.round(element.grid.columnSpan * config.columns / oldColumns)),
    } : {
      ...pointToGrid(blueprint.width, config, element), columnSpan: Math.max(1, Math.ceil((element.width + config.gap) / columnStep)),
      rowSpan: Math.max(1, Math.ceil((element.height + config.gap) / rowStep)),
    };
    return { ...element, grid };
  });
  return arrange({ ...blueprint, elements }, config);
}

export function toFreeBlueprint(blueprint: ComponentBlueprint): ComponentBlueprint {
  const { grid: _grid, ...rest } = blueprint;
  return { ...rest, elements: blueprint.elements.map(({ grid: _place, ...element }) => element) };
}

// Resize from the gesture's original blueprint so dragging back restores geometry.
export function resizeDesign(blueprint: ComponentBlueprint, width: number, height: number): ComponentBlueprint {
  width = clamp(Math.round(width), 240, 1200);
  height = clamp(Math.round(height), 160, 1600);
  if (blueprint.grid) {
    return toGridBlueprint({ ...blueprint, width, height }, fitGrid(width, blueprint.grid));
  }
  return { ...blueprint, width, height, elements: blueprint.elements.map((element) => {
    const ew = Math.min(element.width, width); const eh = Math.min(element.height, height);
    return { ...element, width: ew, height: eh, x: Math.min(element.x, width - ew), y: Math.min(element.y, height - eh) };
  }) };
}

export function updateGridElement(blueprint: ComponentBlueprint, id: string, patch: Partial<GridPlacement>): ComponentBlueprint {
  if (!blueprint.grid) return blueprint;
  return arrange({ ...blueprint, elements: blueprint.elements.map((element) => element.id === id ? { ...element, grid: { ...element.grid!, ...patch } } : element) }, blueprint.grid, id);
}

function defaultSpan(kind: ElementKind, config: GridLayout) {
  const { columns, rowHeight, gap } = config;
  const originalRows = kind === 'divider' ? 1 : kind === 'table' ? 7 : kind === 'image' ? 6 : kind === 'metric' ? 4 : ['heading','text','button'].includes(kind) ? 2 : 3;
  return {
    columnSpan: ['number','date','select','checkbox','progress','metric','image'].includes(kind) ? Math.max(1, Math.floor(columns / 2)) : columns,
    rowSpan: Math.max(1, Math.ceil((originalRows * 32 - 8 + gap) / (rowHeight + gap))),
  };
}

export function insertGridElement(blueprint: ComponentBlueprint, element: ComponentElement, point?: { x: number; y: number }): ComponentBlueprint {
  const config = blueprint.grid ?? DEFAULT_GRID;
  const span = defaultSpan(element.kind, config);
  let place = { ...span, column: 1, row: 1 };
  if (point) place = { ...place, ...pointToGrid(blueprint.width, config, point) };
  else {
    let found = false;
    for (let row = 1; row <= maxRows(config) - span.rowSpan + 1 && !found; row++) {
      for (let column = 1; column <= config.columns - span.columnSpan + 1; column++) {
        const candidate = { ...span, row, column };
        if (!blueprint.elements.some((other) => other.grid && gridOverlaps(candidate, other.grid))) { place = candidate; found = true; break; }
      }
    }
    if (!found) throw new Error('没有足够的空白网格，请减小元素或调整行高。');
  }
  return arrange({ ...blueprint, elements: [...blueprint.elements, { ...element, grid: place }] }, config, element.id);
}

export function gridSurfaceStyle(blueprint: ComponentBlueprint) {
  return blueprint.grid ? { display: 'grid', gridTemplateColumns: `repeat(${blueprint.grid.columns}, minmax(0, 1fr))`, gridAutoRows: `${blueprint.grid.rowHeight}px`, gap: `${blueprint.grid.gap}px`, padding: `${blueprint.grid.padding}px`, alignContent: 'start' } : {};
}

export function elementLayoutStyle(element: ComponentElement, grid: GridLayout | null | undefined) {
  return grid && element.grid
    ? { gridColumn: `${element.grid.column} / span ${element.grid.columnSpan}`, gridRow: `${element.grid.row} / span ${element.grid.rowSpan}` }
    : { left: element.x, top: element.y, width: element.width, height: element.height };
}
