/* The playground gallery: every exported component, in one page.
 *
 * It imports the kit exactly the way an app does — one deep import per component, `pane-ui/atoms/button`
 * — and vite.config.ts aliases those subpaths to src/ so editing a component hot-reloads this page.
 * Keep it to Pane components and Pane tokens.
 */

import * as React from 'react';
import { createRoot } from 'react-dom/client';

import '../src/styles/tokens.css';
import '../src/styles/components.css';
import './playground.css';

import { PaneProvider } from 'pane-ui/provider';
import { applyPlatform } from 'pane-ui/platform';

import { Avatar } from 'pane-ui/atoms/avatar';
import { Badge } from 'pane-ui/atoms/badge';
import { Button } from 'pane-ui/atoms/button';
import { Checkbox } from 'pane-ui/atoms/checkbox';
import { Icon, iconNames } from 'pane-ui/atoms/icon';
import { Kbd } from 'pane-ui/atoms/kbd';
import { Spinner } from 'pane-ui/atoms/spinner';
import { Switch } from 'pane-ui/atoms/switch';
import { TextField } from 'pane-ui/atoms/text-field';
import { Tooltip } from 'pane-ui/atoms/tooltip';

import { FormField } from 'pane-ui/molecules/form-field';
import { ListItem } from 'pane-ui/molecules/list-item';
import { SearchField } from 'pane-ui/molecules/search-field';
import { SegmentedControl } from 'pane-ui/molecules/segmented-control';
import { Tabs } from 'pane-ui/molecules/tabs';

import { Dialog, DialogClose } from 'pane-ui/organisms/dialog';
import { ContextMenu, Menu, MenuButton } from 'pane-ui/organisms/menu';
import { Popover } from 'pane-ui/organisms/popover';
import { Sidebar } from 'pane-ui/organisms/sidebar';
import { Table } from 'pane-ui/organisms/table';
import { toast } from 'pane-ui/organisms/toast';
import { Toolbar } from 'pane-ui/organisms/toolbar';

import { SplitView } from 'pane-ui/templates/split-view';

const { useState } = React;

/* ---------- page furniture ---------- */

function Card({ name, note, wide, flush, children }) {
  return (
    <section className={'pg-card' + (wide ? ' pg-card--wide' : '')}>
      <header className="pg-card__head">
        <span className="pg-card__name">{name}</span>
        {note && <span className="pg-section__note">{note}</span>}
        <a className="pg-link" href={'/docs/components/' + name + '.md'} target="_blank" rel="noreferrer">
          docs
        </a>
      </header>
      <div className={'pg-card__body' + (flush ? ' pg-card__body--flush' : '')}>{children}</div>
    </section>
  );
}

function Section({ title, note, children }) {
  return (
    <section className="pg-section">
      <div className="pg-section__head">
        <span className="pg-section__title">{title}</span>
        {note && <span className="pg-section__note">{note}</span>}
      </div>
      <div className="pg-grid">{children}</div>
    </section>
  );
}

const Row = ({ children }) => <div className="pg-row">{children}</div>;

/* ---------- the reference screen: docs/components/JobBoard.md ---------- */

const JOBS = [
  {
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
  },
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

const rowMenu = [
  { label: 'Open posting', icon: 'external', onSelect: () => toast({ title: 'Opening posting…' }) },
  { label: 'Save', icon: 'bookmark', shortcut: ['⌘', 'S'], onSelect: () => toast({ title: 'Saved', tone: 'success' }) },
  { type: 'separator' },
  { label: 'Hide company', icon: 'building', onSelect: () => toast({ title: 'Company hidden' }) },
  { label: 'Archive', icon: 'trash', destructive: true, onSelect: () => toast({ title: 'Archived', tone: 'warning' }) },
];

function JobBoard() {
  const [selected, setSelected] = useState(JOBS[0].id);
  const job = JOBS.find((j) => j.id === selected) || JOBS[0];

  return (
    <SplitView
      sidebar={
        <Sidebar
          aria-label="Saved searches"
          header={<SearchField placeholder="Search jobs" shortcut={['⌘', 'K']} aria-label="Search jobs" />}
          sections={[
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
          ]}
          defaultSelectedId="new"
          onSelect={(id) => toast({ title: 'Search: ' + id, message: 'The sidebar selection changed.' })}
          footer={
            <Button variant="plain" icon="plus" className="pn-btn--plain" onClick={() => toast({ title: 'New search' })}>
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
                <Button variant="plain" icon="sliders" iconOnly onClick={() => toast({ title: 'Filters' })} />
                <MenuButton variant="plain" iconOnly icon="ellipsis" aria-label="More actions" align="end" items={rowMenu} />
              </>
            }
          />
          {JOBS.map((j) => (
            <ContextMenu key={j.id} items={rowMenu}>
              <ListItem
                title={j.title}
                subtitle={j.company + ' · ' + j.location}
                meta={j.posted}
                selected={j.id === selected}
                leading={<Avatar name={j.company} size="md" />}
                trailing={j.badge ? <Badge tone={j.tone}>{j.badge}</Badge> : undefined}
                onClick={() => setSelected(j.id)}
              />
            </ContextMenu>
          ))}
        </>
      }
      detail={
        <>
          <Toolbar
            title={job.company}
            leading={<Button variant="plain" icon="sidebar" iconOnly tooltip="Toggle sidebar" onClick={() => {}} />}
            trailing={
              <>
                <Tooltip content="Save this job" side="left">
                  <Button variant="plain" iconOnly icon="bookmark" onClick={() => toast({ title: 'Saved', tone: 'success' })} />
                </Tooltip>
                <Button
                  variant="primary"
                  icon="briefcase"
                  onClick={() =>
                    toast({
                      title: 'Application sent',
                      message: job.title + ' · ' + job.company,
                      tone: 'success',
                      action: { label: 'Undo', onClick: () => toast({ title: 'Application withdrawn', tone: 'warning' }) },
                    })
                  }
                >
                  Apply
                </Button>
                <MenuButton
                  variant="plain"
                  iconOnly
                  icon="ellipsis"
                  aria-label="More"
                  align="end"
                  items={[
                    { label: 'Copy link', icon: 'external', onSelect: () => toast({ title: 'Link copied' }) },
                    { label: 'Hide company', icon: 'building' },
                    { type: 'separator' },
                    { label: 'Archive', icon: 'trash', destructive: true },
                  ]}
                />
              </>
            }
          />
          <div style={{ padding: 'var(--space-5)', display: 'grid', gap: 'var(--space-4)' }}>
            <Row>
              <Avatar name={job.company} size="lg" />
              <div style={{ display: 'grid', gap: 2, minWidth: 0 }}>
                <div style={{ fontSize: 17, fontWeight: 600 }}>{job.title}</div>
                <div style={{ color: 'var(--label-secondary)' }}>
                  {job.company} · {job.location}
                </div>
              </div>
            </Row>
            <Row>
              <Badge tone={job.tone === 'accent' ? 'accent' : 'neutral'} icon="clock">
                Posted {job.posted} ago
              </Badge>
              <Badge icon="building">{job.department}</Badge>
              <Badge icon="map-pin">{job.type}</Badge>
              <Badge icon="briefcase">{job.salary}</Badge>
            </Row>
            <Tabs
              aria-label="Job detail"
              defaultValue="description"
              tabs={[
                {
                  value: 'description',
                  label: 'Description',
                  content: (
                    <div style={{ display: 'grid', gap: 'var(--space-3)', paddingTop: 'var(--space-3)' }}>
                      <p style={{ margin: 0, color: 'var(--label-secondary)' }}>{job.summary}</p>
                      <Row>
                        {job.stack.map((s) => (
                          <Badge key={s}>{s}</Badge>
                        ))}
                      </Row>
                    </div>
                  ),
                },
                {
                  value: 'notes',
                  label: 'Notes',
                  count: 2,
                  content: (
                    <div style={{ display: 'grid', gap: 'var(--space-2)', paddingTop: 'var(--space-3)' }}>
                      <p style={{ margin: 0 }}>Pipeline is Greenhouse → normaliser → Postgres. Ask about the p99.</p>
                      <p style={{ margin: 0, color: 'var(--label-secondary)' }}>Referral: Ana (platform).</p>
                    </div>
                  ),
                },
                { value: 'activity', label: 'Activity', content: <p style={{ paddingTop: 'var(--space-3)', color: 'var(--label-secondary)' }}>Nothing yet.</p> },
              ]}
            />
          </div>
        </>
      }
    />
  );
}

/* ---------- atoms ---------- */

function Atoms() {
  const [checked, setChecked] = useState(true);
  const [on, setOn] = useState(true);

  return (
    <Section title="Atoms" note="The primitives. Everything above this is made of these.">
      <Card name="Button" note="4 variants · 3 sizes">
        <Row>
          <Button variant="primary">Apply</Button>
          <Button>Save</Button>
          <Button variant="plain">Plain</Button>
          <Button variant="destructive">Archive</Button>
        </Row>
        <Row>
          <Button size="sm" icon="plus">
            Small
          </Button>
          <Button size="md" icon="bookmark" trailingIcon="chevron-down">
            Medium
          </Button>
          <Button size="lg" trailingIcon="external">
            Large
          </Button>
        </Row>
        <Row>
          <Button iconOnly icon="bell" onClick={() => toast({ title: 'Alerts' })} />
          <Button iconOnly icon="trash" variant="plain" tooltip={false} />
          <Button disabled>Disabled</Button>
          <Spinner />
          <Spinner size="sm" />
          <Spinner size="lg" />
        </Row>
        <Row>
          <Checkbox label="Remote only" checked={checked} onCheckedChange={setChecked} />
          <Checkbox label="Indeterminate" indeterminate />
          <Switch label="Live search" checked={on} onCheckedChange={setOn} />
          <Switch label="Compact rows" labelPosition="start" size="sm" defaultChecked />
        </Row>
      </Card>

      <Card name="Badge · Kbd" note="status pills and keycaps">
        <Row>
          <Badge>Neutral</Badge>
          <Badge tone="accent">Accent</Badge>
          <Badge tone="success" icon="check">
            Sent
          </Badge>
          <Badge tone="warning" icon="warning">
            Closing
          </Badge>
          <Badge tone="danger" icon="close">
            Rejected
          </Badge>
        </Row>
        <Row>
          <Kbd keys={['⌘', 'K']} />
          <Kbd keys={['⇧', '⌘', 'F']} />
          <Kbd>Esc</Kbd>
          <Tooltip content="A tooltip on hover or focus" delay={0}>
            <Button variant="plain">Hover me</Button>
          </Tooltip>
        </Row>
        <Row>
          <Avatar name="Northwind Labs" size="sm" />
          <Avatar name="Ana Duarte" />
          <Avatar name="Vercel" size="lg" />
        </Row>
      </Card>

      <Card name="Icon" note={iconNames.length + ' glyphs, drawn in currentColor'} wide>
        <div className="pg-icons">
          {iconNames.map((n) => (
            <span className="pg-icon" key={n}>
              <Icon name={n} size="lg" title={n} />
              <span className="pg-icon__name">{n}</span>
            </span>
          ))}
        </div>
      </Card>
    </Section>
  );
}

/* ---------- molecules ---------- */

function Molecules() {
  const [view, setView] = useState('list');
  const [query, setQuery] = useState('');

  return (
    <Section title="Molecules" note="Atoms composed once, so every app composes them the same way.">
      <Card name="TextField · SearchField">
        <TextField placeholder="you@example.com" icon="person" />
        <TextField defaultValue="rust-lead@northwind.example" icon="briefcase" onValueChange={() => {}} />
        <SearchField
          placeholder="Search jobs"
          value={query}
          onValueChange={setQuery}
          shortcut={query ? undefined : ['⌘', 'K']}
          aria-label="Search jobs"
        />
        <FormField
          label="Company website"
          help="The ATS is discovered from this domain."
          defaultValue="northwind.example"
        />
        <FormField label="Minimum salary" error="Use digits only, e.g. 85000." defaultValue="€ 85.000" />
      </Card>

      <Card name="FormField with a control" note="children replaces the TextField">
        <FormField label="Where" help="Applied to every new search.">
          <SegmentedControl
            fill
            defaultValue="all"
            options={[
              { value: 'all', label: 'All' },
              { value: 'remote', label: 'Remote' },
              { value: 'onsite', label: 'On-site' },
            ]}
          />
        </FormField>
        <FormField label="Team size" layout="inline" defaultValue="Platform · 12" />
        <Row>
          <Button variant="plain" icon="info" trailingIcon="chevron-down">
            More options
          </Button>
        </Row>
      </Card>

      <Card name="Tabs · SegmentedControl">
        <Tabs
          aria-label="Example tabs"
          defaultValue="open"
          tabs={[
            { value: 'open', label: 'Open', count: 24, content: <p style={{ paddingTop: 'var(--space-3)', margin: 0 }}>24 open roles.</p> },
            { value: 'pipeline', label: 'Pipeline', count: 3, content: <p style={{ paddingTop: 'var(--space-3)', margin: 0 }}>3 in flight.</p> },
            { value: 'closed', label: 'Closed', content: <p style={{ paddingTop: 'var(--space-3)', margin: 0 }}>Nothing closed.</p> },
            { value: 'archived', label: 'Archived', disabled: true },
          ]}
        />
        <SegmentedControl
          value={view}
          onChange={setView}
          options={[
            { value: 'list', label: 'List', icon: 'inbox' },
            { value: 'table', label: 'Table', icon: 'sliders' },
            { value: 'map', icon: 'map-pin', 'aria-label': 'Map' },
          ]}
        />
        <SegmentedControl
          size="sm"
          fill
          defaultValue="all"
          options={[
            { value: 'all', label: 'All' },
            { value: 'new', label: 'New' },
            { value: 'saved', label: 'Saved' },
          ]}
        />
      </Card>

      <Card name="ListItem" note="rows, selected and not">
        <ListItem
          title="Senior Rust Engineer"
          subtitle="Northwind Labs · Berlin"
          meta="2h"
          leading={<Avatar name="Northwind Labs" />}
          trailing={<Badge tone="accent">New</Badge>}
          selected
          onClick={() => {}}
        />
        <ListItem
          title="Design Engineer"
          subtitle="Linear · Remote"
          meta="6h"
          leading={<Icon name="person" />}
          onClick={() => {}}
        />
        <ListItem title="Archived row" subtitle="Vercel · Remote" meta="2d" inactive onClick={() => {}} />
        <ListItem title="A row that opens a link" href="https://example.com" trailing={<Badge href="x">Link</Badge>} />
      </Card>
    </Section>
  );
}

/* ---------- organisms ---------- */

const TABLE_ROWS = JOBS.map((j) => ({ ...j, saved: j.tone === 'success' }));
const COLUMNS = [
  { key: 'title', header: 'Role', width: '34%', render: (r) => <strong style={{ fontWeight: 600 }}>{r.title}</strong> },
  {
    key: 'company',
    header: 'Company',
    render: (r) => (
      <span style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
        <Avatar name={r.company} size="sm" />
        {r.company}
      </span>
    ),
  },
  { key: 'location', header: 'Location', secondary: true },
  { key: 'department', header: 'Team', secondary: true, sortable: true },
  { key: 'salary', header: 'Salary', align: 'end', sortable: true },
  { key: 'posted', header: 'Posted', align: 'end', sortable: true, sortValue: (r) => r.posted },
];

function Organisms() {
  const [density, setDensity] = useState('regular');

  return (
    <Section title="Organisms" note="Panels that own their own behaviour: menus, popovers, dialogs, toasts.">
      <Card name="Menu · MenuButton">
        <Row>
          <MenuButton
            icon="sliders"
            trailingIcon="chevron-down"
            items={[
              { type: 'heading', label: 'Sort by' },
              { label: 'Posted date', icon: 'clock', checked: true },
              { label: 'Salary', icon: 'briefcase', checked: false },
              { type: 'separator' },
              { label: 'Refresh', icon: 'inbox', shortcut: ['⌘', 'R'], onSelect: () => toast({ title: 'Refreshed', tone: 'success' }) },
              { label: 'Clear filters', icon: 'close', destructive: true, onSelect: () => toast({ title: 'Filters cleared' }) },
            ]}
          >
            Filters
          </MenuButton>
          <Menu
            trigger={<Button variant="plain">Align end</Button>}
            align="end"
            items={[{ label: 'Open', icon: 'external' }, { label: 'Copy', icon: 'search' }]}
          />
          <ContextMenu
            items={[{ label: 'Open', icon: 'external' }, { type: 'separator' }, { label: 'Archive', icon: 'trash', destructive: true }]}
          >
            <ListItem title="Right-click me" subtitle="A context menu on a row" leading={<Icon name="ellipsis" />} />
          </ContextMenu>
        </Row>
      </Card>

      <Card name="Popover · Dialog">
        <Row>
          <Popover
            title="Filter by seniority"
            width={260}
            trigger={
              <Button icon="person" trailingIcon="chevron-down">
                Seniority
              </Button>
            }
          >
            <div style={{ display: 'grid', gap: 'var(--space-2)' }}>
              <Checkbox label="Mid" defaultChecked />
              <Checkbox label="Senior" defaultChecked />
              <Checkbox label="Staff" />
              <p className="pg-note" style={{ margin: 0 }}>
                Applied to every search.
              </p>
            </div>
          </Popover>
          <Dialog
            title="Remove this search?"
            icon={<Icon name="warning" size="lg" />}
            trigger={<Button variant="destructive" icon="trash">Remove…</Button>}
            actions={
              <>
                <DialogClose>Cancel</DialogClose>
                <Button
                  variant="primary"
                  onClick={() => {
                    toast({ title: 'Search removed', tone: 'warning' });
                  }}
                >
                  Remove
                </Button>
              </>
            }
          >
            Jobs you saved through it stay in Saved. This cannot be undone.
          </Dialog>
        </Row>
        <Row>
          <Button icon="check" onClick={() => toast({ title: 'Application sent', message: 'Senior Rust Engineer', tone: 'success' })}>
            Success toast
          </Button>
          <Button icon="warning" onClick={() => toast({ title: 'Posting closed', message: 'Northwind Labs closed this role.', tone: 'warning' })}>
            Warning
          </Button>
          <Button icon="close" onClick={() => toast({ title: 'Could not reach Greenhouse', message: 'Retrying in 30s.', tone: 'danger' })}>
            Danger
          </Button>
          <Button
            icon="clock"
            onClick={() =>
              toast({
                title: 'Importing 412 postings…',
                duration: 0,
                id: 'import',
                action: { label: 'Cancel', onClick: () => toast.dismiss('import') },
              })
            }
          >
            Sticky toast
          </Button>
        </Row>
      </Card>

      <Card name="Toolbar" note="one pane header, three control groups" wide flush>
        <div style={{ background: 'var(--surface-content)' }}>
          <Toolbar
            title="New today"
            subtitle="24 jobs"
            leading={<Button variant="plain" icon="sidebar" iconOnly tooltip="Toggle sidebar" onClick={() => {}} />}
            trailing={
              <>
                <Button variant="plain" icon="bell" iconOnly onClick={() => toast({ title: 'Alerts' })} />
                <Button variant="primary" icon="briefcase">Apply</Button>
              </>
            }
          >
            <SegmentedControl
              size="sm"
              value={density}
              onChange={setDensity}
              options={[
                { value: 'regular', label: 'Regular' },
                { value: 'compact', label: 'Compact' },
              ]}
            />
          </Toolbar>
        </div>
      </Card>

      <Card name="Table" note="sortable, selectable, striped" wide flush>
        <Table
          aria-label="Jobs"
          columns={COLUMNS}
          rows={TABLE_ROWS}
          density={density}
          defaultSelectedKey={JOBS[0].id}
          defaultSort={{ key: 'posted', direction: 'asc' }}
          onSelect={(key, row) => toast({ title: row.title, message: 'Selected in the table.', leading: <Avatar name={row.company} size="sm" /> })}
          onActivate={(key, row) => toast({ title: 'Opened ' + row.title, tone: 'success' })}
        />
      </Card>
    </Section>
  );
}

/* ---------- app ---------- */

function Playground() {
  const [theme, setTheme] = useState('system');

  return (
    <PaneProvider theme={theme}>
      <div className="pg-page">
        <header className="pg-topbar">
          <div className="pg-topbar__text">
            <span className="pg-title">Pane</span>
            <span className="pg-sub">playground · deep imports, aliased to src/ for hot reload</span>
          </div>
          <div className="pg-topbar__group">
            <SegmentedControl
              size="sm"
              aria-label="Theme"
              value={theme}
              onChange={setTheme}
              options={[
                { value: 'system', label: 'System' },
                { value: 'light', label: 'Light' },
                { value: 'dark', label: 'Dark' },
                { value: 'hc-light', label: 'HC' },
                { value: 'hc-dark', label: 'HC dark' },
              ]}
            />
            <Button
              variant="plain"
              icon="info"
              iconOnly
              tooltip="Every component on this page is imported by subpath and aliased to src/. Edit src/ and the page hot-reloads."
              onClick={() =>
                toast({
                  title: 'Deep imports',
                  message: 'Every component here is imported by subpath, e.g. pane-ui/atoms/button.',
                })
              }
            />
          </div>
        </header>

        <main className="pg-main">
          <Section title="Page" note="docs/components/JobBoard.md — every layer composed into a screen">
            <Card name="Job board" note="SplitView · Sidebar · Toolbar · ListItem · Tabs" wide flush>
              <div className="pg-window">
                <JobBoard />
              </div>
            </Card>
          </Section>

          <Atoms />
          <Molecules />
          <Organisms />

          <footer className="pg-footer">
            <a className="pg-link" href="/GUIDELINES.md" target="_blank" rel="noreferrer">
              GUIDELINES.md
            </a>{' '}
            ·{' '}
            <a className="pg-link" href="/README.md" target="_blank" rel="noreferrer">
              README.md
            </a>{' '}
            · edit src/ to hot-reload
          </footer>
        </main>
      </div>
    </PaneProvider>
  );
}

applyPlatform();
createRoot(document.getElementById('root')).render(<Playground />);
