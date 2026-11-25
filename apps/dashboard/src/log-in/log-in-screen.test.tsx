import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, test } from 'vitest';
import logo from '../shared/assets/logo.svg?raw';
import { LastProviderBuilder } from '../shared/last-provider.js';
import { LogInCopyBuilder } from './copy.js';
import { LogInScreen, type LogInScreenProps } from './log-in-screen.js';
import { ProvidersBuilder } from './provider.js';

function visits() {
  const opened: string[] = [];
  const replaced: string[] = [];
  return { opened, replaced, browser: { open: (url: string) => void opened.push(url), replace: (url: string) => void replaced.push(url) } };
}

function show(props: Partial<LogInScreenProps> = {}) {
  const { opened, replaced, browser } = visits();
  const view = render(
    <LogInScreen
      logo={logo}
      copy={new LogInCopyBuilder().build()}
      providers={new ProvidersBuilder().urls({ linkedin: 'https://api.test/auth/linkedin?v=2', google: '/auth/google' }).build()}
      notice={null}
      destination="/jobs?q=rust"
      lastProvider={new LastProviderBuilder().build()}
      browser={browser}
      checkSession={() => Promise.resolve(false)}
      {...props}
    />,
  );
  return { ...view, opened, replaced };
}

function button(name: RegExp) {
  return screen.getByRole('button', { name });
}

describe('LogInScreen', () => {
  test('names the product once: the logo above the title is decoration', () => {
    const { container } = show();
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Log in to 0dayjobs');
    expect(container.querySelector('.log-in__logo svg')).toBeTruthy();
    expect(screen.queryByRole('img', { name: /0dayjobs/ })).toBeNull();
  });

  test('offers LinkedIn, then Google, and nothing to type in', () => {
    show();
    expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual(['Continue with LinkedIn', 'Continue with Google']);
    expect(screen.queryByRole('textbox')).toBeNull();
  });

  test('starts log in at the provider with the destination, keeping the URL’s own parameters', async () => {
    const { opened } = show();
    await userEvent.click(button(/LinkedIn/));
    expect(opened).toEqual(['https://api.test/auth/linkedin?v=2&to=%2Fjobs%3Fq%3Drust']);
  });

  test('accepts a provider URL that is a path on this site', async () => {
    const { opened } = show();
    await userEvent.click(button(/Google/));
    expect(opened).toEqual([window.location.origin + '/auth/google?to=%2Fjobs%3Fq%3Drust']);
  });

  test('works from the keyboard, LinkedIn first', async () => {
    const { opened } = show();
    await userEvent.tab();
    expect(document.activeElement).toBe(button(/LinkedIn/));
    await userEvent.tab();
    await userEvent.keyboard('{Enter}');
    expect(opened).toHaveLength(1);
    expect(opened[0]).toContain('/auth/google');
  });

  test('the pressed button shows progress, keeps focus, and cannot be pressed twice', async () => {
    const { opened } = show();
    await userEvent.click(button(/LinkedIn/));
    const pressed = button(/Opening LinkedIn/);
    expect(document.activeElement).toBe(pressed);
    await userEvent.click(pressed);
    await userEvent.keyboard('{Enter}');
    expect(opened).toHaveLength(1);
  });

  test('the other button is disabled while one is opening', async () => {
    const { opened } = show();
    await userEvent.click(button(/LinkedIn/));
    expect(button(/Continue with Google/)).toHaveProperty('disabled', true);
    expect(opened).toHaveLength(1);
  });

  test('announces that the provider is opening', async () => {
    show();
    await userEvent.click(button(/Google/));
    expect(screen.getByRole('status').textContent).toBe('Opening Google…');
  });

  test('both buttons recover when the person comes back with the Back button', async () => {
    const { opened } = show();
    await userEvent.click(button(/LinkedIn/));
    const back = new Event('pageshow');
    Object.defineProperty(back, 'persisted', { value: true });
    fireEvent(window, back);
    await userEvent.click(button(/Continue with Google/));
    expect(opened).toHaveLength(2);
  });

  test('shows and announces the message about the last attempt', async () => {
    show({ notice: { kind: 'failed', provider: 'google' } });
    expect(screen.getAllByText('Log in with Google did not finish. Try again, or continue with LinkedIn.').length).toBeGreaterThan(0);
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('Log in with Google did not finish. Try again, or continue with LinkedIn.'));
  });

  test('points an unverified LinkedIn log in at Google', () => {
    show({ notice: { kind: 'unverified', provider: 'linkedin' } });
    expect(screen.getAllByText('LinkedIn did not confirm your email address. Continue with Google instead.').length).toBeGreaterThan(0);
  });

  test('announces the new attempt but leaves the old message in place, so nothing moves', async () => {
    show({ notice: { kind: 'cancelled', provider: 'linkedin' } });
    await userEvent.click(button(/LinkedIn/));
    expect(screen.getByText(/was cancelled/)).toBeTruthy();
    expect(screen.getByRole('status').textContent).toBe('Opening LinkedIn…');
  });

  test('hints at the provider that last logged the person in on this device', async () => {
    const first = show();
    await userEvent.click(button(/Google/));
    first.unmount();
    new LastProviderBuilder().build().confirm();
    show({ notice: { kind: 'ended', provider: null } });
    expect(screen.getByText('You last used Google on this device.')).toBeTruthy();
  });

  test.each([
    ['a press alone', false],
    ['a press, then finding nobody logged in', true],
  ])('gives no hint after %s', async (_name, reload) => {
    const first = show();
    await userEvent.click(button(/LinkedIn/));
    first.unmount();
    if (reload) {
      const second = show();
      await act(() => Promise.resolve());
      second.unmount();
      new LastProviderBuilder().build().confirm();
    }
    show();
    expect(screen.queryByText(/last used/)).toBeNull();
  });

  test('a session found on this page confirms the attempt before it', async () => {
    new LastProviderBuilder().build().begin('google');
    const { replaced } = show({ checkSession: () => Promise.resolve(true) });
    await waitFor(() => expect(replaced).toHaveLength(1));
    expect(new LastProviderBuilder().build().read()).toBe('google');
  });

  test('coming back with the Back button abandons the attempt', async () => {
    show();
    await userEvent.click(button(/LinkedIn/));
    const back = new Event('pageshow');
    Object.defineProperty(back, 'persisted', { value: true });
    fireEvent(window, back);
    new LastProviderBuilder().build().confirm();
    expect(new LastProviderBuilder().build().read()).toBeNull();
  });

  test('gives no hint on a new device', () => {
    show();
    expect(screen.queryByText(/last used/)).toBeNull();
  });

  test('sends someone who is already logged in to the destination', async () => {
    const { replaced } = show({ checkSession: () => Promise.resolve(true) });
    await waitFor(() => expect(replaced).toEqual(['/jobs?q=rust']));
  });

  test('stays put when nobody is logged in', async () => {
    const { replaced } = show();
    await act(() => Promise.resolve());
    expect(replaced).toEqual([]);
  });

  test('keeps the buttons working when the session check fails', async () => {
    const { opened, replaced } = show({ checkSession: () => Promise.reject(new Error('offline')) });
    await act(() => Promise.resolve());
    await userEvent.click(button(/LinkedIn/));
    expect(opened).toHaveLength(1);
    expect(replaced).toEqual([]);
  });

  test('does not leave a message unread because an older session is still open', async () => {
    const { replaced } = show({ notice: { kind: 'unverified', provider: 'linkedin' }, checkSession: () => Promise.resolve(true) });
    await act(() => Promise.resolve());
    expect(replaced).toEqual([]);
  });

  test('a late session answer does not interrupt an attempt that has started', async () => {
    const answers: Array<(loggedIn: boolean) => void> = [];
    const { opened, replaced } = show({ checkSession: () => new Promise<boolean>((resolve) => void answers.push(resolve)) });
    await userEvent.click(button(/LinkedIn/));
    await act(async () => answers.forEach((answer) => answer(true)));
    expect(opened).toHaveLength(1);
    expect(replaced).toEqual([]);
  });
});
