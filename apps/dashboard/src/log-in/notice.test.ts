import { describe, expect, test } from 'vitest';
import { readNotice } from './notice.js';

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
