import { BrowserRouter, Route, Routes } from 'react-router';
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
            <Route path="*" element={<Landing />} />
          </Routes>
        </div>
        <LogInDialog />
      </PaneProvider>
    </BrowserRouter>
  );
}
