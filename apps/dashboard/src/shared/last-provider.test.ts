import { describe, expect, test } from 'vitest';
import { LastProviderBuilder } from './last-provider.js';

function brokenStorage(): Storage {
  function fail(): never {
    throw new DOMException('blocked', 'SecurityError');
  }
  return { length: 0, clear: fail, getItem: fail, key: fail, removeItem: fail, setItem: fail };
}

function onDevice() {
  return new LastProviderBuilder().storage(() => localStorage).build();
}

function afterLogIn(provider: 'linkedin' | 'google') {
  onDevice().begin(provider);
  onDevice().confirm();
}

describe('LastProvider', () => {
  test('remembers a provider that logged the person in, across visits', () => {
    afterLogIn('google');
    expect(onDevice().read()).toBe('google');
  });

  test('knows nothing on a new device, even when asked to confirm', () => {
    onDevice().confirm();
    expect(onDevice().read()).toBeNull();
  });

  test('does not count an attempt that has only begun', () => {
    onDevice().begin('google');
    expect(onDevice().read()).toBeNull();
  });

  test('keeps the provider that worked when a later attempt is abandoned', () => {
    afterLogIn('google');
    onDevice().begin('linkedin');
    onDevice().abandon();
    onDevice().confirm();
    expect(onDevice().read()).toBe('google');
  });

  test('ignores a stored value that is not a provider', () => {
    afterLogIn('google');
    Object.keys(localStorage).forEach((key) => localStorage.setItem(key, 'myspace'));
    expect(onDevice().read()).toBeNull();
  });

  test.each([
    ['storage calls are blocked', brokenStorage],
    ['storage itself is blocked', () => { throw new DOMException('denied', 'SecurityError'); }],
  ])('works without a hint when %s', (_name, storage) => {
    const blocked = new LastProviderBuilder().storage(storage).build();
    blocked.begin('google');
    blocked.abandon();
    blocked.begin('google');
    blocked.confirm();
    expect(blocked.read()).toBeNull();
  });
});
