import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { authState } = vi.hoisted(() => ({
  authState: { user: null as { id: string; name: string } | null },
}));

vi.mock('@features/auth/hooks/useAuth', () => ({
  useAuth: () => ({ user: authState.user }),
}));

vi.mock('@shared/hooks/useAppName', () => ({
  useAppName: () => 'miSchedule',
}));

import { UserLink } from './UserLink';

const target = {
  id: '11111111-1111-1111-1111-111111111111',
  name: '<script>alert(1)</script>',
  avatar_url: null,
};

function render(node: ReactNode) {
  return renderToStaticMarkup(<MemoryRouter>{node}</MemoryRouter>);
}

describe('UserLink', () => {
  beforeEach(() => {
    authState.user = null;
  });

  it('links to the profile when logged in and escapes the displayed name', () => {
    authState.user = { id: 'viewer', name: 'viewer' };
    const html = render(<UserLink user={target} />);
    expect(html).toContain('href="/users/11111111-1111-1111-1111-111111111111"');
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(html).not.toContain('<script>');
  });

  it('renders plain text when logged out', () => {
    const html = render(<UserLink user={target} />);
    expect(html).not.toContain('<a ');
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
  });

  it('renders Unknown without a link when the user is missing', () => {
    authState.user = { id: 'viewer', name: 'viewer' };
    const html = render(<UserLink user={null} />);
    expect(html).not.toContain('<a ');
    expect(html).toContain('Unknown');
  });

  it('renders children inside the link', () => {
    authState.user = { id: 'viewer', name: 'viewer' };
    const html = render(
      <UserLink user={{ ...target, name: 'Alice' }}>
        <span>作成者</span>
      </UserLink>,
    );
    expect(html).toContain('href="/users/11111111-1111-1111-1111-111111111111"');
    expect(html).toContain('<span>作成者</span>');
  });
});
