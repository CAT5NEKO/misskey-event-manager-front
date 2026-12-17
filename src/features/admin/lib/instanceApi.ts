import { api } from '@shared/api/client';
import type { InstanceAllow, InstanceBlock, InstanceMode, PaginatedInstances } from '@shared/types';

export function fetchInstanceAllowlist(
  page: number,
  limit: number,
): Promise<PaginatedInstances<InstanceAllow>> {
  return api<PaginatedInstances<InstanceAllow>>(`/admin/instances?page=${page}&limit=${limit}`);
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

export function fetchInstanceBlocklist(
  page: number,
  limit: number,
): Promise<PaginatedInstances<InstanceBlock>> {
  return api<PaginatedInstances<InstanceBlock>>(
    `/admin/instances/blocklist?page=${page}&limit=${limit}`,
  );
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
