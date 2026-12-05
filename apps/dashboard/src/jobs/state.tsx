import {
  deserialize,
  SearchProvider,
  type SearchState,
  serialize,
} from "@/search-bar/state";
import { createHook, createSelectorHook, Store } from "bonsai-react";
import { type PropsWithChildren, useCallback } from "react";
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
  total_count: number;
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
  totalCount: number;
  pageSize: number;
}

class JobResultsStore extends Store<JobResultsState> {
  private searchState: SearchState | undefined;
  private inFlight: AbortController | null = null;

  goToPage(page: number) {
    const { cursor } = this.getSnapshot();
    this.update({ page, cursor: cursor.slice(0, page + 1) });
    void this.fetchJobsList();
  }

  async fetchJobsList(state?: SearchState): Promise<Job[]> {
    this.inFlight?.abort();
    const controller = new AbortController();
    this.inFlight = controller;
    this.update({ status: Status.Loading });
    const snapshot = this.getSnapshot();
    // save a snapshot of the previous search criteria in case we need to redo the search
    let { cursor, page } = snapshot;
    if (state) {
      this.searchState = state;
      cursor = [null];
      page = 0;
    }

    try {
      const params = new URLSearchParams(this.searchState ? serialize(this.searchState) : "");
      params.set("limit", String(snapshot.pageSize));
      const lastCursor = cursor[cursor.length - 1] ?? null;
      if (lastCursor !== null) {
        params.set("cursor", lastCursor);
      }
      const query = params.toString();
      const url = query !== "" ? `/api/jobs?${query}` : "/api/jobs";

      const response = await fetch(url, {
        credentials: "include",
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(5000)]),
      });
      const contentType = response.headers.get("content-type") ?? "";
      if (!response.ok || !contentType.includes("application/json")) {
        this.update({ status: Status.Error });
        return Promise.reject(
          new Error(`Error loading jobs: ${response.status}`),
        );
      }

      const list = (await response.json()) as JobListResponse;

      const jobs = list.items.map((job) => parseJobForDisplay(job));
      this.update({
        status: Status.Idle,
        selectedJob: null,
        jobs,
        cursor: [...cursor, list.next_cursor],
        hasNext: list.next_cursor !== null,
        page,
        totalCount: list.total_count,
      });
      return jobs;
    } catch (e) {
      if (controller.signal.aborted) {
        return Promise.reject(e);
      }
      this.update({ status: Status.Error });
      return Promise.reject(e);
    }
  }
}

const jobResultsStore = new JobResultsStore({
  status: Status.Idle,
  jobs: [],
  selectedJob: null,
  cursor: [null],
  page: 0,
  hasNext: false,
  totalCount: 0,
  pageSize: 25,
});

const fetchOnMount = (node: HTMLDivElement | null) => {
  if (node === null) return;
  const searchState = deserialize(new URL(window.location.href).searchParams);
  void jobResultsStore.fetchJobsList(searchState);
};

export function JobListProvider({ children }: PropsWithChildren) {
  const navigate = useNavigate();

  const onSearch = useCallback(
    async (state: SearchState) => {
      const query = serialize(state);
      navigate(query ? `/jobs?${query}` : "/jobs", { replace: true });
      await jobResultsStore.fetchJobsList(state);
    },
    [navigate],
  );

  return (
    <SearchProvider onSearch={onSearch}>
      <div ref={fetchOnMount} className="contents">
        {children}
      </div>
    </SearchProvider>
  );
}

export const useRequestStatus = createSelectorHook(jobResultsStore, (s) => s.status);

export const useJobResults = createSelectorHook(jobResultsStore, (s) => s.jobs);

export const useSelectedJob = createHook(
  jobResultsStore,
  (s) => s.selectedJob,
  (v: number | null) => ({ selectedJob: v }),
);

export const usePaginationDisplayLabel = createSelectorHook(jobResultsStore, (s) => {
  const seen = Math.min(s.page * s.pageSize + s.jobs.length, s.totalCount);
  return `${seen.toLocaleString("en")} of ${s.totalCount.toLocaleString("en")} ${
    s.totalCount === 1 ? "job" : "jobs"
  }`;
});

const usePage = createSelectorHook(jobResultsStore, (s) => s.page);

export function usePagination(): [number, (page: number) => void] {
  const page = usePage();
  return [page, useCallback((p: number) => jobResultsStore.goToPage(p), [])];
}

export const useMoreResults = createSelectorHook(jobResultsStore, (s) => s.hasNext);
