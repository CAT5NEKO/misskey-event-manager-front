import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { FIXTURE_EVENT_ID, FIXTURE_TOKENS, FIXTURE_USERS } from './fixture-server.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BASE_URL = process.env.E2E_BASE_URL || 'http://127.0.0.1:4173';
const API_PORT = 18081;
const ARTIFACT_DIR = process.env.E2E_ARTIFACT_DIR;
const SESSION = `misched_e2e_${process.pid}`;
const COMMAND_TIMEOUT_MS = 60000;
const WAIT_TIMEOUT_MS = 20000;
const SERVER_START_TIMEOUT_MS = 30000;
const POLL_INTERVAL_MS = 250;

if (!ARTIFACT_DIR) {
  throw new Error('E2E_ARTIFACT_DIR is required');
}

function sessionFor(user, token, refreshToken = `fixture-refresh-${user.id}`) {
  return {
    userId: user.id,
    jwt: token,
    refreshToken,
    name: user.name,
    username: user.misskey_username,
    host: user.misskey_host,
    isAdmin: false,
    avatarUrl: null,
  };
}

function stateScript({ sessions = [], active = 0, knownHosts = [] }) {
  const knownHostEntries = knownHosts.map((host, index) => ({
    host,
    lastUsedAt: knownHosts.length - index,
  }));
  return [
    'localStorage.clear();',
    'sessionStorage.clear();',
    `localStorage.setItem('miSchedule_sessions', ${JSON.stringify(JSON.stringify(sessions))});`,
    `localStorage.setItem('miSchedule_active', ${JSON.stringify(String(active))});`,
    `localStorage.setItem('miSchedule_known_hosts', ${JSON.stringify(JSON.stringify(knownHostEntries))});`,
  ].join('\n');
}

function runAb(args, input) {
  const result = spawnSync('agent-browser', ['--session', SESSION, ...args], {
    env: { ...process.env, AGENT_BROWSER_ENGINE: 'chrome' },
    input,
    encoding: 'utf8',
    timeout: COMMAND_TIMEOUT_MS,
  });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error(
      `agent-browser ${args.join(' ')} failed (${result.status}): ${result.stderr || result.stdout}`,
    );
  }
  return result.stdout.trim();
}

function open(url) {
  runAb(['open', url]);
}

function waitText(text) {
  runAb(['wait', '--text', text]);
}

async function pollUntil(check, timeoutMs = WAIT_TIMEOUT_MS) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await check()) return true;
    await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
  }
  return false;
}

async function waitUrlIncludes(fragment, timeoutMs = WAIT_TIMEOUT_MS) {
  const matched = await pollUntil(() => getUrl().includes(fragment), timeoutMs);
  if (!matched) {
    throw new Error(`url did not include ${JSON.stringify(fragment)}: ${getUrl()}`);
  }
}

async function waitForExpression(expression, message, timeoutMs = WAIT_TIMEOUT_MS) {
  const matched = await pollUntil(() => {
    try {
      return evalBool(expression);
    } catch {
      return false;
    }
  }, timeoutMs);
  if (!matched) throw new Error(message);
}

function getUrl() {
  return runAb(['get', 'url']);
}

function evalValue(expression) {
  const encoded = JSON.parse(runAb(['eval', `JSON.stringify(${expression})`]));
  return encoded === undefined ? undefined : JSON.parse(encoded);
}

function evalBool(expression) {
  return evalValue(`Boolean(${expression})`);
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function assertEqual(actual, expected, label) {
  if (actual !== expected) {
    throw new Error(`${label}: got ${JSON.stringify(actual)}, want ${JSON.stringify(expected)}`);
  }
}

function assertIncludes(value, expected, label) {
  if (!String(value).includes(expected)) {
    throw new Error(
      `${label}: ${JSON.stringify(value)} does not include ${JSON.stringify(expected)}`,
    );
  }
}

async function screenshot(relativePath) {
  const target = path.join(ARTIFACT_DIR, relativePath);
  await fs.mkdir(path.dirname(target), { recursive: true });
  runAb(['screenshot', '--full', target]);
}

async function setState(state) {
  open(`${BASE_URL}/login`);
  runAb(['eval', '--stdin'], stateScript(state));
}

async function clickButton(text) {
  const clicked = evalBool(`(() => {
    const button = Array.from(document.querySelectorAll('button'))
      .find((item) => (item.textContent || '').includes(${JSON.stringify(text)}));
    if (!button) return false;
    button.click();
    return true;
  })()`);
  assert(clicked, `button not found: ${text}`);
}

async function waitForPreview(url) {
  const ready = await pollUntil(async () => {
    try {
      const response = await fetch(url);
      return response.ok;
    } catch {
      return false;
    }
  }, SERVER_START_TIMEOUT_MS);
  if (!ready) {
    throw new Error(`preview server did not start at ${url}`);
  }
}

async function runScenarios() {
  const alpha = FIXTURE_USERS.alpha;
  const beta = FIXTURE_USERS.beta;
  const eventPath = `/events/${FIXTURE_EVENT_ID}`;
  const eventUrl = `${BASE_URL}${eventPath}`;
  const knownHosts = ['alpha.example', 'beta.example', 'gamma.example'];

  await setState({ knownHosts: knownHosts.slice(0, 2) });
  open(
    `${BASE_URL}/login?from=google.com&via=evil.example&redirect=${encodeURIComponent(eventPath)}`,
  );
  waitText('登録済みのサーバー');
  const unknownUrl = getUrl();
  assert(!unknownUrl.includes('from='), 'unknown hint from must be stripped');
  assert(!unknownUrl.includes('via='), 'unknown hint via must be stripped');
  assert(
    !evalBool(`document.body.innerText.includes('google.com')`),
    'unknown hint must not be shown',
  );
  assert(
    evalBool(
      `Array.from(document.querySelectorAll('button')).some((item) => item.textContent === 'alpha.example')`,
    ),
    'known host chip missing',
  );
  assertEqual(
    evalValue(`sessionStorage.getItem('miSchedule_login_hint')`),
    null,
    'unknown hint session storage',
  );
  await screenshot('pc/chromium/01-login-known-hosts.png');

  await setState({ knownHosts: ['alpha.example'] });
  open(`${BASE_URL}/login?from=alpha.example&redirect=${encodeURIComponent(eventPath)}`);
  waitText('alpha.example のセッションの有効期限が切れました。もう一度サインインしてください。');
  const expiredUrl = getUrl();
  assert(!expiredUrl.includes('from='), 'notification hint must be stripped from url');
  await screenshot('pc/chromium/02-login-expired-session.png');
  await clickButton('Misskeyでログイン');
  await waitUrlIncludes(`${startFixtureUrl()}/miauth/`);
  assertIncludes(getUrl(), `${startFixtureUrl()}/miauth/`, 'MiAuth redirect');

  await setState({
    knownHosts: ['alpha.example'],
    sessions: [sessionFor(alpha, FIXTURE_TOKENS.alpha), sessionFor(beta, FIXTURE_TOKENS.beta)],
    active: 0,
  });
  open(`${BASE_URL}/login`);
  waitText('登録済みのサーバー');
  await clickButton('alpha.example');
  waitText('Synthetic Beta');
  await screenshot('pc/chromium/03-login-account-chooser.png');
  await clickButton('Synthetic Beta');
  await waitForExpression(
    `location.pathname === '/' && document.body.innerText.includes('イベント一覧')`,
    'account switch did not return to home',
  );
  assertEqual(evalValue(`localStorage.getItem('miSchedule_active')`), '1', 'active account index');

  await setState({
    knownHosts: ['alpha.example', 'beta.example'],
    sessions: [
      {
        ...sessionFor(beta, FIXTURE_TOKENS.expired, 'fixture-refresh-expired'),
        userId: 'c0000000-0000-4000-8000-0000000000c3',
        name: 'Expired Account',
        username: 'expired_account',
        host: 'beta.example',
      },
      sessionFor(alpha, FIXTURE_TOKENS.alpha),
    ],
    active: 0,
  });
  open(`${BASE_URL}/login?from=alpha.example&redirect=${encodeURIComponent(eventPath)}`);
  waitText('合成テスト予定');
  assertEqual(getUrl(), eventUrl, 'auto login redirect url');
  assertEqual(
    evalValue(`localStorage.getItem('miSchedule_active')`),
    '0',
    'auto login active index',
  );
  assertEqual(
    evalValue(`sessionStorage.getItem('miSchedule_login_hint')`),
    null,
    'auto login hint cleared',
  );
  assert(evalBool(`document.body.innerText.includes('Synthetic Alpha')`), 'active account missing');
  await screenshot('pc/chromium/04-event-detail-after-auto-login.png');

  await setState({});
  open(`${eventUrl}?from=alpha.example`);
  waitText('合成テスト予定');
  assertEqual(getUrl(), eventUrl, 'public event url cleaned');
  assert(
    evalBool(`document.body.innerText.includes('Misskeyでログイン')`),
    'public login link missing',
  );
  assertEqual(
    evalValue(`sessionStorage.getItem('miSchedule_login_hint') !== null`),
    true,
    'public event hint retained for later explicit login',
  );
  await screenshot('pc/chromium/05-public-event-anonymous.png');

  await setState({
    knownHosts: ['alpha.example'],
    sessions: [sessionFor(beta, FIXTURE_TOKENS.beta)],
    active: 0,
  });
  open(`${eventUrl}?from=alpha.example`);
  waitText('合成テスト予定');
  assertEqual(getUrl(), eventUrl, 'logged-in public event url cleaned');
  assertEqual(
    evalValue(`localStorage.getItem('miSchedule_active')`),
    '0',
    'logged-in public event active',
  );
  assert(
    evalBool(`document.body.innerText.includes('Synthetic Beta')`),
    'logged-in public account missing',
  );
  assertEqual(
    evalValue(`sessionStorage.getItem('miSchedule_login_hint')`),
    null,
    'logged-in public event hint cleared',
  );

  await setState({
    knownHosts: ['alpha.example'],
    sessions: [sessionFor(alpha, FIXTURE_TOKENS.alpha)],
    active: 0,
  });
  open(eventUrl);
  waitText('合成テスト予定');
  runAb(
    ['eval', '--stdin'],
    `window.__copied = null;
     window.__opened = null;
     Object.defineProperty(navigator, 'clipboard', {
       configurable: true,
       value: { writeText: async (value) => { window.__copied = value; } },
     });
     window.open = (value) => { window.__opened = value; return null; };`,
  );
  await clickButton('共有');
  waitText('コピー完了');
  const copied = evalValue('window.__copied');
  const copiedUrl = new URL(copied);
  assertEqual(copiedUrl.pathname, eventPath, 'copied share path');
  assertEqual(copiedUrl.searchParams.get('via'), 'alpha.example', 'copied share via');
  assert(!copiedUrl.searchParams.has('from'), 'copied share from must be removed');
  await clickButton('Misskeyで共有');
  const opened = evalValue('window.__opened');
  const misskeyShare = new URL(opened);
  assertEqual(misskeyShare.origin, 'https://alpha.example', 'Misskey share origin');
  assertEqual(misskeyShare.pathname, '/share', 'Misskey share path');
  assertEqual(misskeyShare.searchParams.get('text'), '合成テスト予定', 'Misskey share text');
  const sharedTarget = new URL(misskeyShare.searchParams.get('url'));
  assertEqual(sharedTarget.searchParams.get('via'), 'alpha.example', 'Misskey share target via');
  await screenshot('pc/chromium/06-event-detail-share.png');

  runAb(['set', 'viewport', '390', '844']);
  await setState({ knownHosts });
  open(`${BASE_URL}/login?from=unknown.example&redirect=${encodeURIComponent(eventPath)}`);
  waitText('登録済みのサーバー');
  assert(
    evalBool(`document.documentElement.scrollWidth <= window.innerWidth`),
    'mobile login has horizontal overflow',
  );
  await screenshot('mobile/chromium/01-login-known-hosts.png');
  await setState({ knownHosts: ['alpha.example'] });
  open(`${BASE_URL}/login?from=alpha.example&redirect=${encodeURIComponent(eventPath)}`);
  waitText('alpha.example のセッションの有効期限が切れました。もう一度サインインしてください。');
  assert(
    evalBool(`document.documentElement.scrollWidth <= window.innerWidth`),
    'mobile expired screen has horizontal overflow',
  );
  await screenshot('mobile/chromium/02-login-expired-session.png');
}

function startFixtureUrl() {
  return `http://127.0.0.1:${API_PORT}`;
}

async function main() {
  await fs.mkdir(ARTIFACT_DIR, { recursive: true });
  await fs.rm(path.join(ARTIFACT_DIR, 'failure.png'), { force: true });
  try {
    await fs.access(path.join(ROOT, 'dist', 'index.html'));
  } catch {
    throw new Error(
      'dist is missing; build with VITE_API_URL=http://127.0.0.1:18081 before running e2e',
    );
  }

  const fixtureScript = path.join(ROOT, 'e2e', 'fixture-server.mjs');
  const fixture = spawn(process.execPath, [fixtureScript], {
    cwd: ROOT,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let fixtureError = '';
  fixture.stderr.on('data', (chunk) => {
    fixtureError += String(chunk);
  });
  const viteBin = path.join(ROOT, 'node_modules', 'vite', 'bin', 'vite.js');
  const preview = spawn(
    process.execPath,
    [viteBin, 'preview', '--host', '127.0.0.1', '--port', '4173'],
    { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'] },
  );
  let previewError = '';
  preview.stderr.on('data', (chunk) => {
    previewError += String(chunk);
  });

  try {
    await waitForPreview(`${startFixtureUrl()}/api/app/name`);
    await waitForPreview(BASE_URL);
    await runScenarios();
  } catch (error) {
    try {
      console.error(`current url: ${getUrl()}`);
      console.error(
        `storage: ${JSON.stringify(
          evalValue(
            `({ active: localStorage.getItem('miSchedule_active'), sessions: localStorage.getItem('miSchedule_sessions'), known: localStorage.getItem('miSchedule_known_hosts'), hint: sessionStorage.getItem('miSchedule_login_hint'), path: location.pathname, search: location.search })`,
          ),
        )}`,
      );
    } catch {}
    try {
      await screenshot('failure.png');
    } catch {}
    if (fixtureError) {
      console.error(fixtureError);
    }
    if (previewError) {
      console.error(previewError);
    }
    throw error;
  } finally {
    spawnSync('agent-browser', ['--session', SESSION, 'close'], {
      env: { ...process.env, AGENT_BROWSER_ENGINE: 'chrome' },
      encoding: 'utf8',
    });
    preview.kill('SIGTERM');
    fixture.kill('SIGTERM');
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
