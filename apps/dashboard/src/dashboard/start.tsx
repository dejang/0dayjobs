import { PaneProvider } from 'pane-ui/provider';
import { createRoot } from 'react-dom/client';
import logo from '../shared/assets/logo-short.svg?raw';
import { DashboardCopyBuilder } from './copy.js';
import { Dashboard } from './dashboard.js';

export interface StartOptions {
  root: Element;
}

/** Puts the dashboard on the page. Returns a function that takes it off again. */
export function start(options: StartOptions): () => void {
  const root = createRoot(options.root);
  root.render(
    <PaneProvider>
      <Dashboard logo={logo} copy={new DashboardCopyBuilder().build()} />
    </PaneProvider>,
  );
  return () => root.unmount();
}
