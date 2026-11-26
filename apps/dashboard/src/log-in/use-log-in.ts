import { useCallback, useRef, useState, useSyncExternalStore } from 'react';
import { abandonLastProvider, beginLastProvider, confirmLastProvider, readLastProvider } from '@/shared/last-provider.js';
import type { ProviderId } from '@/shared/provider-id.js';
import { fetchSession, readNotice, safeDestination, type Notice, type Person, type Provider } from './auth.js';

export type Account = { status: 'checking' } | { status: 'out' } | { status: 'in'; person: Person };

export interface Browser {
  open(url: string): void;
  replace(url: string): void;
  rename(url: string): void;
}

export interface UseLogInOptions {
  toLogIn?: boolean;
  notice?: Notice | null;
  destination?: string;
  home?: string;
  browser?: Browser;
  who?: () => Promise<Person | null>;
}

export interface LogIn {
  account: Account;
  isOpen: boolean;
  notice: Notice | null;
  openingId: ProviderId | null;
  lastUsedId: ProviderId | null;
  /** Takes the person to a page that needs an account: straight there, or by logging in first. */
  goTo(destination: string): void;
  open(): void;
  close(): void;
  press(provider: Provider): void;
}

const CHECKING_ACCOUNT: Account = { status: 'checking' };
const subscribeNoop = () => () => {};
const getTrue = () => true;
const getFalse = () => false;
const getServerAccount = () => CHECKING_ACCOUNT;

export function useLogIn(options: UseLogInOptions = {}): LogIn {
  const [arrival] = useState(() => {
    const hasWindow = typeof window !== 'undefined';
    const search = hasWindow ? window.location.search : '';
    const origin = hasWindow ? window.location.origin : '';
    const notice = options.notice !== undefined ? options.notice : readNotice(search);
    if (hasWindow && notice !== null) abandonLastProvider();
    return {
      toLogIn: options.toLogIn ?? (hasWindow && window.location.pathname.replace(/\/+$/, '') === '/log-in'),
      notice,
      destination: options.destination ?? safeDestination(search, origin),
      home: options.home ?? '/',
    };
  });
  const [browser] = useState<Browser>(
    () =>
      options.browser ?? {
        open: (url) => window.location.assign(url),
        replace: (url) => window.location.replace(url),
        rename: (url) => window.history.replaceState(null, '', url),
      },
  );
  const [who] = useState<() => Promise<Person | null>>(() => options.who ?? (() => fetchSession()));
  const hydrated = useSyncExternalStore(subscribeNoop, getTrue, getFalse);

  const [dialogOpen, setDialogOpen] = useState<boolean | null>(null);
  const [notice, setNotice] = useState(arrival.notice);
  const [destination, setDestination] = useState(arrival.destination);
  const [openingId, setOpeningId] = useState<ProviderId | null>(null);
  const [lastUsedId] = useState(() => readLastProvider());

  const isOpen = dialogOpen ?? (hydrated && arrival.toLogIn);

  const started = useRef(false);
  const isOpenRef = useRef(isOpen);
  const noticeRef = useRef(notice);
  const destinationRef = useRef(destination);
  const accountRef = useRef<Account>(CHECKING_ACCOUNT);

  const subscribeSession = useCallback(
    (onStoreChange: () => void) => {
      const stops: Array<() => void> = [];

      function runCheck() {
        const answers = new AbortController();
        void who().then(
          (person) => {
            if (answers.signal.aborted) return;
            if (!started.current) {
              if (person) confirmLastProvider();
              else abandonLastProvider();
            }
            accountRef.current = person ? { status: 'in', person } : { status: 'out' };
            onStoreChange();
            if (person && isOpenRef.current && !noticeRef.current && !started.current) {
              if (arrival.toLogIn) browser.replace(destinationRef.current);
              else browser.open(destinationRef.current);
            }
            return undefined;
          },
          () => {
            if (answers.signal.aborted) return;
            accountRef.current = { status: 'out' };
            onStoreChange();
            return undefined;
          },
        );
        return () => answers.abort();
      }

      stops.push(runCheck());

      // Browser Back (bfcache) can restore the page with a button stuck in the opening state.
      function recover(event: PageTransitionEvent) {
        if (!event.persisted) return;
        started.current = false;
        abandonLastProvider();
        setOpeningId(null);
        isOpenRef.current = false;
        setDialogOpen(false);
        stops.push(runCheck());
      }
      window.addEventListener('pageshow', recover);
      return () => {
        window.removeEventListener('pageshow', recover);
        stops.forEach((stop) => stop());
      };
    },
    [arrival.toLogIn, browser, who],
  );

  const account = useSyncExternalStore(
    subscribeSession,
    () => accountRef.current,
    getServerAccount,
  );

  return {
    account,
    isOpen,
    notice,
    openingId,
    lastUsedId,
    goTo(page) {
      if (accountRef.current.status === 'in') return browser.open(page);
      destinationRef.current = page;
      setDestination(page);
      isOpenRef.current = true;
      setDialogOpen(true);
    },
    open() {
      if (accountRef.current.status === 'in' && !noticeRef.current && !started.current) {
        if (arrival.toLogIn) browser.replace(destinationRef.current);
        else browser.open(destinationRef.current);
        return;
      }
      isOpenRef.current = true;
      setDialogOpen(true);
    },
    close() {
      isOpenRef.current = false;
      setDialogOpen(false);
      noticeRef.current = null;
      setNotice(null);
      if (arrival.toLogIn) browser.rename(arrival.home);
    },
    press(provider) {
      if (started.current) return;
      started.current = true;
      setOpeningId(provider.id);
      beginLastProvider(provider.id);
      const url = new URL(provider.url, window.location.origin);
      url.searchParams.set('to', destinationRef.current);
      browser.open(url.href);
    },
  };
}
