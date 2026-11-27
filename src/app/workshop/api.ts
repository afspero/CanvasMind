import { blueprintOnly, type ComponentBlueprint, type SavedComponent } from './model';

const API = '/canvasmind';

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await fetch(`${API}${path}`, { cache: 'no-store', ...options });
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    const message = typeof body?.error === 'string' ? body.error : '';
    throw new Error(message || '请求失败');
  }
  if (response.status === 204) return undefined as T;
  const text = await response.text();
  return (text ? JSON.parse(text) : undefined) as T;
}

function post<T>(path: string, payload: unknown, extra?: RequestInit): Promise<T> {
  return request<T>(path, {
    ...extra,
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
}

export async function listComponents(): Promise<SavedComponent[]> {
  const body = await request<{ components: SavedComponent[] }>('/components');
  return body.components;
}

export async function saveComponent(blueprint: ComponentBlueprint, saved?: Pick<SavedComponent, 'id' | 'version'>): Promise<SavedComponent> {
  const body = await post<{ component: SavedComponent }>('/components', { blueprint: blueprintOnly(blueprint), id: saved?.id, version: saved?.version });
  return body.component;
}

export async function removeComponent(id: string): Promise<void> {
  await post<void>('/components/delete', { id });
}

export async function generateComponent(prompt: string, current: ComponentBlueprint, signal?: AbortSignal): Promise<ComponentBlueprint> {
  const body = await post<{ blueprint: ComponentBlueprint }>('/workshop/generate', { prompt, current: blueprintOnly(current) }, signal ? { signal } : undefined);
  return body.blueprint;
}
