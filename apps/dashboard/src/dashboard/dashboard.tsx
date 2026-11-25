import { Sidebar } from 'pane-ui/organisms/sidebar';
import { Toolbar } from 'pane-ui/organisms/toolbar';
import { SplitView } from 'pane-ui/templates/split-view';
import { Logo } from '../shared/logo.js';
import type { DashboardCopy } from './copy.js';

export interface DashboardProps {
  /** The logo as SVG source. */
  logo: string;
  copy: DashboardCopy;
}

export function Dashboard({ logo, copy }: DashboardProps) {
  return (
    <SplitView
      className="dashboard"
      sidebar={
        <Sidebar
          aria-label={copy.sidebar}
          header={<Logo artwork={logo} title={copy.product} className="dashboard__logo" />}
          sections={[{ items: [{ id: 'jobs', label: copy.jobs, icon: 'briefcase' }] }]}
          selectedId="jobs"
        />
      }
      detail={
        <>
          <Toolbar title={copy.jobs} />
          <main className="dashboard__empty">
            <h1 className="title-2">{copy.emptyTitle}</h1>
            <p className="body">{copy.emptyHelp}</p>
          </main>
        </>
      }
    />
  );
}
