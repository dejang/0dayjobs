import { describe, expect, test } from 'vitest';
import { BundlesBuilder, pageFor } from './bundles.js';

describe('pageFor', () => {
  test.each([
    ['/', '/dashboard/index.html'],
    ['/?view=list', '/dashboard/index.html?view=list'],
    ['/log-in', '/log-in/index.html'],
    ['/log-in/', '/log-in/index.html'],
    ['/log-in?state=ended&to=/', '/log-in/index.html?state=ended&to=/'],
  ])('%s opens %s', (url, want) => {
    expect(pageFor(url, new BundlesBuilder().build())).toBe(want);
  });

  test.each(['/log-in/main.tsx', '/log-in-help', '/auth/google', '/dashboard/assets/app.js'])('%s is not a page', (url) => {
    expect(pageFor(url, new BundlesBuilder().build())).toBeNull();
  });
});
