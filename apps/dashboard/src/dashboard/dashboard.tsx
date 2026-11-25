import { useState } from 'react';
import { Avatar } from 'pane-ui/atoms/avatar';
import { Badge, type BadgeProps } from 'pane-ui/atoms/badge';
import { Button } from 'pane-ui/atoms/button';
import { Tooltip } from 'pane-ui/atoms/tooltip';
import { ListItem } from 'pane-ui/molecules/list-item';
import { SearchField } from 'pane-ui/molecules/search-field';
import { Tabs } from 'pane-ui/molecules/tabs';
import { ContextMenu, MenuButton, type MenuEntry } from 'pane-ui/organisms/menu';
import { Sidebar, type SidebarSection } from 'pane-ui/organisms/sidebar';
import { toast } from 'pane-ui/organisms/toast';
import { Toolbar } from 'pane-ui/organisms/toolbar';
import { PaneProvider } from 'pane-ui/provider';
import { SplitView } from 'pane-ui/templates/split-view';
import logo from '@/shared/assets/logo-short.svg?raw';
import { Logo } from '@/shared/logo.js';

interface MockJob {
  id: string;
  title: string;
  company: string;
  location: string;
  type: string;
  department: string;
  posted: string;
  salary: string;
  tone: NonNullable<BadgeProps['tone']>;
  badge: string;
  summary: string;
  stack: readonly string[];
}

const FIRST_JOB: MockJob = {
  id: 'rust-platform',
  title: 'Senior Rust Engineer',
  company: 'Northwind Labs',
  location: 'Berlin · Hybrid',
  type: 'Hybrid',
  department: 'Platform',
  posted: '2h',
  salary: '€85k – €110k',
  tone: 'accent',
  badge: 'New',
  summary:
    'Own the ingestion pipeline that pulls postings from Greenhouse, Lever and Ashby into one normalised feed. You will write the async Rust, keep it boring, and keep the p99 honest.',
  stack: ['Rust', 'Tokio', 'Postgres', 'ClickHouse'],
};

const JOBS: readonly MockJob[] = [
  FIRST_JOB,
  {
    id: 'design-systems',
    title: 'Design Engineer',
    company: 'Linear',
    location: 'Remote · EU',
    type: 'Remote',
    department: 'Design',
    posted: '6h',
    salary: '€70k – €95k',
    tone: 'success',
    badge: 'Saved',
    summary: 'Design and ship the components, then write the code that makes them real. Tokens, motion, density.',
    stack: ['TypeScript', 'CSS', 'Figma'],
  },
  {
    id: 'inference',
    title: 'Inference Engineer',
    company: 'Mistral',
    location: 'Paris · On-site',
    type: 'On-site',
    department: 'Serving',
    posted: '1d',
    salary: '€90k – €130k',
    tone: 'neutral',
    badge: '',
    summary: 'Squeeze more tokens per second out of the serving stack without breaking the latency budget.',
    stack: ['CUDA', 'Rust', 'Python'],
  },
  {
    id: 'product',
    title: 'Product Engineer',
    company: 'Vercel',
    location: 'Remote · Global',
    type: 'Remote',
    department: 'Web Platform',
    posted: '2d',
    salary: '$120k – $160k',
    tone: 'warning',
    badge: 'Closing',
    summary: 'The dashboard, the CLI and the edge between them. Small surface, high traffic, weekly releases.',
    stack: ['TypeScript', 'React', 'Edge'],
  },
];

const SIDEBAR_SECTIONS: SidebarSection[] = [
  {
    items: [
      { id: 'new', label: 'New today', icon: 'inbox', count: 24 },
      { id: 'saved', label: 'Saved', icon: 'bookmark', count: 8 },
      { id: 'applied', label: 'Applied', icon: 'briefcase', count: 5 },
      { id: 'archived', label: 'Archived', icon: 'trash' },
    ],
  },
  {
    title: 'Companies',
    items: [
      { id: 'northwind', label: 'Northwind Labs', icon: 'building', count: 3 },
      { id: 'linear', label: 'Linear', icon: 'building', count: 1 },
    ],
  },
  {
    title: 'Filters',
    items: [
      { id: 'remote', label: 'Remote only', icon: 'globe' },
      { id: 'rust', label: 'Rust', icon: 'star' },
    ],
  },
];

const ROW_MENU: MenuEntry[] = [
  { label: 'Open posting', icon: 'external', onSelect: () => toast({ title: 'Opening posting…' }) },
  { label: 'Save', icon: 'bookmark', shortcut: ['⌘', 'S'], onSelect: () => toast({ title: 'Saved', tone: 'success' }) },
  { type: 'separator' },
  { label: 'Hide company', icon: 'building', onSelect: () => toast({ title: 'Company hidden' }) },
  { label: 'Archive', icon: 'trash', destructive: true, onSelect: () => toast({ title: 'Archived', tone: 'warning' }) },
];

const DETAIL_MENU: MenuEntry[] = [
  { label: 'Copy link', icon: 'external', onSelect: () => toast({ title: 'Link copied' }) },
  { label: 'Hide company', icon: 'building' },
  { type: 'separator' },
  { label: 'Archive', icon: 'trash', destructive: true },
];

export function Dashboard() {
  const [selected, setSelected] = useState(FIRST_JOB.id);
  const job = JOBS.find((item) => item.id === selected) ?? FIRST_JOB;

  return (
    <PaneProvider>
      <SplitView
        className="dashboard"
        sidebar={
          <Sidebar
            aria-label="Saved searches"
            header={
              <div className="dashboard__sidebar-header">
                <Logo artwork={logo} title="0dayjobs" className="dashboard__logo" />
                <SearchField placeholder="Search jobs" shortcut={['⌘', 'K']} aria-label="Search jobs" />
              </div>
            }
            sections={SIDEBAR_SECTIONS}
            defaultSelectedId="new"
            onSelect={(id) => toast({ title: 'Search: ' + id, message: 'The sidebar selection changed.' })}
            footer={
              <Button variant="plain" icon="plus" onClick={() => toast({ title: 'New search' })}>
                New search
              </Button>
            }
          />
        }
        list={
          <>
            <Toolbar
              title="New today"
              subtitle="24 jobs"
              trailing={
                <>
                  <Button variant="plain" icon="sliders" iconOnly onClick={() => toast({ title: 'Filters' })}>
                    Filters
                  </Button>
                  <MenuButton variant="plain" iconOnly icon="ellipsis" aria-label="More actions" align="end" items={ROW_MENU} />
                </>
              }
            />
            {JOBS.map((item) => (
              <ContextMenu key={item.id} items={ROW_MENU}>
                <ListItem
                  title={item.title}
                  subtitle={`${item.company} · ${item.location}`}
                  meta={item.posted}
                  selected={item.id === selected}
                  leading={<Avatar name={item.company} size="md" />}
                  trailing={item.badge ? <Badge tone={item.tone}>{item.badge}</Badge> : undefined}
                  onClick={() => setSelected(item.id)}
                />
              </ContextMenu>
            ))}
          </>
        }
        detail={
          <>
            <Toolbar
              title={job.company}
              leading={
                <Button variant="plain" icon="sidebar" iconOnly onClick={() => {}}>
                  Toggle sidebar
                </Button>
              }
              trailing={
                <>
                  <Tooltip content="Save this job" side="left">
                    <Button variant="plain" iconOnly icon="bookmark" tooltip={false} onClick={() => toast({ title: 'Saved', tone: 'success' })}>
                      Save this job
                    </Button>
                  </Tooltip>
                  <Button
                    variant="primary"
                    icon="briefcase"
                    onClick={() =>
                      toast({
                        title: 'Application sent',
                        message: `${job.title} · ${job.company}`,
                        tone: 'success',
                        action: { label: 'Undo', onClick: () => toast({ title: 'Application withdrawn', tone: 'warning' }) },
                      })
                    }
                  >
                    Apply
                  </Button>
                  <MenuButton variant="plain" iconOnly icon="ellipsis" aria-label="More" align="end" items={DETAIL_MENU} />
                </>
              }
            />
            <main className="dashboard__detail">
              <div className="dashboard__row">
                <Avatar name={job.company} size="lg" />
                <div className="dashboard__heading">
                  <h1 className="title-3 dashboard__title">{job.title}</h1>
                  <div className="dashboard__subtitle">
                    {job.company} · {job.location}
                  </div>
                </div>
              </div>
              <div className="dashboard__row">
                <Badge tone={job.tone === 'accent' ? 'accent' : 'neutral'} icon="clock">
                  Posted {job.posted} ago
                </Badge>
                <Badge icon="building">{job.department}</Badge>
                <Badge icon="map-pin">{job.type}</Badge>
                <Badge icon="briefcase">{job.salary}</Badge>
              </div>
              <Tabs
                aria-label="Job detail"
                defaultValue="description"
                tabs={[
                  {
                    value: 'description',
                    label: 'Description',
                    content: (
                      <div className="dashboard__panel">
                        <p className="dashboard__copy">{job.summary}</p>
                        <div className="dashboard__row">
                          {job.stack.map((tech) => (
                            <Badge key={tech}>{tech}</Badge>
                          ))}
                        </div>
                      </div>
                    ),
                  },
                  {
                    value: 'notes',
                    label: 'Notes',
                    count: 2,
                    content: (
                      <div className="dashboard__notes">
                        <p className="dashboard__note">Pipeline is Greenhouse → normaliser → Postgres. Ask about the p99.</p>
                        <p className="dashboard__copy">Referral: Ana (platform).</p>
                      </div>
                    ),
                  },
                  {
                    value: 'activity',
                    label: 'Activity',
                    content: (
                      <div className="dashboard__panel">
                        <p className="dashboard__copy">Nothing yet.</p>
                      </div>
                    ),
                  },
                ]}
              />
            </main>
          </>
        }
      />
    </PaneProvider>
  );
}
