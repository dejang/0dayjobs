import { describe, expect, test } from 'vitest';
import { fetchMe, fetchSession, readNotice, safeDestination, searchDestination } from './auth.js';

function answerWith(status: number, body: string | null = null) {
  const asked: Array<{ url: string; credentials?: RequestCredentials }> = [];
  const fetcher = (url: string, init: RequestInit) => {
    asked.push({ url, credentials: init.credentials });
    return Promise.resolve(new Response(body, { status }));
  };
  return { asked, fetcher };
}

function abortAwareFetcher(_url: string, init: RequestInit) {
  return init.signal?.aborted ? Promise.reject(init.signal.reason) : Promise.resolve(new Response('{}'));
}

function failingFetcher(_url: string, init: RequestInit) {
  return init.signal?.aborted ? Promise.reject(init.signal.reason) : Promise.reject(new Error('offline'));
}

describe('safeDestination', () => {
  test.each([
    ['?to=/jobs/42', '/jobs/42'],
    ['?to=%2Fjobs%3Fq%3Drust%23top', '/jobs?q=rust#top'],
  ])('keeps a path inside the app: %s', (search, want) => {
    expect(safeDestination(search, 'https://jobs.test')).toBe(want);
  });

  test.each([
    ['nothing given', ''],
    ['empty', '?to='],
    ['another site', '?to=https://evil.test/a'],
    ['protocol-relative', '?to=//evil.test/a'],
    ['backslash host', '?to=/%5Cevil.test/a'],
    ['tab before host', '?to=/%09/evil.test/a'],
    ['dot segment before host', '?to=/.//evil.test/a'],
    ['script', '?to=javascript:alert(1)'],
    ['relative path', '?to=jobs'],
    ['the log in page itself', '?to=/log-in?to=/jobs'],
    ['the log in page with a slash', '?to=/log-in/'],
    ['the log in file', '?to=/log-in.html'],
    ['the landing page', '?to=/'],
    ['the landing page with a query', '?to=/?from=mail'],
  ])('falls back to the start page: %s', (_name, search) => {
    expect(safeDestination(search, 'https://jobs.test')).toBe('/dashboard');
  });
});

describe('searchDestination', () => {
  test.each([
    ['nurse', '/dashboard?q=nurse'],
    ['  night nurse ', '/dashboard?q=night+nurse'],
    ['R&D #1', '/dashboard?q=R%26D+%231'],
    ['   ', '/dashboard'],
  ])('searching for "%s" opens %s', (work, want) => {
    expect(searchDestination(work)).toBe(want);
  });
});

describe('readNotice', () => {
  test.each([
    ['?state=cancelled&provider=linkedin', { kind: 'cancelled', provider: 'linkedin' }],
    ['?state=failed&provider=google', { kind: 'failed', provider: 'google' }],
    ['?state=unverified&provider=linkedin', { kind: 'unverified', provider: 'linkedin' }],
    ['?state=ended', { kind: 'ended', provider: null }],
    ['?state=failed&provider=myspace', { kind: 'failed', provider: null }],
  ])('reads %s', (search, want) => {
    expect(readNotice(search)).toEqual(want);
  });

  test.each(['', '?state=', '?state=hacked', '?state=toString', '?provider=google'])('has no notice for "%s"', (search) => {
    expect(readNotice(search)).toBeNull();
  });
});

describe('fetchSession', () => {
  test('asks this site, with cookies', async () => {
    const { asked, fetcher } = answerWith(204);
    await fetchSession(fetcher);
    expect(asked).toEqual([{ url: '/auth/session', credentials: 'include' }]);
  });

  test('gives the name and photo of the person who is logged in', async () => {
    const { fetcher } = answerWith(200, '{"name":" Ana Kovač ","picture":" https://media.licdn.com/ana.jpg "}');
    expect(await fetchSession(fetcher)).toEqual({ name: 'Ana Kovač', picture: 'https://media.licdn.com/ana.jpg' });
  });

  test.each([
    ['http URL', '{"name":"Ana","picture":"http://media.licdn.com/ana.jpg"}'],
    ['javascript URL', '{"name":"Ana","picture":"javascript:alert(1)"}'],
    ['not a URL', '{"name":"Ana","picture":"not-a-url"}'],
    ['non-string', '{"name":"Ana","picture":42}'],
    ['missing', '{"name":"Ana"}'],
  ])('ignores an invalid photo: %s', async (_label, body) => {
    const { fetcher } = answerWith(200, body);
    expect(await fetchSession(fetcher)).toEqual({ name: 'Ana', picture: null });
  });

  test.each([null, '', 'ok', 'null', '[]', '{}', '{"name":null}', '{"name":7}'])('is logged in without a name when the answer is %s', async (body) => {
    const { fetcher } = answerWith(200, body);
    expect(await fetchSession(fetcher)).toEqual({ name: '', picture: null });
  });

  test.each([401, 403, 500])('nobody is logged in when the answer is %i', async (status) => {
    const { fetcher } = answerWith(status, '{"name":"Ana"}');
    expect(await fetchSession(fetcher)).toBeNull();
  });

  test('gives up when the deadline passes', async () => {
    await expect(fetchSession(abortAwareFetcher, AbortSignal.abort(new Error('too late')))).rejects.toThrow('too late');
  });
});

describe('fetchMe', () => {
  test('asks /me with cookies and returns authenticated on 200', async () => {
    const { asked, fetcher } = answerWith(200, '{"user_id":"abc"}');
    expect(await fetchMe(fetcher)).toBe('authenticated');
    expect(asked).toEqual([{ url: '/me', credentials: 'include' }]);
  });

  test.each([401, 403])('returns unauthenticated when /me answers %i', async (status) => {
    const { fetcher } = answerWith(status);
    expect(await fetchMe(fetcher)).toBe('unauthenticated');
  });

  test.each([500, 502, 503])('returns error when /me answers %i', async (status) => {
    const { fetcher } = answerWith(status);
    expect(await fetchMe(fetcher)).toBe('error');
  });

  test('returns error when the request fails or times out', async () => {
    expect(await fetchMe(failingFetcher)).toBe('error');
    expect(await fetchMe(failingFetcher, AbortSignal.abort(new Error('too late')))).toBe('error');
  });
});
