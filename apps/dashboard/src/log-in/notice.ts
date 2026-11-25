import { isProviderId, type ProviderId } from '../shared/provider-id.js';

/** Why the person is back on the log in screen. */
export type NoticeKind = 'cancelled' | 'failed' | 'unverified' | 'ended';

export interface Notice {
  kind: NoticeKind;
  provider: ProviderId | null;
}

function isNoticeKind(value: unknown): value is NoticeKind {
  return value === 'cancelled' || value === 'failed' || value === 'unverified' || value === 'ended';
}

/** Reads the state the backend put in the address, or null when there is nothing to say. */
export function readNotice(search: string, params = { kind: 'state', provider: 'provider' }): Notice | null {
  const query = new URLSearchParams(search);
  const kind = query.get(params.kind);
  const provider = query.get(params.provider);
  return isNoticeKind(kind) ? { kind, provider: isProviderId(provider) ? provider : null } : null;
}
