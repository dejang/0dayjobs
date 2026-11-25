export type ProviderId = 'linkedin' | 'google';

export function isProviderId(value: unknown): value is ProviderId {
  return value === 'linkedin' || value === 'google';
}
