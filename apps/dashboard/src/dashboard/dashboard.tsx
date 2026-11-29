import {
  Component,
  Suspense,
  use,
  useCallback,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { Avatar } from 'pane-ui/atoms/avatar';
import { Badge } from 'pane-ui/atoms/badge';
import { cx } from 'pane-ui/cx';
import { Button } from 'pane-ui/atoms/button';
import { Icon } from 'pane-ui/atoms/icon';
import { Spinner } from 'pane-ui/atoms/spinner';
import { ListItem } from 'pane-ui/molecules/list-item';
import { SearchField } from 'pane-ui/molecules/search-field';
import { ContextMenu, MenuButton, type MenuEntry } from 'pane-ui/organisms/menu';
import { Sidebar, type SidebarSection } from 'pane-ui/organisms/sidebar';
import { toast } from 'pane-ui/organisms/toast';
import { Toolbar } from 'pane-ui/organisms/toolbar';
import { SplitView } from 'pane-ui/templates/split-view';
import logo from '@/shared/assets/logo-short.svg?raw';
import { Logo } from '@/shared/logo.js';
import { JobDescription } from './job-description.js';
import {
  fetchJobs,
  fetchJobStats,
  formatCompanyLabel,
  formatPostedAge,
  jobCompanyLabel,
  jobSubtitle,
  jobWorkplaceLabel,
  mergeJobPages,
  providerLabel,
  safeExternalUrl,
  type Job,
  type JobCatalogStats,
  type JobQuery,
  type JobsPage,
} from './jobs.js';
import { SavedSearchDialog } from './saved-search-dialog.js';
import {
  deleteSavedSearch,
  fetchSavedSearches,
  formatPublishedFilter,
  saveSavedSearch,
  savedSearchToJobQuery,
  type SavedSearch,
  type SavedSearchInput,
} from './saved-searches.js';

const DETAIL_ROOT = 'h-dvh [&_*::selection]:bg-accent-soft [&_*::selection]:text-label';

const DETAIL = 'grid content-start gap-4 p-6';

const DETAIL_EMPTY = 'grid place-content-center text-center gap-4 p-6 min-h-[calc(100%_-_var(--toolbar-height))]';

const STATE = 'grid justify-items-center text-center gap-2 px-5 py-8';

const STATE_COPY = 'm-0 max-w-[32ch] type-callout text-label-secondary';

const COPY = 'm-0 type-callout text-label-secondary';

const LIST_ITEMS = 'grid transition-opacity duration-(--duration-fast) ease-(--ease-standard) motion-reduce:transition-none';

export interface DashboardProps {
  loadJobs?: (query: JobQuery, cursor: string | null, signal?: AbortSignal) => Promise<JobsPage>;
  loadStats?: (signal?: AbortSignal) => Promise<JobCatalogStats>;
  loadSavedSearches?: (signal?: AbortSignal) => Promise<SavedSearch[]>;
  saveSearch?: (input: SavedSearchInput, editingId: string | null) => Promise<SavedSearch>;
  removeSearch?: (id: string) => Promise<void>;
  openUrl?: (url: string) => void;
}

interface DashboardBootstrap {
  page: JobsPage;
  stats: JobCatalogStats | null;
  savedSearches: SavedSearch[];
}

const SEARCH_DEBOUNCE_MS = 250;

const defaultLoadJobs = (query: JobQuery, cursor: string | null, signal?: AbortSignal) =>
  fetchJobs({ ...query, cursor, signal });
const defaultLoadStats = (signal?: AbortSignal) => fetchJobStats({ signal });
const defaultLoadSavedSearches = (signal?: AbortSignal) => fetchSavedSearches({ signal });
const defaultSaveSearch = (input: SavedSearchInput, editingId: string | null) =>
  saveSavedSearch(input, editingId);
const defaultRemoveSearch = (id: string) => deleteSavedSearch(id);
const defaultOpenUrl = (url: string) => {
  window.open(url, '_blank', 'noopener,noreferrer');
};
const getNull = () => null;

function readInitialSearch(): string {
  if (typeof window === 'undefined') return '';
  return new URLSearchParams(window.location.search).get('q')?.trim() ?? '';
}

function isRemoteJob(job: Job): boolean {
  if (job.isRemote === true) return true;
  return job.workplaceType?.toLowerCase().includes('remote') ?? false;
}

function isAbortError(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError';
}

function buildJobQuery(view: string, searchText: string, savedSearches: readonly SavedSearch[]): JobQuery {
  const trimmed = searchText.trim();
  if (view === 'remote') {
    return { remote: true, q: trimmed || undefined };
  }
  if (view.startsWith('company:')) {
    return { company: view.slice('company:'.length), q: trimmed || undefined };
  }
  if (view.startsWith('search:')) {
    const id = view.slice('search:'.length);
    const saved = savedSearches.find((item) => item.id === id);
    if (saved) return savedSearchToJobQuery(saved, trimmed);
  }
  return { q: trimmed || undefined };
}

async function copyJobLink(url: string | null) {
  if (!url) return;
  try {
    await navigator.clipboard.writeText(url);
    toast({ title: 'Link copied', tone: 'success' });
  } catch {
    toast({ title: 'Could not copy link', tone: 'warning' });
  }
}

export function Dashboard({
  loadJobs,
  loadStats,
  loadSavedSearches,
  saveSearch,
  removeSearch,
  openUrl,
}: DashboardProps = {}) {
  const [fetchPage] = useState(() => loadJobs ?? defaultLoadJobs);
  const [fetchStats] = useState(() => loadStats ?? defaultLoadStats);
  const [fetchSearches] = useState(() => loadSavedSearches ?? defaultLoadSavedSearches);
  const [persistSearch] = useState(() => saveSearch ?? defaultSaveSearch);
  const [destroySearch] = useState(() => removeSearch ?? defaultRemoveSearch);
  const [navigateExternal] = useState(() => openUrl ?? defaultOpenUrl);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [initialSearch] = useState(readInitialSearch);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const loadBootstrap = useCallback(async (): Promise<DashboardBootstrap> => {
    const initialQuery: JobQuery = initialSearch ? { q: initialSearch } : {};
    const [page, stats, savedSearches] = await Promise.all([
      fetchPage(initialQuery, null),
      fetchStats().catch(() => null),
      fetchSearches().catch(() => []),
    ]);
    return { page, stats, savedSearches };
  }, [fetchPage, fetchStats, fetchSearches, initialSearch]);

  const [bootstrap, setBootstrap] = useState(() => ({
    version: 0,
    promise: loadBootstrap(),
  }));

  const subscribeShortcut = useCallback(() => {
    function onKeyDown(event: KeyboardEvent | globalThis.KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setSidebarOpen(true);
        searchInputRef.current?.focus();
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);
  useSyncExternalStore(subscribeShortcut, getNull, getNull);

  const retryBootstrap = useCallback(() => {
    const promise = loadBootstrap();
    setBootstrap((previous) => ({
      version: previous.version + 1,
      promise,
    }));
  }, [loadBootstrap]);

  const staticSidebarHeader = (
    <div className="grid gap-3">
      <Logo artwork={logo} title="0dayjobs" className="h-7 px-1" />
      <SearchField
        value={initialSearch}
        disabled
        placeholder="Search jobs"
        shortcut={['⌘', 'K']}
        aria-label="Search jobs"
      />
    </div>
  );

  return (
    <JobsErrorBoundary
      key={bootstrap.version}
      onRetry={retryBootstrap}
      renderError={(message, onRetry) => (
        <SplitView
          className={DETAIL_ROOT}
          sidebar={
            sidebarOpen ? (
              <Sidebar
                aria-label="Views"
                header={staticSidebarHeader}
                sections={[{ items: [{ id: 'latest', label: 'Latest jobs', icon: 'inbox' }] }]}
                selectedId="latest"
              />
            ) : undefined
          }
          list={
            <>
              <Toolbar title="Latest jobs" />
              <div className={STATE} role="alert">
                <Icon name="warning" size="lg" className="text-label-secondary" />
                <p className="m-0 type-headline text-label">Couldn’t load jobs</p>
                <p className={STATE_COPY}>{message}</p>
                <Button variant="primary" onClick={onRetry}>
                  Try again
                </Button>
              </div>
            </>
          }
          detail={
            <>
              <Toolbar
                title="Preview"
                leading={
                  <Button variant="plain" icon="sidebar" iconOnly onClick={() => setSidebarOpen((open) => !open)}>
                    Toggle sidebar
                  </Button>
                }
              />
              <main className={DETAIL_EMPTY}>
                <p className={COPY}>Select a job once the feed loads.</p>
              </main>
            </>
          }
        />
      )}
    >
      <Suspense
        fallback={
          <SplitView
            className={DETAIL_ROOT}
            sidebar={
              sidebarOpen ? (
                <Sidebar
                  aria-label="Views"
                  header={staticSidebarHeader}
                  sections={[{ items: [{ id: 'latest', label: 'Latest jobs', icon: 'inbox' }] }]}
                  selectedId="latest"
                />
              ) : undefined
            }
            list={
              <>
                <Toolbar title="Latest jobs" subtitle="Loading…" />
                <div className={STATE}>
                  <Spinner size="md" label="Loading jobs" />
                  <p className={STATE_COPY} aria-hidden="true">
                    Loading latest jobs…
                  </p>
                </div>
              </>
            }
            detail={
              <>
                <Toolbar
                  title="Preview"
                  leading={
                    <Button variant="plain" icon="sidebar" iconOnly onClick={() => setSidebarOpen((open) => !open)}>
                      Toggle sidebar
                    </Button>
                  }
                />
                <main className={DETAIL_EMPTY}>
                  <p className={COPY}>Loading job preview…</p>
                </main>
              </>
            }
          />
        }
      >
        <DashboardContent
          bootstrapPromise={bootstrap.promise}
          initialSearch={initialSearch}
          searchInputRef={searchInputRef}
          fetchPage={fetchPage}
          fetchStats={fetchStats}
          fetchSearches={fetchSearches}
          persistSearch={persistSearch}
          destroySearch={destroySearch}
          openUrl={navigateExternal}
          sidebarOpen={sidebarOpen}
          onToggleSidebar={() => setSidebarOpen((open) => !open)}
        />
      </Suspense>
    </JobsErrorBoundary>
  );
}

interface DashboardContentProps {
  bootstrapPromise: Promise<DashboardBootstrap>;
  initialSearch: string;
  searchInputRef: React.RefObject<HTMLInputElement | null>;
  fetchPage: (query: JobQuery, cursor: string | null, signal?: AbortSignal) => Promise<JobsPage>;
  fetchStats: (signal?: AbortSignal) => Promise<JobCatalogStats>;
  fetchSearches: (signal?: AbortSignal) => Promise<SavedSearch[]>;
  persistSearch: (input: SavedSearchInput, editingId: string | null) => Promise<SavedSearch>;
  destroySearch: (id: string) => Promise<void>;
  openUrl: (url: string) => void;
  sidebarOpen: boolean;
  onToggleSidebar: () => void;
}

function DashboardContent({
  bootstrapPromise,
  initialSearch,
  searchInputRef,
  fetchPage,
  fetchStats,
  fetchSearches,
  persistSearch,
  destroySearch,
  openUrl,
  sidebarOpen,
  onToggleSidebar,
}: DashboardContentProps) {
  const initial = use(bootstrapPromise);
  const [jobs, setJobs] = useState<Job[]>(() => initial.page.items);
  const [nextCursor, setNextCursor] = useState<string | null>(() => initial.page.nextCursor);
  const [stats, setStats] = useState<JobCatalogStats | null>(() => initial.stats);
  const [savedSearches, setSavedSearches] = useState<SavedSearch[]>(() => initial.savedSearches);
  const [view, setView] = useState('latest');
  const [searchInput, setSearchInput] = useState(initialSearch);
  const [appliedSearch, setAppliedSearch] = useState(initialSearch);
  const [queryLoading, setQueryLoading] = useState(false);
  const [queryError, setQueryError] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadMoreError, setLoadMoreError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [dialogState, setDialogState] = useState<{ open: boolean; editing: SavedSearch | null }>({
    open: false,
    editing: null,
  });

  const requestIdRef = useRef(0);
  const activeAbortRef = useRef<AbortController | null>(null);
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const cleanupRef = useCallback((node: HTMLDivElement | null) => {
    if (!node) return;
    return () => {
      if (debounceTimerRef.current !== null) {
        clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
      activeAbortRef.current?.abort();
    };
  }, []);

  const activeSavedSearch = useMemo(() => {
    if (!view.startsWith('search:')) return null;
    const id = view.slice('search:'.length);
    return savedSearches.find((item) => item.id === id) ?? null;
  }, [view, savedSearches]);

  const activeQuery = useMemo(
    () => buildJobQuery(view, appliedSearch, savedSearches),
    [view, appliedSearch, savedSearches],
  );

  const runQuery = useCallback(
    async (targetView: string, targetSearch: string, searches: readonly SavedSearch[] = savedSearches) => {
      activeAbortRef.current?.abort();
      const controller = new AbortController();
      activeAbortRef.current = controller;
      const requestId = requestIdRef.current + 1;
      requestIdRef.current = requestId;

      setAppliedSearch(targetSearch);
      setQueryLoading(true);
      setQueryError(null);
      setLoadingMore(false);
      setLoadMoreError(null);

      try {
        const query = buildJobQuery(targetView, targetSearch, searches);
        const page = await fetchPage(query, null, controller.signal);
        if (requestId !== requestIdRef.current) return;
        setJobs(page.items);
        setNextCursor(page.nextCursor);
      } catch (error) {
        if (isAbortError(error) || requestId !== requestIdRef.current) return;
        setQueryError(error instanceof Error ? error.message : 'Could not load jobs.');
      } finally {
        if (requestId === requestIdRef.current) {
          setQueryLoading(false);
        }
      }
    },
    [fetchPage, savedSearches],
  );

  const handleSearchChange = useCallback(
    (nextValue: string) => {
      setSearchInput(nextValue);
      if (debounceTimerRef.current !== null) {
        clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
      if (nextValue.trim() === '') {
        void runQuery(view, '');
        return;
      }
      debounceTimerRef.current = setTimeout(() => {
        debounceTimerRef.current = null;
        void runQuery(view, nextValue);
      }, SEARCH_DEBOUNCE_MS);
    },
    [runQuery, view],
  );

  const handleSearchKeyDown = useCallback(
    (event: KeyboardEvent<HTMLInputElement>) => {
      if (event.key !== 'Enter') return;
      if (debounceTimerRef.current !== null) {
        clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
      void runQuery(view, searchInput);
    },
    [runQuery, searchInput, view],
  );

  const handleSelectView = useCallback(
    (nextView: string) => {
      if (debounceTimerRef.current !== null) {
        clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
      setView(nextView);
      void runQuery(nextView, searchInput);
    },
    [runQuery, searchInput],
  );

  const handleClearFilters = useCallback(() => {
    if (debounceTimerRef.current !== null) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    setSearchInput('');
    setView('latest');
    void runQuery('latest', '');
  }, [runQuery]);

  const handleRefresh = useCallback(async () => {
    if (debounceTimerRef.current !== null) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    const queryTask = runQuery(view, searchInput);
    const [statsResult, searchesResult] = await Promise.allSettled([fetchStats(), fetchSearches()]);
    if (statsResult.status === 'fulfilled') setStats(statsResult.value);
    if (searchesResult.status === 'fulfilled') setSavedSearches(searchesResult.value);
    await queryTask;
  }, [fetchSearches, fetchStats, runQuery, searchInput, view]);

  const handleLoadMore = useCallback(async () => {
    if (!nextCursor || loadingMore || queryLoading) return;
    const requestId = requestIdRef.current;
    setLoadingMore(true);
    setLoadMoreError(null);
    try {
      const page = await fetchPage(activeQuery, nextCursor);
      if (requestId !== requestIdRef.current) return;
      setJobs((previous) => mergeJobPages(previous, page.items));
      setNextCursor(page.nextCursor);
    } catch (error) {
      if (isAbortError(error) || requestId !== requestIdRef.current) return;
      setLoadMoreError(error instanceof Error ? error.message : 'Could not load more jobs.');
    } finally {
      if (requestId === requestIdRef.current) {
        setLoadingMore(false);
      }
    }
  }, [activeQuery, fetchPage, loadingMore, nextCursor, queryLoading]);

  const sentinelRef = useCallback(
    (node: HTMLDivElement | null) => {
      if (!node || typeof IntersectionObserver === 'undefined') return;
      const scrollRoot = node.closest('[data-slot=split-list]');
      const observer = new IntersectionObserver(
        (entries) => {
          if (entries.some((entry) => entry.isIntersecting)) {
            void handleLoadMore();
          }
        },
        {
          root: scrollRoot instanceof Element ? scrollRoot : null,
          rootMargin: '30% 0%',
        },
      );
      observer.observe(node);
      return () => observer.disconnect();
    },
    [handleLoadMore],
  );

  const handleSaveSearch = useCallback(
    async (input: SavedSearchInput, editingId: string | null) => {
      const saved = await persistSearch(input, editingId);
      const nextSearches = editingId
        ? savedSearches.map((item) => (item.id === saved.id ? saved : item))
        : [saved, ...savedSearches];
      setSavedSearches(nextSearches);
      const nextView = `search:${saved.id}`;
      setView(nextView);
      if (debounceTimerRef.current !== null) {
        clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
      setSearchInput('');
      toast({ title: editingId ? 'Search updated' : 'Search saved', tone: 'success' });
      void runQuery(nextView, '', nextSearches);
    },
    [persistSearch, runQuery, savedSearches],
  );

  const handleDeleteSearch = useCallback(
    async (search: SavedSearch) => {
      await destroySearch(search.id);
      const nextSearches = savedSearches.filter((item) => item.id !== search.id);
      setSavedSearches(nextSearches);
      toast({ title: 'Search deleted', tone: 'neutral' });
      if (view === `search:${search.id}`) {
        setView('latest');
        void runQuery('latest', searchInput, nextSearches);
      }
    },
    [destroySearch, runQuery, savedSearches, searchInput, view],
  );

  const sidebarSections: SidebarSection[] = useMemo(() => {
    const sections: SidebarSection[] = [
      {
        items: [
          {
            id: 'latest',
            label: 'Latest jobs',
            icon: 'inbox',
            count: stats?.totalJobs,
          },
          {
            id: 'remote',
            label: 'Remote',
            icon: 'globe',
            count: stats?.remoteJobs,
          },
        ],
      },
    ];

    if (savedSearches.length > 0) {
      sections.push({
        title: 'Saved searches',
        items: savedSearches.map((item) => ({
          id: `search:${item.id}`,
          label: item.name,
          icon: 'bookmark',
        })),
      });
    }

    if (stats && stats.companies.length > 0) {
      sections.push({
        title: 'Companies',
        items: stats.companies.map((company) => ({
          id: `company:${company.slug}`,
          label: formatCompanyLabel(company.name, company.slug),
          icon: 'building',
          count: company.jobCount,
        })),
      });
    }

    return sections;
  }, [savedSearches, stats]);

  const activeJob = useMemo(() => {
    if (jobs.length === 0) return null;
    if (selectedId) {
      const found = jobs.find((job) => job.id === selectedId);
      if (found) return found;
    }
    return jobs[0] ?? null;
  }, [jobs, selectedId]);

  const activeViewTitle = useMemo(() => {
    if (view === 'remote') return 'Remote';
    if (activeSavedSearch) return activeSavedSearch.name;
    if (view.startsWith('company:')) {
      const slug = view.slice('company:'.length);
      const company = stats?.companies.find((item) => item.slug === slug);
      return company ? formatCompanyLabel(company.name, company.slug) : formatCompanyLabel(null, slug);
    }
    return 'Latest jobs';
  }, [activeSavedSearch, stats, view]);

  function openJobLink(url: string | null) {
    if (!url) return;
    openUrl(url);
  }

  function buildJobMenu(job: Job): MenuEntry[] {
    const postingUrl = safeExternalUrl(job.url);
    const applyHref = safeExternalUrl(job.applyUrl) ?? postingUrl;
    const entries: MenuEntry[] = [];
    if (postingUrl) {
      entries.push({
        label: 'Open posting',
        icon: 'external',
        onSelect: () => openJobLink(postingUrl),
      });
    }
    if (applyHref && applyHref !== postingUrl) {
      entries.push({
        label: 'Open application',
        icon: 'briefcase',
        onSelect: () => openJobLink(applyHref),
      });
    }
    if (postingUrl) {
      entries.push({
        label: 'Copy link',
        icon: 'check',
        onSelect: () => {
          void copyJobLink(postingUrl);
        },
      });
    }
    return entries;
  }

  const hasFilters = view !== 'latest' || appliedSearch.trim().length > 0;
  const listSubtitle = queryLoading
    ? 'Searching…'
    : jobs.length === 0
      ? '0 jobs'
      : `${jobs.length} ${jobs.length === 1 ? 'job' : 'jobs'}${nextCursor ? '+' : ''}`;

  const activeSavedPublished = activeSavedSearch ? formatPublishedFilter(activeSavedSearch) : null;
  const hasSavedCriteria = Boolean(
    activeSavedSearch && (activeSavedSearch.keywords || activeSavedSearch.location || activeSavedPublished),
  );

  const activeCompany = activeJob ? jobCompanyLabel(activeJob) : '';
  const activeWorkplace = activeJob ? jobWorkplaceLabel(activeJob) : null;
  const activePostingUrl = activeJob ? safeExternalUrl(activeJob.url) : null;
  const activeApplyUrl = activeJob ? (safeExternalUrl(activeJob.applyUrl) ?? activePostingUrl) : null;
  const activePostedAge = activeJob ? formatPostedAge(activeJob.publishedAt ?? activeJob.createdAt) : '';
  const activeMenu = activeJob ? buildJobMenu(activeJob) : [];

  const sidebarHeader = (
    <div className="grid gap-3">
      <Logo artwork={logo} title="0dayjobs" className="h-7 px-1" />
      <SearchField
        ref={searchInputRef}
        value={searchInput}
        onValueChange={handleSearchChange}
        onKeyDown={handleSearchKeyDown}
        placeholder="Search jobs"
        shortcut={['⌘', 'K']}
        aria-label="Search jobs"
      />
    </div>
  );

  const sidebarFooter = (
    <Button
      variant="default"
      icon="plus"
      className="w-full justify-center"
      onClick={() => setDialogState({ open: true, editing: null })}
    >
      New search
    </Button>
  );

  return (
    <div ref={cleanupRef} className="h-dvh">
      <SplitView
        className={DETAIL_ROOT}
        sidebar={
          sidebarOpen ? (
            <Sidebar
              aria-label="Views"
              header={sidebarHeader}
              footer={sidebarFooter}
              sections={sidebarSections}
              selectedId={view}
              onSelect={handleSelectView}
            />
          ) : undefined
        }
        list={
          <>
            <Toolbar
              title={activeViewTitle}
              subtitle={listSubtitle}
              trailing={
                <>
                  {activeSavedSearch ? (
                    <Button
                      variant="plain"
                      size="sm"
                      icon="sliders"
                      onClick={() => setDialogState({ open: true, editing: activeSavedSearch })}
                    >
                      Edit
                    </Button>
                  ) : appliedSearch.trim().length > 0 ? (
                    <Button
                      variant="plain"
                      size="sm"
                      icon="bookmark"
                      onClick={() => setDialogState({ open: true, editing: null })}
                    >
                      Save
                    </Button>
                  ) : null}
                  <Button variant="plain" size="sm" onClick={() => void handleRefresh()}>
                    Refresh
                  </Button>
                </>
              }
            />

            {hasSavedCriteria && activeSavedSearch && (
              <div className="flex flex-wrap items-center gap-1 px-3 py-2 border-b border-separator bg-surface-sunken" aria-label="Saved search filters">
                {activeSavedSearch.keywords && (
                  <Badge tone="neutral" icon="search">
                    {activeSavedSearch.keywords}
                  </Badge>
                )}
                {activeSavedSearch.location && (
                  <Badge tone="neutral" icon="map-pin">
                    {activeSavedSearch.location}
                  </Badge>
                )}
                {activeSavedPublished && (
                  <Badge tone="accent" icon="calendar">
                    {activeSavedPublished}
                  </Badge>
                )}
              </div>
            )}

            {queryError ? (
              <div className={STATE} role="alert">
                <Icon name="warning" size="lg" className="text-label-secondary" />
                <p className="m-0 type-headline text-label">Couldn’t load jobs</p>
                <p className={STATE_COPY}>{queryError}</p>
                <div className="mt-2">
                  <Button variant="primary" onClick={() => void runQuery(view, searchInput)}>
                    Try again
                  </Button>
                </div>
              </div>
            ) : jobs.length === 0 ? (
              queryLoading ? (
                <div className={STATE}>
                  <Spinner size="md" label="Searching jobs" />
                  <p className={STATE_COPY} aria-hidden="true">
                    Searching jobs…
                  </p>
                </div>
              ) : (
                <div className={STATE}>
                  <Icon name={hasFilters ? 'search' : 'inbox'} size="lg" className="text-label-secondary" />
                  <p className="m-0 type-headline text-label">{hasFilters ? 'No matching jobs' : 'No jobs yet'}</p>
                  <p className={STATE_COPY}>
                    {hasFilters
                      ? 'Try different keywords or adjust your filters.'
                      : 'New listings appear here as soon as the scout collects them.'}
                  </p>
                  <div className="mt-2">
                    {activeSavedSearch ? (
                      <Button variant="default" onClick={() => setDialogState({ open: true, editing: activeSavedSearch })}>
                        Edit search
                      </Button>
                    ) : hasFilters ? (
                      <Button variant="default" onClick={handleClearFilters}>
                        Clear filters
                      </Button>
                    ) : (
                      <Button variant="default" onClick={() => void handleRefresh()}>
                        Refresh
                      </Button>
                    )}
                  </div>
                </div>
              )
            ) : (
              <div className={cx(LIST_ITEMS, queryLoading && 'opacity-60')}>
                {jobs.map((item) => {
                  const company = jobCompanyLabel(item);
                  const workplace = jobWorkplaceLabel(item);
                  const age = formatPostedAge(item.publishedAt ?? item.createdAt);
                  const menu = buildJobMenu(item);
                  const row = (
                    <ListItem
                      key={item.id}
                      title={item.title}
                      subtitle={jobSubtitle(item)}
                      meta={age}
                      selected={item.id === activeJob?.id}
                      leading={<Avatar name={company} size="md" />}
                      trailing={
                        workplace ? (
                          <Badge tone={isRemoteJob(item) ? 'accent' : 'neutral'}>{workplace}</Badge>
                        ) : item.department ? (
                          <Badge tone="neutral">{item.department}</Badge>
                        ) : undefined
                      }
                      onClick={() => setSelectedId(item.id)}
                    />
                  );
                  return menu.length > 0 ? (
                    <ContextMenu key={item.id} items={menu}>
                      {row}
                    </ContextMenu>
                  ) : (
                    row
                  );
                })}
              </div>
            )}

            {jobs.length > 0 && !queryError && (
              <div className="grid justify-items-center gap-2 p-3 border-t border-separator">
                {loadMoreError ? (
                  <div className="grid justify-items-center gap-2" role="alert">
                    <p className="m-0 type-footnote text-danger text-center">{loadMoreError}</p>
                    <Button variant="default" size="sm" onClick={() => void handleLoadMore()}>
                      Retry
                    </Button>
                  </div>
                ) : loadingMore ? (
                  <div className="inline-flex items-center justify-center gap-2 text-label-secondary">
                    <Spinner size="sm" label="Loading more jobs" />
                    <span className="type-footnote">Loading more…</span>
                  </div>
                ) : nextCursor !== null ? (
                  <div key={nextCursor} ref={sentinelRef} className="w-full h-0.25" aria-hidden="true" />
                ) : (
                  <p className="m-0 type-footnote text-label-secondary text-center">
                    {hasFilters ? 'End of matching jobs' : 'All latest jobs loaded'}
                  </p>
                )}
              </div>
            )}
          </>
        }
        detail={
          <>
            <Toolbar
              title={activeJob ? activeCompany : 'Preview'}
              leading={
                <Button variant="plain" icon="sidebar" iconOnly onClick={onToggleSidebar}>
                  Toggle sidebar
                </Button>
              }
              trailing={
                activeJob ? (
                  <>
                    {activeApplyUrl && (
                      <Button
                        variant="primary"
                        icon="briefcase"
                        trailingIcon="external"
                        onClick={() => openJobLink(activeApplyUrl)}
                      >
                        Apply
                      </Button>
                    )}
                    {activeMenu.length > 0 && (
                      <MenuButton variant="plain" iconOnly icon="ellipsis" aria-label="More actions" align="end" items={activeMenu} />
                    )}
                  </>
                ) : undefined
              }
            />
            {activeJob ? (
              <main className={DETAIL}>
                <header className="grid gap-3">
                  <div className="flex flex-wrap items-center gap-3">
                    <Avatar name={activeCompany} size="lg" />
                    <div className="grid gap-1 min-w-0">
                      <h1 className="m-0 type-title-2 text-label text-balance">{activeJob.title}</h1>
                      <div className="type-callout text-label-secondary">{jobSubtitle(activeJob)}</div>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {activePostedAge && (
                      <Badge tone="neutral" icon="clock">
                        {activePostedAge === 'now' ? 'Posted just now' : `Posted ${activePostedAge} ago`}
                      </Badge>
                    )}
                    {activeWorkplace && (
                      <Badge tone={isRemoteJob(activeJob) ? 'accent' : 'neutral'} icon={isRemoteJob(activeJob) ? 'globe' : 'map-pin'}>
                        {activeWorkplace}
                      </Badge>
                    )}
                    {activeJob.department && <Badge icon="building">{activeJob.department}</Badge>}
                    <Badge icon="briefcase">{providerLabel(activeJob.provider)}</Badge>
                  </div>
                </header>
                <hr className="w-full m-0 border-t border-separator" />
                <JobDescription description={activeJob.description} postingUrl={activePostingUrl} />
              </main>
            ) : (
              <main className={DETAIL_EMPTY}>
                <p className={COPY}>
                  {jobs.length === 0 ? 'Job previews will appear here once listings are available.' : 'Select a job from the list to preview it.'}
                </p>
              </main>
            )}
          </>
        }
      />

      {dialogState.open && (
        <SavedSearchDialog
          key={dialogState.editing?.id ?? `new:${searchInput}`}
          open={dialogState.open}
          editing={dialogState.editing}
          initialKeywords={dialogState.editing ? '' : searchInput.trim()}
          onClose={() => setDialogState({ open: false, editing: null })}
          onSave={handleSaveSearch}
          onDelete={handleDeleteSearch}
        />
      )}
    </div>
  );
}

interface JobsErrorBoundaryProps {
  onRetry: () => void;
  renderError: (message: string, onRetry: () => void) => ReactNode;
  children: ReactNode;
}

class JobsErrorBoundary extends Component<JobsErrorBoundaryProps, { error: Error | null }> {
  override state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  override render() {
    if (this.state.error) {
      return this.props.renderError(this.state.error.message || 'Check your connection and try again.', this.props.onRetry);
    }
    return this.props.children;
  }
}
