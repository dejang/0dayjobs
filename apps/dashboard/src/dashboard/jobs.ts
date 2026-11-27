import type { Fetcher } from '@/log-in/auth.js';

export interface Job {
  id: string;
  provider: string;
  companySlug: string;
  companyName: string | null;
  title: string;
  location: string | null;
  isRemote: boolean | null;
  workplaceType: string | null;
  department: string | null;
  publishedAt: string | null;
  updatedAt: string | null;
  url: string;
  applyUrl: string | null;
  description: string | null;
  createdAt: string;
}

export interface JobsPage {
  items: Job[];
  nextCursor: string | null;
}

export interface JobQuery {
  q?: string;
  location?: string;
  company?: string;
  provider?: string;
  remote?: boolean;
  publishedWithinHours?: number;
  publishedAfter?: string;
}

export interface FetchJobsOptions extends JobQuery {
  cursor?: string | null;
  limit?: number;
  fetcher?: Fetcher;
  signal?: AbortSignal;
}

export interface CompanyStat {
  provider: string;
  slug: string;
  name: string | null;
  jobCount: number;
}

export interface JobCatalogStats {
  totalJobs: number;
  remoteJobs: number;
  updatedAt: string | null;
  companies: CompanyStat[];
}

export interface FetchJobStatsOptions {
  companyLimit?: number;
  fetcher?: Fetcher;
  signal?: AbortSignal;
}

const DEFAULT_PAGE_SIZE = 25;

function readString(record: Record<string, unknown>, key: string): string | null {
  const value = record[key];
  return typeof value === 'string' ? value : null;
}

function readBoolean(record: Record<string, unknown>, key: string): boolean | null {
  const value = record[key];
  return typeof value === 'boolean' ? value : null;
}

function readNumber(record: Record<string, unknown>, key: string): number | null {
  const value = record[key];
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function parseJob(raw: unknown): Job | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const record = raw as Record<string, unknown>;
  const id = readString(record, 'id');
  const provider = readString(record, 'provider');
  const companySlug = readString(record, 'company_slug');
  const title = readString(record, 'title');
  const url = readString(record, 'url');
  const createdAt = readString(record, 'created_at');
  if (!id || !provider || !companySlug || !title || !url || !createdAt) return null;

  return {
    id,
    provider,
    companySlug,
    companyName: readString(record, 'company_name'),
    title,
    location: readString(record, 'location'),
    isRemote: readBoolean(record, 'is_remote'),
    workplaceType: readString(record, 'workplace_type'),
    department: readString(record, 'department'),
    publishedAt: readString(record, 'published_at'),
    updatedAt: readString(record, 'updated_at'),
    url,
    applyUrl: readString(record, 'apply_url'),
    description: readString(record, 'description'),
    createdAt,
  };
}

function parseCompanyStat(raw: unknown): CompanyStat | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const record = raw as Record<string, unknown>;
  const provider = readString(record, 'provider');
  const slug = readString(record, 'slug');
  const jobCount = readNumber(record, 'job_count');
  if (!provider || !slug || jobCount === null) return null;
  return {
    provider,
    slug,
    name: readString(record, 'name'),
    jobCount,
  };
}

/** Fetches a cursor-paginated, server-filtered page of latest jobs from `/jobs`. */
export async function fetchJobs({
  cursor = null,
  limit = DEFAULT_PAGE_SIZE,
  q,
  location,
  company,
  provider,
  remote,
  publishedWithinHours,
  publishedAfter,
  fetcher = (url, init) => fetch(url, init),
  signal = AbortSignal.timeout(10_000),
}: FetchJobsOptions = {}): Promise<JobsPage> {
  const params = new URLSearchParams({ limit: String(limit) });
  if (cursor) params.set('cursor', cursor);
  const trimmedQ = q?.trim();
  if (trimmedQ) params.set('q', trimmedQ);
  const trimmedLocation = location?.trim();
  if (trimmedLocation) params.set('location', trimmedLocation);
  const trimmedCompany = company?.trim();
  if (trimmedCompany) params.set('company', trimmedCompany);
  const trimmedProvider = provider?.trim();
  if (trimmedProvider) params.set('provider', trimmedProvider);
  if (remote) params.set('remote', 'true');
  if (publishedWithinHours != null && publishedWithinHours > 0) {
    params.set('published_within_hours', String(publishedWithinHours));
  } else {
    const trimmedAfter = publishedAfter?.trim();
    if (trimmedAfter) params.set('published_after', trimmedAfter);
  }

  const response = await fetcher(`/jobs?${params.toString()}`, {
    credentials: 'include',
    signal,
  });

  if (response.status === 401 || response.status === 403) {
    throw new Error('Your session has expired. Sign in again to view jobs.');
  }
  if (!response.ok) {
    throw new Error(`Could not load jobs (${response.status}).`);
  }

  const body: unknown = JSON.parse(await response.text());
  if (typeof body !== 'object' || body === null || !('items' in body) || !Array.isArray(body.items)) {
    throw new Error('Received an unexpected jobs response.');
  }

  const items = body.items.map(parseJob).filter((job): job is Job => job !== null);
  const rawCursor = 'next_cursor' in body ? body.next_cursor : null;
  const nextCursor = typeof rawCursor === 'string' && rawCursor.length > 0 ? rawCursor : null;
  return { items, nextCursor };
}

/** Fetches global job totals and top company counts from `/jobs/stats`. */
export async function fetchJobStats({
  companyLimit,
  fetcher = (url, init) => fetch(url, init),
  signal = AbortSignal.timeout(10_000),
}: FetchJobStatsOptions = {}): Promise<JobCatalogStats> {
  const query = companyLimit ? `?company_limit=${companyLimit}` : '';
  const response = await fetcher(`/jobs/stats${query}`, {
    credentials: 'include',
    signal,
  });

  if (response.status === 401 || response.status === 403) {
    throw new Error('Your session has expired. Sign in again to view job stats.');
  }
  if (!response.ok) {
    throw new Error(`Could not load job stats (${response.status}).`);
  }

  const body: unknown = JSON.parse(await response.text());
  if (typeof body !== 'object' || body === null) {
    throw new Error('Received an unexpected job stats response.');
  }
  const record = body as Record<string, unknown>;
  const totalJobs = readNumber(record, 'total_jobs');
  const remoteJobs = readNumber(record, 'remote_jobs');
  const rawCompanies = record.companies;
  if (totalJobs === null || remoteJobs === null || !Array.isArray(rawCompanies)) {
    throw new Error('Received an unexpected job stats response.');
  }

  return {
    totalJobs,
    remoteJobs,
    updatedAt: readString(record, 'updated_at'),
    companies: rawCompanies.map(parseCompanyStat).filter((item): item is CompanyStat => item !== null),
  };
}

/** Returns `raw` only when it parses as an `http:` or `https:` URL. */
export function safeExternalUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!URL.canParse(trimmed)) return null;
  const parsed = new URL(trimmed);
  return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.href : null;
}

/** Formats a company name with a clean slug fallback. */
export function formatCompanyLabel(name: string | null, slug: string): string {
  const named = name?.trim();
  if (named) return named;
  return slug
    .split(/[-_]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

/** Human-readable company label, falling back to a formatted company slug. */
export function jobCompanyLabel(job: Pick<Job, 'companyName' | 'companySlug'>): string {
  return formatCompanyLabel(job.companyName, job.companySlug);
}

/** Workplace label derived from `workplaceType` or `isRemote`. */
export function jobWorkplaceLabel(job: Pick<Job, 'workplaceType' | 'isRemote'>): string | null {
  const raw = job.workplaceType?.trim();
  if (raw) {
    return raw
      .replace(/([a-z])([A-Z])/g, '$1 $2')
      .replace(/[_-]+/g, ' ')
      .replace(/\b\w/g, (ch) => ch.toUpperCase());
  }
  if (job.isRemote === true) return 'Remote';
  return null;
}

/** Secondary metadata line shown under a job title. */
export function jobSubtitle(job: Pick<Job, 'companyName' | 'companySlug' | 'location' | 'workplaceType' | 'isRemote'>): string {
  const company = jobCompanyLabel(job);
  const location = job.location?.trim();
  const workplace = jobWorkplaceLabel(job);
  if (location && workplace && !location.toLowerCase().includes(workplace.toLowerCase())) {
    return `${company} · ${location} · ${workplace}`;
  }
  if (location) return `${company} · ${location}`;
  if (workplace) return `${company} · ${workplace}`;
  return company;
}

/** Friendly display name for an ATS provider slug. */
export function providerLabel(provider: string): string {
  switch (provider.toLowerCase()) {
    case 'ashby':
      return 'Ashby';
    case 'greenhouse':
      return 'Greenhouse';
    case 'lever':
      return 'Lever';
    case 'workable':
      return 'Workable';
    case 'smart_recruiters':
      return 'SmartRecruiters';
    default:
      return provider.charAt(0).toUpperCase() + provider.slice(1);
  }
}

/** Formats an ISO-8601 timestamp into a compact relative age (`2h`, `3d`, `Nov 12`). */
export function formatPostedAge(iso: string, now: Date = new Date()): string {
  const timestamp = Date.parse(iso);
  if (Number.isNaN(timestamp)) return '';
  const diffSeconds = Math.max(0, Math.floor((now.getTime() - timestamp) / 1000));
  if (diffSeconds < 60) return 'now';
  const diffMinutes = Math.floor(diffSeconds / 60);
  if (diffMinutes < 60) return `${diffMinutes}m`;
  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `${diffHours}h`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays <= 14) return `${diffDays}d`;
  return new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric' }).format(new Date(timestamp));
}

/** Appends a newly fetched page while deduplicating by job ID. */
export function mergeJobPages(existing: readonly Job[], incoming: readonly Job[]): Job[] {
  const seen = new Set(existing.map((job) => job.id));
  const merged = [...existing];
  for (const job of incoming) {
    if (!seen.has(job.id)) {
      seen.add(job.id);
      merged.push(job);
    }
  }
  return merged;
}
