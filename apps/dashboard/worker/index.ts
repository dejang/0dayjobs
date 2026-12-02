export interface AssetFetcher {
  fetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response>;
}

export interface WorkerEnv {
  ASSETS: AssetFetcher;
  API_ORIGIN?: string;
  ORIGIN_SECRET?: string;
}

const HOP_BY_HOP_HEADERS = [
  'connection',
  'keep-alive',
  'proxy-authenticate',
  'proxy-authorization',
  'te',
  'trailer',
  'transfer-encoding',
  'upgrade',
] as const;

const SPOOFABLE_FORWARD_HEADERS = [
  'forwarded',
  'x-forwarded-for',
  'x-forwarded-host',
  'x-forwarded-proto',
  'x-real-ip',
] as const;

function isApiPath(pathname: string): boolean {
  const exact = pathname === '/api/health' || pathname === '/api/me' || pathname === '/api/jobs' || pathname === '/api/searches';
  if (exact) return true;
  return (
    pathname.startsWith('/api/auth/') ||
    pathname === '/api/auth' ||
    pathname.startsWith('/api/jobs/') ||
    pathname.startsWith('/api/searches/')
  );
}

function buildUpstreamHeaders(request: Request, url: URL, originSecret: string): Headers {
  const headers = new Headers(request.headers);

  const connection = request.headers.get('connection');
  if (connection) {
    for (const token of connection.split(',')) {
      const name = token.trim().toLowerCase();
      if (name) {
        headers.delete(name);
      }
    }
  }

  for (const name of HOP_BY_HOP_HEADERS) {
    headers.delete(name);
  }
  for (const name of SPOOFABLE_FORWARD_HEADERS) {
    headers.delete(name);
  }
  headers.delete('host');
  headers.delete('x-origin-secret');

  headers.set('x-forwarded-host', url.host);
  headers.set('x-forwarded-proto', url.protocol.replace(':', ''));
  const clientIp = request.headers.get('cf-connecting-ip');
  if (clientIp) {
    headers.set('x-forwarded-for', clientIp);
  }
  headers.set('x-origin-secret', originSecret);

  return headers;
}

async function proxyToApi(request: Request, url: URL, env: WorkerEnv): Promise<Response> {
  if (!env.API_ORIGIN || !env.ORIGIN_SECRET) {
    return new Response('Worker upstream configuration is incomplete', {
      status: 500,
      headers: { 'cache-control': 'no-store' },
    });
  }

  const upstream = new URL(env.API_ORIGIN);
  // The frontend calls /api/*, the backend serves the same routes at the root.
  upstream.pathname = url.pathname.replace(/^\/api/, '') || '/';
  upstream.search = url.search;

  const init: RequestInit = {
    method: request.method,
    headers: buildUpstreamHeaders(request, url, env.ORIGIN_SECRET),
    redirect: 'manual',
  };
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    init.body = request.body;
  }

  let upstreamResponse: Response;
  try {
    upstreamResponse = await fetch(upstream, init);
  } catch {
    return new Response('Bad Gateway', {
      status: 502,
      headers: { 'cache-control': 'no-store' },
    });
  }

  if (upstreamResponse.headers.has('cache-control')) {
    return upstreamResponse;
  }

  const responseHeaders = new Headers(upstreamResponse.headers);
  responseHeaders.set('cache-control', 'no-store');
  return new Response(upstreamResponse.body, {
    status: upstreamResponse.status,
    statusText: upstreamResponse.statusText,
    headers: responseHeaders,
  });
}

async function handleRequest(request: Request, env: WorkerEnv): Promise<Response> {
  const url = new URL(request.url);

  if (isApiPath(url.pathname)) {
    return proxyToApi(request, url, env);
  }

  if (!url.pathname.includes('.') && (request.method === 'GET' || request.method === 'HEAD')) {
    const assetUrl = new URL('/index.html', url);
    const response = await env.ASSETS.fetch(new Request(assetUrl, request));
    if (response.status !== 200 && response.status !== 304) {
      return response;
    }
    const headers = new Headers(response.headers);
    headers.set('cache-control', 'no-cache');
    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers,
    });
  }

  return env.ASSETS.fetch(request);
}

export default {
  fetch: handleRequest,
};
