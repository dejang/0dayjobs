import { useCallback, useEffect, useRef, useState } from 'react';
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

export function useLogIn(options: UseLogInOptions = {}): LogIn {
  const [arrival] = useState(() => {
    const hasWindow = typeof window !== 'undefined';
    const search = hasWindow ? window.location.search : '';
    const origin = hasWindow ? window.location.origin : '';
    return {
      toLogIn: options.toLogIn ?? (hasWindow && window.location.pathname.replace(/\/+$/, '') === '/log-in'),
      notice: options.notice !== undefined ? options.notice : readNotice(search),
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

  const [account, setAccount] = useState<Account>({ status: 'checking' });
  const [isOpen, setOpen] = useState(false);
  const [notice, setNotice] = useState(arrival.notice);
  const [destination, setDestination] = useState(arrival.destination);
  const [openingId, setOpeningId] = useState<ProviderId | null>(null);
  const [lastUsedId] = useState(() => readLastProvider());
  const started = useRef(false);

  // Open after hydration so the first render always matches prerendered HTML.
  useEffect(() => {
    if (arrival.notice !== null) abandonLastProvider();
    setOpen(arrival.toLogIn);
  }, [arrival]);

  const check = useCallback(() => {
    const answers = new AbortController();
    who().then(
      (person) => {
        if (answers.signal.aborted) return;
        if (!started.current) {
          if (person) confirmLastProvider();
          else abandonLastProvider();
        }
        setAccount(person ? { status: 'in', person } : { status: 'out' });
      },
      () => {
        if (!answers.signal.aborted) setAccount({ status: 'out' });
      },
    );
    return () => answers.abort();
  }, [who]);

  useEffect(check, [check]);

  // Someone already logged in has nothing to do in log in, unless there is a notice to read.
  useEffect(() => {
    if (!isOpen || notice || started.current || account.status !== 'in') return;
    if (arrival.toLogIn) browser.replace(destination);
    else browser.open(destination);
  }, [isOpen, notice, account, arrival, browser, destination]);

  // Browser Back (bfcache) can restore the page with a button stuck in the opening state.
  useEffect(() => {
    const stops: Array<() => void> = [];
    function recover(event: PageTransitionEvent) {
      if (!event.persisted) return;
      started.current = false;
      abandonLastProvider();
      setOpeningId(null);
      setOpen(false);
      stops.push(check());
    }
    window.addEventListener('pageshow', recover);
    return () => {
      window.removeEventListener('pageshow', recover);
      stops.forEach((stop) => stop());
    };
  }, [check]);

  return {
    account,
    isOpen,
    notice,
    openingId,
    lastUsedId,
    goTo(page) {
      if (account.status === 'in') return browser.open(page);
      setDestination(page);
      setOpen(true);
    },
    open: () => setOpen(true),
    close() {
      setOpen(false);
      setNotice(null);
      if (arrival.toLogIn) browser.rename(arrival.home);
    },
    press(provider) {
      if (started.current) return;
      started.current = true;
      setOpeningId(provider.id);
      beginLastProvider(provider.id);
      const url = new URL(provider.url, window.location.origin);
      url.searchParams.set('to', destination);
      browser.open(url.href);
    },
  };
}
