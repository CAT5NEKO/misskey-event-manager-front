import { beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '@shared/api/client';
import type { InstanceBlock } from '@shared/types';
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

const block: InstanceBlock = {
  id: 'block-1',
  host: 'blocked.example',
  description: 'spam',
  enabled: true,
  created_by: 'admin-1',
  created_at: '2026-12-18T00:00:00Z',
  updated_at: '2026-12-18T00:00:00Z',
};

describe('instanceApi', () => {
  beforeEach(() => {
    mockedApi.mockReset();
  });

  it('fetches the allowlist', async () => {
    const allow = {
      id: 'allow-1',
      host: 'allowed.example',
      description: null,
      enabled: true,
      protected: false,
      created_by: 'admin-1',
      created_at: '2026-12-18T00:00:00Z',
      updated_at: '2026-12-18T00:00:00Z',
    };
    mockedApi.mockResolvedValueOnce([allow]);
    await expect(fetchInstanceAllowlist()).resolves.toEqual([allow]);
    expect(mockedApi).toHaveBeenCalledWith('/admin/instances');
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

  it('fetches blocked instances', async () => {
    mockedApi.mockResolvedValueOnce([block]);
    await expect(fetchInstanceBlocklist()).resolves.toEqual([block]);
    expect(mockedApi).toHaveBeenCalledWith('/admin/instances/blocklist');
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
