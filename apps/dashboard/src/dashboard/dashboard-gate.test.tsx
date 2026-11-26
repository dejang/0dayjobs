import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ComponentType } from 'react';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import type { MeStatus } from '@/log-in/auth.js';
import { DashboardGate } from './dashboard-gate.js';

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function FakeDashboard() {
  return <main>Loaded dashboard content</main>;
}

describe('DashboardGate', () => {
  beforeEach(() => {
    window.matchMedia = (media) => Object.assign(new EventTarget(), { matches: false, media, onchange: null, addListener() {}, removeListener() {} });
  });

  test('shows a loading fallback over the blurred preview photo while /me is pending, without loading dashboard code', async () => {
    const me = deferred<MeStatus>();
    let loaded = 0;
    const { container } = await act(async () =>
      render(
        <DashboardGate
          checkMe={() => me.promise}
          loadDashboard={() => {
            loaded += 1;
            return Promise.resolve({ default: FakeDashboard });
          }}
        />,
      ),
    );

    expect(screen.getByRole('status', { name: 'Checking session' })).toBeTruthy();
    expect(container.querySelectorAll('img.dashboard-backdrop__photo')).toHaveLength(2);
    expect(loaded).toBe(0);
  });

  test('shows a non-dismissible log in dialog over the blurred photo on 401/403 and never loads dashboard code', async () => {
    const opened: string[] = [];
    let loaded = 0;
    const { container } = await act(async () =>
      render(
        <DashboardGate
          checkMe={() => Promise.resolve('unauthenticated')}
          loadDashboard={() => {
            loaded += 1;
            return Promise.resolve({ default: FakeDashboard });
          }}
          openUrl={(url) => void opened.push(url)}
        />,
      ),
    );

    const dialog = await screen.findByRole('dialog', { name: 'Log in to 0dayjobs' });
    expect(dialog).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Close/ })).toBeNull();
    expect(container.querySelectorAll('img.dashboard-backdrop__photo')).toHaveLength(2);
    expect(loaded).toBe(0);

    await userEvent.keyboard('{Escape}');
    expect(screen.getByRole('dialog', { name: 'Log in to 0dayjobs' })).toBeTruthy();

    await userEvent.click(screen.getByRole('button', { name: /Continue with LinkedIn/ }));
    expect(opened).toHaveLength(1);
    const target = new URL(opened[0] ?? '');
    expect(target.pathname).toBe('/auth/linkedin');
    expect(target.searchParams.get('to')).toBe(window.location.pathname + window.location.search);
    expect(loaded).toBe(0);
  });

  test('loads the lazy dashboard only after /me succeeds, keeping the Suspense fallback while the chunk downloads', async () => {
    const me = deferred<MeStatus>();
    const chunk = deferred<{ default: ComponentType }>();
    let loaded = 0;

    await act(async () =>
      render(
        <DashboardGate
          checkMe={() => me.promise}
          loadDashboard={() => {
            loaded += 1;
            return chunk.promise;
          }}
        />,
      ),
    );

    expect(loaded).toBe(0);
    expect(screen.getByRole('status', { name: 'Checking session' })).toBeTruthy();

    await act(async () => me.resolve('authenticated'));
    await waitFor(() => expect(loaded).toBe(1));
    expect(screen.getByRole('status', { name: 'Checking session' })).toBeTruthy();

    await act(async () => chunk.resolve({ default: FakeDashboard }));
    expect(await screen.findByText('Loaded dashboard content')).toBeTruthy();
  });

  test('shows a retryable error over the blurred photo when /me fails, and retries cleanly', async () => {
    const answers: MeStatus[] = ['error', 'authenticated'];
    let loaded = 0;
    const { container } = await act(async () =>
      render(
        <DashboardGate
          checkMe={() => Promise.resolve(answers.shift() ?? 'error')}
          loadDashboard={() => {
            loaded += 1;
            return Promise.resolve({ default: FakeDashboard });
          }}
        />,
      ),
    );

    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(screen.getByText('Couldn’t reach 0dayjobs')).toBeTruthy();
    expect(container.querySelectorAll('img.dashboard-backdrop__photo')).toHaveLength(2);
    expect(loaded).toBe(0);

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    });
    expect(await screen.findByText('Loaded dashboard content')).toBeTruthy();
    expect(loaded).toBe(1);
  });

  test('recovers via Try again if the lazy dashboard chunk fails to load', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      let attempt = 0;
      await act(async () =>
        render(
          <DashboardGate
            checkMe={() => Promise.resolve('authenticated')}
            loadDashboard={() => {
              attempt += 1;
              if (attempt === 1) return Promise.reject(new Error('chunk failed'));
              return Promise.resolve({ default: FakeDashboard });
            }}
          />,
        ),
      );

      expect(await screen.findByRole('alert')).toBeTruthy();
      expect(screen.getByText('Couldn’t reach 0dayjobs')).toBeTruthy();

      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
      });
      expect(await screen.findByText('Loaded dashboard content')).toBeTruthy();
      expect(attempt).toBe(2);
    } finally {
      consoleError.mockRestore();
    }
  });
});
