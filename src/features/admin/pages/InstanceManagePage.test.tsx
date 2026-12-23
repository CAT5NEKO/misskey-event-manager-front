import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DialogProvider } from '@design-system/index';
import type { InstanceAllow } from '@shared/types';

const apiMocks = vi.hoisted(() => ({
  fetchInstanceAllowlist: vi.fn(),
  fetchInstanceBlocklist: vi.fn(),
  fetchInstanceMode: vi.fn(),
  updateInstanceMode: vi.fn(),
  addInstanceAllow: vi.fn(),
  addInstanceBlock: vi.fn(),
  deleteInstanceAllow: vi.fn(),
  deleteInstanceBlock: vi.fn(),
}));

vi.mock('../lib/instanceApi', () => apiMocks);

import { InstanceManagePage } from './InstanceManagePage';

type ResizeCallback = ResizeObserverCallback;

class ResizeObserverStub {
  static instances: ResizeObserverStub[] = [];
  private callback: ResizeCallback;

  constructor(callback: ResizeCallback) {
    this.callback = callback;
    ResizeObserverStub.instances.push(this);
  }

  observe() {}

  unobserve() {}

  disconnect() {
    ResizeObserverStub.instances = ResizeObserverStub.instances.filter(
      (instance) => instance !== this,
    );
  }

  trigger() {
    this.callback([], this as unknown as ResizeObserver);
  }

  static triggerAll() {
    for (const instance of [...ResizeObserverStub.instances]) {
      instance.trigger();
    }
  }

  static reset() {
    ResizeObserverStub.instances = [];
  }
}

const allowInstance: InstanceAllow = {
  id: 'allow-1',
  host: 'allowed.example',
  description: null,
  enabled: true,
  protected: false,
  also_in_other_list: false,
  created_by: 'admin-1',
  created_at: '2026-12-18T00:00:00Z',
  updated_at: '2026-12-18T00:00:00Z',
};

const countLabelPattern = /^全 \d+ 件$/;

function measureTop(element: Element): number {
  let top = 100;
  let current: Element | null = element;
  while (current) {
    let sibling = current.previousElementSibling;
    while (sibling) {
      if (countLabelPattern.test(sibling.textContent?.trim() ?? '')) {
        top += 28;
      }
      sibling = sibling.previousElementSibling;
    }
    current = current.parentElement;
  }
  return top;
}

function setViewportHeight(height: number) {
  Object.defineProperty(window, 'innerHeight', {
    configurable: true,
    writable: true,
    value: height,
  });
}

function setupLayoutStubs() {
  ResizeObserverStub.reset();
  vi.stubGlobal('ResizeObserver', ResizeObserverStub as unknown as typeof ResizeObserver);
  vi.stubGlobal(
    'matchMedia',
    vi.fn((query: string) => ({
      matches: query === '(min-width: 768px)',
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  );
  Object.defineProperty(HTMLElement.prototype, 'offsetWidth', {
    configurable: true,
    get: () => 1024,
  });
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
    this: HTMLElement,
  ) {
    const top = measureTop(this);
    return {
      x: 100,
      y: top,
      top,
      left: 100,
      right: 1124,
      bottom: top + 100,
      width: 1024,
      height: 100,
      toJSON: () => ({}),
    } as DOMRect;
  });
}

function setupApiMocks() {
  apiMocks.fetchInstanceMode.mockResolvedValue({ mode: 'allowlist' });
  apiMocks.fetchInstanceAllowlist.mockImplementation(async (page: number, limit: number) => ({
    instances: [allowInstance],
    total_count: 1,
    page,
    limit,
  }));
  apiMocks.fetchInstanceBlocklist.mockImplementation(async (page: number, limit: number) => ({
    instances: [],
    total_count: 0,
    page,
    limit,
  }));
}

async function flushAsyncWork() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

async function triggerResize() {
  await act(async () => {
    ResizeObserverStub.triggerAll();
  });
  await flushAsyncWork();
}

async function renderPage() {
  render(
    <DialogProvider>
      <InstanceManagePage />
    </DialogProvider>,
  );
  await waitFor(() => {
    expect(apiMocks.fetchInstanceAllowlist).toHaveBeenLastCalledWith(1, 10);
    expect(screen.getByText('allowed.example')).toBeTruthy();
    expect(screen.getByText('全 1 件')).toBeTruthy();
  });
}

describe('InstanceManagePage', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    setViewportHeight(1000);
    setupLayoutStubs();
    setupApiMocks();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('displays the allowlist entry and total count', async () => {
    await renderPage();

    expect(screen.getByText('allowed.example')).toBeTruthy();
    expect(screen.getByText('全 1 件')).toBeTruthy();
    expect(apiMocks.fetchInstanceBlocklist).not.toHaveBeenCalled();
  });

  it('does not refetch when the total count label appears', async () => {
    await renderPage();
    const callsBefore = apiMocks.fetchInstanceAllowlist.mock.calls.length;

    await triggerResize();
    await triggerResize();
    await triggerResize();

    expect(apiMocks.fetchInstanceAllowlist.mock.calls.length).toBe(callsBefore);
  });

  it('does not refetch when height changes without changing page size', async () => {
    await renderPage();
    const callsBefore = apiMocks.fetchInstanceAllowlist.mock.calls.length;
    setViewportHeight(990);

    await triggerResize();

    expect(apiMocks.fetchInstanceAllowlist.mock.calls.length).toBe(callsBefore);
  });

  it('refetches once with the new limit when height changes page size', async () => {
    await renderPage();
    const callsBefore = apiMocks.fetchInstanceAllowlist.mock.calls.length;
    setViewportHeight(900);

    await triggerResize();

    await waitFor(() => {
      expect(apiMocks.fetchInstanceAllowlist).toHaveBeenLastCalledWith(1, 9);
    });
    await flushAsyncWork();
    expect(apiMocks.fetchInstanceAllowlist.mock.calls.length).toBe(callsBefore + 1);
  });
});
