import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, test } from 'vitest';
import { LogInDialog, type LogInDialogProps } from './log-in-dialog.js';

function show(props: Partial<LogInDialogProps> = {}) {
  const pressed: string[] = [];
  const closed: string[] = [];
  render(
    <LogInDialog
      open
      onClose={() => void closed.push('closed')}
      onPress={({ id }) => void pressed.push(id)}
      {...props}
    />,
  );
  return { pressed, closed };
}

function button(name: RegExp) {
  return screen.getByRole('button', { name });
}

describe('LogInDialog', () => {
  beforeEach(() => {
    window.matchMedia = (media) => Object.assign(new EventTarget(), { matches: false, media, onchange: null, addListener() {}, removeListener() {} });
  });

  test('names the product once: the logo above the title is decoration', () => {
    show();
    expect(screen.getByRole('dialog', { name: 'Log in to 0dayjobs' }).querySelector('.log-in__logo svg')).toBeTruthy();
    expect(screen.queryByRole('img', { name: /0dayjobs/ })).toBeNull();
  });

  test('offers LinkedIn, then Google, and nothing to type in', () => {
    show();
    expect(screen.getAllByRole('button').map((b) => b.textContent || b.getAttribute('aria-label'))).toEqual(['Continue with LinkedIn', 'Continue with Google', 'Close']);
    expect(screen.queryByRole('textbox')).toBeNull();
  });

  test('works from the keyboard, LinkedIn first', async () => {
    const { pressed } = show();
    await waitFor(() => expect(document.activeElement).toBe(button(/LinkedIn/)));
    await userEvent.tab();
    await userEvent.keyboard('{Enter}');
    expect(pressed).toEqual(['google']);
  });

  test.each([
    ['Escape', () => userEvent.keyboard('{Escape}')],
    ['Close', () => userEvent.click(button(/Close/))],
  ])('%s closes it', async (_name, close) => {
    const { closed } = show();
    await close();
    expect(closed).toEqual(['closed']);
  });

  test('cannot be dismissed when dismissible is false', async () => {
    const { closed } = show({ dismissible: false });
    expect(screen.queryByRole('button', { name: /Close/ })).toBeNull();
    await userEvent.keyboard('{Escape}');
    expect(closed).toEqual([]);
    expect(screen.getByRole('dialog', { name: 'Log in to 0dayjobs' })).toBeTruthy();
  });

  test('the pressed button shows progress and cannot be pressed again, and the other is disabled', async () => {
    const { pressed } = show({ openingId: 'linkedin' });
    await userEvent.click(button(/Opening LinkedIn/));
    expect(pressed).toEqual([]);
    expect(button(/Continue with Google/)).toHaveProperty('disabled', true);
  });

  test('announces that the provider is opening', async () => {
    show({ openingId: 'google' });
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('Opening Google…'));
  });

  test('shows and announces the message about the last attempt', async () => {
    show({ notice: { kind: 'failed', provider: 'google' } });
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('Log in with Google did not finish. Try again, or continue with LinkedIn.'));
    expect(screen.getAllByText(/Log in with Google did not finish/)).toHaveLength(2);
  });

  test('points an unverified LinkedIn log in at Google', () => {
    show({ notice: { kind: 'unverified', provider: 'linkedin' } });
    expect(screen.getAllByText('LinkedIn did not confirm your email address. Continue with Google instead.').length).toBeGreaterThan(0);
  });

  test('announces the new attempt but leaves the old message in place, so nothing moves', async () => {
    show({ notice: { kind: 'cancelled', provider: 'linkedin' }, openingId: 'linkedin' });
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('Opening LinkedIn…'));
    expect(screen.getByText(/was cancelled/)).toBeTruthy();
  });

  test('hints at the provider that last logged the person in on this device', () => {
    show({ lastUsedId: 'google' });
    expect(screen.getByText('You last used Google on this device.')).toBeTruthy();
  });

  test('gives no hint on a new device', () => {
    show();
    expect(screen.queryByText(/last used/)).toBeNull();
  });
});
