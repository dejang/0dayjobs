import { act, fireEvent, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { beginLastProvider, confirmLastProvider, readLastProvider } from '@/shared/last-provider.js';
import { PROVIDERS, type Person } from './auth.js';
import { useLogIn, type UseLogInOptions } from './use-log-in.js';

function visit(options: Partial<UseLogInOptions> = {}, who: () => Promise<Person | null> = () => Promise.resolve(null)) {
  const moves: string[] = [];
  const browser = {
    open: (url: string) => void moves.push('open ' + url),
    replace: (url: string) => void moves.push('replace ' + url),
    rename: (url: string) => void moves.push('rename ' + url),
  };
  return {
    moves,
    ...renderHook(() =>
      useLogIn({
        toLogIn: false,
        notice: null,
        destination: '/jobs?q=rust',
        home: '/',
        browser,
        who,
        ...options,
      }),
    ),
  };
}

function provider(id: 'linkedin' | 'google') {
  const found = PROVIDERS.find((candidate) => candidate.id === id);
  if (found === undefined) throw new Error('No provider ' + id);
  return id === 'linkedin' ? { ...found, url: 'https://api.test/auth/linkedin?v=2' } : found;
}

function comeBack() {
  const back = new Event('pageshow');
  Object.defineProperty(back, 'persisted', { value: true });
  fireEvent(window, back);
}

const ana = () => Promise.resolve({ name: 'Ana', picture: null });
const settle = () => act(() => Promise.resolve());

describe('useLogIn', () => {
  test('does not know who is there until the session answers', async () => {
    const { result } = visit({}, ana);
    expect(result.current.account).toEqual({ status: 'checking' });
    await waitFor(() => expect(result.current.account).toEqual({ status: 'in', person: { name: 'Ana', picture: null } }));
  });

  test.each([
    ['nobody is logged in', () => Promise.resolve(null)],
    ['the session check fails', () => Promise.reject(new Error('offline'))],
  ])('offers log in when %s', async (_name, who) => {
    const { result } = visit({}, who);
    await waitFor(() => expect(result.current.account.status).toBe('out'));
  });

  test('is closed on the landing page and open at the log in address', async () => {
    expect(visit().result.current.isOpen).toBe(false);
    expect(visit({ toLogIn: true }).result.current.isOpen).toBe(true);
    await settle();
  });

  test('someone logged in stays on the landing page', async () => {
    const { result, moves } = visit({}, ana);
    await waitFor(() => expect(result.current.account.status).toBe('in'));
    expect(moves).toEqual([]);
  });

  test('someone logged in who came to log in is sent to the page they asked for', async () => {
    const { moves } = visit({ toLogIn: true }, ana);
    await waitFor(() => expect(moves).toEqual(['replace /jobs?q=rust']));
  });

  test('a message is not left unread because an older session is still open', async () => {
    const { moves, result } = visit({ toLogIn: true, notice: { kind: 'unverified', provider: 'linkedin' } }, ana);
    await waitFor(() => expect(result.current.account.status).toBe('in'));
    expect(moves).toEqual([]);
  });

  test('a page that needs an account opens log in first, then that page', async () => {
    const { moves, result } = visit();
    await settle();
    act(() => result.current.goTo('/dashboard?q=nurse'));
    expect(result.current.isOpen).toBe(true);
    act(() => result.current.press(provider('google')));
    expect(moves).toEqual(['open ' + window.location.origin + '/auth/google?to=%2Fdashboard%3Fq%3Dnurse']);
  });

  test('a page that needs an account opens at once for someone logged in', async () => {
    const { moves, result } = visit({}, ana);
    await waitFor(() => expect(result.current.account.status).toBe('in'));
    act(() => result.current.goTo('/dashboard?q=nurse'));
    expect(moves).toEqual(['open /dashboard?q=nurse']);
    expect(result.current.isOpen).toBe(false);
  });

  test('someone who asks before the session answers still gets to the page', async () => {
    const answers: Array<(person: Person) => void> = [];
    const { moves, result } = visit({}, () => new Promise((resolve) => void answers.push(resolve)));
    act(() => result.current.goTo('/dashboard'));
    await act(async () => answers.forEach((answer) => answer({ name: 'Ana', picture: null })));
    expect(moves).toEqual(['open /dashboard']);
  });

  test('keeps the provider’s own parameters and adds the destination', async () => {
    const { moves, result } = visit({ toLogIn: true });
    act(() => result.current.press(provider('linkedin')));
    expect(moves).toEqual(['open https://api.test/auth/linkedin?v=2&to=%2Fjobs%3Fq%3Drust']);
    await settle();
  });

  test('cannot be started twice', async () => {
    const { moves, result } = visit();
    act(() => result.current.press(provider('linkedin')));
    act(() => result.current.press(provider('google')));
    expect(moves).toHaveLength(1);
    await settle();
  });

  test('closing at the log in address leaves it, forgets the message and keeps the destination', async () => {
    const { moves, result } = visit({ toLogIn: true, notice: { kind: 'failed', provider: 'google' } });
    act(() => result.current.close());
    expect(moves).toEqual(['rename /']);
    act(() => result.current.open());
    expect(result.current.notice).toBeNull();
    act(() => result.current.press(provider('google')));
    expect(moves[1]).toContain('to=%2Fjobs%3Fq%3Drust');
    await settle();
  });

  test('closing on the landing page leaves the address alone', async () => {
    const { moves, result } = visit();
    act(() => result.current.open());
    act(() => result.current.close());
    expect(moves).toEqual([]);
    await settle();
  });

  test('a late answer does not interrupt an attempt that has started, or forget it', async () => {
    const answers: Array<(person: Person | null) => void> = [];
    const { moves, result } = visit({ toLogIn: true }, () => new Promise((resolve) => void answers.push(resolve)));
    act(() => result.current.press(provider('linkedin')));
    await act(async () => answers.forEach((answer) => answer(null)));
    expect(moves).toHaveLength(1);
    confirmLastProvider();
    expect(readLastProvider()).toBe('linkedin');
  });

  test('a session found here confirms the attempt before it', async () => {
    beginLastProvider('google');
    const { result } = visit({}, ana);
    await waitFor(() => expect(result.current.account.status).toBe('in'));
    expect(readLastProvider()).toBe('google');
  });

  test('finding nobody logged in forgets the attempt before it', async () => {
    beginLastProvider('google');
    visit();
    await settle();
    confirmLastProvider();
    expect(readLastProvider()).toBeNull();
  });

  test('coming back with Back abandons the attempt and checks who is there again', async () => {
    const people: Array<Person | null> = [null, { name: 'Ana', picture: null }];
    const { moves, result } = visit({}, () => Promise.resolve(people.shift() ?? null));
    await settle();
    act(() => result.current.goTo('/dashboard'));
    act(() => result.current.press(provider('linkedin')));
    act(comeBack);
    expect(result.current.openingId).toBeNull();
    expect(result.current.isOpen).toBe(false);
    await waitFor(() => expect(result.current.account.status).toBe('in'));
    expect(readLastProvider()).toBeNull();
    expect(moves).toHaveLength(1);
  });
});
