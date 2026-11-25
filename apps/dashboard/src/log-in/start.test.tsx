import { act, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { start } from './start.js';

function visits() {
  const opened: string[] = [];
  return { opened, browser: { open: (url: string) => void opened.push(url), replace: () => {} } };
}

function launch(search: string) {
  const { opened, browser } = visits();
  const asked: string[] = [];
  const fetcher = (url: string) => {
    asked.push(url);
    return Promise.resolve(new Response(null, { status: 401 }));
  };
  const root = document.body.appendChild(document.createElement('div'));
  const stops: Array<() => void> = [];
  act(() => void stops.push(start({ root, search, origin: 'https://jobs.test', browser, fetcher })));
  return { opened, asked, stop: () => act(() => stops.forEach((stop) => stop())) };
}

describe('start', () => {
  let stop = () => {};
  beforeEach(() => {
    window.matchMedia = (media) => Object.assign(new EventTarget(), { matches: false, media, onchange: null, addListener() {}, removeListener() {} });
  });
  afterEach(() => {
    stop();
    document.body.replaceChildren();
  });

  test.each([
    ['LinkedIn', '/auth/linkedin'],
    ['Google', '/auth/google'],
  ])('%s starts at %s on this site, with the destination from the address', async (name, path) => {
    const app = launch('?to=/jobs/7');
    stop = app.stop;
    await userEvent.click(screen.getByRole('button', { name: new RegExp(name) }));
    expect(app.opened).toEqual([window.location.origin + path + '?to=%2Fjobs%2F7']);
  });

  test('checks the session when it opens', async () => {
    const app = launch('');
    stop = app.stop;
    await act(() => Promise.resolve());
    expect(app.asked).toEqual(['/auth/session']);
  });

  test.each(['?state=cancelled&provider=linkedin', '?state=failed', '?state=unverified', '?state=ended'])('an abandoned attempt leaves no hint after a reload of %s', async (search) => {
    const first = launch(search);
    await userEvent.click(screen.getByRole('button', { name: /LinkedIn/ }));
    first.stop();
    stop = launch(search).stop;
    expect(screen.queryByText(/last used/)).toBeNull();
  });
});
