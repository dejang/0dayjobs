import { describe, expect, test } from 'vitest';
import { abandonLastProvider, beginLastProvider, confirmLastProvider, readLastProvider } from './last-provider.js';

function brokenStorage(): Storage {
  function fail(): never {
    throw new DOMException('blocked', 'SecurityError');
  }
  return { length: 0, clear: fail, getItem: fail, key: fail, removeItem: fail, setItem: fail };
}

function afterLogIn(provider: 'linkedin' | 'google') {
  beginLastProvider(provider);
  confirmLastProvider();
}

describe('last-provider', () => {
  test('remembers a provider that logged the person in, across visits', () => {
    afterLogIn('google');
    expect(readLastProvider()).toBe('google');
  });

  test('knows nothing on a new device, even when asked to confirm', () => {
    confirmLastProvider();
    expect(readLastProvider()).toBeNull();
  });

  test('does not count an attempt that has only begun', () => {
    beginLastProvider('google');
    expect(readLastProvider()).toBeNull();
  });

  test('keeps the provider that worked when a later attempt is abandoned', () => {
    afterLogIn('google');
    beginLastProvider('linkedin');
    abandonLastProvider();
    confirmLastProvider();
    expect(readLastProvider()).toBe('google');
  });

  test('ignores a stored value that is not a provider', () => {
    afterLogIn('google');
    Object.keys(localStorage).forEach((key) => localStorage.setItem(key, 'myspace'));
    expect(readLastProvider()).toBeNull();
  });

  test.each([
    ['storage calls are blocked', brokenStorage],
    [
      'storage itself is blocked',
      () => {
        throw new DOMException('denied', 'SecurityError');
      },
    ],
  ])('works without a hint when %s', (_name, storage) => {
    beginLastProvider('google', storage);
    abandonLastProvider(storage);
    beginLastProvider('google', storage);
    confirmLastProvider(storage);
    expect(readLastProvider(storage)).toBeNull();
  });
});
