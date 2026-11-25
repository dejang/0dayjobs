import { describe, expect, test } from 'vitest';
import { BUNDLES, pageFor } from './bundles.js';

describe('pageFor', () => {
  test.each([
    ['/', '/landing/index.html'],
    ['/?from=mail', '/landing/index.html?from=mail'],
    ['/log-in', '/landing/index.html'],
    ['/log-in/', '/landing/index.html'],
    ['/log-in?state=ended&to=/jobs', '/landing/index.html?state=ended&to=/jobs'],
    ['/dashboard', '/dashboard/index.html'],
    ['/dashboard/', '/dashboard/index.html'],
    ['/dashboard?q=nurse', '/dashboard/index.html?q=nurse'],
  ])('%s opens %s', (url, want) => {
    expect(pageFor(url, BUNDLES)).toBe(want);
  });

  test.each(['/landing/main.tsx', '/log-in-help', '/auth/google', '/dashboard/assets/app.js'])('%s is not a page', (url) => {
    expect(pageFor(url, BUNDLES)).toBeNull();
  });
});
