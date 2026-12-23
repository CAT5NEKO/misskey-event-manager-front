import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const apiMock = vi.hoisted(() => {
  const fn = vi.fn();
  fn.mockResolvedValue({ name: 'BaseApp' });
  return fn;
});

vi.mock('@shared/api/client', () => ({ api: apiMock }));

type AppNameModule = typeof import('./useAppName');

let appNameModule: AppNameModule;

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

beforeAll(async () => {
  apiMock.mockResolvedValue({ name: 'BaseApp' });
  appNameModule = await import('./useAppName');
  await waitFor(() => {
    expect(document.title).toBe('BaseApp');
  });
});

beforeEach(() => {
  apiMock.mockReset();
  apiMock.mockResolvedValue({ name: 'BaseApp' });
  document.title = 'initial';
});

afterEach(() => {
  cleanup();
});

describe('useAppName', () => {
  it('updates document title and subscribers when refreshed', async () => {
    apiMock.mockResolvedValue({ name: 'Custom App' });
    function Probe() {
      return <span>{appNameModule.useAppName()}</span>;
    }
    render(<Probe />);

    await act(async () => {
      await appNameModule.refreshAppName();
    });

    await waitFor(() => {
      expect(document.title).toBe('Custom App');
      expect(screen.getByText('Custom App')).toBeTruthy();
    });
  });

  it('falls back to the default name for empty or invalid responses', async () => {
    for (const badName of ['', '   ', 'Bad\nName', 'Bad\u0000Name']) {
      apiMock.mockResolvedValueOnce({ name: badName });
      await act(async () => {
        await appNameModule.refreshAppName();
      });
      expect(document.title).toBe('miSchedule');
    }
  });

  it('ignores stale responses that resolve after a newer refresh', async () => {
    apiMock.mockResolvedValue({ name: 'BaseApp' });
    await act(async () => {
      await appNameModule.refreshAppName();
    });

    const first = deferred<{ name: string }>();
    const second = deferred<{ name: string }>();
    apiMock.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);

    const firstCall = appNameModule.refreshAppName();
    const secondCall = appNameModule.refreshAppName();
    second.resolve({ name: 'Newest' });
    await act(async () => {
      await secondCall;
    });
    first.resolve({ name: 'Stale' });
    await act(async () => {
      await firstCall;
    });

    expect(document.title).toBe('Newest');
  });

  it('formats page titles with the app name and restores on unmount', async () => {
    apiMock.mockResolvedValue({ name: 'Custom App' });
    await act(async () => {
      await appNameModule.refreshAppName();
    });

    function Page({ title }: { title?: string | null }) {
      appNameModule.usePageTitle(title);
      return null;
    }

    const { rerender, unmount } = render(<Page title="イベント" />);
    await waitFor(() => {
      expect(document.title).toBe('イベント - Custom App');
    });

    apiMock.mockResolvedValue({ name: 'Renamed App' });
    await act(async () => {
      await appNameModule.refreshAppName();
    });
    await waitFor(() => {
      expect(document.title).toBe('イベント - Renamed App');
    });

    rerender(<Page title={null} />);
    await waitFor(() => {
      expect(document.title).toBe('Renamed App');
    });

    unmount();
    expect(document.title).toBe('Renamed App');
  });
});
