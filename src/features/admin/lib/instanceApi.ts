import { api } from '@shared/api/client';
import type { InstanceAllow, InstanceBlock, InstanceMode } from '@shared/types';

export function fetchInstanceAllowlist(): Promise<InstanceAllow[]> {
  return api<InstanceAllow[]>('/admin/instances');
}

export function addInstanceAllow(host: string, description?: string): Promise<InstanceAllow> {
  return api<InstanceAllow>('/admin/instances', {
    method: 'POST',
    body: JSON.stringify({ host, description }),
  });
}

export function deleteInstanceAllow(id: string): Promise<void> {
  return api<void>(`/admin/instances/${id}`, { method: 'DELETE' });
}

export function fetchInstanceMode(): Promise<{ mode: InstanceMode }> {
  return api<{ mode: InstanceMode }>('/admin/instances/mode');
}

export function updateInstanceMode(mode: InstanceMode): Promise<{ mode: InstanceMode }> {
  return api<{ mode: InstanceMode }>('/admin/instances/mode', {
    method: 'PUT',
    body: JSON.stringify({ mode }),
  });
}

export function fetchInstanceBlocklist(): Promise<InstanceBlock[]> {
  return api<InstanceBlock[]>('/admin/instances/blocklist');
}

export function addInstanceBlock(host: string, description?: string): Promise<InstanceBlock> {
  return api<InstanceBlock>('/admin/instances/blocklist', {
    method: 'POST',
    body: JSON.stringify({ host, description }),
  });
}

export function updateInstanceBlock(
  id: string,
  input: { enabled?: boolean; description?: string },
): Promise<InstanceBlock> {
  return api<InstanceBlock>(`/admin/instances/blocklist/${id}`, {
    method: 'PUT',
    body: JSON.stringify(input),
  });
}

export function deleteInstanceBlock(id: string): Promise<void> {
  return api<void>(`/admin/instances/blocklist/${id}`, { method: 'DELETE' });
}
