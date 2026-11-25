import { isProviderId, type ProviderId } from '@/shared/provider-id.js';
import googleMark from './assets/google-g.svg';
import linkedInMark from './assets/linkedin-in-blue.png';
import linkedInMarkOnDark from './assets/linkedin-in-white.png';

export interface Provider {
  id: ProviderId;
  name: string;
  url: string;
  mark: { light: string; dark: string };
}

export const PROVIDERS: readonly Provider[] = [
  { id: 'linkedin', name: 'LinkedIn', url: '/auth/linkedin', mark: { light: linkedInMark, dark: linkedInMarkOnDark } },
  { id: 'google', name: 'Google', url: '/auth/google', mark: { light: googleMark, dark: googleMark } },
];

export type NoticeKind = 'cancelled' | 'failed' | 'unverified' | 'ended';

export interface Notice {
  kind: NoticeKind;
  provider: ProviderId | null;
}

export interface Person {
  /** Empty when the backend gave none. */
  name: string;
}

export type Fetcher = (url: string, init: RequestInit) => Promise<Response>;

/** Reads the auth return notice from a query string, or null when none is present. */
export function readNotice(search: string): Notice | null {
  const query = new URLSearchParams(search);
  const kind = query.get('state');
  if (kind !== 'cancelled' && kind !== 'failed' && kind !== 'unverified' && kind !== 'ended') return null;
  const provider = query.get('provider');
  return { kind, provider: isProviderId(provider) ? provider : null };
}

/** Resolves a safe same-origin post-login destination from `?to=...`, falling back to `startPage`. */
export function safeDestination(search: string, origin: string, startPage = '/dashboard'): string {
  const asked = new URLSearchParams(search).get('to');
  if (!asked?.startsWith('/') || !URL.canParse(asked, origin)) return startPage;
  const url = new URL(asked, origin);
  const path = url.pathname + url.search + url.hash;
  // "/.//other.site" stays on this origin but reads as protocol-relative when used as a link.
  if (url.origin !== origin || path.startsWith('//')) return startPage;
  const normalized = url.pathname.replace(/\/+$/, '');
  if (normalized === '' || normalized === '/log-in' || normalized === '/log-in.html') return startPage;
  return path;
}

/** Builds the dashboard URL for a job search query. */
export function searchDestination(work: string, startPage = '/dashboard'): string {
  const query = work.trim();
  return query === '' ? startPage : `${startPage}?${new URLSearchParams({ q: query }).toString()}`;
}

/** Checks `/auth/session` with cookies and returns the signed-in person, or null. */
export async function fetchSession(
  fetcher: Fetcher = (url, init) => fetch(url, init),
  signal: AbortSignal = AbortSignal.timeout(5000),
): Promise<Person | null> {
  const response = await fetcher('/auth/session', { credentials: 'include', signal });
  if (!response.ok) return null;
  try {
    const body: unknown = JSON.parse(await response.text());
    const name = typeof body === 'object' && body !== null && 'name' in body ? body.name : null;
    return { name: typeof name === 'string' ? name.trim() : '' };
  } catch {
    return { name: '' };
  }
}
