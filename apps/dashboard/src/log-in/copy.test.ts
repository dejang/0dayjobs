import { describe, expect, test } from 'vitest';
import { LogInCopyBuilder } from './copy.js';

describe('LogInCopy', () => {
  test('puts the product name in the title', () => {
    expect(new LogInCopyBuilder().productName('Northwind').build().title).toContain('Northwind');
  });

  test('a failed provider is named together with the other one', () => {
    const text = new LogInCopyBuilder().build().notice({ kind: 'failed', provider: 'linkedin' }, { provider: 'LinkedIn', other: 'Google' });
    expect(text).toContain('LinkedIn');
    expect(text).toContain('Google');
  });

  test.each(['failed', 'unverified'] as const)('%s without a known provider leaves no unfilled placeholder', (kind) => {
    const text = new LogInCopyBuilder().build().notice({ kind, provider: null }, null);
    expect(text).not.toMatch(/[{}]|undefined|null/);
    expect(text).not.toBe('');
  });

  test.each(['cancelled', 'failed', 'unverified', 'ended'] as const)('%s never says that an account exists', (kind) => {
    const text = new LogInCopyBuilder().build().notice({ kind, provider: 'linkedin' }, { provider: 'LinkedIn', other: 'Google' });
    expect(text).not.toMatch(/account|already|registered|exists/i);
  });
});
