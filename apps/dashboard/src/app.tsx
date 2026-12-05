import { BrowserRouter, Link, Route, Routes } from 'react-router';
import { cx } from 'pane-ui/cx';
import { buttonClasses } from 'pane-ui/atoms/button';
import { Landing } from '@/landing';
import { Jobs } from '@/jobs';

import { PaneProvider } from 'pane-ui/provider';
import { SiteHeader } from './site-header.js';
import { LogInDialog } from './log-in/log-in-dialog.js';
import { useTheme } from './state/app-store.js';

export function App() {
  const [theme] = useTheme();
  return (
    <BrowserRouter>
      <PaneProvider theme={theme}>
        <div className="shell relative flex flex-col w-full max-w-(--measure) mx-auto px-(--edge) min-h-dvh overflow-x-clip type-body text-label">
          <SiteHeader />
          <Routes>
            <Route path="/jobs" element={<Jobs />} />
            <Route path="/" element={<Landing />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </div>
        <LogInDialog />
      </PaneProvider>
    </BrowserRouter>
  );
}

function NotFound() {
  return (
    <main className="flex flex-1 flex-col items-start justify-center gap-4 py-24">
      <h1 className="m-0 type-display-section">Page not found</h1>
      <p className="m-0 type-body text-label-secondary">The link is broken, or the page has moved.</p>
      <Link className={cx(buttonClasses({ variant: 'default' }), 'no-underline hover:no-underline')} to="/">
        Back to the front page
      </Link>
    </main>
  );
}
