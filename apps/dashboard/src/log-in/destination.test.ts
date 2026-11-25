import { describe, expect, test } from 'vitest';
import { DestinationBuilder } from './destination.js';

function read(search: string) {
  return new DestinationBuilder().origin('https://jobs.test').build().from(search);
}

describe('Destination', () => {
  test.each([
    ['?to=/jobs/42', '/jobs/42'],
    ['?to=%2Fjobs%3Fq%3Drust%23top', '/jobs?q=rust#top'],
  ])('keeps a path inside the app: %s', (search, want) => {
    expect(read(search)).toBe(want);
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
  ])('falls back to the start page: %s', (_name, search) => {
    expect(read(search)).toBe('/');
  });
});
