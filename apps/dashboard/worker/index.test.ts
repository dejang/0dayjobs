import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BUNDLES } from '../vite/bundles.js';
import { handleRequest, isApiPath, type WorkerEnv } from './index.js';

type FetchFn = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;

interface WranglerConfig {
  keep_vars?: boolean;
  workers_dev?: boolean;
  preview_urls?: boolean;
  assets?: {
    html_handling?: string;
    run_worker_first?: string[];
  };
}

function createEnv(overrides: Partial<WorkerEnv> = {}) {
  const assetFetch = vi.fn<FetchFn>(async (input) => {
    const requested = input instanceof Request ? input.url : String(input);
    return new Response(`asset:${requested}`, {
      status: 200,
      headers: { 'content-type': 'text/html; charset=utf-8' },
    });
  });

  const env: WorkerEnv = {
    ASSETS: { fetch: assetFetch },
    API_ORIGIN: 'https://dashboard-abc-uc.a.run.app',
    ORIGIN_SECRET: 'edge-secret',
    ...overrides,
  };

  return { env, assetFetch };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('wrangler.jsonc parity', () => {
  it('enforces safe static asset handling and covers every bundle and API prefix', () => {
    const configPath = resolve(dirname(fileURLToPath(import.meta.url)), '../wrangler.jsonc');
    const config = JSON.parse(readFileSync(configPath, 'utf8')) as WranglerConfig;

    expect(config.keep_vars).toBe(true);
    expect(config.workers_dev).toBe(false);
    expect(config.preview_urls).toBe(false);
    expect(config.assets?.html_handling).toBe('none');

    const runFirst = new Set(config.assets?.run_worker_first ?? []);
    const expectedBundleRoutes = BUNDLES.flatMap(({ paths }) =>
      paths.flatMap((path) => (path === '/' ? [path] : [path, `${path}/`])),
    );
    for (const route of expectedBundleRoutes) {
      expect(runFirst.has(route)).toBe(true);
    }

    for (const apiRule of ['/auth', '/auth/*', '/me', '/jobs', '/jobs/*', '/searches', '/searches/*', '/health']) {
      expect(runFirst.has(apiRule)).toBe(true);
    }
  });
});

describe('isApiPath', () => {
  it('matches all backend API routes and excludes frontend pages and assets', () => {
    expect(isApiPath('/health')).toBe(true);
    expect(isApiPath('/me')).toBe(true);
    expect(isApiPath('/auth')).toBe(true);
    expect(isApiPath('/auth/google')).toBe(true);
    expect(isApiPath('/auth/linkedin/callback')).toBe(true);
    expect(isApiPath('/jobs')).toBe(true);
    expect(isApiPath('/jobs/stats')).toBe(true);
    expect(isApiPath('/searches')).toBe(true);
    expect(isApiPath('/searches/123')).toBe(true);

    expect(isApiPath('/')).toBe(false);
    expect(isApiPath('/log-in')).toBe(false);
    expect(isApiPath('/dashboard')).toBe(false);
    expect(isApiPath('/dashboard/assets/index.js')).toBe(false);
    expect(isApiPath('/landing/assets/index.css')).toBe(false);
  });
});

describe('handleRequest', () => {
  it('rewrites landing and dashboard routes to their bundle HTML with no-cache', async () => {
    const { env, assetFetch } = createEnv();

    const landing = await handleRequest(new Request('https://0dayjobs.com/'), env);
    expect(landing.status).toBe(200);
    expect(landing.headers.get('cache-control')).toBe('no-cache');
    expect(await landing.text()).toBe('asset:https://0dayjobs.com/landing/index.html');

    const login = await handleRequest(new Request('https://0dayjobs.com/log-in'), env);
    expect(await login.text()).toBe('asset:https://0dayjobs.com/landing/index.html');

    const dashboard = await handleRequest(new Request('https://0dayjobs.com/dashboard/'), env);
    expect(await dashboard.text()).toBe('asset:https://0dayjobs.com/dashboard/index.html');
    expect(assetFetch).toHaveBeenCalledTimes(3);
  });

  it('preserves non-200 asset responses without overwriting cache-control', async () => {
    const assetFetch = vi.fn<FetchFn>(
      async () => new Response('Missing', { status: 404, headers: { 'cache-control': 'private' } }),
    );
    const { env } = createEnv({ ASSETS: { fetch: assetFetch } });

    const response = await handleRequest(new Request('https://0dayjobs.com/dashboard'), env);
    expect(response.status).toBe(404);
    expect(response.headers.get('cache-control')).toBe('private');
  });

  it('proxies API calls with sanitized headers, manual redirects, and no-store fallback', async () => {
    const upstreamFetch = vi.fn<FetchFn>(
      async () =>
        new Response(null, {
          status: 302,
          headers: {
            location: 'https://accounts.google.com/o/oauth2/v2/auth',
            'set-cookie': 'oauth_state=xyz; HttpOnly; Secure',
          },
        }),
    );
    vi.stubGlobal('fetch', upstreamFetch);

    const { env, assetFetch } = createEnv();
    const response = await handleRequest(
      new Request('https://0dayjobs.com/auth/google?to=%2Fdashboard', {
        headers: {
          cookie: 'session=abc',
          connection: 'keep-alive, x-custom-hop',
          'keep-alive': 'timeout=5',
          'x-custom-hop': 'drop-me',
          'transfer-encoding': 'chunked',
          forwarded: 'for=1.2.3.4',
          'x-forwarded-for': '1.2.3.4',
          'x-real-ip': '1.2.3.4',
          'x-origin-secret': 'spoofed',
          'cf-connecting-ip': '203.0.113.10',
        },
      }),
      env,
    );

    expect(assetFetch).not.toHaveBeenCalled();
    expect(response.status).toBe(302);
    expect(response.headers.get('location')).toBe('https://accounts.google.com/o/oauth2/v2/auth');
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(upstreamFetch).toHaveBeenCalledTimes(1);

    const call = upstreamFetch.mock.calls[0];
    expect(call).toBeDefined();
    if (!call) return;
    const [upstreamUrl, init] = call;
    expect(String(upstreamUrl)).toBe('https://dashboard-abc-uc.a.run.app/auth/google?to=%2Fdashboard');
    expect(init?.redirect).toBe('manual');
    const headers = new Headers(init?.headers);
    expect(headers.get('x-origin-secret')).toBe('edge-secret');
    expect(headers.get('x-forwarded-host')).toBe('0dayjobs.com');
    expect(headers.get('x-forwarded-proto')).toBe('https');
    expect(headers.get('x-forwarded-for')).toBe('203.0.113.10');
    expect(headers.get('cookie')).toBe('session=abc');
    expect(headers.get('connection')).toBeNull();
    expect(headers.get('keep-alive')).toBeNull();
    expect(headers.get('x-custom-hop')).toBeNull();
    expect(headers.get('transfer-encoding')).toBeNull();
    expect(headers.get('forwarded')).toBeNull();
    expect(headers.get('x-real-ip')).toBeNull();
  });

  it('forwards POST request bodies and preserves upstream cache-control', async () => {
    const upstreamFetch = vi.fn<FetchFn>(async (_input, init) => {
      const body = init?.body ? await new Response(init.body).text() : '';
      return new Response(body, {
        status: 201,
        headers: { 'cache-control': 'no-store, private' },
      });
    });
    vi.stubGlobal('fetch', upstreamFetch);

    const { env } = createEnv();
    const response = await handleRequest(
      new Request('https://0dayjobs.com/searches', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ name: 'Rust EU' }),
      }),
      env,
    );

    expect(response.status).toBe(201);
    expect(response.headers.get('cache-control')).toBe('no-store, private');
    expect(await response.text()).toBe('{"name":"Rust EU"}');
  });

  it('returns 500 when API_ORIGIN or ORIGIN_SECRET is missing on an API request', async () => {
    const missingOrigin = createEnv({ API_ORIGIN: undefined });
    const res1 = await handleRequest(new Request('https://0dayjobs.com/jobs'), missingOrigin.env);
    expect(res1.status).toBe(500);
    expect(res1.headers.get('cache-control')).toBe('no-store');

    const missingSecret = createEnv({ ORIGIN_SECRET: undefined });
    const res2 = await handleRequest(new Request('https://0dayjobs.com/jobs'), missingSecret.env);
    expect(res2.status).toBe(500);
    expect(res2.headers.get('cache-control')).toBe('no-store');
  });

  it('returns 502 Bad Gateway when upstream fetch fails', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn<FetchFn>(async () => {
        throw new Error('connect timeout');
      }),
    );

    const { env } = createEnv();
    const response = await handleRequest(new Request('https://0dayjobs.com/jobs'), env);
    expect(response.status).toBe(502);
    expect(response.headers.get('cache-control')).toBe('no-store');
  });

  it('delegates unknown paths to static ASSETS', async () => {
    const { env, assetFetch } = createEnv();
    const response = await handleRequest(new Request('https://0dayjobs.com/dashboard/assets/app.js'), env);
    expect(assetFetch).toHaveBeenCalledTimes(1);
    expect(await response.text()).toBe('asset:https://0dayjobs.com/dashboard/assets/app.js');
  });
});
