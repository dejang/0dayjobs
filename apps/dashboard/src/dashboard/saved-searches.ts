import type { Fetcher } from '@/log-in/auth.js';
import type { JobQuery } from './jobs.js';

export interface SavedSearch {
  id: string;
  name: string;
  keywords: string | null;
  location: string | null;
  publishedWithinHours: number | null;
  publishedAfter: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SavedSearchInput {
  name: string;
  keywords?: string | null;
  location?: string | null;
  publishedWithinHours?: number | null;
  publishedAfter?: string | null;
}

export interface SavedSearchRequestOptions {
  fetcher?: Fetcher;
  signal?: AbortSignal;
}

function readString(record: Record<string, unknown>, key: string): string | null {
  const value = record[key];
  return typeof value === 'string' ? value : null;
}

function readNumber(record: Record<string, unknown>, key: string): number | null {
  const value = record[key];
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function parseSavedSearch(raw: unknown): SavedSearch | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const record = raw as Record<string, unknown>;
  const id = readString(record, 'id');
  const name = readString(record, 'name');
  const createdAt = readString(record, 'created_at');
  const updatedAt = readString(record, 'updated_at');
  if (!id || !name || !createdAt || !updatedAt) return null;

  return {
    id,
    name,
    keywords: readString(record, 'keywords'),
    location: readString(record, 'location'),
    publishedWithinHours: readNumber(record, 'published_within_hours'),
    publishedAfter: readString(record, 'published_after'),
    createdAt,
    updatedAt,
  };
}

async function readErrorMessage(response: Response, fallback: string): Promise<string> {
  if (response.status === 401 || response.status === 403) {
    return 'Your session has expired. Sign in again to manage saved searches.';
  }
  try {
    const body: unknown = JSON.parse(await response.text());
    if (typeof body === 'object' && body !== null && 'error' in body && typeof body.error === 'string' && body.error.trim()) {
      return body.error;
    }
  } catch {
    // Fall back to status message.
  }
  return `${fallback} (${response.status}).`;
}

/** Lists the signed-in user's saved searches from `/searches`. */
export async function fetchSavedSearches({
  fetcher = (url, init) => fetch(url, init),
  signal = AbortSignal.timeout(10_000),
}: SavedSearchRequestOptions = {}): Promise<SavedSearch[]> {
  const response = await fetcher('/searches', {
    credentials: 'include',
    signal,
  });
  if (!response.ok) {
    throw new Error(await readErrorMessage(response, 'Could not load saved searches'));
  }
  const body: unknown = JSON.parse(await response.text());
  if (typeof body !== 'object' || body === null || !('items' in body) || !Array.isArray(body.items)) {
    throw new Error('Received an unexpected saved searches response.');
  }
  return body.items.map(parseSavedSearch).filter((item): item is SavedSearch => item !== null);
}

/** Creates (`POST /searches`) or updates (`PATCH /searches/:id`) a saved search for the signed-in user. */
export async function saveSavedSearch(
  input: SavedSearchInput,
  editingId: string | null = null,
  { fetcher = (url, init) => fetch(url, init), signal = AbortSignal.timeout(10_000) }: SavedSearchRequestOptions = {},
): Promise<SavedSearch> {
  const url = editingId ? `/searches/${encodeURIComponent(editingId)}` : '/searches';
  const method = editingId ? 'PATCH' : 'POST';
  const fallback = editingId ? 'Could not update search' : 'Could not save search';

  const response = await fetcher(url, {
    method,
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: input.name.trim(),
      keywords: input.keywords?.trim() || null,
      location: input.location?.trim() || null,
      published_within_hours: input.publishedWithinHours ?? null,
      published_after: input.publishedAfter?.trim() || null,
    }),
    signal,
  });
  if (!response.ok) {
    throw new Error(await readErrorMessage(response, fallback));
  }
  const parsed = parseSavedSearch(JSON.parse(await response.text()));
  if (!parsed) throw new Error('Received an unexpected saved search response.');
  return parsed;
}

/** Deletes a saved search via `DELETE /searches/:id`. */
export async function deleteSavedSearch(
  id: string,
  { fetcher = (url, init) => fetch(url, init), signal = AbortSignal.timeout(10_000) }: SavedSearchRequestOptions = {},
): Promise<void> {
  const response = await fetcher(`/searches/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    credentials: 'include',
    signal,
  });
  if (!response.ok) {
    throw new Error(await readErrorMessage(response, 'Could not delete search'));
  }
}

/** Formats a saved search's published filter into a compact label. */
export function formatPublishedFilter(search: Pick<SavedSearch, 'publishedWithinHours' | 'publishedAfter'>): string | null {
  if (search.publishedWithinHours != null) {
    if (search.publishedWithinHours === 24) return 'Last 24h';
    if (search.publishedWithinHours === 168) return 'Last 7d';
    if (search.publishedWithinHours === 720) return 'Last 30d';
    if (search.publishedWithinHours % 24 === 0) return `Last ${search.publishedWithinHours / 24}d`;
    return `Last ${search.publishedWithinHours}h`;
  }
  if (search.publishedAfter) {
    const isoDate = search.publishedAfter.slice(0, 10);
    return `Since ${isoDate}`;
  }
  return null;
}

/** Converts a saved search (plus optional extra inline search text) into a `/jobs` query. */
export function savedSearchToJobQuery(search: SavedSearch, extraQuery = ''): JobQuery {
  const combinedQuery = [search.keywords?.trim(), extraQuery.trim()].filter(Boolean).join(' ');
  return {
    q: combinedQuery || undefined,
    location: search.location?.trim() || undefined,
    publishedWithinHours: search.publishedWithinHours ?? undefined,
    publishedAfter: search.publishedWithinHours == null ? (search.publishedAfter ?? undefined) : undefined,
  };
}
