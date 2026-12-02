import { createHook, createSelectorHook, Store } from 'bonsai-react';
import { useSyncExternalStore } from 'react';
import googleMark from '@/log-in/assets/google-g.svg';
import linkedInMark from '@/log-in/assets/linkedin-in-blue.png';
import linkedInMarkOnDark from '@/log-in/assets/linkedin-in-white.png';
import type { ProviderId } from '@/shared/provider-id.js';

export interface Provider {
  id: ProviderId;
  name: string;
  url: string;
  mark: { light: string; dark: string };
}

export interface Notice {
  message: string;
  tone: 'danger' | 'neutral';
}

interface Session {
  name: string;
  picture: string | null;
}

interface AuthState {
  session: Session | null | undefined;
  dialogOpen: boolean | null;
  notice: Notice | null;
  destination: string;
}

const PROVIDERS: readonly Provider[] = [
  { id: 'linkedin', name: 'LinkedIn', url: '/api/auth/linkedin', mark: { light: linkedInMark, dark: linkedInMarkOnDark } },
  { id: 'google', name: 'Google', url: '/api/auth/google', mark: { light: googleMark, dark: googleMark } },
];

class AuthStore extends Store<AuthState> {
  #attempting = false;

  constructor() {
    super({ session: undefined, dialogOpen: null, notice: null, destination: '/dashboard' });

    const query = new URLSearchParams(window.location.search);
    const kind = query.get('state');
    const id = query.get('provider');
    const picked = PROVIDERS.find((option) => option.id === id) ?? null;
    const other = PROVIDERS.find((option) => option.id !== id) ?? null;

    let notice: Notice | null = null;
    if (kind === 'cancelled') notice = { message: 'Log in was cancelled. Choose an option to try again.', tone: 'neutral' };
    else if (kind === 'ended') notice = { message: 'Your session ended. Log in to continue.', tone: 'neutral' };
    else if (kind === 'failed' || kind === 'unverified') {
      notice =
        picked === null || other === null
          ? { message: 'Log in did not finish. Try again, or choose another option.', tone: 'danger' }
          : kind === 'unverified'
            ? { message: `${picked.name} did not confirm your email address. Continue with ${other.name} instead.`, tone: 'danger' }
            : { message: `Log in with ${picked.name} did not finish. Try again, or continue with ${other.name}.`, tone: 'danger' };
    }

    let destination = '/dashboard';
    const asked = query.get('to');
    if (asked?.startsWith('/') && !asked.startsWith('//') && URL.canParse(asked, window.location.origin)) {
      const url = new URL(asked, window.location.origin);
      const path = url.pathname + url.search + url.hash;
      if (url.origin === window.location.origin && url.pathname !== '/') destination = path;
    }

    this.update({ notice, destination });
    void this.check();
  }

  update(updates: Partial<AuthState>): void {
    const was = this.getSnapshot().session;
    super.update(updates);
    if ('session' in updates && updates.session === null && was) {
      void fetch('/api/auth/logout', { method: 'POST', credentials: 'include', signal: AbortSignal.timeout(5000) }).catch(() => {});
    }
  }

  check = async (): Promise<void> => {
    let session: Session | null = null;
    try {
      const response = await fetch('/api/auth/session', { credentials: 'include', signal: AbortSignal.timeout(5000) });
      if (response.ok) {
        const body: unknown = JSON.parse(await response.text());
        const name = typeof body === 'object' && body !== null && 'name' in body ? body.name : null;
        const picture = typeof body === 'object' && body !== null && 'picture' in body ? body.picture : null;
        const photo = typeof picture === 'string' && URL.canParse(picture) && new URL(picture).protocol === 'https:' ? picture : null;
        session = { name: typeof name === 'string' ? name.trim() : '', picture: photo };
      }
    } catch {
      session = null;
    }
    this.update({ session });
  };

  aim = (to: string): void => {
    this.update({ destination: to });
  };

  openDialog = (to: string): void => {
    this.update({ destination: to, dialogOpen: true });
  };

  closeDialog = (): void => {
    this.update({ dialogOpen: false, notice: null });
    const url = new URL(window.location.href);
    if (!url.searchParams.has('state') && !url.searchParams.has('provider')) return;
    url.searchParams.delete('state');
    url.searchParams.delete('provider');
    window.history.replaceState(null, '', url.pathname + url.search);
  };

  pressProvider = (provider: Provider): void => {
    if (this.#attempting) return;
    this.#attempting = true;
    const url = new URL(provider.url, window.location.origin);
    url.searchParams.set('to', this.getSnapshot().destination);
    window.location.assign(url.href);
  };

  onSessionChange = (then: (session: Session) => void, out: () => void): (() => void) => {
    let last = this.getSnapshot().session;
    if (last) then(last);
    return this.subscribe(() => {
      const session = this.getSnapshot().session;
      if (session === last) return;
      last = session;
      if (session) then(session);
      else if (session === null) out();
    });
  };
}

const authStore = new AuthStore();

export const { aim, openDialog, closeDialog, pressProvider, onSessionChange } = authStore;

export const useAuthSession = createHook<Session | null | undefined, AuthState, Session | null>(
  authStore,
  (state) => state.session,
  (session) => ({ session }),
);
export const useNotice = createSelectorHook(authStore, (state) => state.notice);

export function useProviders(): readonly Provider[] {
  return PROVIDERS;
}

const useDialogOpen = createSelectorHook(authStore, (state) => state.dialogOpen);
const subscribeNothing = () => () => {};
const getTrue = () => true;
const getFalse = () => false;

export function useIsOpen(): boolean {
  const dialogOpen = useDialogOpen();
  const notice = useNotice();
  const hydrated = useSyncExternalStore(subscribeNothing, getTrue, getFalse);
  return dialogOpen ?? (hydrated && notice !== null);
}
