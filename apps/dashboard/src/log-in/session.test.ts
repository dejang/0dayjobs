import { describe, expect, test } from 'vitest';
import { SessionBuilder } from './session.js';

function sessionAnswering(status: number) {
  const asked: Array<{ url: string; credentials?: RequestCredentials }> = [];
  const session = new SessionBuilder()
    .fetcher((url, init) => {
      asked.push({ url, credentials: init.credentials });
      return Promise.resolve(new Response(null, { status }));
    })
    .build();
  return { asked, session };
}

describe('Session', () => {
  test('asks this site, with cookies', async () => {
    const { asked, session } = sessionAnswering(204);
    await session.isOpen();
    expect(asked).toEqual([{ url: '/auth/session', credentials: 'include' }]);
  });

  test.each([
    [204, true],
    [401, false],
    [500, false],
  ])('an answer of %i means open: %s', async (status, open) => {
    expect(await sessionAnswering(status).session.isOpen()).toBe(open);
  });
});
