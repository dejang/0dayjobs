import { describe, expect, test } from 'vitest';
import {
  fetchJobs,
  fetchJobStats,
  formatPostedAge,
  jobCompanyLabel,
  jobSubtitle,
  mergeJobPages,
  safeExternalUrl,
  type Job,
} from './jobs.js';
import {
  deleteSavedSearch,
  fetchSavedSearches,
  formatPublishedFilter,
  saveSavedSearch,
  savedSearchToJobQuery,
} from './saved-searches.js';

function makeJob(overrides: Partial<Job> = {}): Job {
  return {
    id: 'job-1',
    provider: 'ashby',
    companySlug: 'acme-labs',
    companyName: 'Acme Labs',
    title: 'Senior Rust Engineer',
    location: 'Berlin',
    isRemote: true,
    workplaceType: 'Hybrid',
    department: 'Platform',
    publishedAt: '2026-11-26T12:00:00.000Z',
    updatedAt: null,
    url: 'https://jobs.ashbyhq.com/acme-labs/1',
    applyUrl: 'https://jobs.ashbyhq.com/acme-labs/1/apply',
    description: '## Role\n\nBuild **fast** systems.',
    createdAt: '2026-11-26T12:05:00.000Z',
    ...overrides,
  };
}

describe('jobs and saved searches clients', () => {
  test('fetchJobs serializes filters, cursor, and limit and maps snake_case payload', async () => {
    const requested: string[] = [];
    const page = await fetchJobs({
      limit: 10,
      cursor: '12345_uuid-1',
      q: 'rust systems',
      location: 'Berlin',
      company: 'northwind',
      remote: true,
      publishedWithinHours: 168,
      fetcher: async (url) => {
        requested.push(url);
        return new Response(
          JSON.stringify({
            items: [
              {
                id: 'id-1',
                provider: 'ashby',
                company_slug: 'northwind',
                company_name: 'Northwind',
                title: 'Rust Engineer',
                location: 'Remote',
                is_remote: true,
                workplace_type: 'Remote',
                department: 'Engineering',
                published_at: '2026-11-26T10:00:00.000Z',
                updated_at: null,
                url: 'https://jobs.ashbyhq.com/northwind/1',
                apply_url: 'https://jobs.ashbyhq.com/northwind/1/apply',
                description: '## Hello',
                created_at: '2026-11-26T10:01:00.000Z',
              },
            ],
            next_cursor: '99999_id-1',
          }),
          { status: 200 },
        );
      },
    });

    expect(requested).toEqual([
      '/jobs?limit=10&cursor=12345_uuid-1&q=rust+systems&location=Berlin&company=northwind&remote=true&published_within_hours=168',
    ]);
    expect(page.nextCursor).toBe('99999_id-1');
    expect(page.items).toHaveLength(1);
    expect(page.items[0]?.companyName).toBe('Northwind');
    expect(page.items[0]?.description).toBe('## Hello');
  });

  test('fetchJobStats parses global totals and company counts', async () => {
    const requested: string[] = [];
    const stats = await fetchJobStats({
      companyLimit: 12,
      fetcher: async (url) => {
        requested.push(url);
        return new Response(
          JSON.stringify({
            total_jobs: 420,
            remote_jobs: 135,
            updated_at: '2026-11-26T12:00:00.000Z',
            companies: [
              { provider: 'ashby', slug: 'acme', name: 'Acme', job_count: 14 },
              { provider: 'lever', slug: 'beta', name: null, job_count: 5 },
            ],
          }),
          { status: 200 },
        );
      },
    });

    expect(requested).toEqual(['/jobs/stats?company_limit=12']);
    expect(stats.totalJobs).toBe(420);
    expect(stats.remoteJobs).toBe(135);
    expect(stats.companies).toEqual([
      { provider: 'ashby', slug: 'acme', name: 'Acme', jobCount: 14 },
      { provider: 'lever', slug: 'beta', name: null, jobCount: 5 },
    ]);
  });

  test('saved searches client lists, creates, updates, and deletes searches', async () => {
    const calls: { url: string; method: string; body?: string }[] = [];
    const rawSearch = {
      id: 'search-1',
      name: 'Rust EU',
      keywords: 'rust',
      location: 'Berlin',
      published_within_hours: 168,
      published_after: null,
      created_at: '2026-11-26T10:00:00.000Z',
      updated_at: '2026-11-26T10:00:00.000Z',
    };

    const fetcher = async (url: string, init?: RequestInit) => {
      calls.push({ url, method: init?.method ?? 'GET', body: typeof init?.body === 'string' ? init.body : undefined });
      if (url === '/searches' && (init?.method ?? 'GET') === 'GET') {
        return new Response(JSON.stringify({ items: [rawSearch] }), { status: 200 });
      }
      if (url === '/searches' && init?.method === 'POST') {
        return new Response(JSON.stringify(rawSearch), { status: 201 });
      }
      if (url === '/searches/search-1' && init?.method === 'PATCH') {
        return new Response(
          JSON.stringify({
            ...rawSearch,
            name: 'Rust Remote',
            published_within_hours: null,
            published_after: '2026-11-01T00:00:00.000Z',
          }),
          { status: 200 },
        );
      }
      if (url === '/searches/search-1' && init?.method === 'DELETE') {
        return new Response(null, { status: 204 });
      }
      return new Response(null, { status: 404 });
    };

    const listed = await fetchSavedSearches({ fetcher });
    expect(listed).toHaveLength(1);
    const first = listed[0];
    expect(first).toBeDefined();
    if (!first) return;
    expect(first.publishedWithinHours).toBe(168);
    expect(formatPublishedFilter(first)).toBe('Last 7d');
    expect(savedSearchToJobQuery(first, 'async')).toEqual({
      q: 'rust async',
      location: 'Berlin',
      publishedWithinHours: 168,
      publishedAfter: undefined,
    });

    const created = await saveSavedSearch(
      { name: 'Rust EU', keywords: 'rust', location: 'Berlin', publishedWithinHours: 168 },
      null,
      { fetcher },
    );
    expect(created.id).toBe('search-1');

    const updated = await saveSavedSearch(
      { name: 'Rust Remote', keywords: 'rust', location: 'Berlin', publishedAfter: '2026-11-01' },
      'search-1',
      { fetcher },
    );
    expect(updated.publishedWithinHours).toBeNull();
    expect(formatPublishedFilter(updated)).toBe('Since 2026-11-01');

    await deleteSavedSearch('search-1', { fetcher });
    expect(calls.map((c) => `${c.method} ${c.url}`)).toEqual([
      'GET /searches',
      'POST /searches',
      'PATCH /searches/search-1',
      'DELETE /searches/search-1',
    ]);
  });

  test('fetchJobs throws clear errors on unauthorized or failed responses', async () => {
    await expect(
      fetchJobs({ fetcher: async () => new Response(null, { status: 401 }) }),
    ).rejects.toThrow(/session has expired/i);
    await expect(
      fetchJobs({ fetcher: async () => new Response(null, { status: 500 }) }),
    ).rejects.toThrow(/500/);
  });

  test('safeExternalUrl accepts only http and https URLs', () => {
    expect(safeExternalUrl('https://jobs.ashbyhq.com/acme/1')).toBe('https://jobs.ashbyhq.com/acme/1');
    expect(safeExternalUrl('http://example.com/job')).toBe('http://example.com/job');
    expect(safeExternalUrl('javascript:alert(1)')).toBeNull();
    expect(safeExternalUrl('data:text/html,hi')).toBeNull();
    expect(safeExternalUrl('not a url')).toBeNull();
    expect(safeExternalUrl(null)).toBeNull();
  });

  test('formatting helpers handle missing fields cleanly', () => {
    const slugOnly = makeJob({ companyName: null, companySlug: 'northwind-labs', location: null, workplaceType: null, isRemote: true });
    expect(jobCompanyLabel(slugOnly)).toBe('Northwind Labs');
    expect(jobSubtitle(slugOnly)).toBe('Northwind Labs · Remote');

    const now = new Date('2026-11-26T15:00:00.000Z');
    expect(formatPostedAge('2026-11-26T14:59:30.000Z', now)).toBe('now');
    expect(formatPostedAge('2026-11-26T14:40:00.000Z', now)).toBe('20m');
    expect(formatPostedAge('2026-11-26T12:00:00.000Z', now)).toBe('3h');
    expect(formatPostedAge('2026-11-24T15:00:00.000Z', now)).toBe('2d');

    const a = makeJob({ id: 'a' });
    const b = makeJob({ id: 'b' });
    expect(mergeJobPages([a], [a, b]).map((j) => j.id)).toEqual(['a', 'b']);
  });
});
