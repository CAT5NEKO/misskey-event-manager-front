import http from 'node:http';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export const FIXTURE_EVENT_ID = 'e0000000-0000-4000-8000-0000000000e1';

export const FIXTURE_USERS = {
  alpha: {
    id: 'a0000000-0000-4000-8000-0000000000a1',
    misskey_username: 'synthetic_alpha',
    misskey_host: 'alpha.example',
    name: 'Synthetic Alpha',
    avatar_url: null,
    is_admin: false,
    is_active: true,
    notify_on_event_day: true,
    last_login_at: null,
    created_at: '2026-12-28T00:00:00Z',
    updated_at: '2026-12-28T00:00:00Z',
  },
  beta: {
    id: 'b0000000-0000-4000-8000-0000000000b2',
    misskey_username: 'synthetic_beta',
    misskey_host: 'alpha.example',
    name: 'Synthetic Beta',
    avatar_url: null,
    is_admin: false,
    is_active: true,
    notify_on_event_day: true,
    last_login_at: null,
    created_at: '2026-12-28T00:00:00Z',
    updated_at: '2026-12-28T00:00:00Z',
  },
};

export const FIXTURE_TOKENS = {
  alpha: 'fixture-token-alpha',
  beta: 'fixture-token-beta',
  expired: 'fixture-token-expired',
};

export const FIXTURE_MISSKEY_BIOS = {
  [FIXTURE_USERS.alpha.id]: 'Misskeyのプロフィールから反映した自己紹介文です。\n絵文字😀もそのまま。',
  [FIXTURE_USERS.beta.id]: '',
};

const FIXTURE_INITIAL_PROFILES = {
  [FIXTURE_USERS.alpha.id]: { bio: '以前の自己紹介文', hide_past_events: true },
  [FIXTURE_USERS.beta.id]: { bio: '', hide_past_events: false },
};

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Authorization, Content-Type',
  'Access-Control-Max-Age': '600',
};

function jsonResponse(response, status, body) {
  response.writeHead(status, {
    ...CORS_HEADERS,
    'Content-Type': 'application/json; charset=utf-8',
  });
  response.end(JSON.stringify(body));
}

function fixtureEvent() {
  const creator = FIXTURE_USERS.alpha;
  return {
    id: FIXTURE_EVENT_ID,
    creator_id: creator.id,
    title: '合成テスト予定',
    description: '合成テスト用の説明です。',
    location: null,
    notes: '合成テスト用の補足メモです。',
    contact_url: null,
    event_date: '2099-01-01T00:00:00Z',
    deadline: null,
    notification_timing: [],
    status: 'active',
    link_only: false,
    login_required: false,
    schedule_mode: 'normal',
    candidate_dates: [],
    finalized_at: null,
    created_at: '2026-12-28T00:00:00Z',
    updated_at: '2026-12-28T00:00:00Z',
    creator,
    participants: [
      {
        id: 'c0000000-0000-4000-8000-0000000000c1',
        event_id: FIXTURE_EVENT_ID,
        user_id: creator.id,
        status: 'attending',
        created_at: '2026-12-28T00:00:00Z',
        updated_at: '2026-12-28T00:00:00Z',
        user: creator,
      },
    ],
    availability: [],
    best_dates: [],
    current_user_status: null,
  };
}

async function readJsonBody(request) {
  let raw = '';
  for await (const chunk of request) {
    raw += chunk;
  }
  if (!raw) return {};
  try {
    return JSON.parse(raw);
  } catch {
    return {};
  }
}

function bearerToken(request) {
  const header = request.headers.authorization ?? '';
  return header.startsWith('Bearer ') ? header.slice('Bearer '.length) : '';
}

const TOKEN_USERS = new Map([
  [FIXTURE_TOKENS.alpha, FIXTURE_USERS.alpha],
  [FIXTURE_TOKENS.beta, FIXTURE_USERS.beta],
]);

function userForToken(token) {
  return TOKEN_USERS.get(token) ?? null;
}

export async function startFixtureServer(port = 18081) {
  const baseUrl = `http://127.0.0.1:${port}`;
  let currentEvent = fixtureEvent();
  const profiles = new Map(
    Object.entries(FIXTURE_INITIAL_PROFILES).map(([userId, profile]) => [
      userId,
      { ...profile },
    ]),
  );
  const server = http.createServer(async (request, response) => {
    if (request.method === 'OPTIONS') {
      response.writeHead(204, CORS_HEADERS);
      response.end();
      return;
    }

    const url = new URL(request.url ?? '/', baseUrl);
    const path = url.pathname;

    if (request.method === 'GET' && path === '/api/app/name') {
      jsonResponse(response, 200, { name: 'miSchedule' });
      return;
    }
    if (request.method === 'GET' && path === '/api/app/config') {
      jsonResponse(response, 200, { allow_self_delete: false });
      return;
    }
    if (request.method === 'GET' && path === '/api/auth/me') {
      const user = userForToken(bearerToken(request));
      if (!user) {
        jsonResponse(response, 401, { error: '認証が必要です' });
        return;
      }
      jsonResponse(response, 200, user);
      return;
    }
    if (request.method === 'POST' && path === '/api/auth/refresh') {
      jsonResponse(response, 401, { error: 'トークンが無効です' });
      return;
    }
    if (request.method === 'POST' && path === '/api/auth/revoke') {
      jsonResponse(response, 200, { ok: true });
      return;
    }
    if (request.method === 'GET' && path === '/api/auth/me/profile/misskey') {
      const user = userForToken(bearerToken(request));
      if (!user) {
        jsonResponse(response, 401, { error: '認証が必要です' });
        return;
      }
      jsonResponse(response, 200, { bio: FIXTURE_MISSKEY_BIOS[user.id] ?? '' });
      return;
    }
    if (path === '/api/auth/me/profile') {
      const user = userForToken(bearerToken(request));
      if (!user) {
        jsonResponse(response, 401, { error: '認証が必要です' });
        return;
      }
      const profile = profiles.get(user.id) ?? { bio: '', hide_past_events: false };
      if (request.method === 'GET') {
        jsonResponse(response, 200, profile);
        return;
      }
      if (request.method === 'PUT') {
        const body = await readJsonBody(request);
        const updated = {
          bio: typeof body.bio === 'string' ? body.bio : profile.bio,
          hide_past_events:
            typeof body.hide_past_events === 'boolean'
              ? body.hide_past_events
              : profile.hide_past_events,
        };
        profiles.set(user.id, updated);
        jsonResponse(response, 200, updated);
        return;
      }
    }
    if (request.method === 'POST' && path === '/api/auth/login') {
      const body = await readJsonBody(request);
      const host = typeof body.host === 'string' ? body.host : '';
      jsonResponse(response, 200, {
        miauth_url: `${baseUrl}/miauth/fixture-session?host=${encodeURIComponent(host)}`,
        session_id: 'fixture-session',
        csrf_token: 'fixture-csrf',
      });
      return;
    }
    if (request.method === 'GET' && path.startsWith('/miauth/')) {
      response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      response.end(
        '<!doctype html><html><head><title>Mock Misskey</title></head><body><h1>Mock Misskey authorization</h1></body></html>',
      );
      return;
    }
    if (request.method === 'GET' && path === '/api/events/remaining') {
      jsonResponse(response, 200, { max: 0, current: 0 });
      return;
    }
    if (request.method === 'GET' && path === '/api/events') {
      jsonResponse(response, 200, {
        events: [],
        total_count: 0,
        page: 1,
        limit: 5,
        pending_finalize_count: 0,
      });
      return;
    }
    if (request.method === 'GET' && path === `/api/events/${FIXTURE_EVENT_ID}`) {
      jsonResponse(response, 200, currentEvent);
      return;
    }
    if (request.method === 'PUT' && path === `/api/events/${FIXTURE_EVENT_ID}`) {
      const body = await readJsonBody(request);
      if (typeof body.status === 'string') {
        currentEvent = { ...currentEvent, status: body.status };
      }
      jsonResponse(response, 200, currentEvent);
      return;
    }
    if (path.startsWith('/api/')) {
      jsonResponse(response, 404, { error: 'not found' });
      return;
    }
    response.writeHead(404, CORS_HEADERS);
    response.end();
  });

  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', resolve);
  });

  return {
    baseUrl,
    close: () => new Promise((resolve) => server.close(() => resolve())),
  };
}

const isMain =
  process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url;
if (isMain) {
  const port = Number(process.env.E2E_API_PORT ?? '18081');
  const fixture = await startFixtureServer(port);
  console.log(`fixture listening on ${fixture.baseUrl}`);
}
