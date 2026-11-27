import { useEffect, useRef, useState } from 'react';
import { Handle, NodeResizer, Position, useReactFlow, type NodeProps } from '@xyflow/react';
import type { CanvasNode } from '../canvas/model';
import { isBlueprint, initialValues } from './model';
import { WidgetRenderer } from './WidgetRenderer';

export function WidgetNode({ id, data, selected }: NodeProps<CanvasNode>) {
  const { setNodes } = useReactFlow<CanvasNode>();
  const host = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 400, height: 480 });
  useEffect(() => {
    const node = host.current; if (!node) return;
    const observer = new ResizeObserver(([entry]) => setSize({ width: entry.contentRect.width, height: entry.contentRect.height }));
    observer.observe(node); return () => observer.disconnect();
  }, []);
  const template = data.widgetTemplate;
  if (!isBlueprint(template)) return <div className="canvas-node widget-node">组件模板数据不完整，请从组件库重新创建。</div>;
  const scale = Math.max(0.1, Math.min(size.width / template.width, size.height / template.height));
  return <div className={`canvas-node widget-node ${selected ? 'is-selected' : ''}`}>
    <NodeResizer isVisible={selected} minWidth={220} minHeight={180} color="#9a7ab0" />
    <Handle type="target" position={Position.Left} /><Handle type="source" position={Position.Right} />
    <div className="widget-node-heading"><strong>{data.label}</strong><span>我的组件 · v{template.version}</span></div>
    <div className="widget-node-body" ref={host}><div style={{ width: template.width * scale, height: template.height * scale }}><div style={{ transform: `scale(${scale})`, transformOrigin: 'top left' }}>
      <WidgetRenderer blueprint={template} values={data.widgetValues ?? initialValues(template)} onChange={(widgetValues) => setNodes((nodes) => nodes.map((node) => node.id === id ? { ...node, data: { ...node.data, widgetValues } } : node))} />
    </div></div></div>
  </div>;
}
