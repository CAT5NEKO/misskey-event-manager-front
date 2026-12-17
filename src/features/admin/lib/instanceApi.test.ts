import { beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '@shared/api/client';
import type { InstanceAllow, InstanceBlock } from '@shared/types';
import {
  addInstanceAllow,
  addInstanceBlock,
  deleteInstanceAllow,
  deleteInstanceBlock,
  fetchInstanceAllowlist,
  fetchInstanceBlocklist,
  fetchInstanceMode,
  updateInstanceBlock,
  updateInstanceMode,
} from './instanceApi';

vi.mock('@shared/api/client', () => ({
  api: vi.fn(),
}));

const mockedApi = vi.mocked(api);

const allow: InstanceAllow = {
  id: 'allow-1',
  host: 'allowed.example',
  description: null,
  enabled: true,
  protected: false,
  also_in_other_list: true,
  created_by: 'admin-1',
  created_at: '2026-12-18T00:00:00Z',
  updated_at: '2026-12-18T00:00:00Z',
};

const block: InstanceBlock = {
  id: 'block-1',
  host: 'blocked.example',
  description: 'spam',
  enabled: true,
  also_in_other_list: false,
  created_by: 'admin-1',
  created_at: '2026-12-18T00:00:00Z',
  updated_at: '2026-12-18T00:00:00Z',
};

describe('instanceApi', () => {
  beforeEach(() => {
    mockedApi.mockReset();
  });

  it('fetches the paginated allowlist', async () => {
    const response = { instances: [allow], total_count: 31, page: 2, limit: 15 };
    mockedApi.mockResolvedValueOnce(response);
    await expect(fetchInstanceAllowlist(2, 15)).resolves.toEqual(response);
    expect(mockedApi).toHaveBeenCalledWith('/admin/instances?page=2&limit=15');
  });

  it('adds and deletes an allowlist instance', async () => {
    mockedApi.mockResolvedValueOnce({ id: 'allow-1' }).mockResolvedValueOnce(undefined);
    await addInstanceAllow('allowed.example', 'desc');
    expect(mockedApi).toHaveBeenNthCalledWith(1, '/admin/instances', {
      method: 'POST',
      body: JSON.stringify({ host: 'allowed.example', description: 'desc' }),
    });
    await deleteInstanceAllow('allow-1');
    expect(mockedApi).toHaveBeenNthCalledWith(2, '/admin/instances/allow-1', {
      method: 'DELETE',
    });
  });

  it('fetches the current instance mode', async () => {
    mockedApi.mockResolvedValueOnce({ mode: 'blocklist' });
    await expect(fetchInstanceMode()).resolves.toEqual({ mode: 'blocklist' });
    expect(mockedApi).toHaveBeenCalledWith('/admin/instances/mode');
  });

  it('updates the instance mode', async () => {
    mockedApi.mockResolvedValueOnce({ mode: 'blocklist' });
    await expect(updateInstanceMode('blocklist')).resolves.toEqual({ mode: 'blocklist' });
    expect(mockedApi).toHaveBeenCalledWith('/admin/instances/mode', {
      method: 'PUT',
      body: JSON.stringify({ mode: 'blocklist' }),
    });
  });

  it('fetches the paginated blocked instances', async () => {
    const response = { instances: [block], total_count: 41, page: 3, limit: 20 };
    mockedApi.mockResolvedValueOnce(response);
    await expect(fetchInstanceBlocklist(3, 20)).resolves.toEqual(response);
    expect(mockedApi).toHaveBeenCalledWith('/admin/instances/blocklist?page=3&limit=20');
  });

  it('adds a blocked instance', async () => {
    mockedApi.mockResolvedValueOnce(block);
    await expect(addInstanceBlock('blocked.example', 'spam')).resolves.toEqual(block);
    expect(mockedApi).toHaveBeenCalledWith('/admin/instances/blocklist', {
      method: 'POST',
      body: JSON.stringify({ host: 'blocked.example', description: 'spam' }),
    });
  });

  it('updates a blocked instance', async () => {
    mockedApi.mockResolvedValueOnce(block);
    await expect(updateInstanceBlock('block-1', { enabled: false })).resolves.toEqual(block);
    expect(mockedApi).toHaveBeenCalledWith('/admin/instances/blocklist/block-1', {
      method: 'PUT',
      body: JSON.stringify({ enabled: false }),
    });
  });

  it('deletes a blocked instance', async () => {
    mockedApi.mockResolvedValueOnce(undefined);
    await expect(deleteInstanceBlock('block-1')).resolves.toBeUndefined();
    expect(mockedApi).toHaveBeenCalledWith('/admin/instances/blocklist/block-1', {
      method: 'DELETE',
    });
  });

  it('propagates API errors', async () => {
    mockedApi.mockRejectedValueOnce(
      new Error('このインスタンスはすでに拒否リストに登録されています'),
    );
    await expect(addInstanceBlock('blocked.example')).rejects.toThrow(
      'このインスタンスはすでに拒否リストに登録されています',
    );
  });
});
