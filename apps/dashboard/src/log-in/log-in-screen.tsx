import { useEffect, useRef, useState } from 'react';
import type { LastProvider } from '../shared/last-provider.js';
import type { ProviderId } from '../shared/provider-id.js';
import type { LogInCopy } from './copy.js';
import { LogInMessage } from './log-in-message.js';
import { LogInPanel } from './log-in-panel.js';
import type { Notice } from './notice.js';
import { ProviderButton } from './provider-button.js';
import type { Provider } from './provider.js';

/** How the screen leaves the page. */
export interface Browser {
  open(url: string): void;
  /** Like open, but Back does not return here. */
  replace(url: string): void;
}

export interface LogInScreenProps {
  /** The logo as SVG source. */
  logo: string;
  copy: LogInCopy;
  providers: readonly Provider[];
  /** Why the person is back here, if they are. */
  notice: Notice | null;
  /** A path inside the app. */
  destination: string;
  lastProvider: LastProvider;
  browser: Browser;
  checkSession: () => Promise<boolean>;
}

export function LogInScreen({ logo, copy, providers, notice, destination, lastProvider, browser, checkSession }: LogInScreenProps) {
  const [openingId, setOpeningId] = useState<ProviderId | null>(null);
  const [lastUsedId] = useState(() => lastProvider.read());
  const [announcement, setAnnouncement] = useState('');
  const started = useRef(false);

  const opening = providers.find((provider) => provider.id === openingId);
  const lastUsed = providers.find((provider) => provider.id === lastUsedId);
  const message = notice && copy.notice(notice, namesFor(notice.provider, providers));
  const news = opening ? copy.opening(opening.name) : (message ?? '');

  // A live region is only read out when its text changes after it is on the page.
  useEffect(() => setAnnouncement(news), [news]);

  // Someone already logged in has nothing to do here, unless there is a message to read.
  useEffect(() => {
    if (notice) return;
    let mounted = true;
    checkSession().then(
      (loggedIn) => {
        if (!mounted || started.current) return;
        if (!loggedIn) return lastProvider.abandon();
        lastProvider.confirm();
        browser.replace(destination);
      },
      () => {
        // The session could not be checked; the buttons still work.
      },
    );
    return () => {
      mounted = false;
    };
  }, [notice, checkSession, browser, destination, lastProvider]);

  // Back can restore this page exactly as it was left, with a button still opening.
  useEffect(() => {
    function recover(event: PageTransitionEvent) {
      if (!event.persisted) return;
      started.current = false;
      lastProvider.abandon();
      setOpeningId(null);
    }
    window.addEventListener('pageshow', recover);
    return () => window.removeEventListener('pageshow', recover);
  }, [lastProvider]);

  function press(provider: Provider) {
    if (started.current) return;
    started.current = true;
    setOpeningId(provider.id);
    lastProvider.begin(provider.id);
    const url = new URL(provider.url, window.location.origin);
    url.searchParams.set('to', destination);
    browser.open(url.href);
  }

  return (
    <LogInPanel logo={logo} title={copy.title}>
      <p className="body log-in__help">{copy.help}</p>
      {notice && message && <LogInMessage tone={notice.kind === 'failed' || notice.kind === 'unverified' ? 'danger' : 'neutral'}>{message}</LogInMessage>}
      <div className="log-in__providers">
        {providers.map((provider) => (
          <ProviderButton
            key={provider.id}
            provider={provider}
            state={openingId === null ? 'ready' : openingId === provider.id ? 'opening' : 'waiting'}
            label={openingId === provider.id ? copy.opening(provider.name) : copy.continueWith(provider.name)}
            onPress={() => press(provider)}
          />
        ))}
      </div>
      {lastUsed && <p className="footnote log-in__hint">{copy.lastUsed(lastUsed.name)}</p>}
      <p className="log-in__announcer" role="status">
        {announcement}
      </p>
    </LogInPanel>
  );
}

function namesFor(id: ProviderId | null, providers: readonly Provider[]) {
  const provider = providers.find((candidate) => candidate.id === id);
  const other = providers.find((candidate) => candidate.id !== id);
  return provider && other ? { provider: provider.name, other: other.name } : null;
}
