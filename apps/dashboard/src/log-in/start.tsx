import { PaneProvider } from 'pane-ui/provider';
import { createRoot } from 'react-dom/client';
import logo from '../shared/assets/logo.svg?raw';
import { LastProviderBuilder } from '../shared/last-provider.js';
import { LogInCopyBuilder } from './copy.js';
import { DestinationBuilder } from './destination.js';
import { LogInScreen, type Browser } from './log-in-screen.js';
import { readNotice } from './notice.js';
import { ProvidersBuilder } from './provider.js';
import { SessionBuilder, type Fetcher } from './session.js';

export interface StartOptions {
  root: Element;
  /** The query part of the address. */
  search: string;
  origin: string;
  browser: Browser;
  fetcher: Fetcher;
}

/** Puts the log in screen on the page. Returns a function that takes it off again. */
export function start({ root: element, search, origin, browser, fetcher }: StartOptions): () => void {
  const notice = readNotice(search);
  const session = new SessionBuilder().fetcher(fetcher).build();
  const lastProvider = new LastProviderBuilder().build();
  // Back with a message: the attempt before it led to no session.
  if (notice !== null) lastProvider.abandon();

  const root = createRoot(element);
  root.render(
    <PaneProvider toaster={false}>
      <LogInScreen
        logo={logo}
        copy={new LogInCopyBuilder().build()}
        providers={new ProvidersBuilder().build()}
        notice={notice}
        destination={new DestinationBuilder().origin(origin).build().from(search)}
        lastProvider={lastProvider}
        browser={browser}
        checkSession={() => session.isOpen()}
      />
    </PaneProvider>,
  );
  return () => root.unmount();
}
