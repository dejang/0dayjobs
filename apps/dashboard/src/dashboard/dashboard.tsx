import { Sidebar } from 'pane-ui/organisms/sidebar';
import { Toolbar } from 'pane-ui/organisms/toolbar';
import { SplitView } from 'pane-ui/templates/split-view';
import type { DashboardCopy } from './copy.js';

export interface DashboardProps {
  copy: DashboardCopy;
}

export function Dashboard({ copy }: DashboardProps) {
  return (
    <SplitView
      className="dashboard"
      sidebar={<Sidebar aria-label={copy.sidebar} sections={[{ items: [{ id: 'jobs', label: copy.jobs, icon: 'briefcase' }] }]} selectedId="jobs" />}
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
