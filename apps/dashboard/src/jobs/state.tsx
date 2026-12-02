import {
  deserialize,
  SearchProvider,
  SearchState,
  serialize,
} from "@/search-bar/state";
import { createHook, createSelectorHook, Store } from "bonsai-react";
import { snapshot } from "node:test";
import {
  createContext,
  PropsWithChildren,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { useNavigate } from "react-router";

export enum Status {
  Loading = "Loading",
  Idle = "Idle",
  Error = "Error",
}

interface JobResponse {
  /** Uuid of the job. */
  id: string;
  /** ATS provider that published the job, e.g. "greenhouse". */
  provider: string;
  /** Lowercase company identifier used to group jobs, e.g. "spotify". */
  company_slug: string;
  /** Human-readable company name, when the provider supplied one. */
  company_name: string | null;
  title: string;
  location: string | null;
  is_remote: boolean | null;
  workplace_type: string | null;
  department: string | null;
  /** ISO-8601 timestamp, when the job was published. */
  published_at: string | null;
  /** ISO-8601 timestamp, when the job was last updated by the provider. */
  updated_at: string | null;
  /** URL of the job posting. */
  url: string;
  /** URL used to apply, when the provider exposes one. */
  apply_url: string | null;
  description: string | null;
  /** ISO-8601 timestamp, when the job was ingested. */
  created_at: string;
}

interface JobListResponse {
  /** Jobs in this page, as sent by the API. */
  items: JobResponse[];
  /** Opaque cursor for the next page, or null when this is the last page. */
  next_cursor: string | null;
}

export interface Job {
  id: string;
  /** Trimmed job title, ready to show. */
  title: string;
  /** Company label with a formatted-slug fallback. */
  companyLabel: string;
  /** Trimmed location, or null when the provider sent an empty one. */
  location: string | null;
  /** Human-readable workplace label, or null when it cannot be derived. */
  workplaceLabel: string | null;
  /** `Company · Location · Workplace` line under the title. */
  subtitle: string;
  /** Relative age of the posting (`2h`, `3d`, `Nov 12`), from published_at or created_at. */
  postedAge: string;
  /** Safe http(s) URL of the job posting, or null. */
  url: string | null;
  /** Safe http(s) URL used to apply, falling back to the posting URL, or null. */
  applyUrl: string | null;
  department: string | null;
  description: string | null;
}

/** Returns `raw` only when it parses as an `http:` or `https:` URL. */
function safeExternalUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!URL.canParse(trimmed)) return null;
  const parsed = new URL(trimmed);
  return parsed.protocol === "https:" || parsed.protocol === "http:"
    ? parsed.href
    : null;
}

/** Formats a company name with a clean slug fallback. */
function formatCompanyLabel(name: string | null, slug: string): string {
  const named = name?.trim();
  if (named) return named;
  return slug
    .split(/[-_]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

/** Workplace label derived from `workplace_type` or `is_remote`. */
function workplaceLabel(job: JobResponse): string | null {
  const raw = job.workplace_type?.trim();
  if (raw) {
    return raw
      .replace(/([a-z])([A-Z])/g, "$1 $2")
      .replace(/[_-]+/g, " ")
      .replace(/\b\w/g, (ch) => ch.toUpperCase());
  }
  if (job.is_remote === true) return "Remote";
  return null;
}

/** Formats an ISO-8601 timestamp into a compact relative age (`2h`, `3d`, `Nov 12`). */
function formatPostedAge(iso: string, now: Date): string {
  const timestamp = Date.parse(iso);
  if (Number.isNaN(timestamp)) return "";
  const diffSeconds = Math.max(
    0,
    Math.floor((now.getTime() - timestamp) / 1000),
  );
  if (diffSeconds < 60) return "now";
  const diffMinutes = Math.floor(diffSeconds / 60);
  if (diffMinutes < 60) return `${diffMinutes}m`;
  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `${diffHours}h`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays <= 14) return `${diffDays}d`;
  return new Intl.DateTimeFormat("en", {
    month: "short",
    day: "numeric",
  }).format(new Date(timestamp));
}

/** Trims and formats a raw job into a display-ready shape for the UI. */
function parseJobForDisplay(job: JobResponse, now: Date = new Date()): Job {
  const companyLabel = formatCompanyLabel(job.company_name, job.company_slug);
  const location = job.location?.trim() || null;
  const workplace = workplaceLabel(job);

  let subtitle = companyLabel;
  if (
    location &&
    workplace &&
    !location.toLowerCase().includes(workplace.toLowerCase())
  ) {
    subtitle = `${companyLabel} · ${location} · ${workplace}`;
  } else if (location) {
    subtitle = `${companyLabel} · ${location}`;
  } else if (workplace) {
    subtitle = `${companyLabel} · ${workplace}`;
  }

  const url = safeExternalUrl(job.url);

  return {
    id: job.id,
    title: job.title.trim(),
    companyLabel,
    location,
    workplaceLabel: workplace,
    subtitle,
    postedAge: formatPostedAge(job.published_at ?? job.created_at, now),
    url,
    applyUrl: safeExternalUrl(job.apply_url) ?? url,
    department: job.department?.trim() || null,
    description: job.description?.trim() || null,
  };
}

interface JobResultsState {
  status: Status;
  jobs: Job[];
  selectedJob: number | null;
  cursor: Array<string | null>;
  page: number;
  hasNext: boolean;
}

class JobResultsStore extends Store<JobResultsState> {
  private previousSearchState: SearchState | undefined;
  constructor(initialState: JobResultsState) {
    super(initialState);
    this.subscribeWithSelector(
      (s) => s.page,
      () => this.fetchJobsList(this.previousSearchState),
    );
  }

  async fetchJobsList(state?: SearchState): Promise<Job[]> {
    this.update({ status: Status.Loading });
    const snapshot = this.getSnapshot();
    // save a snapshot of the previous search criteria in case we need to redo the search
    this.previousSearchState = state;
    try {
      const params = new URLSearchParams(state ? serialize(state) : "");
      console.log(snapshot.cursor);
      if (snapshot.cursor[snapshot.cursor.length - 1] !== null) {
        params.set("cursor", snapshot.cursor[snapshot.cursor.length - 1]!);
      }
      const query = params.toString();
      const url = query !== "" ? `/api/jobs?${query}` : "/api/jobs";

      const response = await fetch(url, {
        credentials: "include",
        signal: AbortSignal.timeout(5000),
      });
      if (!response.ok) {
        this.update({ status: Status.Error });
        return Promise.reject(
          new Error(`Error loading jobs: ${response.status}`),
        );
      }

      const list = (await response.json()) as JobListResponse;

      const jobs = list.items.map((job) => parseJobForDisplay(job));
      const selectedJob = jobs.length > 0 ? 0 : null;
      this.update({
        status: Status.Idle,
        selectedJob,
        jobs,
        cursor: [...snapshot.cursor, list.next_cursor],
        hasNext: list.next_cursor !== null,
      });
      return jobs;
    } catch (e) {
      this.update({ status: Status.Error });
      return Promise.reject(e);
    }
  }
}

const JobListContext = createContext<JobResultsStore | null>(null);

export function JobListProvider({ children }: PropsWithChildren) {
  const navigate = useNavigate();
  const [store] = useState(() => {
    return new JobResultsStore({
      status: Status.Idle,
      jobs: [],
      selectedJob: null,
      cursor: [null],
      page: 0,
      hasNext: false,
    });
  });

  useEffect(() => {
    const url = new URL(window.location.href);
    const searchState = deserialize(url.searchParams);
    void store.fetchJobsList(searchState).then(() => {});
  }, [store]);

  const onSearch = useCallback(
    async (state: SearchState) => {
      const query = serialize(state);
      navigate(query ? `/jobs?${query}` : "/jobs", { replace: true });
      return store.fetchJobsList(state).then(() => {});
    },
    [store, navigate],
  );

  return (
    <SearchProvider onSearch={onSearch}>
      <JobListContext value={store}>{children}</JobListContext>
    </SearchProvider>
  );
}

function useSearchStore(): JobResultsStore {
  const store = useContext(JobListContext);
  if (store === null) throw new Error("Must be used within a JobListProvider");
  return store;
}

export function useRequestStatus() {
  const store = useSearchStore();
  const useStatus = useMemo(
    () => createSelectorHook(store, (s) => s.status),
    [store],
  );
  return useStatus();
}

export function useJobResults() {
  const store = useSearchStore();
  const useResults = useMemo(
    () => createSelectorHook(store, (s) => s.jobs),
    [store],
  );
  return useResults();
}

export function useSelectedJob() {
  const store = useSearchStore();
  const useSelected = useMemo(
    () =>
      createHook(
        store,
        (s) => s.selectedJob,
        (v: number | null) => ({ selectedJob: v }),
      ),
    [store],
  );
  return useSelected();
}

export function useTotalCount() {
  const store = useSearchStore();
  return useMemo(
    () => createSelectorHook(store, (s) => s.jobs.length),
    [store],
  )();
}

export function usePagination() {
  const store = useSearchStore();
  return useMemo(
    () =>
      createHook(
        store,
        (s) => s.page,
        (v: number): Partial<JobResultsState> => {
          const snapshot = store.getSnapshot();
          const cursor = v < snapshot.page ? snapshot.cursor.slice(0, snapshot.cursor.length - 2) : snapshot.cursor;
          return { page: v, cursor }
        },
      ),
    [store],
  )();
}

export function useMoreResults() {
  const store = useSearchStore();
  return useMemo(() => createSelectorHook(store, (s) => s.hasNext), [store])();
}
