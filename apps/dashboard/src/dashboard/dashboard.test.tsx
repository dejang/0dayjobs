import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { PaneProvider } from 'pane-ui/provider';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { Dashboard, type DashboardProps } from './dashboard.js';
import type { Job, JobCatalogStats, JobQuery, JobsPage } from './jobs.js';
import type { SavedSearch } from './saved-searches.js';

function makeJob(overrides: Partial<Job> & { id: string; title: string }): Job {
  return {
    provider: 'ashby',
    companySlug: 'northwind',
    companyName: 'Northwind Labs',
    location: 'Berlin',
    isRemote: true,
    workplaceType: 'Hybrid',
    department: 'Platform',
    publishedAt: '2026-11-26T14:00:00.000Z',
    updatedAt: null,
    url: `https://jobs.ashbyhq.com/northwind/${overrides.id}`,
    applyUrl: `https://jobs.ashbyhq.com/northwind/${overrides.id}/apply`,
    description: '## About the Role\n\nBuild **fast** systems.\n\n- Write Rust\n- [Careers](https://northwind.example/careers)\n- [Unsafe](javascript:alert(1))',
    createdAt: '2026-11-26T14:01:00.000Z',
    ...overrides,
  };
}

const emptyStats: JobCatalogStats = {
  totalJobs: 0,
  remoteJobs: 0,
  updatedAt: null,
  companies: [],
};

function renderDashboard(props: DashboardProps) {
  return render(
    <PaneProvider>
      <Dashboard
        loadStats={async () => emptyStats}
        loadSavedSearches={async () => []}
        {...props}
      />
    </PaneProvider>,
  );
}

interface MockObserverInstance {
  callback: IntersectionObserverCallback;
  targets: Element[];
  disconnected: boolean;
}

const observerInstances: MockObserverInstance[] = [];

class MockIntersectionObserver implements IntersectionObserver {
  readonly root: Element | Document | null = null;
  readonly rootMargin = '0px';
  readonly scrollMargin = '0px';
  readonly thresholds: readonly number[] = [0];
  private readonly record: MockObserverInstance;

  constructor(callback: IntersectionObserverCallback) {
    this.record = { callback, targets: [], disconnected: false };
    observerInstances.push(this.record);
  }

  observe(target: Element) {
    this.record.targets.push(target);
  }

  unobserve(target: Element) {
    this.record.targets = this.record.targets.filter((item) => item !== target);
  }

  disconnect() {
    this.record.disconnected = true;
    this.record.targets = [];
  }

  takeRecords(): IntersectionObserverEntry[] {
    return [];
  }
}

function triggerAllObservers(isIntersecting: boolean) {
  const snapshot = observerInstances.slice();
  for (const instance of snapshot) {
    if (instance.disconnected || instance.targets.length === 0) continue;
    const entries = instance.targets.map((target) => ({
      target,
      isIntersecting,
      intersectionRatio: isIntersecting ? 1 : 0,
    })) as IntersectionObserverEntry[];
    instance.callback(entries, {} as IntersectionObserver);
  }
}

describe('Dashboard', () => {
  const originalObserver = globalThis.IntersectionObserver;

  beforeEach(() => {
    observerInstances.length = 0;
    globalThis.IntersectionObserver = MockIntersectionObserver;
    window.history.replaceState({}, '', '/dashboard');
    window.matchMedia = (media) => Object.assign(new EventTarget(), { matches: false, media, onchange: null, addListener() {}, removeListener() {} });
  });

  afterEach(() => {
    globalThis.IntersectionObserver = originalObserver;
  });

  test('loads latest jobs and DB catalog stats, renders Markdown safely, and filters by company', async () => {
    const opened: string[] = [];
    const queries: JobQuery[] = [];
    const job1 = makeJob({ id: 'job-1', title: 'Senior Rust Engineer' });
    const job2 = makeJob({
      id: 'job-2',
      title: 'Design Engineer',
      companySlug: 'linear',
      companyName: 'Linear',
      workplaceType: 'Remote',
      description: '### Craft\n\nShip **clean** interfaces.',
    });

    await act(async () => {
      renderDashboard({
        loadStats: async () => ({
          totalJobs: 142,
          remoteJobs: 58,
          updatedAt: '2026-11-26T14:00:00.000Z',
          companies: [
            { provider: 'ashby', slug: 'northwind', name: 'Northwind Labs', jobCount: 19 },
            { provider: 'ashby', slug: 'linear', name: 'Linear', jobCount: 7 },
          ],
        }),
        loadJobs: async (query) => {
          queries.push(query);
          if (query.company === 'linear') {
            return { items: [job2], nextCursor: null };
          }
          return { items: [job1, job2], nextCursor: null };
        },
        openUrl: (url) => void opened.push(url),
      });
    });

    expect(await screen.findByRole('heading', { level: 1, name: 'Senior Rust Engineer' })).toBeTruthy();
    const nav = screen.getByRole('navigation', { name: 'Views' });
    const latestNav = within(nav).getByRole('button', { name: /Latest jobs/ });
    expect(latestNav.getAttribute('aria-current')).toBe('page');
    expect(latestNav.textContent).toContain('142');
    expect(within(nav).getByRole('button', { name: /Remote/ }).textContent).toContain('58');
    expect(within(nav).getByRole('button', { name: /Northwind Labs/ }).textContent).toContain('19');
    expect(nav.contains(screen.getByRole('img', { name: '0dayjobs' }))).toBe(true);

    expect(screen.getByRole('heading', { level: 2, name: 'About the Role' })).toBeTruthy();
    expect(screen.getByText('Write Rust')).toBeTruthy();
    const safeLink = screen.getByRole('link', { name: 'Careers' });
    expect(safeLink.getAttribute('href')).toBe('https://northwind.example/careers');
    expect(screen.queryByRole('link', { name: 'Unsafe' })).toBeNull();
    expect(screen.getByText('Unsafe')).toBeTruthy();

    await userEvent.click(screen.getByRole('button', { name: 'Apply' }));
    expect(opened).toEqual(['https://jobs.ashbyhq.com/northwind/job-1/apply']);

    await userEvent.click(within(nav).getByRole('button', { name: /Linear/ }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Design Engineer' })).toBeTruthy();
    expect(screen.getByRole('heading', { level: 3, name: 'Craft' })).toBeTruthy();
    expect(queries.at(-1)).toEqual({ company: 'linear', q: undefined });
  });

  test('infinite scroll loads the next page automatically without a Load more button', async () => {
    const cursors: (string | null)[] = [];
    const pages: Record<string, JobsPage> = {
      initial: {
        items: [makeJob({ id: 'job-1', title: 'First Role' })],
        nextCursor: 'cursor-1',
      },
      'cursor-1': {
        items: [makeJob({ id: 'job-2', title: 'Second Role' })],
        nextCursor: null,
      },
    };

    await act(async () => {
      renderDashboard({
        loadJobs: async (_query, cursor) => {
          cursors.push(cursor);
          return pages[cursor ?? 'initial'] ?? { items: [], nextCursor: null };
        },
      });
    });

    expect(await screen.findByRole('heading', { level: 1, name: 'First Role' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Load more/i })).toBeNull();
    expect(observerInstances.length).toBeGreaterThan(0);

    await act(async () => {
      triggerAllObservers(true);
    });

    expect(await screen.findByText('Second Role')).toBeTruthy();
    expect(cursors).toEqual([null, 'cursor-1']);
    expect(screen.getByText('All latest jobs loaded')).toBeTruthy();
  });

  test('full-text search queries the backend and allows clearing filters', async () => {
    const queries: JobQuery[] = [];
    const rustJob = makeJob({ id: 'job-1', title: 'Rust Platform Engineer' });

    await act(async () => {
      renderDashboard({
        loadJobs: async (query) => {
          queries.push(query);
          if (query.q === 'nonexistent') return { items: [], nextCursor: null };
          return { items: [rustJob], nextCursor: null };
        },
      });
    });

    expect(await screen.findByRole('heading', { level: 1, name: 'Rust Platform Engineer' })).toBeTruthy();

    const searchInput = screen.getByRole('searchbox', { name: 'Search jobs' });
    await userEvent.type(searchInput, 'nonexistent{Enter}');

    expect(await screen.findByText('No matching jobs')).toBeTruthy();
    expect(queries.at(-1)?.q).toBe('nonexistent');

    await userEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Rust Platform Engineer' })).toBeTruthy();
    expect(queries.at(-1)?.q).toBeUndefined();
  });

  test('creates, selects, edits, and deletes saved searches with relative and custom date filters', async () => {
    const queries: JobQuery[] = [];
    const savedStore: SavedSearch[] = [];

    await act(async () => {
      renderDashboard({
        loadJobs: async (query) => {
          queries.push(query);
          return {
            items: [makeJob({ id: 'job-1', title: 'Distributed Rust Engineer', location: 'Berlin' })],
            nextCursor: null,
          };
        },
        loadSavedSearches: async () => [...savedStore],
        saveSearch: async (input, editingId) => {
          const entry: SavedSearch = {
            id: editingId ?? 'saved-1',
            name: input.name,
            keywords: input.keywords ?? null,
            location: input.location ?? null,
            publishedWithinHours: input.publishedWithinHours ?? null,
            publishedAfter: input.publishedAfter ? `${input.publishedAfter}T00:00:00.000Z` : null,
            createdAt: '2026-11-26T10:00:00.000Z',
            updatedAt: '2026-11-26T10:00:00.000Z',
          };
          return entry;
        },
        removeSearch: async () => {},
      });
    });

    expect(await screen.findByRole('heading', { level: 1, name: 'Distributed Rust Engineer' })).toBeTruthy();

    // Open New search dialog and create a relative 7d search
    await userEvent.click(screen.getByRole('button', { name: 'New search' }));
    const dialog = await screen.findByRole('dialog', { name: 'New saved search' });
    await userEvent.type(within(dialog).getByLabelText('Name'), 'Rust Berlin');
    await userEvent.type(within(dialog).getByLabelText('Keywords'), 'rust systems');
    await userEvent.type(within(dialog).getByLabelText('Location'), 'Berlin');
    await userEvent.click(within(dialog).getByRole('radio', { name: '7d' }));
    await userEvent.click(within(dialog).getByRole('button', { name: 'Create search' }));

    expect(await screen.findByRole('button', { name: 'Rust Berlin' })).toBeTruthy();
    expect(queries.at(-1)).toEqual({
      q: 'rust systems',
      location: 'Berlin',
      publishedWithinHours: 168,
      publishedAfter: undefined,
    });
    expect(screen.getByText('Last 7d')).toBeTruthy();

    // Edit the saved search to use a custom starting date
    await userEvent.click(screen.getByRole('button', { name: 'Edit' }));
    const editDialog = await screen.findByRole('dialog', { name: 'Edit saved search' });
    await userEvent.click(within(editDialog).getByRole('radio', { name: 'Since date' }));
    const dateInput = within(editDialog).getByLabelText('Published on or after');
    fireEvent.change(dateInput, { target: { value: '2026-11-01' } });
    await userEvent.click(within(editDialog).getByRole('button', { name: 'Save changes' }));

    expect(await screen.findByText('Since 2026-11-01')).toBeTruthy();
    expect(queries.at(-1)).toEqual({
      q: 'rust systems',
      location: 'Berlin',
      publishedWithinHours: undefined,
      publishedAfter: '2026-11-01T00:00:00.000Z',
    });

    // Delete the saved search
    await userEvent.click(screen.getByRole('button', { name: 'Edit' }));
    const deleteDialog = await screen.findByRole('dialog', { name: 'Edit saved search' });
    await userEvent.click(within(deleteDialog).getByRole('button', { name: 'Delete' }));

    expect(screen.queryByRole('button', { name: 'Rust Berlin' })).toBeNull();
    expect(screen.getByRole('button', { name: /Latest jobs/ }).getAttribute('aria-current')).toBe('page');
  });

  test('shows an empty state when no jobs exist and recovers from initial load errors', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      let attempt = 0;
      await act(async () => {
        renderDashboard({
          loadJobs: async () => {
            attempt += 1;
            if (attempt === 1) throw new Error('Backend unavailable');
            return { items: [], nextCursor: null };
          },
        });
      });

      expect(await screen.findByRole('alert')).toBeTruthy();
      expect(screen.getByText('Backend unavailable')).toBeTruthy();

      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
      });
      expect(await screen.findByText('No jobs yet')).toBeTruthy();
      expect(attempt).toBe(2);
    } finally {
      consoleError.mockRestore();
    }
  });
});
